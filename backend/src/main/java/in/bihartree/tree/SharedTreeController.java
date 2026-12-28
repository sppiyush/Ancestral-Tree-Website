package in.bihartree.tree;

import java.util.ArrayList;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Finds families by place, without an account. Only trees that everyone may open are listed or
 * counted. Trees shared with members stay out: their owners were told that people need the link.
 */
@RestController
@RequestMapping("/api/shared-trees")
class SharedTreeController {

	private static final int PAGE = 30;

	record SharedTree(long id, String familyName, int districtId, String block, String village, long people) {
	}

	/** A choice in a filter, and how many trees it leads to. */
	record Place(String name, long trees) {
	}

	record DistrictCount(int id, long trees) {
	}

	/** Blocks are those in the chosen district. Villages are those in the chosen district and block. */
	record SharedTrees(List<SharedTree> trees, long total, List<DistrictCount> districts, List<Place> blocks,
			List<Place> villages) {
	}

	private final JdbcClient db;

	SharedTreeController(JdbcClient db) {
		this.db = db;
	}

	@GetMapping
	@Transactional(readOnly = true)
	SharedTrees find(@RequestParam(required = false) Integer districtId, @RequestParam(defaultValue = "") String block,
			@RequestParam(defaultValue = "") String village, @RequestParam(defaultValue = "0") int page) {
		String where = " FROM family_tree t WHERE " + TreeAccess.OPEN_TO_EVERYONE;
		List<DistrictCount> districts = db.sql("SELECT district_id id, COUNT(*) trees" + where + " GROUP BY district_id")
				.query(DistrictCount.class).list();
		List<Object> values = new ArrayList<>();
		List<Place> blocks = List.of();
		List<Place> villages = List.of();
		// The same village name can exist in many districts, so each filter needs the one above it.
		if (districtId != null) {
			where += " AND t.district_id = ?";
			values.add(districtId);
			blocks = places("block", where, values);
			if (!block.isBlank()) {
				where += " AND t.block = ?";
				values.add(block.strip());
			}
			villages = places("village", where, values);
			if (!village.isBlank()) {
				where += " AND t.village = ?";
				values.add(village.strip());
			}
		}
		long total = db.sql("SELECT COUNT(*)" + where).params(values).query(Long.class).single();
		values.add(PAGE);
		values.add((long) Math.max(0, page) * PAGE);
		List<SharedTree> trees = db.sql("""
				SELECT t.id, t.family_name, t.district_id, t.block, t.village,
				       (SELECT COUNT(*) FROM person p WHERE p.tree_id = t.id) people
				""" + where + " ORDER BY t.family_name, t.id LIMIT ? OFFSET ?").params(values).query(SharedTree.class).list();
		return new SharedTrees(trees, total, districts, blocks, villages);
	}

	/** Owners type these names, so capital letters are ignored when grouping them. The column is never user input. */
	private List<Place> places(String column, String where, List<Object> values) {
		return db.sql("SELECT MIN(t.%1$s) name, COUNT(*) trees%2$s AND t.%1$s IS NOT NULL GROUP BY t.%1$s ORDER BY name"
				.formatted(column, where)).params(values).query(Place.class).list();
	}
}
