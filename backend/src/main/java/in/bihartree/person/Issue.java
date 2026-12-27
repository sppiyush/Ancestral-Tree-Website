package in.bihartree.person;

import java.util.List;

/** Something wrong or unlikely, and who it concerns. */
record Issue(Kind kind, List<Long> people) {

	enum Kind {
		// Impossible: never saved
		DATE_IN_FUTURE(true, "This date is in the future."),
		DEATH_BEFORE_BIRTH(true, "The death is before the birth."),
		OWN_ANCESTOR(true, "This would make someone their own ancestor."),
		THIRD_BIOLOGICAL_PARENT(true, "Someone cannot have more than two biological parents."),
		CHILD_BEFORE_PARENT(true, "The child was born before the biological parent."),
		CHILD_AFTER_MOTHERS_DEATH(true, "The child was born after the biological mother died."),
		PARTNERSHIP_ENDS_BEFORE_START(true, "The marriage ends before it begins."),
		MARRIED_BEFORE_BIRTH(true, "The marriage is before a partner's birth."),
		ALREADY_PARTNERS(true, "These two are already recorded as partners."),
		// Unlikely: saved when the user confirms
		YOUNG_PARENT(false, "A parent was under 13 when the child was born."),
		OLDER_MOTHER(false, "The mother was over 55 when the child was born."),
		OLDER_FATHER(false, "The father was over 80 when the child was born."),
		CHILD_LONG_AFTER_FATHERS_DEATH(false, "The child was born more than 10 months after the father died."),
		VERY_LONG_LIFE(false, "This would be a life of more than 110 years."),
		YOUNG_MARRIAGE(false, "A partner was under 13 at the marriage."),
		CLOSE_RELATIVES(false, "The partners are closely related by birth."),
		POSSIBLE_DUPLICATE(false, "These two may be the same person.");

		final boolean impossible;
		final String message;

		Kind(boolean impossible, String message) {
			this.impossible = impossible;
			this.message = message;
		}
	}

	static Issue of(Kind kind, long... people) {
		return new Issue(kind, java.util.Arrays.stream(people).sorted().boxed().toList());
	}
}
