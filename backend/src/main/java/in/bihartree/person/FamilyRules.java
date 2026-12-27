package in.bihartree.person;

import in.bihartree.person.Family.Couple;
import in.bihartree.person.Family.Member;
import in.bihartree.person.Family.ParentLink;
import in.bihartree.person.Issue.Kind;
import in.bihartree.person.ParentChild.Type;
import in.bihartree.person.PersonDetails.Gender;
import in.bihartree.person.PersonDetails.LifeStatus;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Finds everything impossible or unlikely in a family. Callers compare the result before and
 * after a change, so people are asked only about what their change caused.
 *
 * Impossible means no reading of the recorded dates could be true. Missing dates never cause an issue.
 */
final class FamilyRules {

	private static final int YOUNGEST = 13;
	private static final int LONGEST_LIFE = 110;

	private final Family family;
	private final LocalDate today;
	private final Map<Long, PersonDetails> people;
	private final Map<Long, List<ParentLink>> parentsOf;
	private final Set<Issue> issues = new LinkedHashSet<>();

	private FamilyRules(Family family, LocalDate today) {
		this.family = family;
		this.today = today;
		this.people = family.members().stream().collect(Collectors.toMap(Member::id, Member::details));
		this.parentsOf = family.links().stream().collect(Collectors.groupingBy(ParentLink::child));
	}

	static Set<Issue> check(Family family, LocalDate today) {
		FamilyRules rules = new FamilyRules(family, today);
		family.members().forEach(rules::checkLife);
		family.links().stream().filter(link -> link.type() == Type.BIOLOGICAL).forEach(rules::checkBirth);
		rules.checkBiologicalParents();
		rules.checkAncestors();
		family.couples().forEach(rules::checkCouple);
		rules.checkRepeatedCouples();
		rules.checkDuplicates();
		return rules.issues;
	}

	private void checkLife(Member member) {
		PersonDetails person = member.details();
		if (inFuture(person.birth()) || inFuture(person.death())) {
			add(Kind.DATE_IN_FUTURE, member.id());
		}
		if (person.death().certainlyBefore(person.birth())) {
			add(Kind.DEATH_BEFORE_BIRTH, member.id());
		}
		PartialDate end = person.lifeStatus() == LifeStatus.LIVING
				? new PartialDate(today.getYear(), today.getMonthValue(), today.getDayOfMonth(), PartialDate.Precision.EXACT)
				: person.death();
		Integer age = age(person.birth(), end);
		if (age != null && age > LONGEST_LIFE) {
			add(Kind.VERY_LONG_LIFE, member.id());
		}
	}

	private void checkBirth(ParentLink link) {
		PersonDetails parent = people.get(link.parent());
		PersonDetails child = people.get(link.child());
		if (child.birth().certainlyBefore(parent.birth())) {
			add(Kind.CHILD_BEFORE_PARENT, link.parent(), link.child());
			return;
		}
		if (parent.death().certainlyBefore(child.birth())) {
			if (parent.gender() == Gender.FEMALE) {
				add(Kind.CHILD_AFTER_MOTHERS_DEATH, link.parent(), link.child());
			} else if (parent.death().latest().plusMonths(10).isBefore(child.birth().earliest())) {
				add(Kind.CHILD_LONG_AFTER_FATHERS_DEATH, link.parent(), link.child());
			}
		}
		Integer age = age(parent.birth(), child.birth());
		if (age == null) {
			return;
		}
		if (age < YOUNGEST) {
			add(Kind.YOUNG_PARENT, link.parent(), link.child());
		} else if (age > 55 && parent.gender() == Gender.FEMALE) {
			add(Kind.OLDER_MOTHER, link.parent(), link.child());
		} else if (age > 80 && parent.gender() == Gender.MALE) {
			add(Kind.OLDER_FATHER, link.parent(), link.child());
		}
	}

	private void checkBiologicalParents() {
		parentsOf.forEach((child, links) -> {
			if (links.stream().filter(link -> link.type() == Type.BIOLOGICAL).count() > 2) {
				add(Kind.THIRD_BIOLOGICAL_PARENT, child);
			}
		});
	}

	/** Removes people with no remaining parents until none are left. Whoever stays is in, or below, a loop. */
	private void checkAncestors() {
		Map<Long, Integer> waitingFor = new HashMap<>();
		people.keySet().forEach(id -> waitingFor.put(id, parentsOf.getOrDefault(id, List.of()).size()));
		Map<Long, List<ParentLink>> childrenOf = family.links().stream().collect(Collectors.groupingBy(ParentLink::parent));
		Deque<Long> ready = new ArrayDeque<>(waitingFor.keySet().stream().filter(id -> waitingFor.get(id) == 0).toList());
		int cleared = 0;
		while (!ready.isEmpty()) {
			cleared++;
			for (ParentLink link : childrenOf.getOrDefault(ready.pop(), List.of())) {
				if (waitingFor.merge(link.child(), -1, Integer::sum) == 0) {
					ready.push(link.child());
				}
			}
		}
		if (cleared < people.size()) {
			add(Kind.OWN_ANCESTOR);
		}
	}

	private void checkCouple(Couple couple) {
		PartnershipDetails details = couple.details();
		if (details.end().certainlyBefore(details.start())) {
			add(Kind.PARTNERSHIP_ENDS_BEFORE_START, partners(couple));
		}
		if (inFuture(details.start()) || inFuture(details.end())) {
			add(Kind.DATE_IN_FUTURE, partners(couple));
		}
		for (long id : partners(couple)) {
			PartialDate birth = people.get(id).birth();
			if (details.start().certainlyBefore(birth)) {
				add(Kind.MARRIED_BEFORE_BIRTH, id);
				continue;
			}
			Integer age = age(birth, details.start());
			if (age != null && age < YOUNGEST) {
				add(Kind.YOUNG_MARRIAGE, id);
			}
		}
		if (couple.partner2() != null && closelyRelated(couple.partner1(), couple.partner2())) {
			add(Kind.CLOSE_RELATIVES, partners(couple));
		}
	}

	private void checkRepeatedCouples() {
		Set<Set<Long>> current = new HashSet<>();
		for (Couple couple : family.couples()) {
			if (couple.partner2() != null && !couple.details().ended()
					&& !current.add(Set.of(couple.partner1(), couple.partner2()))) {
				add(Kind.ALREADY_PARTNERS, partners(couple));
			}
		}
	}

	private void checkDuplicates() {
		Map<Integer, List<Member>> byYear = family.members().stream().filter(m -> m.details().birth().known())
				.collect(Collectors.groupingBy(m -> m.details().birth().year()));
		for (Member member : family.members()) {
			if (!member.details().birth().known()) {
				continue;
			}
			int year = member.details().birth().year();
			for (int near = year; near <= year + 2; near++) {
				for (Member other : byYear.getOrDefault(near, List.of())) {
					boolean alreadyCompared = near == year && other.id() <= member.id();
					if (!alreadyCompared && NameMatch.similar(member.details(), other.details())) {
						add(Kind.POSSIBLE_DUPLICATE, member.id(), other.id());
					}
				}
			}
		}
	}

	/** Parent and child, any direct ancestor, or a shared biological parent. Cousins are not flagged. */
	private boolean closelyRelated(long a, long b) {
		Set<Long> sharedParents = biologicalParents(a);
		sharedParents.retainAll(biologicalParents(b));
		return !sharedParents.isEmpty() || biologicalAncestors(a).contains(b) || biologicalAncestors(b).contains(a);
	}

	private Set<Long> biologicalParents(long id) {
		return parentsOf.getOrDefault(id, List.of()).stream().filter(link -> link.type() == Type.BIOLOGICAL)
				.map(ParentLink::parent).collect(Collectors.toCollection(HashSet::new));
	}

	private Set<Long> biologicalAncestors(long id) {
		Set<Long> found = new HashSet<>();
		Deque<Long> queue = new ArrayDeque<>(List.of(id));
		while (!queue.isEmpty()) {
			biologicalParents(queue.pop()).stream().filter(found::add).forEach(queue::push);
		}
		return found;
	}

	/** Whole years between two dates. When only years are known, simply their difference. */
	private static Integer age(PartialDate from, PartialDate to) {
		if (!from.known() || !to.known()) {
			return null;
		}
		boolean fullDates = from.day() != null && to.day() != null;
		return fullDates ? (int) ChronoUnit.YEARS.between(from.earliest(), to.earliest()) : to.year() - from.year();
	}

	private boolean inFuture(PartialDate date) {
		return date.known() && (date.precision() == PartialDate.Precision.APPROXIMATE
				? date.year() > today.getYear() : date.earliest().isAfter(today));
	}

	private static long[] partners(Couple couple) {
		return couple.partner2() == null ? new long[] { couple.partner1() }
				: new long[] { couple.partner1(), couple.partner2() };
	}

	private void add(Kind kind, long... ids) {
		issues.add(Issue.of(kind, ids));
	}
}
