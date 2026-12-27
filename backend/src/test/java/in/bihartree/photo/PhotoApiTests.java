package in.bihartree.photo;

import static org.assertj.core.api.Assertions.assertThat;

import in.bihartree.Browser;
import in.bihartree.Inbox;
import in.bihartree.IntegrationTest;
import in.bihartree.common.AppProperties;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Stream;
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
class PhotoApiTests {

	private static final byte[] PICTURE = Pictures.redAndBlue(600, 400, "jpeg");

	@Autowired
	MockMvc mvc;
	@Autowired
	Inbox inbox;
	@Autowired
	JdbcClient db;
	@Autowired
	AppProperties properties;
	@Autowired
	PhotoCleanup cleanup;
	@Autowired
	PhotoStorage storage;

	Browser owner;
	long tree;
	long ram;

	@BeforeEach
	void ownerWithOnePerson() throws Exception {
		owner = signedIn();
		tree = id(owner.submit("/api/trees", Map.of("districtId", 1, "familyName", "Verma")));
		ram = addPerson("Ram");
	}

	@Test
	void aPhotoCanBeAddedSeenChangedAndDeleted() throws Exception {
		long photo = id(owner.upload(photosOf(ram), PICTURE, Map.of("caption", " At the station ", "taken", year(1950),
				"lifeStage", "YOUTH", "profile", true)));
		JsonNode seen = json(owner.visit(photosOf(ram))).get(0);
		assertThat(seen.get("caption").asString()).isEqualTo("At the station");
		assertThat(seen.get("taken").get("year").asInt()).isEqualTo(1950);
		assertThat(seen.get("taken").get("month").isNull()).isTrue();
		assertThat(seen.get("width").asInt()).isEqualTo(600);

		MockHttpServletResponse file = owner.visit(fileOf(photo) + "?size=thumb");
		assertThat(file.getStatus()).isEqualTo(200);
		assertThat(file.getContentType()).isEqualTo("image/jpeg");
		assertThat(file.getHeader("Cache-Control")).contains("no-cache", "private");
		assertThat(file.getHeader("X-Content-Type-Options")).isEqualTo("nosniff");
		assertThat(Pictures.open(file.getContentAsByteArray()).getWidth()).isEqualTo(480);

		var change = Map.of("version", 0, "details", Map.of("caption", "At home"));
		assertThat(json(owner.submit(HttpMethod.PUT, "/api/photos/" + photo, change)).get("caption").asString()).isEqualTo("At home");
		problem(owner.submit(HttpMethod.PUT, "/api/photos/" + photo, change), 409, "CHANGED_ELSEWHERE");

		List<Path> files = filesOf(photo);
		assertThat(files).hasSize(2).allMatch(Files::exists);
		assertThat(owner.submit(HttpMethod.DELETE, "/api/photos/" + photo, Map.of()).getStatus()).isEqualTo(204);
		assertThat(files).noneMatch(Files::exists);
		problem(owner.visit(fileOf(photo)), 404, "NOT_FOUND");
		assertThat(waitingFiles()).isZero();
	}

	@Test
	void aStrangerCannotReachAnyPhoto() throws Exception {
		long photo = id(owner.upload(photosOf(ram), PICTURE, Map.of()));
		Browser stranger = signedIn();
		for (String path : List.of(photosOf(ram), fileOf(photo), fileOf(photo) + "?size=thumb")) {
			problem(stranger.visit(path), 404, "NOT_FOUND");
			problem(new Browser(mvc).visit(path), 401, "LOGIN_REQUIRED");
		}
		problem(stranger.upload(photosOf(ram), PICTURE, Map.of()), 404, "NOT_FOUND");
		problem(new Browser(mvc).upload(photosOf(ram), PICTURE, Map.of()), 401, "LOGIN_REQUIRED");
		problem(stranger.submit(HttpMethod.PUT, "/api/photos/" + photo, Map.of("version", 0, "details", Map.of())), 404, "NOT_FOUND");
		problem(stranger.submit(HttpMethod.DELETE, "/api/photos/" + photo, Map.of()), 404, "NOT_FOUND");
		assertThat(json(owner.visit(photosOf(ram))).size()).isEqualTo(1);
	}

	@Test
	void eachPersonHasAtMostOneProfilePhotoWhichTheTreeShows() throws Exception {
		assertThat(photoInTree(ram).isNull()).isTrue();
		long first = id(owner.upload(photosOf(ram), PICTURE, Map.of("profile", true)));
		assertThat(photoInTree(ram).asLong()).isEqualTo(first);
		long second = id(owner.upload(photosOf(ram), PICTURE, Map.of("profile", true)));
		assertThat(photoInTree(ram).asLong()).isEqualTo(second);
		var profile = Map.of("version", 0, "details", Map.of("profile", true));
		assertThat(owner.submit(HttpMethod.PUT, "/api/photos/" + first, profile).getStatus()).isEqualTo(200);
		assertThat(photoInTree(ram).asLong()).isEqualTo(first);
		assertThat(json(owner.visit(photosOf(ram))).valueStream().filter(p -> p.get("profile").asBoolean()).count()).isEqualTo(1);
	}

	@Test
	void impossibleDatesAreRefused() throws Exception {
		problem(owner.upload(photosOf(ram), PICTURE, Map.of("taken", year(1920))), 422, "PHOTO_BEFORE_BIRTH");
		problem(owner.upload(photosOf(ram), PICTURE, Map.of("taken", year(2190))), 422, "PHOTO_IN_FUTURE");
		problem(owner.upload(photosOf(ram), PICTURE,
				Map.of("taken", Map.of("year", 1950, "month", 2, "day", 30, "precision", "EXACT"))), 400, "INVALID_INPUT");
		// "About 1925" could be after a birth in 1930
		assertThat(owner.upload(photosOf(ram), PICTURE, Map.of("taken", Map.of("year", 1925, "precision", "APPROXIMATE")))
				.getStatus()).isEqualTo(201);
	}

	@Test
	void aBirthDateCannotMovePastAPhoto() throws Exception {
		id(owner.upload(photosOf(ram), PICTURE, Map.of("taken", year(1950))));
		problem(owner.submit(HttpMethod.PUT, "/api/people/" + ram,
				Map.of("version", 0, "details", Map.of("birth", year(1960)))), 422, "PHOTO_BEFORE_BIRTH");
		assertThat(json(owner.visit("/api/people/" + ram)).get("details").get("birth").get("year").asInt()).isEqualTo(1930);
	}

	@Test
	void aFileThatIsNotAPhotoIsRefused() throws Exception {
		problem(owner.upload(photosOf(ram), "<script>alert(1)</script>".getBytes(StandardCharsets.UTF_8), Map.of()),
				415, "PHOTO_WRONG_TYPE");
		problem(owner.upload(photosOf(ram), new byte[PhotoProcessor.MAX_BYTES + 1], Map.of()), 413, "PHOTO_TOO_LARGE");
		assertThat(json(owner.visit(photosOf(ram))).size()).isZero();
	}

	@Test
	void photosGoWhenAPersonIsDeletedOrCleared() throws Exception {
		long sita = addPerson("Sita");
		List<Path> rams = filesOf(id(owner.upload(photosOf(ram), PICTURE, Map.of("profile", true))));
		List<Path> sitas = filesOf(id(owner.upload(photosOf(sita), PICTURE, Map.of())));
		assertThat(json(owner.visit("/api/people/" + ram + "/deletion-impact")).get("photos").asInt()).isEqualTo(1);

		// An impossible edit is undone, and must not lose the photos either
		var impossible = Map.of("version", 0, "removePhotos", true, "details", Map.of("birth", year(2190)));
		problem(owner.submit(HttpMethod.PUT, "/api/people/" + ram, impossible), 422, "IMPOSSIBLE");
		assertThat(rams).allMatch(Files::exists);

		assertThat(owner.submit(HttpMethod.PUT, "/api/people/" + ram, Map.of("version", 0, "removePhotos", true, "details", Map.of()))
				.getStatus()).isEqualTo(200);
		assertThat(rams).noneMatch(Files::exists);
		assertThat(sitas).allMatch(Files::exists);
		assertThat(owner.submit(HttpMethod.DELETE, "/api/people/" + sita + "?version=0", Map.of()).getStatus()).isEqualTo(204);
		assertThat(sitas).noneMatch(Files::exists);
	}

	@Test
	void photosGoWhenATreeIsDeleted() throws Exception {
		List<Path> files = filesOf(id(owner.upload(photosOf(ram), PICTURE, Map.of())));
		assertThat(owner.submit(HttpMethod.DELETE, "/api/trees/" + tree, Map.of()).getStatus()).isEqualTo(204);
		assertThat(files).noneMatch(Files::exists);
	}

	@Test
	void filesLeftByACrashAreDeletedLaterButUploadsInProgressAreNot() throws Exception {
		String abandoned = UUID.randomUUID().toString().replace("-", "");
		String uploading = UUID.randomUUID().toString().replace("-", "");
		for (String key : List.of(abandoned, uploading)) {
			cleanup.expect(key);
			storage.save(key, PhotoStorage.Size.FULL, PICTURE);
		}
		db.sql("UPDATE photo_file_cleanup SET delete_after = '2020-01-01' WHERE storage_key = ?").param(abandoned).update();
		cleanup.deleteWaiting();
		assertThat(storage.open(abandoned, PhotoStorage.Size.FULL).exists()).isFalse();
		assertThat(storage.open(uploading, PhotoStorage.Size.FULL).exists()).isTrue();
		cleanup.keep(uploading);
		storage.delete(uploading);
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

	private long addPerson(String name) throws Exception {
		return id(owner.submit("/api/trees/" + tree + "/people",
				Map.of("details", Map.of("nameEn", name, "birth", year(1930)))));
	}

	private JsonNode photoInTree(long person) throws Exception {
		return json(owner.visit("/api/trees/" + tree + "/graph")).get("people").valueStream()
				.filter(p -> p.get("id").asLong() == person).findFirst().orElseThrow().get("photoId");
	}

	private List<Path> filesOf(long photo) throws IOException {
		String key = db.sql("SELECT storage_key FROM photo WHERE id = ?").param(photo).query(String.class).single();
		try (Stream<Path> files = Files.walk(Path.of(properties.photoDir()))) {
			return files.filter(file -> file.getFileName().toString().startsWith(key)).toList();
		}
	}

	private long waitingFiles() {
		return db.sql("SELECT COUNT(*) FROM photo_file_cleanup").query(Long.class).single();
	}

	private static String photosOf(long person) {
		return "/api/people/" + person + "/photos";
	}

	private static String fileOf(long photo) {
		return "/api/photos/" + photo + "/file";
	}

	private static Map<String, Object> year(int year) {
		return Map.of("year", year, "precision", "YEAR");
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
