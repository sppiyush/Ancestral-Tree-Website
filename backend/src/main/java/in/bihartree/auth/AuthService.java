package in.bihartree.auth;

import in.bihartree.auth.AccountMessages.AlreadyRegistered;
import in.bihartree.auth.AccountMessages.CodeIssued;
import in.bihartree.common.ApiException;
import in.bihartree.common.AppProperties;
import java.time.Clock;
import java.util.Locale;
import java.util.Optional;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.session.Session;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Answers never reveal whether an email address has an account, except to someone who
 * already knows its password.
 */
@Service
class AuthService {

	private final AppUserRepository users;
	private final VerificationCodes codes;
	private final PasswordEncoder passwords;
	private final ApplicationEventPublisher events;
	private final FindByIndexNameSessionRepository<? extends Session> sessions;
	private final TransactionTemplate transaction;
	private final Clock clock;
	private final String unknownUserHash;
	private final String adminEmail;

	AuthService(AppUserRepository users, VerificationCodes codes, PasswordEncoder passwords,
			ApplicationEventPublisher events, FindByIndexNameSessionRepository<? extends Session> sessions,
			TransactionTemplate transaction, Clock clock, AppProperties properties) {
		this.users = users;
		this.codes = codes;
		this.passwords = passwords;
		this.events = events;
		this.sessions = sessions;
		this.transaction = transaction;
		this.clock = clock;
		this.adminEmail = properties.adminEmail() == null || properties.adminEmail().isBlank() ? null
				: normalise(properties.adminEmail());
		this.unknownUserHash = passwords.encode("no such user");
	}

	static String normalise(String email) {
		return email.strip().toLowerCase(Locale.ROOT);
	}

	void register(String name, String email, String password) {
		String hash = passwords.encode(password); // always, so timing is the same for known addresses
		try {
			transaction.executeWithoutResult(tx -> {
				Optional<AppUser> existing = users.findByEmail(email);
				if (existing.isPresent() && existing.get().isEmailVerified()) {
					events.publishEvent(new AlreadyRegistered(email));
					return;
				}
				AppUser user = existing.orElse(null);
				if (user == null) {
					user = users.saveAndFlush(new AppUser(name.strip(), email, hash, clock.instant()));
				} else {
					user.replaceUnverifiedDetails(name.strip(), hash);
				}
				issue(user, CodePurpose.VERIFY_EMAIL);
			});
		} catch (DataIntegrityViolationException e) {
			// The same address was registered at the same moment; that request sends the code.
		}
	}

	/**
	 * Needs the password as well as the code. Otherwise a stranger could register someone
	 * else's address, wait for them to enter the code, and share the account.
	 */
	AppUser verifyEmail(String email, String code, String password) {
		AppUser user = checkPassword(email, password).orElseThrow(AuthService::badCode);
		if (user.isEmailVerified()) {
			return withConfiguredRole(user);
		}
		return withConfiguredRole(transaction.execute(tx -> codes.redeem(user.getId(), CodePurpose.VERIFY_EMAIL, code)
				? Optional.of(verified(user.getId())) : Optional.<AppUser>empty())
				.orElseThrow(AuthService::badCode)); // thrown after commit, so the attempt is counted
	}

	void resendCode(String email) {
		transaction.executeWithoutResult(tx -> users.findByEmail(email)
				.filter(user -> !user.isEmailVerified())
				.ifPresent(user -> issue(user, CodePurpose.VERIFY_EMAIL)));
	}

	AppUser login(String email, String password) {
		AppUser user = checkPassword(email, password).orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED,
				"WRONG_LOGIN", "That email and password do not match."));
		if (!user.isEmailVerified()) {
			throw new ApiException(HttpStatus.FORBIDDEN, "EMAIL_NOT_VERIFIED", "Please confirm your email address first.");
		}
		return withConfiguredRole(user);
	}

	void forgotPassword(String email) {
		transaction.executeWithoutResult(tx -> users.findByEmail(email)
				.ifPresent(user -> issue(user, CodePurpose.RESET_PASSWORD)));
	}

	/** The code proves the person owns the address, so this also verifies it. */
	void resetPassword(String email, String code, String newPassword) {
		String hash = passwords.encode(newPassword);
		boolean changed = Boolean.TRUE.equals(transaction.execute(tx -> {
			Optional<AppUser> user = users.findByEmail(email);
			if (user.isEmpty() || !codes.redeem(user.get().getId(), CodePurpose.RESET_PASSWORD, code)) {
				return false;
			}
			verified(user.get().getId()).changePassword(hash);
			return true;
		}));
		if (!changed) {
			throw badCode();
		}
		users.findByEmail(email).ifPresent(user -> sessions.findByPrincipalName(user.getId().toString())
				.keySet().forEach(sessions::deleteById));
	}

	Optional<AppUser> find(long id) {
		return users.findById(id);
	}

	/** The first admin is named in the server's settings, and must have confirmed that address. */
	private AppUser withConfiguredRole(AppUser user) {
		if (user.getRole() == Role.ADMIN || !user.isEmailVerified() || !user.getEmail().equals(adminEmail)) {
			return user;
		}
		user.makeAdmin();
		return users.save(user);
	}

	private Optional<AppUser> checkPassword(String email, String password) {
		Optional<AppUser> user = users.findByEmail(email);
		boolean matches = passwords.matches(password, user.map(AppUser::getPasswordHash).orElse(unknownUserHash));
		return user.filter(u -> matches);
	}

	private AppUser verified(long userId) {
		AppUser user = users.findById(userId).orElseThrow();
		user.markEmailVerified(clock.instant());
		return user;
	}

	private void issue(AppUser user, CodePurpose purpose) {
		events.publishEvent(new CodeIssued(user.getEmail(), purpose, codes.issue(user.getId(), purpose)));
	}

	private static ApiException badCode() {
		return new ApiException(HttpStatus.BAD_REQUEST, "BAD_CODE",
				"That code is wrong or has expired. Check the newest email, or ask for a new code.");
	}
}
