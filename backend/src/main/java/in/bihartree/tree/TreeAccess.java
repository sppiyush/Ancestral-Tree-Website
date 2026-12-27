package in.bihartree.tree;

import in.bihartree.common.ApiException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * The only way to reach a tree or anything in it. Trees are visible to their owner alone
 * until sharing arrives in Phase 5. A tree that belongs to someone else looks missing.
 */
@Component
public class TreeAccess {

	private final FamilyTreeRepository trees;

	TreeAccess(FamilyTreeRepository trees) {
		this.trees = trees;
	}

	public FamilyTree view(long treeId, long userId) {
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
}
