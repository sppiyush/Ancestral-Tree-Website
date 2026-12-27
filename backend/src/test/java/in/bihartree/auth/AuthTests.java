package in.bihartree.auth;

import static org.assertj.core.api.Assertions.assertThat;

import in.bihartree.Browser;
import in.bihartree.Inbox;
import in.bihartree.IntegrationTest;
import jakarta.servlet.http.Cookie;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

@IntegrationTest
class AuthTests {

	static final String PASSWORD = "a long enough password";

	@Autowired
	MockMvc mvc;
	@Autowired
	Inbox inbox;
	@Autowired
	JdbcClient db;

	Browser browser;
	String email;

	@BeforeEach
	void newVisitor() throws Exception {
		browser = new Browser(mvc);
		email = UUID.randomUUID() + "@example.test";
	}

	@Test
	void registerVerifyLogOutAndLogIn() throws Exception {
		assertThat(register(browser, PASSWORD).getStatus()).isEqualTo(202);
		assertThat(me(browser)).contains("\"user\":null");

		assertThat(verify(browser, inbox.next(email), PASSWORD).getStatus()).isEqualTo(200);
		assertThat(me(browser)).contains(email);

		assertThat(browser.submit("/api/auth/logout", Map.of()).getStatus()).isEqualTo(204);
		assertThat(me(browser)).contains("\"user\":null");

		browser.visit("/api/auth/csrf");
		assertThat(login(browser, PASSWORD).getStatus()).isEqualTo(200);
		assertThat(me(browser)).contains(email).doesNotContain("password");
	}

	@Test
	void emailIsMatchedWhateverItsCapitalLetters() throws Exception {
		registerAndVerify();
		email = email.toUpperCase();
		assertThat(login(new Browser(mvc), PASSWORD).getStatus()).isEqualTo(200);
	}

	@Test
	void passwordsAndCodesAreNotStoredReadably() throws Exception {
		register(browser, PASSWORD);
		String code = inbox.next(email);
		assertThat(db.sql("SELECT password_hash FROM app_user WHERE email = ?").param(email).query(String.class).single())
				.startsWith("$argon2id$");
		assertThat(db.sql("SELECT code_hash FROM verification_code c JOIN app_user u ON u.id = c.user_id WHERE email = ?")
				.param(email).query(String.class).single()).hasSize(64).isNotEqualTo(code);
	}

	@Test
	void loginNeedsAVerifiedEmail() throws Exception {
		register(browser, PASSWORD);
		assertProblem(login(browser, PASSWORD), 403, "EMAIL_NOT_VERIFIED");
		assertProblem(login(browser, "the wrong password"), 401, "WRONG_LOGIN");
	}

	@Test
	void wrongPasswordAndUnknownEmailLookTheSame() throws Exception {
		registerAndVerify();
		var wrongPassword = login(new Browser(mvc), "the wrong password");
		email = "nobody-" + email;
		var unknownEmail = login(new Browser(mvc), PASSWORD);
		assertProblem(wrongPassword, 401, "WRONG_LOGIN");
		assertThat(unknownEmail.getContentAsString()).isEqualTo(wrongPassword.getContentAsString());
	}

	@Test
	void registeringAnExistingAccountChangesNothingAndOnlyTellsItsOwner() throws Exception {
		registerAndVerify();
		Browser stranger = new Browser(mvc);
		var response = register(stranger, "a strangers password");
		assertThat(response.getStatus()).isEqualTo(202);
		assertThat(response.getContentAsString()).isEmpty();
		assertThat(inbox.next(email)).isEqualTo(Inbox.ALREADY_REGISTERED);
		assertProblem(login(stranger, "a strangers password"), 401, "WRONG_LOGIN");
	}

	@Test
	void strangerCannotShareAnAccountByRegisteringSomeoneElsesEmail() throws Exception {
		register(browser, PASSWORD);
		inbox.next(email);
		register(new Browser(mvc), "a strangers password"); // overwrites the unverified details
		String newestCode = inbox.next(email);

		assertProblem(verify(browser, newestCode, PASSWORD), 400, "BAD_CODE");
		assertProblem(login(new Browser(mvc), "a strangers password"), 403, "EMAIL_NOT_VERIFIED");
	}

	@Test
	void codeStopsWorkingAfterFiveWrongGuesses() throws Exception {
		register(browser, PASSWORD);
		String code = inbox.next(email);
		String wrong = code.equals("000000") ? "111111" : "000000";
		for (int i = 0; i < 5; i++) {
			assertProblem(verify(browser, wrong, PASSWORD), 400, "BAD_CODE");
		}
		assertProblem(verify(browser, code, PASSWORD), 400, "BAD_CODE");
	}

	@Test
	void expiredAndReplacedCodesAreRefused() throws Exception {
		register(browser, PASSWORD);
		String first = inbox.next(email);
		browser.submit("/api/auth/resend-code", Map.of("email", email));
		String second = inbox.next(email);
		if (!first.equals(second)) {
			assertProblem(verify(browser, first, PASSWORD), 400, "BAD_CODE");
		}
		db.sql("UPDATE verification_code SET expires_at = '2020-01-01' WHERE user_id = (SELECT id FROM app_user WHERE email = ?)")
				.param(email).update();
		assertProblem(verify(browser, second, PASSWORD), 400, "BAD_CODE");
	}

	@Test
	void resettingAPasswordLogsOutEveryDeviceAndTheCodeWorksOnce() throws Exception {
		registerAndVerify();
		Browser other = new Browser(mvc);
		assertThat(other.submit("/api/auth/forgot-password", Map.of("email", email)).getStatus()).isEqualTo(202);
		String code = inbox.next(email);

		assertThat(reset(other, code, "a brand new password").getStatus()).isEqualTo(204);
		assertThat(me(browser)).contains("\"user\":null");
		assertProblem(login(other, PASSWORD), 401, "WRONG_LOGIN");
		assertThat(login(other, "a brand new password").getStatus()).isEqualTo(200);
		assertProblem(reset(other, code, "yet another password"), 400, "BAD_CODE");
	}

	@Test
	void forgotPasswordDoesNotRevealUnknownEmails() throws Exception {
		assertThat(browser.submit("/api/auth/forgot-password", Map.of("email", email)).getStatus()).isEqualTo(202);
		assertThat(inbox.staysEmpty(email)).isTrue();
		assertProblem(reset(browser, "123456", PASSWORD), 400, "BAD_CODE");
	}

	@Test
	void loginReplacesTheSessionId() throws Exception {
		registerAndVerify();
		Cookie before = browser.cookie("SESSION");
		assertThat(login(browser, PASSWORD).getStatus()).isEqualTo(200);
		Cookie after = browser.cookie("SESSION");
		assertThat(after.getValue()).isNotEqualTo(before.getValue());
		// The cookie flags are checked in e2e/tests/account.spec.ts: the mock response drops them.

		Browser thief = new Browser(mvc);
		thief.setCookie(before);
		assertThat(me(thief)).contains("\"user\":null");
	}

	@Test
	void requestsWithoutACsrfTokenAreRefused() throws Exception {
		var response = mvc.perform(MockMvcRequestBuilders.post("/api/auth/login")
				.contentType(MediaType.APPLICATION_JSON).content("{}")).andReturn().getResponse();
		assertProblem(response, 403, "NOT_ALLOWED");
	}

	@Test
	void repeatedLoginsAndCodeRequestsAreLimited() throws Exception {
		for (int i = 0; i < 10; i++) {
			assertProblem(login(browser, "the wrong password"), 401, "WRONG_LOGIN");
		}
		assertProblem(login(browser, "the wrong password"), 429, "TOO_MANY_ATTEMPTS");
		for (int i = 0; i < 5; i++) {
			assertThat(browser.submit("/api/auth/forgot-password", Map.of("email", email)).getStatus()).isEqualTo(202);
		}
		assertProblem(browser.submit("/api/auth/forgot-password", Map.of("email", email)), 429, "TOO_MANY_ATTEMPTS");
	}

	@Test
	void invalidInputNamesTheFields() throws Exception {
		var response = browser.submit("/api/auth/register", Map.of("name", " ", "email", "nope", "password", "short"));
		assertProblem(response, 400, "INVALID_INPUT");
		assertThat(response.getContentAsString()).contains("\"name\"", "\"email\"", "\"password\"");
	}

	@Test
	void everythingElseNeedsALogin() throws Exception {
		assertProblem(browser.visit("/api/trees"), 401, "LOGIN_REQUIRED");
	}

	void registerAndVerify() throws Exception {
		register(browser, PASSWORD);
		assertThat(verify(browser, inbox.next(email), PASSWORD).getStatus()).isEqualTo(200);
	}

	MockHttpServletResponse register(Browser from, String password) throws Exception {
		return from.submit("/api/auth/register", Map.of("name", "Test Person", "email", email, "password", password));
	}

	MockHttpServletResponse verify(Browser from, String code, String password) throws Exception {
		return from.submit("/api/auth/verify-email", Map.of("email", email, "code", code, "password", password));
	}

	MockHttpServletResponse login(Browser from, String password) throws Exception {
		return from.submit("/api/auth/login", Map.of("email", email, "password", password));
	}

	MockHttpServletResponse reset(Browser from, String code, String password) throws Exception {
		return from.submit("/api/auth/reset-password", Map.of("email", email, "code", code, "newPassword", password));
	}

	String me(Browser from) throws Exception {
		return from.visit("/api/auth/me").getContentAsString();
	}

	static void assertProblem(MockHttpServletResponse response, int status, String code) throws Exception {
		assertThat(response.getStatus()).isEqualTo(status);
		assertThat(response.getContentAsString()).contains("\"code\":\"" + code + "\"", "\"detail\"");
	}
}
