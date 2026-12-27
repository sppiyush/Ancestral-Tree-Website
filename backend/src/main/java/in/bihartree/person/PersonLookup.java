package in.bihartree.person;

import in.bihartree.common.ApiException;
import org.springframework.stereotype.Component;

/** What other features may ask about a person. It checks nothing: always ask TreeAccess about the tree first. */
@Component
public class PersonLookup {

	private final PersonRepository people;

	PersonLookup(PersonRepository people) {
		this.people = people;
	}

	public long treeOf(long personId) {
		return people.findTreeId(personId).orElseThrow(ApiException::notFound);
	}

	public PartialDate birthOf(long treeId, long personId) {
		return people.findInTree(treeId, personId).orElseThrow(ApiException::notFound).getDetails().birth();
	}
}
