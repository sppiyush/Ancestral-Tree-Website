package in.bihartree.tree;

import in.bihartree.auth.CurrentUser;
import in.bihartree.common.ApiException;
import in.bihartree.district.DistrictRepository;
import in.bihartree.tree.FamilyTree.Status;
import in.bihartree.tree.FamilyTree.Visibility;
import in.bihartree.tree.TreeAccess.Viewer;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Clock;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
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

	record VisibilityRequest(@NotNull Visibility visibility) {
	}

	public record TreeResponse(long id, int districtId, String block, String village, String familyName,
			String ownerRelationship, String visibility, String status, int version, long people,
			Viewer viewer, long waiting, Instant verifiedAt) {
	}

	private final FamilyTreeRepository trees;
	private final TreeAccess access;
	private final DistrictRepository districts;
	private final AuditLog audit;
	private final ReviewLog reviews;
	private final TreeDeletion deletion;
	private final JdbcClient db;
	private final Clock clock;

	TreeController(FamilyTreeRepository trees, TreeAccess access, DistrictRepository districts, AuditLog audit,
			ReviewLog reviews, TreeDeletion deletion, JdbcClient db, Clock clock) {
		this.trees = trees;
		this.access = access;
		this.districts = districts;
		this.audit = audit;
		this.reviews = reviews;
		this.deletion = deletion;
		this.db = db;
		this.clock = clock;
	}

	@GetMapping
	public List<TreeResponse> mine(@AuthenticationPrincipal CurrentUser user) {
		return trees.findAllByOwnerIdOrderByIdDesc(user.id()).stream().map(tree -> response(tree, Viewer.OWNER)).toList();
	}

	@GetMapping("/{id}")
	TreeResponse one(@PathVariable long id, @AuthenticationPrincipal CurrentUser user) {
		TreeAccess.Access seen = access.view(id, CurrentUser.idOf(user));
		return response(seen.tree(), seen.viewer());
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	@Transactional
	TreeResponse create(@Valid @RequestBody TreeRequest body, @AuthenticationPrincipal CurrentUser user) {
		FamilyTree tree = new FamilyTree(user.id(), clock.instant());
		apply(body, tree);
		trees.saveAndFlush(tree);
		audit.record(user.id(), tree.getId(), "TREE", tree.getId(), AuditLog.Action.CREATE, List.of());
		return response(tree, Viewer.OWNER);
	}

	@PutMapping("/{id}")
	@Transactional
	TreeResponse update(@PathVariable long id, @Valid @RequestBody TreeRequest body,
			@AuthenticationPrincipal CurrentUser user) {
		FamilyTree tree = access.lockForChange(id, user.id());
		if (body.version() == null || body.version() != tree.getVersion()) {
			throw ApiException.stale();
		}
		List<Object> before = reviewed(tree);
		apply(body, tree);
		if (tree.getStatus() == Status.VERIFIED && !before.equals(reviewed(tree))) {
			// The badge covers which family this is, so a different place or name must be reviewed again.
			tree.submitAgain(clock.instant());
			reviews.record(id, null, user.id(), Status.VERIFIED, Status.SUBMITTED, null);
		}
		trees.saveAndFlush(tree);
		audit.record(user.id(), id, "TREE", id, AuditLog.Action.UPDATE, List.of("details"));
		return response(tree, Viewer.OWNER);
	}

	/** Decides who, besides the owner and moderators, can open the tree. */
	@PutMapping("/{id}/visibility")
	@Transactional
	TreeResponse share(@PathVariable long id, @Valid @RequestBody VisibilityRequest body,
			@AuthenticationPrincipal CurrentUser user) {
		FamilyTree tree = access.lockForChange(id, user.id());
		if (body.visibility() == Visibility.PUBLIC && tree.getStatus() != Status.VERIFIED) {
			throw new ApiException(HttpStatus.CONFLICT, "NOT_REVIEWED_YET",
					"Only a tree that a moderator has reviewed can be public.");
		}
		tree.share(body.visibility());
		trees.saveAndFlush(tree);
		audit.record(user.id(), id, "TREE", id, AuditLog.Action.UPDATE, List.of("visibility"));
		return response(tree, Viewer.OWNER);
	}

	private static List<Object> reviewed(FamilyTree tree) {
		return Arrays.asList(tree.getDistrictId(), tree.getFamilyName(), tree.getVillage(), tree.getBlock());
	}

	/** Permanently removes the tree and everyone in it. */
	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	@Transactional
	void delete(@PathVariable long id, @AuthenticationPrincipal CurrentUser user) {
		deletion.delete(access.lockForChange(id, user.id()));
	}

	private void apply(TreeRequest body, FamilyTree tree) {
		if (!districts.existsById(body.districtId())) {
			throw ApiException.invalidField("districtId", "Please choose a district.");
		}
		tree.describe(body.districtId(), blankToNull(body.block()), blankToNull(body.village()),
				body.familyName().strip(), blankToNull(body.ownerRelationship()));
	}

	/** How the owner is related could point to a living person, so only those who see everything get it. */
	private TreeResponse response(FamilyTree tree, Viewer viewer) {
		long people = db.sql("SELECT COUNT(*) FROM person WHERE tree_id = ?").param(tree.getId()).query(Long.class).single();
		long waiting = tree.getStatus() != Status.VERIFIED ? 0
				: db.sql("SELECT COUNT(*) FROM person WHERE tree_id = ? AND review_state = 'NEEDS_REVIEW'")
						.param(tree.getId()).query(Long.class).single();
		return new TreeResponse(tree.getId(), tree.getDistrictId(), tree.getBlock(), tree.getVillage(),
				tree.getFamilyName(), viewer.seesEverything() ? tree.getOwnerRelationship() : null, tree.getVisibility().name(),
				tree.getStatus().name(), tree.getVersion(), people, viewer, waiting, tree.getVerifiedAt());
	}

	private static String blankToNull(String text) {
		return text == null || text.isBlank() ? null : text.strip();
	}
}
