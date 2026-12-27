package in.bihartree.auth;

import in.bihartree.common.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.session.Session;
import org.springframework.stereotype.Component;

/** What other features may do with an account. */
@Component
public class Accounts {

	private final AppUserRepository users;
	private final PasswordEncoder passwords;
	private final FindByIndexNameSessionRepository<? extends Session> sessions;

	Accounts(AppUserRepository users, PasswordEncoder passwords, FindByIndexNameSessionRepository<? extends Session> sessions) {
		this.users = users;
		this.passwords = passwords;
		this.sessions = sessions;
	}

	public AppUser get(long userId) {
		return users.findById(userId).orElseThrow(ApiException::loginRequired);
	}

	public void requirePassword(long userId, String password) {
		if (!passwords.matches(password, get(userId).getPasswordHash())) {
			throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "WRONG_PASSWORD", "That password is not right.");
		}
	}

	public void delete(long userId) {
		users.deleteById(userId);
		users.flush();
	}

	/** Logs the account out on every device. */
	public void endSessions(long userId) {
		sessions.findByPrincipalName(Long.toString(userId)).keySet().forEach(sessions::deleteById);
	}
}
