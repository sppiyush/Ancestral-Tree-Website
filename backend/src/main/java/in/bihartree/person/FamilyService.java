package in.bihartree.person;

import in.bihartree.common.ApiException;
import in.bihartree.person.Family.Couple;
import in.bihartree.person.Family.Member;
import in.bihartree.person.Family.ParentLink;
import in.bihartree.person.ParentChild.Type;
import in.bihartree.person.PersonView.GraphResponse;
import in.bihartree.person.PersonView.PersonResponse;
import in.bihartree.tree.AuditLog;
import in.bihartree.tree.AuditLog.Action;
import in.bihartree.tree.FamilyTree;
import in.bihartree.tree.FamilyTree.Status;
import in.bihartree.tree.TreeAccess;
import in.bihartree.tree.TreeAccess.Viewer;
import java.lang.reflect.RecordComponent;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/** Every change to the people in a tree. */
@Service
class FamilyService {

	enum RelationKind {
		PARENT, PARTNER, CHILD, SIBLING
	}

	/**
	 * How a new person relates to someone already in the tree.
	 *
	 * @param otherPersonId for a child, the other parent; for a parent, the existing parent they were partners with
	 * @param sharedParentIds for a sibling, which parents they share; empty means all of them
	 * @param partnershipId for a partner, an existing partnership whose other partner was unknown
	 */
	record Relation(RelationKind kind, long toPersonId, Type parentType, Long otherPersonId, Set<Long> sharedParentIds,
			Long partnershipId, PartnershipDetails partnership) {
	}

	record IssueResponse(String code, String message, List<IssuePerson> people) {
	}

	record IssuePerson(long id, String name) {
	}

	record Relative(long id, String name) {
	}

	record DeletionImpact(List<Relative> parents, List<Relative> partners, List<Relative> children, long photos,
			boolean splitsFamily) {
	}

	private static final ZoneId INDIA = ZoneId.of("Asia/Kolkata");

	private final PersonRepository people;
	private final PartnershipRepository partnerships;
	private final ParentChildRepository links;
	private final TreeAccess access;
	private final AuditLog audit;
	private final ApplicationEventPublisher events;
	private final TransactionTemplate transaction;
	private final Clock clock;

	FamilyService(PersonRepository people, PartnershipRepository partnerships, ParentChildRepository links,
			TreeAccess access, AuditLog audit, ApplicationEventPublisher events, TransactionTemplate transaction,
			Clock clock) {
		this.people = people;
		this.partnerships = partnerships;
		this.links = links;
		this.access = access;
		this.audit = audit;
		this.events = events;
		this.transaction = transaction;
		this.clock = clock;
	}

	GraphResponse graph(long treeId, Long userId) {
		return graph(treeId, access.view(treeId, userId).viewer());
	}

	GraphResponse graph(long treeId, Viewer viewer) {
		return PersonView.graph(people.findAllInTree(treeId), partnerships.findAllInTree(treeId),
				links.findAllInTree(treeId), viewer, today());
	}

	PersonResponse person(long id, Long userId) {
		long treeId = people.findTreeId(id).orElseThrow(() -> TreeAccess.missing(userId));
		Viewer viewer = access.view(treeId, userId).viewer();
		return PersonView.of(people.findInTree(treeId, id).orElseThrow(ApiException::notFound), viewer, today());
	}

	List<IssueResponse> doubts(long treeId) {
		Family family = load(treeId);
		return describe(List.copyOf(FamilyRules.check(family, today())), family);
	}

	Person addPerson(long treeId, long userId, PersonDetails details, Relation relation, Set<String> accepted) {
		details.requireValid();
		return change(treeId, userId, accepted, () -> {
			Person person = create(treeId, userId, details);
			if (relation != null) {
				relate(treeId, userId, person.getId(), relation);
			}
			return person;
		});
	}

	Person updatePerson(long id, long userId, int version, PersonDetails details, boolean removePhotos,
			Set<String> accepted) {
		details.requireValid();
		long treeId = treeOf(people.findTreeId(id));
		return change(treeId, userId, accepted, () -> {
			Person person = people.findInTree(treeId, id).orElseThrow(ApiException::notFound);
			if (person.getVersion() != version) {
				throw ApiException.stale();
			}
			List<String> changed = changedFields(person.getDetails(), details);
			person.describe(details);
			if (removePhotos) {
				person.forgetReviewedFacts();
				events.publishEvent(new PersonCleared(treeId, id));
			}
			people.flush();
			events.publishEvent(new PersonChanged(treeId, id));
			if (!changed.isEmpty()) {
				audit.record(userId, treeId, "PERSON", id, Action.UPDATE, changed);
			}
			return person;
		});
	}

	DeletionImpact deletionImpact(long id, long userId) {
		long treeId = treeOf(people.findTreeId(id));
		access.own(treeId, userId);
		Family family = load(treeId);
		Map<Long, String> names = names(family);
		Function<List<Long>, List<Relative>> relatives = ids -> ids.stream().filter(Objects::nonNull).distinct()
				.map(relative -> new Relative(relative, names.get(relative))).toList();
		List<Long> partners = new ArrayList<>();
		family.couples().stream().filter(c -> c.partner1() == id || Objects.equals(c.partner2(), id))
				.forEach(c -> partners.add(c.partner1() == id ? c.partner2() : Long.valueOf(c.partner1())));
		return new DeletionImpact(
				relatives.apply(family.links().stream().filter(l -> l.child() == id).map(ParentLink::parent).toList()),
				relatives.apply(partners),
				relatives.apply(family.links().stream().filter(l -> l.parent() == id).map(ParentLink::child).toList()),
				people.countPhotos(id),
				family.members().size() > 1 && family.groups(id) > family.groups(null));
	}

	/** Relatives stay. A partnership stays too when the other partner has children from it. */
	void deletePerson(long id, long userId, int version) {
		long treeId = treeOf(people.findTreeId(id));
		change(treeId, userId, Set.of(), () -> {
			Person person = people.findInTree(treeId, id).orElseThrow(ApiException::notFound);
			if (person.getVersion() != version) {
				throw ApiException.stale();
			}
			List<ParentChild> all = links.findAllInTree(treeId);
			links.deleteAll(all.stream().filter(l -> l.getParentId() == id || l.getChildId() == id).toList());
			links.flush();
			for (Partnership partnership : partnerships.findAllInTree(treeId)) {
				if (!partnership.includes(id)) {
					continue;
				}
				boolean hasChildren = all.stream().anyMatch(l -> l.getParentId() != id && l.getChildId() != id
						&& partnership.getId().equals(l.getPartnershipId()));
				if (hasChildren) {
					partnership.forget(id);
				} else {
					partnerships.delete(partnership);
				}
			}
			partnerships.flush();
			events.publishEvent(new PersonCleared(treeId, id));
			people.delete(person);
			audit.record(userId, treeId, "PERSON", id, Action.DELETE, List.of());
			return null;
		});
	}

	Partnership addPartnership(long treeId, long userId, long partner1, Long partner2, PartnershipDetails details,
			Set<String> accepted) {
		details.requireValid();
		return change(treeId, userId, accepted, () -> createPartnership(treeId, userId, partner1, partner2, details));
	}

	Partnership updatePartnership(long id, long userId, int version, PartnershipDetails details, Set<String> accepted) {
		details.requireValid();
		long treeId = treeOf(partnerships.findTreeId(id));
		return change(treeId, userId, accepted, () -> {
			Partnership partnership = partnerships.findInTree(treeId, id).orElseThrow(ApiException::notFound);
			if (partnership.getVersion() != version) {
				throw ApiException.stale();
			}
			partnership.describe(details);
			audit.record(userId, treeId, "PARTNERSHIP", id, Action.UPDATE, List.of("details"));
			return partnership;
		});
	}

	/** The children keep both parents; only the partnership goes. */
	void deletePartnership(long id, long userId) {
		long treeId = treeOf(partnerships.findTreeId(id));
		change(treeId, userId, Set.of(), () -> {
			Partnership partnership = partnerships.findInTree(treeId, id).orElseThrow(ApiException::notFound);
			links.findAllInTree(treeId).stream().filter(l -> Objects.equals(l.getPartnershipId(), id))
					.forEach(l -> l.describe(l.getType(), null));
			links.flush();
			partnerships.delete(partnership);
			audit.record(userId, treeId, "PARTNERSHIP", id, Action.DELETE, List.of());
			return null;
		});
	}

	ParentChild addParentLink(long treeId, long userId, long parent, long child, Type type, Set<String> accepted) {
		return change(treeId, userId, accepted, () -> {
			ParentChild link = createLink(treeId, userId, parent, child, type, null);
			// When the child's other parent is this parent's partner, the child belongs to that partnership.
			links.findAllInTree(treeId).stream()
					.filter(l -> l.getChildId() == child && l.getParentId() != parent && l.getPartnershipId() == null)
					.forEach(other -> partnershipBetween(treeId, parent, other.getParentId()).ifPresent(id -> {
						link.describe(link.getType(), id);
						other.describe(other.getType(), id);
					}));
			return link;
		});
	}

	ParentChild updateParentLink(long id, long userId, Type type, Set<String> accepted) {
		long treeId = treeOf(links.findTreeId(id));
		return change(treeId, userId, accepted, () -> {
			ParentChild link = links.findInTree(treeId, id).orElseThrow(ApiException::notFound);
			link.describe(type, link.getPartnershipId());
			audit.record(userId, treeId, "PARENT_LINK", id, Action.UPDATE, List.of("type"));
			return link;
		});
	}

	void deleteParentLink(long id, long userId) {
		long treeId = treeOf(links.findTreeId(id));
		change(treeId, userId, Set.of(), () -> {
			links.delete(links.findInTree(treeId, id).orElseThrow(ApiException::notFound));
			audit.record(userId, treeId, "PARENT_LINK", id, Action.DELETE, List.of());
			return null;
		});
	}

	/**
	 * Makes the change, then checks the whole family. Anything impossible, or unlikely and not
	 * yet confirmed, throws, which undoes the change.
	 */
	private <T> T change(long treeId, long userId, Set<String> accepted, Supplier<T> mutation) {
		return transaction.execute(tx -> {
			FamilyTree tree = access.lockForChange(treeId, userId);
			LocalDate today = today();
			Set<Issue> before = FamilyRules.check(load(treeId), today);
			T result = mutation.get();
			people.flush();
			Family after = load(treeId);
			List<Issue> caused = FamilyRules.check(after, today).stream().filter(issue -> !before.contains(issue)).toList();
			List<Issue> impossible = caused.stream().filter(issue -> issue.kind().impossible).toList();
			if (!impossible.isEmpty()) {
				throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "IMPOSSIBLE", "These details cannot be right.",
						Map.of("issues", describe(impossible, after)));
			}
			List<Issue> unconfirmed = caused.stream().filter(issue -> !accepted.contains(issue.kind().name())).toList();
			if (!unconfirmed.isEmpty()) {
				throw new ApiException(HttpStatus.CONFLICT, "NEEDS_CONFIRMATION", "Please check these details before saving.",
						Map.of("issues", describe(unconfirmed, after)));
			}
			tree.familyChanged();
			if (tree.getStatus() == Status.VERIFIED) {
				List<ParentChild> all = links.findAllInTree(treeId);
				people.findAllInTree(treeId).forEach(person -> person.compareWithReview(ReviewFacts.of(person, all).asText()));
			}
			return result;
		});
	}

	private LocalDate today() {
		return LocalDate.now(clock.withZone(INDIA));
	}

	private void relate(long treeId, long userId, long newId, Relation relation) {
		long existing = member(treeId, relation.toPersonId());
		Type type = relation.parentType() == null ? Type.BIOLOGICAL : relation.parentType();
		PartnershipDetails details = relation.partnership() == null ? PartnershipDetails.NOTHING_KNOWN : relation.partnership();
		details.requireValid();
		switch (relation.kind()) {
			case PARTNER -> {
				if (relation.partnershipId() == null) {
					createPartnership(treeId, userId, existing, newId, details);
				} else {
					nameUnknownPartner(treeId, userId, relation.partnershipId(), existing, newId, details);
				}
			}
			case PARENT -> addParent(treeId, userId, newId, existing, type, relation.otherPersonId(), details);
			case CHILD -> {
				Long other = relation.otherPersonId() == null ? null : member(treeId, relation.otherPersonId());
				Long partnership = other == null ? null : partnershipBetween(treeId, existing, other).orElse(null);
				createLink(treeId, userId, existing, newId, type, partnership);
				if (other != null) {
					// A stepchild's other parent is the one they came with.
					createLink(treeId, userId, other, newId, type == Type.STEP ? Type.BIOLOGICAL : type, partnership);
				}
			}
			case SIBLING -> addSibling(treeId, userId, newId, existing, relation.sharedParentIds());
		}
	}

	private void addParent(long treeId, long userId, long newId, long child, Type type, Long partner,
			PartnershipDetails details) {
		if (partner == null) {
			createLink(treeId, userId, newId, child, type, null);
			return;
		}
		ParentChild otherLink = parentsOf(treeId, child).stream().filter(l -> l.getParentId().equals(partner)).findFirst()
				.orElseThrow(ApiException::notFound);
		Partnership unknown = otherLink.getPartnershipId() == null ? null
				: partnerships.findInTree(treeId, otherLink.getPartnershipId())
						.filter(p -> p.getPartner2Id() == null).orElse(null);
		long partnershipId;
		if (unknown == null) {
			partnershipId = createPartnership(treeId, userId, partner, newId, details).getId();
		} else {
			nameUnknownPartner(treeId, userId, unknown.getId(), partner, newId, details);
			partnershipId = unknown.getId();
		}
		otherLink.describe(otherLink.getType(), partnershipId);
		createLink(treeId, userId, newId, child, type, partnershipId);
	}

	private void addSibling(long treeId, long userId, long newId, long existing, Set<Long> sharedIds) {
		List<ParentChild> parents = parentsOf(treeId, existing);
		if (parents.isEmpty()) {
			// Someone has to connect them. The parent can be filled in later.
			long parent = create(treeId, userId, PersonDetails.NOTHING_KNOWN).getId();
			createLink(treeId, userId, parent, existing, Type.BIOLOGICAL, null);
			createLink(treeId, userId, parent, newId, Type.BIOLOGICAL, null);
			return;
		}
		List<ParentChild> shared = sharedIds == null || sharedIds.isEmpty() ? parents
				: parents.stream().filter(l -> sharedIds.contains(l.getParentId())).toList();
		if (shared.isEmpty()) {
			throw ApiException.notFound();
		}
		boolean allShared = shared.size() == parents.size();
		shared.forEach(l -> createLink(treeId, userId, l.getParentId(), newId, l.getType(),
				allShared ? l.getPartnershipId() : null));
	}

	private void nameUnknownPartner(long treeId, long userId, long partnershipId, long existing, long newId,
			PartnershipDetails details) {
		Partnership partnership = partnerships.findInTree(treeId, partnershipId)
				.filter(p -> p.includes(existing) && p.getPartner2Id() == null).orElseThrow(ApiException::notFound);
		partnership.nameUnknownPartner(newId);
		if (!details.equals(PartnershipDetails.NOTHING_KNOWN)) {
			partnership.describe(details);
		}
		audit.record(userId, treeId, "PARTNERSHIP", partnershipId, Action.UPDATE, List.of("partner"));
	}

	private Person create(long treeId, long userId, PersonDetails details) {
		Person person = people.saveAndFlush(new Person(treeId, details));
		audit.record(userId, treeId, "PERSON", person.getId(), Action.CREATE, List.of());
		return person;
	}

	private Partnership createPartnership(long treeId, long userId, long partner1, Long partner2, PartnershipDetails details) {
		member(treeId, partner1);
		if (partner2 != null && member(treeId, partner2) == partner1) {
			throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "SAME_PERSON", "Please choose two different people.");
		}
		Partnership partnership = partnerships.saveAndFlush(new Partnership(treeId, partner1, partner2, details));
		audit.record(userId, treeId, "PARTNERSHIP", partnership.getId(), Action.CREATE, List.of());
		return partnership;
	}

	private ParentChild createLink(long treeId, long userId, long parent, long child, Type type, Long partnershipId) {
		member(treeId, parent);
		member(treeId, child);
		if (parent == child) {
			throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "SAME_PERSON", "Please choose two different people.");
		}
		if (parentsOf(treeId, child).stream().anyMatch(l -> l.getParentId() == parent)) {
			throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "ALREADY_PARENT", "This parent is already recorded.");
		}
		ParentChild link = links.saveAndFlush(new ParentChild(treeId, parent, child, type, partnershipId));
		audit.record(userId, treeId, "PARENT_LINK", link.getId(), Action.CREATE, List.of());
		return link;
	}

	private List<ParentChild> parentsOf(long treeId, long child) {
		return links.findAllInTree(treeId).stream().filter(l -> l.getChildId() == child).toList();
	}

	/** The newest partnership between two people, if there is one. */
	private Optional<Long> partnershipBetween(long treeId, long a, long b) {
		return partnerships.findAllInTree(treeId).stream().filter(p -> p.includes(a) && p.includes(b))
				.map(Partnership::getId).max(Long::compare);
	}

	private long member(long treeId, long id) {
		return people.findInTree(treeId, id).orElseThrow(ApiException::notFound).getId();
	}

	private static long treeOf(Optional<Long> treeId) {
		return treeId.orElseThrow(ApiException::notFound);
	}

	private Family load(long treeId) {
		return new Family(
				people.findAllInTree(treeId).stream().map(p -> new Member(p.getId(), p.getDetails())).toList(),
				partnerships.findAllInTree(treeId).stream()
						.map(p -> new Couple(p.getId(), p.getPartner1Id(), p.getPartner2Id(), p.getDetails())).toList(),
				links.findAllInTree(treeId).stream()
						.map(l -> new ParentLink(l.getParentId(), l.getChildId(), l.getType())).toList());
	}

	private static List<IssueResponse> describe(List<Issue> issues, Family family) {
		Map<Long, String> names = names(family);
		return issues.stream().map(issue -> new IssueResponse(issue.kind().name(), issue.kind().message,
				issue.people().stream().map(id -> new IssuePerson(id, names.get(id))).toList())).toList();
	}

	private static Map<Long, String> names(Family family) {
		return family.members().stream().filter(m -> m.details().anyName() != null)
				.collect(Collectors.toMap(Member::id, m -> m.details().anyName()));
	}

	private static List<String> changedFields(PersonDetails before, PersonDetails after) {
		List<String> changed = new ArrayList<>();
		for (RecordComponent field : PersonDetails.class.getRecordComponents()) {
			try {
				if (!Objects.equals(field.getAccessor().invoke(before), field.getAccessor().invoke(after))) {
					changed.add(field.getName());
				}
			} catch (ReflectiveOperationException e) {
				throw new IllegalStateException(e);
			}
		}
		return changed;
	}
}
