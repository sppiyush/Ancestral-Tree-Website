package in.bihartree.auth;

import in.bihartree.common.AppProperties;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** One-time codes: 6 digits, 10 minutes, 5 attempts, and one live code per user and purpose. */
@Component
class VerificationCodes {

	static final Duration LIFETIME = Duration.ofMinutes(10);
	static final int MAX_ATTEMPTS = 5;

	private final JdbcClient db;
	private final Clock clock;
	private final SecretKeySpec key;
	private final SecureRandom random = new SecureRandom();

	VerificationCodes(JdbcClient db, Clock clock, AppProperties properties) {
		this.db = db;
		this.clock = clock;
		this.key = new SecretKeySpec(properties.codeSecret().getBytes(StandardCharsets.UTF_8), "HmacSHA256");
	}

	/** Creates a code and cancels any earlier one for the same purpose. */
	String issue(long userId, CodePurpose purpose) {
		String code = "%06d".formatted(random.nextInt(1_000_000));
		db.sql("""
				INSERT INTO verification_code (user_id, purpose, code_hash, expires_at, attempts)
				VALUES (:user, :purpose, :hash, :expires, 0) AS fresh
				ON DUPLICATE KEY UPDATE code_hash = fresh.code_hash, expires_at = fresh.expires_at, attempts = 0
				""")
				.param("user", userId).param("purpose", purpose.name())
				.param("hash", hash(userId, purpose, code)).param("expires", now().plus(LIFETIME))
				.update();
		return code;
	}

	/**
	 * Uses up one attempt, then compares. Counting first, in a single statement, means
	 * simultaneous guesses cannot get past the limit. A correct code is deleted, so it works once.
	 */
	boolean redeem(long userId, CodePurpose purpose, String code) {
		int counted = db.sql("""
				UPDATE verification_code SET attempts = attempts + 1
				WHERE user_id = :user AND purpose = :purpose AND attempts < :max AND expires_at > :now
				""")
				.param("user", userId).param("purpose", purpose.name())
				.param("max", MAX_ATTEMPTS).param("now", now())
				.update();
		if (counted == 0) {
			return false;
		}
		String expected = db.sql("SELECT code_hash FROM verification_code WHERE user_id = :user AND purpose = :purpose")
				.param("user", userId).param("purpose", purpose.name())
				.query(String.class).single();
		if (!MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8),
				hash(userId, purpose, code).getBytes(StandardCharsets.UTF_8))) {
			return false;
		}
		return db.sql("DELETE FROM verification_code WHERE user_id = :user AND purpose = :purpose AND code_hash = :hash")
				.param("user", userId).param("purpose", purpose.name()).param("hash", expected)
				.update() == 1;
	}

	private LocalDateTime now() {
		return LocalDateTime.now(clock.withZone(ZoneOffset.UTC));
	}

	/** Keyed, because a plain hash of 6 digits could be reversed by trying them all. */
	private String hash(long userId, CodePurpose purpose, String code) {
		try {
			Mac mac = Mac.getInstance("HmacSHA256");
			mac.init(key);
			return HexFormat.of().formatHex(mac.doFinal((userId + "|" + purpose + "|" + code).getBytes(StandardCharsets.UTF_8)));
		} catch (GeneralSecurityException e) {
			throw new IllegalStateException(e);
		}
	}
}
