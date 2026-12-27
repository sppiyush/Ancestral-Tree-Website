package in.bihartree.person;

import in.bihartree.person.PersonDetails.LifeStatus;
import in.bihartree.tree.TreeAccess.Viewer;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Builds every response about people. Owners and moderators see everything. For anyone else a
 * living person is only a place in the tree: no name, gender, dates, photos or relationship
 * details, including on the relationships they share with someone who has died.
 */
final class PersonView {

	/** @param hidden true when this is a living person whose details were left out */
	record PersonResponse(long id, int version, PersonDetails details, Long photoId, String reviewState, boolean hidden) {
	}

	record PartnershipResponse(long id, int version, long partner1Id, Long partner2Id, PartnershipDetails details) {
	}

	/** @param type null when it is left out because one of the two is living */
	record ParentLinkResponse(long id, long parentId, long childId, ParentChild.Type type, Long partnershipId) {
	}

	record GraphResponse(List<PersonResponse> people, List<PartnershipResponse> partnerships,
			List<ParentLinkResponse> parentLinks) {
	}

	private static final int LONGEST_LIFE = 110;
	private static final PersonDetails ONLY_LIVING =
			new PersonDetails(null, null, null, null, null, null, null, LifeStatus.LIVING, null, null, null);

	private PersonView() {
	}

	/** Someone whose status is unknown counts as living, unless they were born too long ago. */
	static boolean living(PersonDetails details, LocalDate today) {
		return switch (details.lifeStatus()) {
			case LIVING -> true;
			case DECEASED -> false;
			case UNKNOWN -> !details.birth().known()
					|| !details.birth().latest().plusYears(LONGEST_LIFE).isBefore(today);
		};
	}

	static GraphResponse graph(List<Person> people, List<Partnership> partnerships, List<ParentChild> links,
			Viewer viewer, LocalDate today) {
		Set<Long> hidden = new HashSet<>();
		if (!viewer.seesEverything()) {
			people.stream().filter(person -> living(person.getDetails(), today)).map(Person::getId).forEach(hidden::add);
		}
		return new GraphResponse(
				people.stream().map(person -> of(person, viewer, today)).toList(),
				partnerships.stream().map(PersonView::of)
						.map(p -> hidden.contains(p.partner1Id()) || hidden.contains(p.partner2Id())
								? new PartnershipResponse(p.id(), 0, p.partner1Id(), p.partner2Id(), PartnershipDetails.NOTHING_KNOWN) : p)
						.toList(),
				links.stream().map(PersonView::of)
						.map(l -> hidden.contains(l.parentId()) || hidden.contains(l.childId())
								? new ParentLinkResponse(l.id(), l.parentId(), l.childId(), null, l.partnershipId()) : l)
						.toList());
	}

	static PersonResponse of(Person person, Viewer viewer, LocalDate today) {
		if (viewer.seesEverything()) {
			return of(person);
		}
		if (living(person.getDetails(), today)) {
			return new PersonResponse(person.getId(), 0, ONLY_LIVING, null, null, true);
		}
		return new PersonResponse(person.getId(), person.getVersion(), person.getDetails().withoutGotra(),
				person.getPhotoId(), person.getReviewState().name(), false);
	}

	/** Everything, for the owner who has just made a change. */
	static PersonResponse of(Person person) {
		return new PersonResponse(person.getId(), person.getVersion(), person.getDetails(), person.getPhotoId(),
				person.getReviewState().name(), false);
	}

	static PartnershipResponse of(Partnership partnership) {
		return new PartnershipResponse(partnership.getId(), partnership.getVersion(), partnership.getPartner1Id(),
				partnership.getPartner2Id(), partnership.getDetails());
	}

	static ParentLinkResponse of(ParentChild link) {
		return new ParentLinkResponse(link.getId(), link.getParentId(), link.getChildId(), link.getType(),
				link.getPartnershipId());
	}
}
