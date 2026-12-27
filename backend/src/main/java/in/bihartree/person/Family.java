package in.bihartree.person;

import in.bihartree.person.ParentChild.Type;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Everyone in one tree and how they are related, as plain data the rules can examine. */
record Family(List<Member> members, List<Couple> couples, List<ParentLink> links) {

	record Member(long id, PersonDetails details) {
	}

	record Couple(long id, long partner1, Long partner2, PartnershipDetails details) {
	}

	record ParentLink(long parent, long child, Type type) {
	}

	/** How many separate groups remain when nobody in one group is related to anyone in another. */
	int groups(Long without) {
		Map<Long, List<Long>> neighbours = new HashMap<>();
		members.stream().map(Member::id).filter(id -> !id.equals(without)).forEach(id -> neighbours.put(id, new ArrayList<>()));
		couples.forEach(c -> join(neighbours, c.partner1(), c.partner2()));
		links.forEach(l -> join(neighbours, l.parent(), l.child()));
		Set<Long> seen = new HashSet<>();
		int groups = 0;
		for (Long start : neighbours.keySet()) {
			if (!seen.add(start)) {
				continue;
			}
			groups++;
			Deque<Long> queue = new ArrayDeque<>(List.of(start));
			while (!queue.isEmpty()) {
				neighbours.get(queue.pop()).stream().filter(seen::add).forEach(queue::push);
			}
		}
		return groups;
	}

	private static void join(Map<Long, List<Long>> neighbours, Long a, Long b) {
		if (b != null && neighbours.containsKey(a) && neighbours.containsKey(b)) {
			neighbours.get(a).add(b);
			neighbours.get(b).add(a);
		}
	}
}
