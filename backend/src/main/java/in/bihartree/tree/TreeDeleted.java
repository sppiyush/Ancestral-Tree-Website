package in.bihartree.tree;

/** Sent before a tree's people are removed, in the same transaction. */
public record TreeDeleted(long treeId) {
}
