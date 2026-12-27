package in.bihartree.person;

import java.util.List;

/**
 * Builds every response about people. Only owners can open a tree for now, and they see
 * everything. Phase 5 adds the reduced views for other people here.
 */
final class PersonView {

	record PersonResponse(long id, int version, PersonDetails details, Long photoId) {
	}

	record PartnershipResponse(long id, int version, long partner1Id, Long partner2Id, PartnershipDetails details) {
	}

	record ParentLinkResponse(long id, long parentId, long childId, ParentChild.Type type, Long partnershipId) {
	}

	record GraphResponse(List<PersonResponse> people, List<PartnershipResponse> partnerships,
			List<ParentLinkResponse> parentLinks) {
	}

	private PersonView() {
	}

	static PersonResponse of(Person person) {
		return new PersonResponse(person.getId(), person.getVersion(), person.getDetails(), person.getPhotoId());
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
