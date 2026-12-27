package in.bihartree.review;

import in.bihartree.common.ApiException;
import in.bihartree.person.PersonReview;
import in.bihartree.tree.FamilyTree;
import in.bihartree.tree.FamilyTree.Status;
import in.bihartree.tree.ReviewLog;
import in.bihartree.tree.TreeAccess;
import in.bihartree.tree.TreeAccess.Viewer;
import java.time.Clock;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Moves a tree from draft to reviewed, and checks later changes. */
@Service
class ReviewService {

	private enum PersonStatus {
		NEEDS_REVIEW, VERIFIED
	}

	record QueueItem(long id, int districtId, String familyName, String village, String status, long people, long waiting) {
	}

	record Submitter(String name, String email) {
	}

	record ReviewDetail(int revision, Submitter submitter, List<PersonReview.Waiting> waiting, List<?> doubts,
			List<ReviewLog.Event> events) {
	}

	private final TreeAccess access;
	private final PersonReview people;
	private final ReviewLog log;
	private final JdbcClient db;
	private final Clock clock;

	ReviewService(TreeAccess access, PersonReview people, ReviewLog log, JdbcClient db, Clock clock) {
		this.access = access;
		this.people = people;
		this.log = log;
		this.db = db;
		this.clock = clock;
	}

	@Transactional
	void submit(long treeId, long userId) {
		FamilyTree tree = access.lockForChange(treeId, userId);
		Status before = tree.getStatus();
		if (before != Status.DRAFT && before != Status.CHANGES_REQUESTED) {
			throw ApiException.stale();
		}
		if (db.sql("SELECT COUNT(*) FROM person WHERE tree_id = ?").param(treeId).query(Long.class).single() == 0) {
			throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "EMPTY_TREE", "Add at least one person first.");
		}
		tree.submit(clock.instant());
		log.record(treeId, null, userId, before, Status.SUBMITTED, null);
	}

	List<ReviewLog.Event> events(long treeId, long userId) {
		if (!access.view(treeId, userId).viewer().seesEverything()) {
			throw ApiException.notFound();
		}
		return log.of(treeId);
	}

	/** Trees in the moderator's districts that are waiting for them, oldest first. */
	List<QueueItem> queue(long userId) {
		if (db.sql("SELECT COUNT(*) FROM app_user WHERE id = ? AND role = 'MODERATOR'").param(userId)
				.query(Long.class).single() == 0) {
			throw ApiException.notAllowed();
		}
		return db.sql("""
				SELECT * FROM (
				  SELECT t.id, t.district_id, t.family_name, t.village, t.status, t.submitted_at,
				         (SELECT COUNT(*) FROM person p WHERE p.tree_id = t.id) AS people,
				         (SELECT COUNT(*) FROM person p WHERE p.tree_id = t.id AND p.review_state = 'NEEDS_REVIEW') AS waiting
				  FROM family_tree t JOIN moderator_district m ON m.district_id = t.district_id AND m.user_id = ?
				  WHERE t.owner_id <> ? AND t.status IN ('SUBMITTED', 'VERIFIED')
				) q WHERE status = 'SUBMITTED' OR waiting > 0 ORDER BY submitted_at, id LIMIT 200
				""").params(userId, userId)
				.query((row, i) -> new QueueItem(row.getLong("id"), row.getInt("district_id"), row.getString("family_name"),
						row.getString("village"), row.getString("status"), row.getLong("people"),
						row.getString("status").equals("VERIFIED") ? row.getLong("waiting") : 0))
				.list();
	}

	@Transactional(readOnly = true)
	ReviewDetail detail(long treeId, long userId) {
		TreeAccess.Access seen = access.view(treeId, userId);
		if (seen.viewer() != Viewer.MODERATOR) {
			throw ApiException.notFound();
		}
		Submitter submitter = db.sql("SELECT u.name, u.email FROM app_user u JOIN family_tree t ON t.owner_id = u.id WHERE t.id = ?")
				.param(treeId).query((row, i) -> new Submitter(row.getString("name"), row.getString("email"))).single();
		boolean verified = seen.tree().getStatus() == Status.VERIFIED;
		return new ReviewDetail(seen.tree().getRevision(), submitter, verified ? people.waiting(treeId) : List.of(),
				people.doubts(treeId), log.of(treeId));
	}

	@Transactional
	void verify(long treeId, long userId, int revision) {
		FamilyTree tree = lock(treeId, userId, revision);
		if (tree.getStatus() != Status.SUBMITTED) {
			throw ApiException.stale();
		}
		tree.verify(clock.instant());
		people.approveEveryone(treeId);
		log.record(treeId, null, userId, Status.SUBMITTED, Status.VERIFIED, null);
	}

	@Transactional
	void requestChanges(long treeId, long userId, int revision, String reason) {
		FamilyTree tree = lock(treeId, userId, revision);
		Status before = tree.getStatus();
		if (before != Status.SUBMITTED && before != Status.VERIFIED) {
			throw ApiException.stale();
		}
		tree.requestChanges();
		log.record(treeId, null, userId, before, Status.CHANGES_REQUESTED, reason);
	}

	@Transactional
	void verifyPerson(long treeId, long personId, long userId, int revision) {
		if (lock(treeId, userId, revision).getStatus() != Status.VERIFIED) {
			throw ApiException.stale();
		}
		people.approve(treeId, personId);
		log.record(treeId, personId, userId, PersonStatus.NEEDS_REVIEW, PersonStatus.VERIFIED, null);
	}

	/** A moderator may approve only the version of the family they have read. */
	private FamilyTree lock(long treeId, long userId, int revision) {
		FamilyTree tree = access.lockForReview(treeId, userId);
		if (tree.getRevision() != revision) {
			throw ApiException.stale();
		}
		return tree;
	}
}
