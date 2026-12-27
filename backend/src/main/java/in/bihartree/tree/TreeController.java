package in.bihartree.tree;

import in.bihartree.auth.CurrentUser;
import in.bihartree.common.ApiException;
import in.bihartree.district.DistrictRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Clock;
import java.util.List;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/trees")
public class TreeController {

	record TreeRequest(
			@NotNull(message = "Please choose a district.") Integer districtId,
			@Size(max = 120, message = "That is too long.") String block,
			@Size(max = 120, message = "That is too long.") String village,
			@NotBlank(message = "Please enter the family name.") @Size(max = 120, message = "That is too long.") String familyName,
			@Size(max = 120, message = "That is too long.") String ownerRelationship,
			Integer version) {
	}

	public record TreeResponse(long id, int districtId, String block, String village, String familyName,
			String ownerRelationship, String visibility, String status, int version, long people) {
	}

	private final FamilyTreeRepository trees;
	private final TreeAccess access;
	private final DistrictRepository districts;
	private final AuditLog audit;
	private final ApplicationEventPublisher events;
	private final JdbcClient db;
	private final Clock clock;

	TreeController(FamilyTreeRepository trees, TreeAccess access, DistrictRepository districts, AuditLog audit,
			ApplicationEventPublisher events, JdbcClient db, Clock clock) {
		this.trees = trees;
		this.access = access;
		this.districts = districts;
		this.audit = audit;
		this.events = events;
		this.db = db;
		this.clock = clock;
	}

	@GetMapping
	List<TreeResponse> mine(@AuthenticationPrincipal CurrentUser user) {
		return trees.findAllByOwnerIdOrderByIdDesc(user.id()).stream().map(this::response).toList();
	}

	@GetMapping("/{id}")
	TreeResponse one(@PathVariable long id, @AuthenticationPrincipal CurrentUser user) {
		return response(access.view(id, user.id()));
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	@Transactional
	TreeResponse create(@Valid @RequestBody TreeRequest body, @AuthenticationPrincipal CurrentUser user) {
		FamilyTree tree = new FamilyTree(user.id(), clock.instant());
		apply(body, tree);
		trees.saveAndFlush(tree);
		audit.record(user.id(), tree.getId(), "TREE", tree.getId(), AuditLog.Action.CREATE, List.of());
		return response(tree);
	}

	@PutMapping("/{id}")
	@Transactional
	TreeResponse update(@PathVariable long id, @Valid @RequestBody TreeRequest body,
			@AuthenticationPrincipal CurrentUser user) {
		FamilyTree tree = access.lockForChange(id, user.id());
		if (body.version() == null || body.version() != tree.getVersion()) {
			throw ApiException.stale();
		}
		apply(body, tree);
		trees.saveAndFlush(tree);
		audit.record(user.id(), id, "TREE", id, AuditLog.Action.UPDATE, List.of("details"));
		return response(tree);
	}

	/** Permanently removes the tree and everyone in it. */
	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	@Transactional
	void delete(@PathVariable long id, @AuthenticationPrincipal CurrentUser user) {
		FamilyTree tree = access.lockForChange(id, user.id());
		events.publishEvent(new TreeDeleted(id));
		for (String table : List.of("parent_child", "partnership", "person")) {
			db.sql("DELETE FROM " + table + " WHERE tree_id = ?").param(id).update();
		}
		trees.delete(tree);
	}

	private void apply(TreeRequest body, FamilyTree tree) {
		if (!districts.existsById(body.districtId())) {
			throw ApiException.invalidField("districtId", "Please choose a district.");
		}
		tree.describe(body.districtId(), blankToNull(body.block()), blankToNull(body.village()),
				body.familyName().strip(), blankToNull(body.ownerRelationship()));
	}

	private TreeResponse response(FamilyTree tree) {
		long people = db.sql("SELECT COUNT(*) FROM person WHERE tree_id = ?").param(tree.getId()).query(Long.class).single();
		return new TreeResponse(tree.getId(), tree.getDistrictId(), tree.getBlock(), tree.getVillage(),
				tree.getFamilyName(), tree.getOwnerRelationship(), tree.getVisibility().name(),
				tree.getStatus().name(), tree.getVersion(), people);
	}

	private static String blankToNull(String text) {
		return text == null || text.isBlank() ? null : text.strip();
	}
}
