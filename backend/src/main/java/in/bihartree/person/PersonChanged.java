package in.bihartree.person;

/** Sent inside the transaction that changed a person. Throw to refuse the change. */
public record PersonChanged(long treeId, long personId) {
}
