package in.bihartree.person;

import java.util.Comparator;
import java.util.List;
import tools.jackson.databind.json.JsonMapper;

/** What a moderator reviews about a person. If any of it changes, they go back for review. */
record ReviewFacts(String nameEn, String nameHi, PartialDate birth, PartialDate death, List<Parent> parents) {

	record Parent(long id, ParentChild.Type type) {
	}

	static ReviewFacts of(Person person, List<ParentChild> links) {
		PersonDetails details = person.getDetails();
		return new ReviewFacts(details.nameEn(), details.nameHi(), details.birth(), details.death(),
				links.stream().filter(link -> link.getChildId().equals(person.getId()))
						.map(link -> new Parent(link.getParentId(), link.getType()))
						.sorted(Comparator.comparingLong(Parent::id)).toList());
	}

	/** The same facts always give the same text, so two texts can be compared. */
	String asText() {
		return JsonMapper.shared().writeValueAsString(this);
	}

	static ReviewFacts read(String text) {
		return text == null ? null : JsonMapper.shared().readValue(text, ReviewFacts.class);
	}
}
