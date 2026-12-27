package in.bihartree.admin;

import in.bihartree.auth.CurrentUser;
import in.bihartree.common.ApiException;
import in.bihartree.common.AppProperties;
import in.bihartree.common.RateLimiter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Anyone, with or without an account, can ask for their details to be taken off the website. */
@RestController
@RequestMapping("/api")
class RemovalRequestController {

	enum Outcome {
		DONE, DECLINED
	}

	record AskRequest(
			@NotBlank(message = "Please enter your email.") @Email(message = "That does not look like an email address.") @Size(max = 254, message = "That email is too long.") String contactEmail,
			@NotBlank(message = "Please say what should be removed.") @Size(max = 2000, message = "That is too long.") String details,
			Long treeId) {
	}

	record CloseRequest(@NotNull Outcome status) {
	}

	record OpenRequest(long id, String contactEmail, String details, Instant createdAt, Long treeId, String familyName,
			String ownerName, String ownerEmail) {
	}

	private final AdminAccess admins;
	private final RateLimiter limiter;
	private final AppProperties properties;
	private final JdbcClient db;
	private final Clock clock;

	RemovalRequestController(AdminAccess admins, RateLimiter limiter, AppProperties properties, JdbcClient db, Clock clock) {
		this.admins = admins;
		this.limiter = limiter;
		this.properties = properties;
		this.db = db;
		this.clock = clock;
	}

	/** Never says whether the tree exists. */
	@PostMapping("/removal-requests")
	@ResponseStatus(HttpStatus.ACCEPTED)
	void ask(@Valid @RequestBody AskRequest body, HttpServletRequest request) {
		limiter.check("removal", request.getRemoteAddr(), properties.rateLimit().removalPerAddress(), Duration.ofHours(1));
		db.sql("""
				INSERT INTO removal_request (tree_id, contact_email, details, created_at)
				VALUES ((SELECT id FROM family_tree WHERE id = ?), ?, ?, ?)
				""").params(java.util.Arrays.asList(body.treeId(), body.contactEmail().strip(), body.details().strip(), now()))
				.update();
	}

	@GetMapping("/admin/removal-requests")
	List<OpenRequest> open(@AuthenticationPrincipal CurrentUser user) {
		admins.require(user.id());
		return db.sql("""
				SELECT r.id, r.contact_email, r.details, r.created_at, r.tree_id, t.family_name, u.name, u.email
				FROM removal_request r LEFT JOIN family_tree t ON t.id = r.tree_id LEFT JOIN app_user u ON u.id = t.owner_id
				WHERE r.status = 'OPEN' ORDER BY r.id LIMIT 200
				""")
				.query((row, i) -> new OpenRequest(row.getLong("id"), row.getString("contact_email"), row.getString("details"),
						row.getObject("created_at", LocalDateTime.class).toInstant(ZoneOffset.UTC),
						row.getObject("tree_id", Long.class), row.getString("family_name"), row.getString("name"),
						row.getString("email")))
				.list();
	}

	/** Closing a request erases the person's email and message, which are no longer needed. */
	@PutMapping("/admin/removal-requests/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void close(@PathVariable long id, @Valid @RequestBody CloseRequest body, @AuthenticationPrincipal CurrentUser user) {
		admins.require(user.id());
		if (db.sql("""
				UPDATE removal_request SET status = ?, handled_by = ?, handled_at = ?, contact_email = NULL, details = NULL
				WHERE id = ? AND status = 'OPEN'
				""").params(body.status().name(), user.id(), now(), id).update() == 0) {
			throw ApiException.notFound();
		}
	}

	private LocalDateTime now() {
		return LocalDateTime.now(clock.withZone(ZoneOffset.UTC));
	}
}
