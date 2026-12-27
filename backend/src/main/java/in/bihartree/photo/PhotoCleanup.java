package in.bihartree.photo;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Makes sure files disappear when their photo does. The database remembers what to delete, so a
 * crash or a full disk only delays it.
 */
@Component
class PhotoCleanup {

	@Configuration
	@EnableScheduling
	static class Schedule {
	}

	private static final Logger log = LoggerFactory.getLogger(PhotoCleanup.class);
	private static final Duration UPLOAD_TIME = Duration.ofHours(1);

	private final JdbcClient db;
	private final PhotoStorage storage;
	private final Clock clock;
	private final TransactionTemplate separately;

	PhotoCleanup(JdbcClient db, PhotoStorage storage, Clock clock, PlatformTransactionManager transactions) {
		this.db = db;
		this.storage = storage;
		this.clock = clock;
		this.separately = new TransactionTemplate(transactions);
		this.separately.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
	}

	/** Call before writing files. They are removed later unless {@link #keep} is called. */
	void expect(String key) {
		remember(key, now().plus(UPLOAD_TIME));
	}

	void keep(String key) {
		db.sql("DELETE FROM photo_file_cleanup WHERE storage_key = ?").param(key).update();
	}

	/** Deletes files once the current transaction has committed. */
	void deleteAfterCommit(List<String> keys) {
		keys.forEach(key -> remember(key, now()));
		TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
			@Override
			public void afterCommit() {
				keys.forEach(PhotoCleanup.this::delete);
			}
		});
	}

	@Scheduled(fixedDelay = 1, initialDelay = 0, timeUnit = TimeUnit.HOURS)
	void deleteWaiting() {
		db.sql("SELECT storage_key FROM photo_file_cleanup WHERE delete_after <= ?").param(now()).query(String.class).list()
				.forEach(this::delete);
	}

	private void delete(String key) {
		try {
			storage.delete(key);
			// Runs just after another transaction, so it needs its own or it would never be saved.
			separately.executeWithoutResult(tx -> keep(key));
		} catch (Exception e) {
			log.warn("Could not delete a photo file yet; it will be tried again", e);
		}
	}

	private void remember(String key, LocalDateTime when) {
		db.sql("REPLACE INTO photo_file_cleanup (storage_key, delete_after) VALUES (?, ?)").params(key, when).update();
	}

	private LocalDateTime now() {
		return LocalDateTime.now(clock.withZone(ZoneOffset.UTC));
	}
}
