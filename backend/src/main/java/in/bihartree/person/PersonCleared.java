package in.bihartree.person;

/** Everything kept about this person elsewhere, such as photos, must go in the same transaction. */
public record PersonCleared(long treeId, long personId) {
}
