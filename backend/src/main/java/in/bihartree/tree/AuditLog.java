package in.bihartree.tree;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.Collection;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** Records who changed what, by field name only. Values are never stored here. */
@Component
public class AuditLog {

	public enum Action {
		CREATE, UPDATE, DELETE
	}

	private final JdbcClient db;
	private final Clock clock;

	AuditLog(JdbcClient db, Clock clock) {
		this.db = db;
		this.clock = clock;
	}

	/** @param treeId null for changes to accounts */
	public void record(long actorId, Long treeId, String entity, long entityId, Action action, Collection<String> fields) {
		db.sql("""
				INSERT INTO audit_log (actor_id, tree_id, entity_type, entity_id, action, changed_fields, created_at)
				VALUES (?, ?, ?, ?, ?, ?, ?)
				""")
				.params(Arrays.asList(actorId, treeId, entity, entityId, action.name(),
						fields.isEmpty() ? null : String.join(",", fields),
						LocalDateTime.now(clock.withZone(ZoneOffset.UTC))))
				.update();
	}
}
