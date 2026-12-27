package in.bihartree.tree;

import java.util.List;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Permanently removes trees and everyone in them. */
@Component
public class TreeDeletion {

	private final FamilyTreeRepository trees;
	private final ApplicationEventPublisher events;
	private final JdbcClient db;

	TreeDeletion(FamilyTreeRepository trees, ApplicationEventPublisher events, JdbcClient db) {
		this.trees = trees;
		this.events = events;
		this.db = db;
	}

	@Transactional(propagation = Propagation.MANDATORY)
	public void delete(FamilyTree tree) {
		events.publishEvent(new TreeDeleted(tree.getId()));
		for (String table : List.of("parent_child", "partnership", "person")) {
			db.sql("DELETE FROM " + table + " WHERE tree_id = ?").param(tree.getId()).update();
		}
		trees.delete(tree);
		trees.flush();
	}

	@Transactional(propagation = Propagation.MANDATORY)
	public void deleteAllOwnedBy(long userId) {
		for (FamilyTree owned : trees.findAllByOwnerIdOrderByIdDesc(userId)) {
			trees.lockById(owned.getId()).ifPresent(this::delete);
		}
	}
}
