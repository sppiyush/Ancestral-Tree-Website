package in.bihartree.person;

import in.bihartree.common.ApiException;
import java.util.List;
import org.springframework.stereotype.Component;

/** What the review feature needs from people. It checks nothing: always ask TreeAccess about the tree first. */
@Component
public class PersonReview {

	/** @param before the facts as last reviewed, or null for someone new */
	public record Waiting(long personId, Object before) {
	}

	private final PersonRepository people;
	private final ParentChildRepository links;
	private final FamilyService family;

	PersonReview(PersonRepository people, ParentChildRepository links, FamilyService family) {
		this.people = people;
		this.links = links;
		this.family = family;
	}

	public void approveEveryone(long treeId) {
		List<ParentChild> all = links.findAllInTree(treeId);
		people.findAllInTree(treeId).forEach(person -> person.approve(ReviewFacts.of(person, all).asText()));
	}

	public void approve(long treeId, long personId) {
		Person person = people.findInTree(treeId, personId).filter(Person::needsReview).orElseThrow(ApiException::stale);
		person.approve(ReviewFacts.of(person, links.findAllInTree(treeId)).asText());
	}

	public List<Waiting> waiting(long treeId) {
		return people.findAllInTree(treeId).stream().filter(Person::needsReview)
				.map(person -> new Waiting(person.getId(), ReviewFacts.read(person.getVerifiedFacts()))).toList();
	}

	/** Unlikely facts the owner confirmed, for the moderator to look at. */
	public List<?> doubts(long treeId) {
		return family.doubts(treeId);
	}
}
