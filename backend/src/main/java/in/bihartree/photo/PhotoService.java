package in.bihartree.photo;

import in.bihartree.common.ApiException;
import in.bihartree.common.RateLimiter;
import in.bihartree.person.PartialDate;
import in.bihartree.person.PersonChanged;
import in.bihartree.person.PersonCleared;
import in.bihartree.person.PersonLookup;
import in.bihartree.photo.Photo.LifeStage;
import in.bihartree.photo.PhotoProcessor.Processed;
import in.bihartree.photo.PhotoStorage.Size;
import in.bihartree.tree.AuditLog;
import in.bihartree.tree.AuditLog.Action;
import in.bihartree.tree.TreeAccess;
import in.bihartree.tree.TreeDeleted;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

@Service
class PhotoService {

	record Details(String caption, PartialDate taken, LifeStage lifeStage, boolean profile) {
	}

	private static final ZoneId INDIA = ZoneId.of("Asia/Kolkata");
	private static final int UPLOADS_PER_HOUR = 300;

	private final PhotoRepository photos;
	private final PersonLookup people;
	private final TreeAccess access;
	private final PhotoProcessor processor;
	private final PhotoStorage storage;
	private final PhotoCleanup cleanup;
	private final RateLimiter limiter;
	private final AuditLog audit;
	private final JdbcClient db;
	private final TransactionTemplate transaction;
	private final Clock clock;

	PhotoService(PhotoRepository photos, PersonLookup people, TreeAccess access, PhotoProcessor processor,
			PhotoStorage storage, PhotoCleanup cleanup, RateLimiter limiter, AuditLog audit, JdbcClient db,
			TransactionTemplate transaction, Clock clock) {
		this.photos = photos;
		this.people = people;
		this.access = access;
		this.processor = processor;
		this.storage = storage;
		this.cleanup = cleanup;
		this.limiter = limiter;
		this.audit = audit;
		this.db = db;
		this.transaction = transaction;
		this.clock = clock;
	}

	List<Photo> ofPerson(long personId, Long userId) {
		long treeId = people.treeOf(personId, userId);
		requireVisible(treeId, personId, userId);
		return photos.findAllOfPerson(treeId, personId);
	}

	/** One photo, for someone who may see it. The file is reached only through this. */
	Photo photo(long id, Long userId) {
		long treeId = photos.findTreeId(id).orElseThrow(() -> TreeAccess.missing(userId));
		Photo photo = photos.findInTree(treeId, id).orElseThrow(() -> TreeAccess.missing(userId));
		requireVisible(treeId, photo.getPersonId(), userId);
		return photo;
	}

	/** Photos of living people, children above all, are only for the owner and moderators. */
	private void requireVisible(long treeId, long personId, Long userId) {
		if (!access.view(treeId, userId).viewer().seesEverything() && people.living(treeId, personId)) {
			throw TreeAccess.missing(userId);
		}
	}

	Photo add(long personId, long userId, byte[] upload, Details details) {
		long treeId = people.treeOf(personId);
		access.own(treeId, userId); // before doing any work for a stranger
		limiter.check("photo", String.valueOf(userId), UPLOADS_PER_HOUR, Duration.ofHours(1));
		requireValid(treeId, personId, details);
		Processed processed = processor.process(upload);

		String key = UUID.randomUUID().toString().replace("-", "");
		cleanup.expect(key);
		try {
			storage.save(key, Size.FULL, processed.full());
			storage.save(key, Size.THUMB, processed.thumb());
		} catch (IOException e) {
			throw new UncheckedIOException(e);
		}
		return transaction.execute(tx -> {
			access.lockForChange(treeId, userId);
			people.birthOf(treeId, personId); // they may have been deleted meanwhile
			if (details.profile()) {
				photos.clearProfile(personId);
			}
			Photo photo = new Photo(treeId, personId, key, processed.width(), processed.height(), clock.instant());
			describe(photo, details);
			photos.saveAndFlush(photo);
			cleanup.keep(key);
			audit.record(userId, treeId, "PHOTO", photo.getId(), Action.CREATE, List.of());
			return photo;
		});
	}

	Photo update(long id, long userId, int version, Details details) {
		long treeId = treeOf(id);
		return transaction.execute(tx -> {
			access.lockForChange(treeId, userId);
			Photo photo = photos.findInTree(treeId, id).orElseThrow(ApiException::notFound);
			if (photo.getVersion() != version) {
				throw ApiException.stale();
			}
			requireValid(treeId, photo.getPersonId(), details);
			if (details.profile() && !photo.isProfile()) {
				photos.clearProfile(photo.getPersonId());
				photo = photos.findInTree(treeId, id).orElseThrow(ApiException::notFound);
			}
			describe(photo, details);
			photos.saveAndFlush(photo);
			audit.record(userId, treeId, "PHOTO", id, Action.UPDATE, List.of("details"));
			return photo;
		});
	}

	void delete(long id, long userId) {
		long treeId = treeOf(id);
		transaction.executeWithoutResult(tx -> {
			access.lockForChange(treeId, userId);
			Photo photo = photos.findInTree(treeId, id).orElseThrow(ApiException::notFound);
			photos.delete(photo);
			photos.flush();
			cleanup.deleteAfterCommit(List.of(photo.getStorageKey()));
			audit.record(userId, treeId, "PHOTO", id, Action.DELETE, List.of());
		});
	}

	/** A corrected birth date must still fit the photos. */
	@EventListener
	@Transactional(propagation = Propagation.MANDATORY)
	public void on(PersonChanged event) {
		PartialDate birth = people.birthOf(event.treeId(), event.personId());
		photos.findAllOfPerson(event.treeId(), event.personId()).forEach(photo -> requireAfterBirth(photo.getTaken(), birth));
	}

	@EventListener
	@Transactional(propagation = Propagation.MANDATORY)
	public void on(PersonCleared event) {
		deleteWhere("person_id = ?", event.personId());
	}

	@EventListener
	@Transactional(propagation = Propagation.MANDATORY)
	public void on(TreeDeleted event) {
		deleteWhere("tree_id = ?", event.treeId());
	}

	private void deleteWhere(String condition, long id) {
		cleanup.deleteAfterCommit(
				db.sql("SELECT storage_key FROM photo WHERE " + condition + " FOR UPDATE").param(id).query(String.class).list());
		db.sql("DELETE FROM photo WHERE " + condition).param(id).update();
	}

	/** A photo can be from after someone's death, such as a memorial, but not from before their birth. */
	private void requireValid(long treeId, long personId, Details details) {
		PartialDate taken = PartialDate.orUnknown(details.taken());
		if (!taken.wellFormed()) {
			throw ApiException.invalidField("taken", "That date does not exist or is incomplete.");
		}
		if (taken.known() && taken.earliest().isAfter(LocalDate.now(clock.withZone(INDIA)))) {
			throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "PHOTO_IN_FUTURE", "This date is in the future.");
		}
		requireAfterBirth(taken, people.birthOf(treeId, personId));
	}

	private static void requireAfterBirth(PartialDate taken, PartialDate birth) {
		if (taken.certainlyBefore(birth)) {
			throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "PHOTO_BEFORE_BIRTH",
					"A photo cannot be from before the person was born.");
		}
	}

	private static void describe(Photo photo, Details details) {
		String caption = details.caption() == null || details.caption().isBlank() ? null : details.caption().strip();
		photo.describe(caption, PartialDate.orUnknown(details.taken()), details.lifeStage(), details.profile());
	}

	private long treeOf(long photoId) {
		return photos.findTreeId(photoId).orElseThrow(ApiException::notFound);
	}
}
