package in.bihartree.tree;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** Every change of a review status: who, when and why. */
@Component
public class ReviewLog {

	public record Event(Long personId, String fromStatus, String toStatus, String reason, Instant createdAt) {
	}

	private final JdbcClient db;
	private final Clock clock;

	ReviewLog(JdbcClient db, Clock clock) {
		this.db = db;
		this.clock = clock;
	}

	/** @param personId null when the whole tree changed status */
	public void record(long treeId, Long personId, long actorId, Enum<?> from, Enum<?> to, String reason) {
		db.sql("""
				INSERT INTO review_event (tree_id, person_id, actor_id, from_status, to_status, reason, created_at)
				VALUES (?, ?, ?, ?, ?, ?, ?)
				""")
				.params(java.util.Arrays.asList(treeId, personId, actorId, from.name(), to.name(), reason,
						LocalDateTime.now(clock.withZone(ZoneOffset.UTC))))
				.update();
	}

	/** Newest first. */
	public List<Event> of(long treeId) {
		return db.sql("""
				SELECT person_id, from_status, to_status, reason, created_at FROM review_event
				WHERE tree_id = ? ORDER BY id DESC LIMIT 100
				""").param(treeId)
				.query((row, i) -> new Event(row.getObject("person_id", Long.class), row.getString("from_status"),
						row.getString("to_status"), row.getString("reason"),
						row.getObject("created_at", LocalDateTime.class).toInstant(ZoneOffset.UTC)))
				.list();
	}
}
