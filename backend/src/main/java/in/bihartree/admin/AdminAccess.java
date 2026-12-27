package in.bihartree.admin;

import in.bihartree.common.ApiException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** Read from the database each time, so an admin who is removed loses access at once. */
@Component
class AdminAccess {

	private final JdbcClient db;

	AdminAccess(JdbcClient db) {
		this.db = db;
	}

	void require(long userId) {
		if (db.sql("SELECT COUNT(*) FROM app_user WHERE id = ? AND role = 'ADMIN'").param(userId)
				.query(Long.class).single() == 0) {
			throw ApiException.notAllowed();
		}
	}
}
