package in.bihartree.admin;

import in.bihartree.auth.CurrentUser;
import in.bihartree.auth.Role;
import in.bihartree.common.ApiException;
import in.bihartree.tree.AuditLog;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Chooses who moderates which districts. Being an admin does not open anyone's family tree. */
@RestController
@RequestMapping("/api/admin/users")
class UserAdminController {

	private static final int PAGE = 50;

	record UserResponse(long id, String name, String email, boolean confirmed, Role role, List<Integer> districtIds) {
	}

	record UsersResponse(List<UserResponse> users, long total) {
	}

	record RoleRequest(@NotNull Role role, Set<Integer> districtIds) {
	}

	private final AdminAccess admins;
	private final AuditLog audit;
	private final JdbcClient db;

	UserAdminController(AdminAccess admins, AuditLog audit, JdbcClient db) {
		this.admins = admins;
		this.audit = audit;
		this.db = db;
	}

	@GetMapping
	UsersResponse users(@RequestParam(defaultValue = "") String query, @RequestParam(defaultValue = "0") int page,
			@AuthenticationPrincipal CurrentUser user) {
		admins.require(user.id());
		String like = '%' + query.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + '%';
		long total = db.sql("SELECT COUNT(*) FROM app_user WHERE name LIKE ? OR email LIKE ?").params(like, like)
				.query(Long.class).single();
		// Moderators and admins first: they are the ones an admin looks for.
		return new UsersResponse(select("WHERE name LIKE ? OR email LIKE ? ORDER BY role = 'USER', name, id LIMIT ? OFFSET ?",
				like, like, PAGE, (long) Math.max(0, page) * PAGE), total);
	}

	@PutMapping("/{id}")
	@Transactional
	UserResponse change(@PathVariable long id, @Valid @RequestBody RoleRequest body,
			@AuthenticationPrincipal CurrentUser user) {
		admins.require(user.id());
		if (id == user.id()) {
			throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "OWN_ACCOUNT", "You cannot change your own role.");
		}
		UserResponse before = one(id);
		if (body.role() != Role.USER && !before.confirmed()) {
			throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "NOT_CONFIRMED",
					"This person has not confirmed their email address yet.");
		}
		Set<Integer> districts = body.role() == Role.MODERATOR && body.districtIds() != null ? body.districtIds() : Set.of();
		if (body.role() == Role.MODERATOR && districts.isEmpty()) {
			throw ApiException.invalidField("districtIds", "Please choose at least one district.");
		}
		db.sql("UPDATE app_user SET role = ? WHERE id = ?").params(body.role().name(), id).update();
		db.sql("DELETE FROM moderator_district WHERE user_id = ?").param(id).update();
		for (int district : districts) {
			if (db.sql("INSERT INTO moderator_district (user_id, district_id) SELECT ?, d.id FROM district d WHERE d.id = ?")
					.params(id, district).update() == 0) {
				throw ApiException.invalidField("districtIds", "Please choose at least one district.");
			}
		}
		audit.record(user.id(), null, "USER", id, AuditLog.Action.UPDATE, List.of("role", "districts"));
		return one(id);
	}

	private UserResponse one(long id) {
		return select("WHERE id = ?", id).stream().findFirst().orElseThrow(ApiException::notFound);
	}

	private List<UserResponse> select(String condition, Object... params) {
		return db.sql("""
				SELECT id, name, email, email_verified_at, role,
				       (SELECT GROUP_CONCAT(district_id ORDER BY district_id) FROM moderator_district WHERE user_id = id) AS districts
				FROM app_user
				""" + condition).params(params)
				.query((row, i) -> new UserResponse(row.getLong("id"), row.getString("name"), row.getString("email"),
						row.getObject("email_verified_at") != null, Role.valueOf(row.getString("role")),
						row.getString("districts") == null ? List.of()
								: Arrays.stream(row.getString("districts").split(",")).map(Integer::valueOf).toList()))
				.list();
	}
}
