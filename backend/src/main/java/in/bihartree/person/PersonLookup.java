package in.bihartree.person;

import in.bihartree.common.ApiException;
import in.bihartree.tree.TreeAccess;
import in.bihartree.tree.TreeAccess.Viewer;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import org.springframework.stereotype.Component;

/** What other features may ask about a person. It checks nothing: always ask TreeAccess about the tree first. */
@Component
public class PersonLookup {

	private final PersonRepository people;
	private final FamilyService family;
	private final Clock clock;

	PersonLookup(PersonRepository people, FamilyService family, Clock clock) {
		this.people = people;
		this.family = family;
		this.clock = clock;
	}

	public long treeOf(long personId) {
		return people.findTreeId(personId).orElseThrow(ApiException::notFound);
	}

	/** @param userId null for someone who is not logged in */
	public long treeOf(long personId, Long userId) {
		return people.findTreeId(personId).orElseThrow(() -> TreeAccess.missing(userId));
	}

	public boolean living(long treeId, long personId) {
		return PersonView.living(people.findInTree(treeId, personId).orElseThrow(ApiException::notFound).getDetails(),
				LocalDate.now(clock.withZone(ZoneId.of("Asia/Kolkata"))));
	}

	/** The whole family as its owner sees it, for an export. */
	public Object everythingIn(long treeId) {
		return family.graph(treeId, Viewer.OWNER);
	}

	public PartialDate birthOf(long treeId, long personId) {
		return people.findInTree(treeId, personId).orElseThrow(ApiException::notFound).getDetails().birth();
	}
}
