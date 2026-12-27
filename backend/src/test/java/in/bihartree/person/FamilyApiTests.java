package in.bihartree.person;

import static org.assertj.core.api.Assertions.assertThat;

import in.bihartree.Browser;
import in.bihartree.Inbox;
import in.bihartree.IntegrationTest;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@IntegrationTest
class FamilyApiTests {

	@Autowired
	MockMvc mvc;
	@Autowired
	Inbox inbox;
	@Autowired
	JdbcClient db;

	Browser owner;
	long tree;

	@BeforeEach
	void ownerWithAnEmptyTree() throws Exception {
		owner = signedIn();
		tree = id(owner.submit("/api/trees", Map.of("districtId", 1, "familyName", "Verma", "village", " Rampur ")));
	}

	@Test
	void ownerSeesEditsAndDeletesTheirTrees() throws Exception {
		JsonNode mine = json(owner.visit("/api/trees"));
		assertThat(mine.size()).isEqualTo(1);
		assertThat(mine.get(0).get("village").asString()).isEqualTo("Rampur");
		assertThat(mine.get(0).get("visibility").asString()).isEqualTo("PRIVATE");

		long ram = add(person("Ram", 1950), null);
		add(person("Sita", 1955), Map.of("kind", "PARTNER", "toPersonId", ram));
		var renamed = Map.of("districtId", 2, "familyName", "Verma parivar", "version", 0);
		assertThat(owner.submit(HttpMethod.PUT, "/api/trees/" + tree, renamed).getStatus()).isEqualTo(200);
		problem(owner.submit(HttpMethod.PUT, "/api/trees/" + tree, renamed), 409, "CHANGED_ELSEWHERE");

		assertThat(owner.submit(HttpMethod.DELETE, "/api/trees/" + tree, Map.of()).getStatus()).isEqualTo(204);
		problem(owner.visit("/api/trees/" + tree), 404, "NOT_FOUND");
		assertThat(db.sql("SELECT COUNT(*) FROM person WHERE tree_id = ?").param(tree).query(Long.class).single()).isZero();
	}

	@Test
	void aStrangerCannotReachAnythingInATree() throws Exception {
		long ram = add(person("Ram", 1950), null);
		add(person("Mohan", 1980), Map.of("kind", "CHILD", "toPersonId", ram));
		add(person("Sita", 1955), Map.of("kind", "PARTNER", "toPersonId", ram));
		JsonNode graph = graph();
		long partnership = graph.get("partnerships").get(0).get("id").asLong();
		long link = graph.get("parentLinks").get(0).get("id").asLong();

		Browser stranger = signedIn();
		long own = id(stranger.submit("/api/trees", Map.of("districtId", 1, "familyName", "Other")));
		long ownPerson = id(stranger.submit("/api/trees/" + own + "/people", Map.of("details", person("Own", 1950))));
		var details = Map.of("version", 0, "details", Map.of());
		for (String path : List.of("/trees/" + tree, "/trees/" + tree + "/graph", "/people/" + ram,
				"/people/" + ram + "/deletion-impact")) {
			problem(stranger.visit("/api" + path), 404, "NOT_FOUND");
			problem(new Browser(mvc).visit("/api" + path), 401, "LOGIN_REQUIRED");
		}
		List<MockHttpServletResponse> attempts = List.of(
				stranger.submit(HttpMethod.PUT, "/api/trees/" + tree, Map.of("districtId", 1, "familyName", "X", "version", 0)),
				stranger.submit(HttpMethod.DELETE, "/api/trees/" + tree, Map.of()),
				stranger.submit("/api/trees/" + tree + "/people", Map.of("details", person("X", 1950))),
				stranger.submit(HttpMethod.PUT, "/api/people/" + ram, details),
				stranger.submit(HttpMethod.DELETE, "/api/people/" + ram + "?version=0", Map.of()),
				stranger.submit("/api/trees/" + tree + "/partnerships", Map.of("partner1Id", ram)),
				stranger.submit(HttpMethod.PUT, "/api/partnerships/" + partnership, details),
				stranger.submit(HttpMethod.DELETE, "/api/partnerships/" + partnership, Map.of()),
				stranger.submit("/api/trees/" + tree + "/parent-links", Map.of("parentId", ram, "childId", ram, "type", "STEP")),
				stranger.submit(HttpMethod.PUT, "/api/parent-links/" + link, Map.of("type", "STEP")),
				stranger.submit(HttpMethod.DELETE, "/api/parent-links/" + link, Map.of()),
				// Their own tree must not be a way to link to, or learn about, someone else's people
				stranger.submit("/api/trees/" + own + "/partnerships", Map.of("partner1Id", ownPerson, "partner2Id", ram)),
				stranger.submit("/api/trees/" + own + "/parent-links", Map.of("parentId", ram, "childId", ownPerson, "type", "STEP")),
				stranger.submit("/api/trees/" + own + "/people",
						Map.of("details", person("X", 1980), "relation", Map.of("kind", "CHILD", "toPersonId", ram))));
		for (MockHttpServletResponse attempt : attempts) {
			problem(attempt, 404, "NOT_FOUND");
		}
		assertThat(graph()).isEqualTo(graph);
		assertThat(json(stranger.visit("/api/trees")).size()).isEqualTo(1);
	}

	@Test
	void aPersonCanBeAddedWithNothingKnown() throws Exception {
		long id = add(Map.of(), null);
		JsonNode details = json(owner.visit("/api/people/" + id)).get("details");
		assertThat(details.get("nameEn").isNull()).isTrue();
		assertThat(details.get("birth").get("precision").asString()).isEqualTo("UNKNOWN");
		assertThat(details.get("lifeStatus").asString()).isEqualTo("UNKNOWN");
	}

	@Test
	void datesAndHindiNamesComeBackExactlyAsEntered() throws Exception {
		long id = add(Map.of("nameHi", "सीता देवी", "birth", Map.of("year", 1920, "precision", "APPROXIMATE")), null);
		JsonNode details = json(owner.visit("/api/people/" + id)).get("details");
		assertThat(details.get("nameHi").asString()).isEqualTo("सीता देवी");
		assertThat(details.get("birth").get("year").asInt()).isEqualTo(1920);
		assertThat(details.get("birth").get("month").isNull()).isTrue();
	}

	@Test
	void relativesAreConnectedWhenAdded() throws Exception {
		long ram = add(person("Ram", 1950), null);
		long sita = add(person("Sita", 1955), Map.of("kind", "PARTNER", "toPersonId", ram));
		long mohan = add(person("Mohan", 1980), Map.of("kind", "CHILD", "toPersonId", ram, "otherPersonId", sita));
		long asha = add(person("Asha", 1983), Map.of("kind", "SIBLING", "toPersonId", mohan));
		long father = add(person("Baldev", 1920), Map.of("kind", "PARENT", "toPersonId", ram));
		long mother = add(person("Kamla", 1925), Map.of("kind", "PARENT", "toPersonId", ram, "otherPersonId", father));

		JsonNode graph = graph();
		long couple = partnershipOf(graph, ram, sita);
		long elders = partnershipOf(graph, father, mother);
		assertThat(links(graph)).containsExactlyInAnyOrder(
				ram + ">" + mohan + ":" + couple, sita + ">" + mohan + ":" + couple,
				ram + ">" + asha + ":" + couple, sita + ">" + asha + ":" + couple,
				father + ">" + ram + ":" + elders, mother + ">" + ram + ":" + elders);
	}

	@Test
	void aSiblingOfSomeoneWithoutParentsGetsASharedUnnamedParent() throws Exception {
		long ram = add(person("Ram", 1950), null);
		add(person("Lakshman", 1953), Map.of("kind", "SIBLING", "toPersonId", ram));
		JsonNode graph = graph();
		assertThat(graph.get("people").size()).isEqualTo(3);
		assertThat(graph.get("parentLinks").size()).isEqualTo(2);
	}

	@Test
	void impossibleFactsAreRefusedAndNothingIsSaved() throws Exception {
		long ram = add(person("Ram", 1950), null);
		long mohan = add(person("Mohan", 1980), Map.of("kind", "CHILD", "toPersonId", ram));
		JsonNode before = graph();

		var loop = owner.submit("/api/trees/" + tree + "/parent-links", Map.of("parentId", mohan, "childId", ram, "type", "ADOPTED"));
		problem(loop, 422, "IMPOSSIBLE");
		assertThat(json(loop).get("issues").get(0).get("code").asString()).isEqualTo("OWN_ANCESTOR");
		problem(addRaw(person("Early", 1940), Map.of("kind", "CHILD", "toPersonId", ram), List.of()), 422, "IMPOSSIBLE");
		problem(owner.submit("/api/trees/" + tree + "/parent-links", Map.of("parentId", ram, "childId", mohan, "type", "STEP")),
				422, "ALREADY_PARENT");
		problem(owner.submit("/api/trees/" + tree + "/partnerships", Map.of("partner1Id", ram, "partner2Id", ram)), 422, "SAME_PERSON");
		problem(addRaw(Map.of("lifeStatus", "LIVING", "death", Map.of("year", 2000, "precision", "YEAR")), null, List.of()),
				400, "INVALID_INPUT");
		assertThat(graph()).isEqualTo(before);
	}

	@Test
	void unlikelyFactsAreSavedOnlyAfterConfirmation() throws Exception {
		long ram = add(person("Ram", 1950), null);
		var relation = Map.<String, Object>of("kind", "CHILD", "toPersonId", ram);
		var warning = addRaw(person("Mohan", 1960), relation, List.of());
		problem(warning, 409, "NEEDS_CONFIRMATION");
		JsonNode issue = json(warning).get("issues").get(0);
		assertThat(issue.get("code").asString()).isEqualTo("YOUNG_PARENT");
		assertThat(issue.get("people").get(0).get("name").asString()).isEqualTo("Ram");
		assertThat(graph().get("people").size()).isEqualTo(1);

		problem(addRaw(person("Mohan", 1960), relation, List.of("OLDER_FATHER")), 409, "NEEDS_CONFIRMATION");
		long mohan = id(addRaw(person("Mohan", 1960), relation, List.of("YOUNG_PARENT")));

		// Already confirmed, so an unrelated edit does not ask again
		var edit = Map.of("version", 0, "details", person("Mohan Lal", 1960));
		assertThat(owner.submit(HttpMethod.PUT, "/api/people/" + mohan, edit).getStatus()).isEqualTo(200);
	}

	@Test
	void anEditBasedOnOldDetailsIsRefused() throws Exception {
		long ram = add(person("Ram", 1950), null);
		assertThat(owner.submit(HttpMethod.PUT, "/api/people/" + ram, Map.of("version", 0, "details", person("Ram Lal", 1950)))
				.getStatus()).isEqualTo(200);
		problem(owner.submit(HttpMethod.PUT, "/api/people/" + ram, Map.of("version", 0, "details", person("Ramu", 1950))),
				409, "CHANGED_ELSEWHERE");
		problem(owner.submit(HttpMethod.DELETE, "/api/people/" + ram + "?version=0", Map.of()), 409, "CHANGED_ELSEWHERE");
	}

	@Test
	void deletingAParentKeepsTheChildrenTogetherWithTheOtherParent() throws Exception {
		long ram = add(person("Ram", 1950), null);
		long sita = add(person("Sita", 1955), Map.of("kind", "PARTNER", "toPersonId", ram));
		long mohan = add(person("Mohan", 1980), Map.of("kind", "CHILD", "toPersonId", ram, "otherPersonId", sita));
		add(person("Baldev", 1920), Map.of("kind", "PARENT", "toPersonId", ram));

		JsonNode impact = json(owner.visit("/api/people/" + ram + "/deletion-impact"));
		assertThat(impact.get("parents").get(0).get("name").asString()).isEqualTo("Baldev");
		assertThat(impact.get("partners").get(0).get("name").asString()).isEqualTo("Sita");
		assertThat(impact.get("children").get(0).get("name").asString()).isEqualTo("Mohan");
		assertThat(impact.get("splitsFamily").asBoolean()).isTrue();

		assertThat(owner.submit(HttpMethod.DELETE, "/api/people/" + ram + "?version=0", Map.of()).getStatus()).isEqualTo(204);
		JsonNode graph = graph();
		assertThat(graph.get("people").size()).isEqualTo(3);
		JsonNode partnership = graph.get("partnerships").get(0);
		assertThat(partnership.get("partner1Id").asLong()).isEqualTo(sita);
		assertThat(partnership.get("partner2Id").isNull()).isTrue();
		assertThat(links(graph)).containsExactly(sita + ">" + mohan + ":" + partnership.get("id").asLong());

		// The unknown partner can be named again
		long again = add(person("Ram", 1950), Map.of("kind", "PARENT", "toPersonId", mohan, "otherPersonId", sita));
		assertThat(partnershipOf(graph(), sita, again)).isEqualTo(partnership.get("id").asLong());
	}

	@Test
	void removingAMarriageKeepsBothParents() throws Exception {
		long ram = add(person("Ram", 1950), null);
		long sita = add(person("Sita", 1955), Map.of("kind", "PARTNER", "toPersonId", ram));
		long mohan = add(person("Mohan", 1980), Map.of("kind", "CHILD", "toPersonId", ram, "otherPersonId", sita));
		long couple = partnershipOf(graph(), ram, sita);
		assertThat(owner.submit(HttpMethod.DELETE, "/api/partnerships/" + couple, Map.of()).getStatus()).isEqualTo(204);
		assertThat(links(graph())).containsExactlyInAnyOrder(ram + ">" + mohan + ":null", sita + ">" + mohan + ":null");
	}

	@Test
	void simultaneousChangesCannotCreateALoop() throws Exception {
		for (int round = 0; round < 5; round++) {
			long a = add(Map.of(), null);
			long b = add(Map.of(), null);
			try (var pool = Executors.newFixedThreadPool(2)) {
				var results = pool.invokeAll(List.<Callable<Integer>>of(() -> linkFrom(a, b), () -> linkFrom(b, a)));
				assertThat(List.of(results.get(0).get(), results.get(1).get())).containsExactlyInAnyOrder(201, 422);
			}
		}
	}

	@Test
	void theAuditLogNamesFieldsButNeverValues() throws Exception {
		long ram = add(person("Ram", 1950), null);
		owner.submit(HttpMethod.PUT, "/api/people/" + ram, Map.of("version", 0, "details", person("Secret", 1951)));
		var rows = db.sql("SELECT action, changed_fields FROM audit_log WHERE tree_id = ? AND entity_type = 'PERSON' ORDER BY id")
				.param(tree).query((row, n) -> row.getString(1) + ":" + row.getString(2)).list();
		assertThat(rows).containsExactly("CREATE:null", "UPDATE:nameEn,birth");
	}

	private Browser signedIn() throws Exception {
		Browser browser = new Browser(mvc);
		String email = UUID.randomUUID() + "@example.test";
		String password = "a long enough password";
		browser.submit("/api/auth/register", Map.of("name", "Test Person", "email", email, "password", password));
		var verified = browser.submit("/api/auth/verify-email", Map.of("email", email, "code", inbox.next(email), "password", password));
		assertThat(verified.getStatus()).isEqualTo(200);
		return browser;
	}

	private static Map<String, Object> person(String name, int born) {
		return Map.of("nameEn", name, "birth", Map.of("year", born, "precision", "YEAR"));
	}

	private long add(Map<String, Object> details, Map<String, Object> relation) throws Exception {
		return id(addRaw(details, relation, List.of()));
	}

	private MockHttpServletResponse addRaw(Map<String, Object> details, Map<String, Object> relation, List<String> accepted)
			throws Exception {
		Map<String, Object> body = new HashMap<>(Map.of("details", details, "acceptedWarnings", accepted));
		body.put("relation", relation);
		return owner.submit("/api/trees/" + tree + "/people", body);
	}

	private int linkFrom(long parent, long child) throws Exception {
		return owner.submit("/api/trees/" + tree + "/parent-links", Map.of("parentId", parent, "childId", child, "type", "ADOPTED"))
				.getStatus();
	}

	private JsonNode graph() throws Exception {
		return json(owner.visit("/api/trees/" + tree + "/graph"));
	}

	private static List<String> links(JsonNode graph) {
		return graph.get("parentLinks").valueStream().map(l -> l.get("parentId").asLong() + ">" + l.get("childId").asLong() + ":"
				+ (l.get("partnershipId").isNull() ? "null" : l.get("partnershipId").asLong())).toList();
	}

	private static long partnershipOf(JsonNode graph, long a, long b) {
		return graph.get("partnerships").valueStream()
				.filter(p -> !p.get("partner2Id").isNull())
				.filter(p -> List.of(a, b).containsAll(List.of(p.get("partner1Id").asLong(), p.get("partner2Id").asLong())))
				.findFirst().orElseThrow().get("id").asLong();
	}

	private static long id(MockHttpServletResponse response) throws Exception {
		assertThat(response.getStatus()).as(response.getContentAsString()).isEqualTo(201);
		return json(response).get("id").asLong();
	}

	private static JsonNode json(MockHttpServletResponse response) throws Exception {
		return JsonMapper.shared().readTree(response.getContentAsString(StandardCharsets.UTF_8));
	}

	private static void problem(MockHttpServletResponse response, int status, String code) throws Exception {
		assertThat(response.getStatus()).as(response.getContentAsString()).isEqualTo(status);
		assertThat(json(response).get("code").asString()).isEqualTo(code);
	}
}
