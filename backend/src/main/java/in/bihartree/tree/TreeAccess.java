package in.bihartree.tree;

import in.bihartree.common.ApiException;
import in.bihartree.tree.FamilyTree.Status;
import in.bihartree.tree.FamilyTree.Visibility;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * The only way to reach a tree or anything in it. It works out who is looking; PersonView then
 * decides what they see. A tree someone may not open looks the same as one that does not exist.
 */
@Component
public class TreeAccess {

	public enum Viewer {
		OWNER, MODERATOR, MEMBER, VISITOR;

		/** Everyone else sees living people only as "Living". */
		public boolean seesEverything() {
			return this == OWNER || this == MODERATOR;
		}
	}

	public record Access(FamilyTree tree, Viewer viewer) {
	}

	/** FamilyTree.isOpenToEveryone for lists, where t is the family_tree table. Change both together. */
	static final String OPEN_TO_EVERYONE = "t.visibility = 'PUBLIC' AND t.status = 'VERIFIED'";

	private final FamilyTreeRepository trees;
	private final JdbcClient db;

	TreeAccess(FamilyTreeRepository trees, JdbcClient db) {
		this.trees = trees;
		this.db = db;
	}

	/** @param userId null for someone who is not logged in */
	public Access view(long treeId, Long userId) {
		FamilyTree tree = trees.findById(treeId).orElseThrow(() -> missing(userId));
		Viewer viewer = viewer(tree, userId);
		if (viewer == null) {
			throw missing(userId);
		}
		return new Access(tree, viewer);
	}

	public FamilyTree own(long treeId, long userId) {
		return trees.findById(treeId).filter(tree -> tree.getOwnerId() == userId).orElseThrow(ApiException::notFound);
	}

	/**
	 * Lets one change to a tree happen at a time. This must be the transaction's first query:
	 * MySQL fixes what later reads can see at the first ordinary read, so a read before the
	 * lock could check the rules against an outdated family.
	 */
	@Transactional(propagation = Propagation.MANDATORY)
	public FamilyTree lockForChange(long treeId, long userId) {
		return trees.lockById(treeId).filter(tree -> tree.getOwnerId() == userId).orElseThrow(ApiException::notFound);
	}

	/** As lockForChange, but for a moderator of the tree's district. Nobody can review their own tree. */
	@Transactional(propagation = Propagation.MANDATORY)
	public FamilyTree lockForReview(long treeId, long userId) {
		return trees.lockById(treeId).filter(tree -> viewer(tree, userId) == Viewer.MODERATOR)
				.orElseThrow(ApiException::notFound);
	}

	/** The same answer whether something is private or does not exist, so that guessing IDs reveals nothing. */
	public static ApiException missing(Long userId) {
		return userId == null ? ApiException.loginRequired() : ApiException.notFound();
	}

	private Viewer viewer(FamilyTree tree, Long userId) {
		if (userId != null && tree.getOwnerId().equals(userId)) {
			return Viewer.OWNER;
		}
		// Moderators see a tree once its owner has asked for a review, not before.
		if (userId != null && tree.getStatus() != Status.DRAFT && moderates(userId, tree.getDistrictId())) {
			return Viewer.MODERATOR;
		}
		boolean shared = tree.getVisibility() != Visibility.PRIVATE;
		if (userId != null) {
			return shared ? Viewer.MEMBER : null;
		}
		return tree.isOpenToEveryone() ? Viewer.VISITOR : null;
	}

	/** Read every time, so that a moderator who is removed loses access at once. */
	private boolean moderates(long userId, int districtId) {
		return db.sql("""
				SELECT COUNT(*) FROM moderator_district m JOIN app_user u ON u.id = m.user_id
				WHERE m.user_id = ? AND m.district_id = ? AND u.role = 'MODERATOR'
				""").params(userId, districtId).query(Long.class).single() > 0;
	}
}
