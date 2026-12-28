package in.bihartree.review;

import static org.assertj.core.api.Assertions.assertThat;

import in.bihartree.Browser;
import in.bihartree.Inbox;
import in.bihartree.IntegrationTest;
import in.bihartree.common.AppProperties;
import in.bihartree.photo.Pictures;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Stream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Who can see what, who can review what, and what happens to people's data. */
@IntegrationTest
class TrustApiTests {

	private static final String PASSWORD = "a long enough password";
	private static final int DISTRICT = 7;
	private static final int OTHER_DISTRICT = 8;

	@Autowired
	MockMvc mvc;
	@Autowired
	Inbox inbox;
	@Autowired
	JdbcClient db;
	@Autowired
	AppProperties properties;

	Browser owner;
	Browser member;
	Browser moderator;
	Browser visitor;
	long tree;
	long ram;
	long living;
	long ramsPhoto;
	long livingPhoto;

	/** Ram has died. His wife is living, with secrets that must not reach anyone else. */
	@BeforeEach
	void aFamilyWithOneLivingPerson() throws Exception {
		owner = signedIn();
		member = signedIn();
		moderator = moderatorOf(DISTRICT);
		visitor = new Browser(mvc);
		tree = id(owner.submit("/api/trees", Map.of("districtId", DISTRICT, "familyName", "Verma",
				"ownerRelationship", "SECRET-relationship")));
		ram = add(Map.of("nameEn", "Ram", "birth", year(1920), "death", year(1990), "gotra", "SECRET-gotra"), null);
		living = add(Map.of("nameEn", "SECRET-name", "nameHi", "SECRET-hindi", "gender", "FEMALE", "birth", year(1947),
				"birthPlace", "SECRET-place", "lifeStatus", "LIVING", "occupation", "SECRET-work", "biography", "SECRET-story",
				"gotra", "SECRET-gotra"),
				Map.of("kind", "PARTNER", "toPersonId", ram, "partnership", Map.of("start", year(1967), "endReason", "DIVORCE")));
		add(Map.of("nameEn", "SECRET-child", "birth", year(1971)),
				Map.of("kind", "CHILD", "toPersonId", ram, "otherPersonId", living, "parentType", "ADOPTED"));
		byte[] picture = Pictures.redAndBlue(60, 40, "jpeg");
		ramsPhoto = id(owner.upload("/api/people/" + ram + "/photos", picture, Map.of("profile", true)));
		livingPhoto = id(owner.upload("/api/people/" + living + "/photos", picture,
				Map.of("profile", true, "caption", "SECRET-caption")));
	}

	// ---- Who can open a tree

	@Test
	void aPrivateTreeIsOnlyForItsOwnerUntilItIsSubmitted() throws Exception {
		for (String path : pages()) {
			assertThat(owner.visit(path).getStatus()).as(path).isEqualTo(200);
			problem(member.visit(path), 404, "NOT_FOUND");
			problem(moderator.visit(path), 404, "NOT_FOUND");
			problem(visitor.visit(path), 401, "LOGIN_REQUIRED");
		}
		ok(submitTree());
		for (String path : pages()) {
			assertThat(moderator.visit(path).getStatus()).as(path).isEqualTo(200);
			problem(moderatorOf(OTHER_DISTRICT).visit(path), 404, "NOT_FOUND");
			problem(member.visit(path), 404, "NOT_FOUND");
		}
	}

	@Test
	void aSignedOutVisitorCannotTellAPrivateTreeFromAMissingOne() throws Exception {
		for (String[] pair : new String[][] {{"/api/trees/" + tree, "/api/trees/999999"},
				{"/api/people/" + ram, "/api/people/999999"}, {"/api/people/" + ram + "/photos", "/api/people/999999/photos"},
				{"/api/photos/" + ramsPhoto + "/file", "/api/photos/999999/file"}}) {
			assertThat(visitor.visit(pair[0]).getContentAsString()).isEqualTo(visitor.visit(pair[1]).getContentAsString());
			assertThat(member.visit(pair[0]).getContentAsString()).isEqualTo(member.visit(pair[1]).getContentAsString());
		}
	}

	@Test
	void onlyTreesOpenToEveryoneCanBeFoundByPlace() throws Exception {
		String village = "Village " + UUID.randomUUID();
		String search = "/api/shared-trees?districtId=" + DISTRICT + "&village=" + village;
		db.sql("UPDATE family_tree SET block = 'Benipatti', village = ? WHERE id = ?").params(village, tree).update();
		notFoundBy(search, village);
		ok(submitTree());
		notFoundBy(search, village);
		ok(share("MEMBERS"));
		notFoundBy(search, village);
		ok(verifyTree());
		notFoundBy(search, village); // reviewed, but its owner only shares it by link
		ok(share("PUBLIC"));

		for (Browser viewer : List.of(visitor, member)) {
			MockHttpServletResponse response = viewer.visit(search);
			JsonNode found = json(response);
			assertThat(found.get("total").asInt()).isEqualTo(1);
			assertThat(found.get("trees").get(0).get("id").asLong()).isEqualTo(tree);
			assertThat(found.get("trees").get(0).get("people").asInt()).isEqualTo(3);
			assertThat(response.getContentAsString(StandardCharsets.UTF_8)).doesNotContain("SECRET", "example.test");
		}
		// Capital letters do not matter, a different block or district does
		String place = "&village=" + village.toUpperCase();
		assertThat(json(visitor.visit("/api/shared-trees?districtId=" + DISTRICT + "&block=BENIPATTI" + place)).get("total").asInt()).isEqualTo(1);
		assertThat(json(visitor.visit("/api/shared-trees?districtId=" + DISTRICT + "&block=Rahika" + place)).get("total").asInt()).isZero();
		assertThat(json(visitor.visit("/api/shared-trees?districtId=" + OTHER_DISTRICT + place)).get("total").asInt()).isZero();

		// Changing the place needs a new review, so the tree leaves the list until then
		int version = json(owner.visit("/api/trees/" + tree)).get("version").asInt();
		ok(owner.submit(HttpMethod.PUT, "/api/trees/" + tree, Map.of("districtId", DISTRICT, "familyName", "Varma", "village", village,
				"version", version)));
		notFoundBy(search, village);
	}

	/** Neither in the results nor as a choice in the filters. */
	private void notFoundBy(String search, String village) throws Exception {
		MockHttpServletResponse response = visitor.visit(search);
		assertThat(response.getStatus()).isEqualTo(200);
		assertThat(json(response).get("total").asInt()).isZero();
		assertThat(response.getContentAsString(StandardCharsets.UTF_8)).doesNotContain(village);
	}

	@Test
	void livingPeopleAreOnlyLivingToEveryoneElse() throws Exception {
		makePublic();
		for (Browser viewer : List.of(member, visitor)) {
			StringBuilder everything = new StringBuilder();
			for (String path : List.of("/api/trees/" + tree, "/api/trees/" + tree + "/graph", "/api/people/" + ram,
					"/api/people/" + living, "/api/people/" + ram + "/photos")) {
				MockHttpServletResponse response = viewer.visit(path);
				assertThat(response.getStatus()).as(path).isEqualTo(200);
				everything.append(response.getContentAsString(StandardCharsets.UTF_8));
			}
			assertThat(everything).contains("Ram", "1920").doesNotContain("SECRET", "1947", "1967", "1971", "DIVORCE",
					"ADOPTED", "FEMALE");
			JsonNode person = json(viewer.visit("/api/people/" + living));
			assertThat(person.get("hidden").asBoolean()).isTrue();
			assertThat(person.get("photoId").isNull()).isTrue();
			assertThat(viewer.visit("/api/photos/" + ramsPhoto + "/file").getStatus()).isEqualTo(200);
			assertThat(viewer.visit("/api/photos/" + livingPhoto + "/file").getStatus()).isIn(401, 404);
			assertThat(viewer.visit("/api/people/" + living + "/photos").getStatus()).isIn(401, 404);
		}
		// Their place in the family stays
		JsonNode graph = json(visitor.visit("/api/trees/" + tree + "/graph"));
		assertThat(graph.get("people").size()).isEqualTo(3);
		assertThat(graph.get("parentLinks").size()).isEqualTo(2);
		assertThat(moderator.visit("/api/people/" + living).getContentAsString()).contains("SECRET-name");
	}

	@Test
	void someoneOfUnknownStatusIsHiddenUnlessBornTooLongAgo() throws Exception {
		long old = add(Map.of("nameEn", "Old", "birth", year(1880)), null);
		long undated = add(Map.of("nameEn", "Undated"), null);
		ok(share("MEMBERS"));
		assertThat(json(member.visit("/api/people/" + old)).get("hidden").asBoolean()).isFalse();
		assertThat(json(member.visit("/api/people/" + undated)).get("hidden").asBoolean()).isTrue();
	}

	@Test
	void sharingWithMembersStaysReadOnlyAndCanBeUndone() throws Exception {
		ok(share("MEMBERS"));
		assertThat(json(member.visit("/api/trees/" + tree)).get("viewer").asString()).isEqualTo("MEMBER");
		problem(visitor.visit("/api/trees/" + tree), 401, "LOGIN_REQUIRED");
		for (MockHttpServletResponse attempt : changesBy(member)) {
			assertThat(attempt.getStatus()).as(attempt.getContentAsString()).isEqualTo(404);
		}
		ok(share("PRIVATE"));
		problem(member.visit("/api/trees/" + tree), 404, "NOT_FOUND");
	}

	@Test
	void onlyAReviewedTreeCanBePublic() throws Exception {
		problem(share("PUBLIC"), 409, "NOT_REVIEWED_YET");
		makePublic();
		assertThat(visitor.visit("/api/trees/" + tree).getStatus()).isEqualTo(200);
		ok(moderator.submit(review("/request-changes"), Map.of("revision", revision(), "reason", "Please check Ram")));
		problem(visitor.visit("/api/trees/" + tree), 401, "LOGIN_REQUIRED");
	}

	// ---- Review

	@Test
	void aTreeIsSubmittedSentBackAndThenVerified() throws Exception {
		problem(owner.submit("/api/trees/" + tree + "/submit", Map.of("declaration", false)), 400, "INVALID_INPUT");
		problem(owner.submit("/api/trees/" + tree + "/submit", Map.of()), 400, "INVALID_INPUT");
		ok(submitTree());
		problem(submitTree(), 409, "CHANGED_ELSEWHERE");
		assertThat(queued()).isTrue();
		assertThat(json(moderator.visit(review(""))).get("submitter").get("email").asString()).contains("@example.test");

		problem(moderator.submit(review("/request-changes"), Map.of("revision", revision(), "reason", " ")), 400, "INVALID_INPUT");
		ok(moderator.submit(review("/request-changes"), Map.of("revision", revision(), "reason", "Which Ram is this?")));
		assertThat(queued()).isFalse();
		assertThat(owner.visit("/api/trees/" + tree + "/review-events").getContentAsString()).contains("Which Ram is this?");
		ok(submitTree());
		ok(verifyTree());
		JsonNode verified = json(owner.visit("/api/trees/" + tree));
		assertThat(verified.get("status").asString()).isEqualTo("VERIFIED");
		assertThat(verified.get("verifiedAt").isNull()).isFalse();
		assertThat(queued()).isFalse();
	}

	@Test
	void aModeratorCannotApproveChangesTheyHaveNotSeen() throws Exception {
		ok(submitTree());
		int seen = revision();
		add(Map.of("nameEn", "Added later"), null);
		problem(moderator.submit(review("/verify"), Map.of("revision", seen)), 409, "CHANGED_ELSEWHERE");
		ok(verifyTree());
	}

	@Test
	void changingAKeyFactSendsOnlyThatPersonBackForReview() throws Exception {
		ok(submitTree());
		ok(verifyTree());
		edit(ram, Map.of("nameEn", "Ram", "birth", year(1920), "death", year(1990), "occupation", "Farmer"));
		assertThat(waiting()).isZero();
		edit(ram, Map.of("nameEn", "Ram", "birth", year(1921), "death", year(1990)));
		assertThat(waiting()).isEqualTo(1);
		assertThat(json(owner.visit("/api/trees/" + tree)).get("status").asString()).isEqualTo("VERIFIED");
		assertThat(queued()).isTrue();
		JsonNode change = json(moderator.visit(review(""))).get("waiting").get(0);
		assertThat(change.get("personId").asLong()).isEqualTo(ram);
		assertThat(change.get("before").get("birth").get("year").asInt()).isEqualTo(1920);

		edit(ram, Map.of("nameEn", "Ram", "birth", year(1920), "death", year(1990))); // put back
		assertThat(waiting()).isZero();
		add(Map.of("nameEn", "Father", "birth", year(1890)), Map.of("kind", "PARENT", "toPersonId", ram));
		assertThat(waiting()).as("the new father, and Ram, whose parents changed").isEqualTo(2);
		problem(moderatorOf(OTHER_DISTRICT).submit(review("/people/" + ram + "/verify"), Map.of("revision", 0)), 404, "NOT_FOUND");
		ok(moderator.submit(review("/people/" + ram + "/verify"), Map.of("revision", revision())));
		assertThat(waiting()).isEqualTo(1);
	}

	@Test
	void aDifferentFamilyNameNeedsANewReview() throws Exception {
		makePublic();
		JsonNode before = json(owner.visit("/api/trees/" + tree));
		assertThat(owner.submit(HttpMethod.PUT, "/api/trees/" + tree, Map.of("districtId", DISTRICT, "familyName", "Sharma",
				"version", before.get("version").asInt())).getStatus()).isEqualTo(200);
		assertThat(json(owner.visit("/api/trees/" + tree)).get("status").asString()).isEqualTo("SUBMITTED");
		problem(visitor.visit("/api/trees/" + tree), 401, "LOGIN_REQUIRED");
	}

	@Test
	void removingSomeonesDetailsAlsoRemovesTheReviewedCopy() throws Exception {
		ok(submitTree());
		ok(verifyTree());
		int version = json(owner.visit("/api/people/" + living)).get("version").asInt();
		assertThat(owner.submit(HttpMethod.PUT, "/api/people/" + living, Map.of("version", version, "removePhotos", true,
				"details", Map.of())).getStatus()).isEqualTo(200);
		assertThat(db.sql("SELECT COUNT(*) FROM person WHERE id = ? AND verified_facts IS NOT NULL").param(living)
				.query(Long.class).single()).isZero();
	}

	@Test
	void nobodyElseCanReview() throws Exception {
		ok(submitTree());
		for (Browser other : List.of(owner, member, moderatorOf(OTHER_DISTRICT), admin())) {
			problem(other.submit(review("/verify"), Map.of("revision", revision())), 404, "NOT_FOUND");
			problem(other.submit(review("/request-changes"), Map.of("revision", revision(), "reason", "No")), 404, "NOT_FOUND");
			problem(other.visit(review("")), 404, "NOT_FOUND");
		}
		problem(member.visit("/api/moderation/queue"), 403, "NOT_ALLOWED");
		problem(visitor.visit("/api/moderation/queue"), 401, "LOGIN_REQUIRED");
		problem(member.visit("/api/trees/" + tree + "/review-events"), 404, "NOT_FOUND");
		for (MockHttpServletResponse attempt : changesBy(moderator)) {
			assertThat(attempt.getStatus()).as("moderators cannot edit").isEqualTo(404);
		}
	}

	@Test
	void aModeratorCannotReviewTheirOwnTree() throws Exception {
		long own = id(moderator.submit("/api/trees", Map.of("districtId", DISTRICT, "familyName", "Mine")));
		id(moderator.submit("/api/trees/" + own + "/people", Map.of("details", Map.of("nameEn", "Me"))));
		ok(moderator.submit("/api/trees/" + own + "/submit", Map.of("declaration", true)));
		problem(moderator.submit("/api/moderation/trees/" + own + "/verify", Map.of("revision", 1)), 404, "NOT_FOUND");
		assertThat(json(moderator.visit("/api/moderation/queue")).valueStream().map(t -> t.get("id").asLong())).doesNotContain(own);
	}

	// ---- Admin

	@Test
	void anAdminAppointsAModeratorWhoLosesAccessWhenRemoved() throws Exception {
		Browser admin = admin();
		String email = UUID.randomUUID() + "@example.test";
		Browser helper = signedIn(email);
		long id = json(admin.visit("/api/admin/users?query=" + email)).get("users").get(0).get("id").asLong();
		problem(admin.submit(HttpMethod.PUT, "/api/admin/users/" + id, Map.of("role", "MODERATOR")), 400, "INVALID_INPUT");
		assertThat(admin.submit(HttpMethod.PUT, "/api/admin/users/" + id,
				Map.of("role", "MODERATOR", "districtIds", List.of(DISTRICT))).getStatus()).isEqualTo(200);
		ok(submitTree());
		assertThat(helper.visit("/api/trees/" + tree).getStatus()).isEqualTo(200);
		assertThat(admin.submit(HttpMethod.PUT, "/api/admin/users/" + id, Map.of("role", "USER")).getStatus()).isEqualTo(200);
		problem(helper.visit("/api/trees/" + tree), 404, "NOT_FOUND");
		problem(admin.visit("/api/trees/" + tree), 404, "NOT_FOUND");
	}

	@Test
	void onlyAdminsReachAdminPagesAndNobodyChangesTheirOwnRole() throws Exception {
		long self = userId(moderator);
		for (Browser other : List.of(member, moderator)) {
			problem(other.visit("/api/admin/users"), 403, "NOT_ALLOWED");
			problem(other.visit("/api/admin/removal-requests"), 403, "NOT_ALLOWED");
			problem(other.submit(HttpMethod.PUT, "/api/admin/users/" + self, Map.of("role", "ADMIN")), 403, "NOT_ALLOWED");
			problem(other.submit(HttpMethod.PUT, "/api/admin/removal-requests/1", Map.of("status", "DONE")), 403, "NOT_ALLOWED");
		}
		problem(visitor.visit("/api/admin/users"), 401, "LOGIN_REQUIRED");
		Browser admin = admin();
		problem(admin.submit(HttpMethod.PUT, "/api/admin/users/" + userId(admin), Map.of("role", "USER")), 422, "OWN_ACCOUNT");
	}

	@Test
	void theConfiguredAddressBecomesAdminOnlyOnceConfirmed() throws Exception {
		String email = properties.adminEmail();
		Browser first = new Browser(mvc);
		first.submit("/api/auth/register", Map.of("name", "First", "email", email, "password", PASSWORD));
		assertThat(db.sql("SELECT role FROM app_user WHERE email = ?").param(email).query(String.class).single()).isEqualTo("USER");
		JsonNode user = json(first.submit("/api/auth/verify-email", Map.of("email", email, "code", inbox.next(email), "password", PASSWORD)));
		assertThat(user.get("role").asString()).isEqualTo("ADMIN");
	}

	@Test
	void anyoneCanAskForRemovalAndClosingErasesTheirMessage() throws Exception {
		String contact = UUID.randomUUID() + "@example.test";
		assertThat(visitor.submit("/api/removal-requests", Map.of("contactEmail", contact, "details", "Please remove my mother",
				"treeId", tree)).getStatus()).isEqualTo(202);
		assertThat(visitor.submit("/api/removal-requests", Map.of("contactEmail", contact, "details", "No such tree",
				"treeId", 999999)).getStatus()).isEqualTo(202);
		problem(visitor.submit("/api/removal-requests", Map.of("contactEmail", "x", "details", "")), 400, "INVALID_INPUT");
		Browser admin = admin();
		JsonNode request = json(admin.visit("/api/admin/removal-requests")).valueStream()
				.filter(r -> r.get("contactEmail").asString().equals(contact)).findFirst().orElseThrow();
		assertThat(request.get("familyName").asString()).isEqualTo("Verma");
		ok(admin.submit(HttpMethod.PUT, "/api/admin/removal-requests/" + request.get("id").asLong(), Map.of("status", "DONE")));
		assertThat(db.sql("SELECT COUNT(*) FROM removal_request WHERE id = ? AND contact_email IS NULL AND details IS NULL")
				.param(request.get("id").asLong()).query(Long.class).single()).isEqualTo(1);
	}

	// ---- Export and deletion

	@Test
	void anExportHoldsTheOwnersDataAndNobodyElses() throws Exception {
		id(member.submit("/api/trees", Map.of("districtId", 1, "familyName", "Someone else")));
		MockHttpServletResponse response = owner.visit("/api/account/export");
		assertThat(response.getContentType()).isEqualTo("application/zip");
		Map<String, byte[]> files = new HashMap<>();
		try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(response.getContentAsByteArray()))) {
			for (ZipEntry entry = zip.getNextEntry(); entry != null; entry = zip.getNextEntry()) {
				files.put(entry.getName(), zip.readAllBytes());
			}
		}
		assertThat(files).containsOnlyKeys("family.json", "photos/" + ramsPhoto + ".jpg", "photos/" + livingPhoto + ".jpg");
		assertThat(new String(files.get("family.json"), StandardCharsets.UTF_8))
				.contains("Ram", "SECRET-name", "SECRET-gotra", "SECRET-caption").doesNotContain("Someone else", "argon2");
		problem(visitor.visit("/api/account/export"), 401, "LOGIN_REQUIRED");
	}

	@Test
	void deletingAnAccountRemovesEverythingInIt() throws Exception {
		ok(submitTree());
		long user = userId(owner);
		String key = db.sql("SELECT storage_key FROM photo WHERE id = ?").param(ramsPhoto).query(String.class).single();
		problem(owner.submit("/api/account/delete", Map.of("password", "not my password")), 422, "WRONG_PASSWORD");
		assertThat(owner.visit("/api/trees/" + tree).getStatus()).isEqualTo(200);
		ok(owner.submit("/api/account/delete", Map.of("password", PASSWORD)));
		problem(owner.visit("/api/trees"), 401, "LOGIN_REQUIRED");
		for (String check : List.of("app_user WHERE id = " + user, "family_tree WHERE id = " + tree, "person WHERE tree_id = " + tree,
				"photo WHERE tree_id = " + tree, "audit_log WHERE tree_id = " + tree, "review_event WHERE tree_id = " + tree)) {
			assertThat(db.sql("SELECT COUNT(*) FROM " + check).query(Long.class).single()).as(check).isZero();
		}
		try (Stream<Path> files = Files.walk(Path.of(properties.photoDir()))) {
			assertThat(files.filter(file -> file.getFileName().toString().startsWith(key))).isEmpty();
		}
	}

	// ---- Helpers

	private List<String> pages() {
		return List.of("/api/trees/" + tree, "/api/trees/" + tree + "/graph", "/api/people/" + ram,
				"/api/people/" + ram + "/photos", "/api/photos/" + ramsPhoto + "/file");
	}

	private List<MockHttpServletResponse> changesBy(Browser other) throws Exception {
		var details = Map.of("version", 0, "details", Map.of());
		return List.of(
				other.submit(HttpMethod.PUT, "/api/trees/" + tree, Map.of("districtId", 1, "familyName", "X", "version", 0)),
				other.submit(HttpMethod.PUT, "/api/trees/" + tree + "/visibility", Map.of("visibility", "MEMBERS")),
				other.submit(HttpMethod.DELETE, "/api/trees/" + tree, Map.of()),
				other.submit("/api/trees/" + tree + "/submit", Map.of("declaration", true)),
				other.submit("/api/trees/" + tree + "/people", Map.of("details", Map.of("nameEn", "X"))),
				other.submit(HttpMethod.PUT, "/api/people/" + ram, details),
				other.submit(HttpMethod.DELETE, "/api/people/" + ram + "?version=0", Map.of()),
				other.visit("/api/people/" + ram + "/deletion-impact"),
				other.upload("/api/people/" + ram + "/photos", Pictures.redAndBlue(20, 20, "png"), Map.of()),
				other.submit(HttpMethod.PUT, "/api/photos/" + ramsPhoto, details),
				other.submit(HttpMethod.DELETE, "/api/photos/" + ramsPhoto, Map.of()));
	}

	private void makePublic() throws Exception {
		ok(submitTree());
		ok(verifyTree());
		ok(share("PUBLIC"));
	}

	private MockHttpServletResponse submitTree() throws Exception {
		return owner.submit("/api/trees/" + tree + "/submit", Map.of("declaration", true));
	}

	private MockHttpServletResponse verifyTree() throws Exception {
		return moderator.submit(review("/verify"), Map.of("revision", revision()));
	}

	private MockHttpServletResponse share(String visibility) throws Exception {
		return owner.submit(HttpMethod.PUT, "/api/trees/" + tree + "/visibility", Map.of("visibility", visibility));
	}

	private String review(String action) {
		return "/api/moderation/trees/" + tree + action;
	}

	private int revision() {
		return db.sql("SELECT revision FROM family_tree WHERE id = ?").param(tree).query(Integer.class).single();
	}

	private long waiting() throws Exception {
		return json(owner.visit("/api/trees/" + tree)).get("waiting").asLong();
	}

	private boolean queued() throws Exception {
		return json(moderator.visit("/api/moderation/queue")).valueStream().anyMatch(t -> t.get("id").asLong() == tree);
	}

	private void edit(long person, Map<String, Object> details) throws Exception {
		int version = json(owner.visit("/api/people/" + person)).get("version").asInt();
		MockHttpServletResponse response = owner.submit(HttpMethod.PUT, "/api/people/" + person,
				Map.of("version", version, "details", details, "acceptedWarnings", List.of("POSSIBLE_DUPLICATE")));
		assertThat(response.getStatus()).as(response.getContentAsString()).isEqualTo(200);
	}

	private long add(Map<String, Object> details, Map<String, Object> relation) throws Exception {
		Map<String, Object> body = new HashMap<>(Map.of("details", details));
		body.put("relation", relation);
		return id(owner.submit("/api/trees/" + tree + "/people", body));
	}

	private Browser moderatorOf(int district) throws Exception {
		Browser browser = signedIn();
		long id = userId(browser);
		db.sql("UPDATE app_user SET role = 'MODERATOR' WHERE id = ?").param(id).update();
		db.sql("INSERT INTO moderator_district VALUES (?, ?)").params(id, district).update();
		return browser;
	}

	private Browser admin() throws Exception {
		Browser browser = signedIn();
		db.sql("UPDATE app_user SET role = 'ADMIN' WHERE id = ?").param(userId(browser)).update();
		return browser;
	}

	private long userId(Browser browser) throws Exception {
		return json(browser.visit("/api/auth/me")).get("user").get("id").asLong();
	}

	private Browser signedIn() throws Exception {
		return signedIn(UUID.randomUUID() + "@example.test");
	}

	private Browser signedIn(String email) throws Exception {
		Browser browser = new Browser(mvc);
		browser.submit("/api/auth/register", Map.of("name", "Test Person", "email", email, "password", PASSWORD));
		ok(browser.submit("/api/auth/verify-email", Map.of("email", email, "code", inbox.next(email), "password", PASSWORD)));
		return browser;
	}

	private static Map<String, Object> year(int year) {
		return Map.of("year", year, "precision", "YEAR");
	}

	private static void ok(MockHttpServletResponse response) throws Exception {
		assertThat(response.getStatus()).as(response.getContentAsString()).isIn(200, 204);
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
