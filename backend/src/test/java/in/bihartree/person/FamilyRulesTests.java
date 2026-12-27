package in.bihartree.person;

import static in.bihartree.person.PartialDate.Precision.APPROXIMATE;
import static in.bihartree.person.PartialDate.Precision.EXACT;
import static in.bihartree.person.PartialDate.Precision.YEAR;
import static org.assertj.core.api.Assertions.assertThat;

import in.bihartree.person.Family.Couple;
import in.bihartree.person.Family.Member;
import in.bihartree.person.Family.ParentLink;
import in.bihartree.person.Issue.Kind;
import in.bihartree.person.ParentChild.Type;
import in.bihartree.person.PersonDetails.Gender;
import in.bihartree.person.PersonDetails.LifeStatus;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class FamilyRulesTests {

	private final List<Member> members = new ArrayList<>();
	private final List<Couple> couples = new ArrayList<>();
	private final List<ParentLink> links = new ArrayList<>();

	@Test
	void unknownDatesNeverCauseIssues() {
		person(1, "Ram", Gender.MALE, null, null);
		person(2, "Sita", Gender.FEMALE, null, null);
		person(3, null, Gender.UNKNOWN, year(1950), null);
		couples.add(new Couple(1, 1, 2L, PartnershipDetails.NOTHING_KNOWN));
		parent(1, 3, Type.BIOLOGICAL);
		parent(2, 3, Type.BIOLOGICAL);
		assertThat(kinds()).isEmpty();
	}

	@Test
	void deathBeforeBirthIsImpossibleOnlyWhenCertain() {
		person(1, "A", Gender.MALE, year(1950), year(1949));
		assertThat(kinds()).containsExactly(Kind.DEATH_BEFORE_BIRTH);
		members.clear();
		person(1, "A", Gender.MALE, year(1950), year(1950));
		assertThat(kinds()).isEmpty();
		members.clear();
		person(1, "A", Gender.MALE, about(1950), year(1945));
		assertThat(kinds()).isEmpty();
		members.clear();
		person(1, "A", Gender.MALE, about(1950), year(1930));
		assertThat(kinds()).containsExactly(Kind.DEATH_BEFORE_BIRTH);
	}

	@Test
	void exactDatesAreComparedToTheDay() {
		person(1, "A", Gender.MALE, exact(1950, 5, 2), exact(1950, 5, 1));
		assertThat(kinds()).containsExactly(Kind.DEATH_BEFORE_BIRTH);
	}

	@Test
	void nobodyIsTheirOwnAncestorThroughAnyKindOfParent() {
		person(1, "A", Gender.MALE, null, null);
		person(2, "B", Gender.MALE, null, null);
		person(3, "C", Gender.MALE, null, null);
		parent(1, 2, Type.BIOLOGICAL);
		parent(2, 3, Type.ADOPTED);
		assertThat(kinds()).isEmpty();
		parent(3, 1, Type.STEP);
		assertThat(kinds()).containsExactly(Kind.OWN_ANCESTOR);
	}

	@Test
	void thirdBiologicalParentIsImpossibleButAdoptiveParentsAreFine() {
		for (int id = 1; id <= 5; id++) {
			person(id, null, Gender.UNKNOWN, null, null);
		}
		parent(1, 5, Type.BIOLOGICAL);
		parent(2, 5, Type.BIOLOGICAL);
		parent(3, 5, Type.ADOPTED);
		assertThat(kinds()).isEmpty();
		parent(4, 5, Type.BIOLOGICAL);
		assertThat(kinds()).containsExactly(Kind.THIRD_BIOLOGICAL_PARENT);
	}

	@ParameterizedTest
	@CsvSource({ "MALE,1950,1940,CHILD_BEFORE_PARENT", "MALE,1950,1962,YOUNG_PARENT", "MALE,1950,1963,",
			"FEMALE,1900,1955,", "FEMALE,1900,1956,OLDER_MOTHER", "MALE,1900,1956,", "MALE,1900,1981,OLDER_FATHER" })
	void parentAgesAreChecked(Gender gender, int parentBorn, int childBorn, Kind expected) {
		person(1, "Parent", gender, year(parentBorn), null);
		person(2, "Child", Gender.FEMALE, year(childBorn), null);
		parent(1, 2, Type.BIOLOGICAL);
		assertThat(kinds()).isEqualTo(expected == null ? List.of() : List.of(expected));
		links.clear();
		parent(1, 2, Type.ADOPTED);
		assertThat(kinds()).isEmpty();
	}

	@Test
	void aFatherCanDieBeforeTheBirthButAMotherCannot() {
		person(1, "Father", Gender.MALE, year(1920), exact(1950, 1, 1));
		person(2, "Mother", Gender.FEMALE, year(1920), exact(1950, 1, 1));
		person(3, "Child", Gender.MALE, exact(1950, 6, 1), null);
		parent(1, 3, Type.BIOLOGICAL);
		assertThat(kinds()).isEmpty();
		parent(2, 3, Type.BIOLOGICAL);
		assertThat(kinds()).containsExactly(Kind.CHILD_AFTER_MOTHERS_DEATH);
		links.clear();
		person(4, "Later", Gender.MALE, exact(1951, 6, 1), null);
		parent(1, 4, Type.BIOLOGICAL);
		assertThat(kinds()).containsExactly(Kind.CHILD_LONG_AFTER_FATHERS_DEATH);
	}

	@Test
	void marriagesAreChecked() {
		person(1, "A", Gender.MALE, year(1950), null);
		person(2, "B", Gender.FEMALE, year(1955), null);
		couples.add(new Couple(1, 1, 2L, new PartnershipDetails(year(1965), null, null)));
		assertThat(kinds()).containsExactly(Kind.YOUNG_MARRIAGE);
		couples.set(0, new Couple(1, 1, 2L, new PartnershipDetails(year(1952), null, null)));
		assertThat(kinds()).containsExactlyInAnyOrder(Kind.YOUNG_MARRIAGE, Kind.MARRIED_BEFORE_BIRTH);
		couples.set(0, new Couple(1, 1, 2L, new PartnershipDetails(year(1980), year(1979), null)));
		assertThat(kinds()).containsExactly(Kind.PARTNERSHIP_ENDS_BEFORE_START);
	}

	@Test
	void theSameCoupleCanMarryAgainOnlyAfterTheFirstMarriageEnded() {
		person(1, "A", Gender.MALE, null, null);
		person(2, "B", Gender.FEMALE, null, null);
		couples.add(new Couple(1, 1, 2L, new PartnershipDetails(null, null, PartnershipDetails.EndReason.DIVORCE)));
		couples.add(new Couple(2, 2, 1L, PartnershipDetails.NOTHING_KNOWN));
		assertThat(kinds()).isEmpty();
		couples.add(new Couple(3, 1, 2L, PartnershipDetails.NOTHING_KNOWN));
		assertThat(kinds()).containsExactly(Kind.ALREADY_PARTNERS);
	}

	@Test
	void siblingsWhoMarryAreFlaggedButCousinsAreNot() {
		for (int id = 1; id <= 5; id++) {
			person(id, null, Gender.UNKNOWN, null, null);
		}
		parent(1, 2, Type.BIOLOGICAL);
		parent(1, 3, Type.BIOLOGICAL);
		parent(2, 4, Type.BIOLOGICAL);
		parent(3, 5, Type.BIOLOGICAL);
		couples.add(new Couple(1, 4, 5L, PartnershipDetails.NOTHING_KNOWN));
		assertThat(kinds()).isEmpty();
		couples.add(new Couple(2, 2, 3L, PartnershipDetails.NOTHING_KNOWN));
		assertThat(kinds()).containsExactly(Kind.CLOSE_RELATIVES);
	}

	@Test
	void likelyDuplicatesNeedASimilarNameAndBirthYear() {
		person(1, "Seeta Devi", Gender.FEMALE, year(1930), null);
		person(2, "Sita Devi", Gender.FEMALE, about(1931), null);
		person(3, "Sita Devi", Gender.FEMALE, year(1960), null);
		person(4, "Sita Devi", Gender.FEMALE, null, null);
		person(5, "Gita Devi", Gender.FEMALE, year(1930), null);
		assertThat(FamilyRules.check(family(), TODAY)).containsExactly(Issue.of(Kind.POSSIBLE_DUPLICATE, 1, 2));
	}

	@Test
	void futureDatesAndVeryLongLives() {
		person(1, "A", Gender.MALE, year(2030), null);
		person(2, "B", Gender.MALE, year(1800), year(1915));
		members.add(new Member(3, new PersonDetails("C", null, null, year(1900), null, null, null, LifeStatus.LIVING, null, null, null)));
		assertThat(kinds()).containsExactly(Kind.DATE_IN_FUTURE, Kind.VERY_LONG_LIFE, Kind.VERY_LONG_LIFE);
	}

	@Test
	void datesMustExistAndMatchTheirPrecision() {
		assertThat(exact(1950, 2, 30).wellFormed()).isFalse();
		assertThat(new PartialDate(1950, 3, null, EXACT).wellFormed()).isTrue();
		assertThat(new PartialDate(1950, null, 3, EXACT).wellFormed()).isFalse();
		assertThat(new PartialDate(1950, 3, null, YEAR).wellFormed()).isFalse();
		assertThat(new PartialDate(null, null, null, YEAR).wellFormed()).isFalse();
		assertThat(PartialDate.UNKNOWN.wellFormed()).isTrue();
	}

	private static final LocalDate TODAY = LocalDate.of(2026, 12, 27);

	private Family family() {
		return new Family(members, couples, links);
	}

	private List<Kind> kinds() {
		return FamilyRules.check(family(), TODAY).stream().map(Issue::kind).toList();
	}

	private void person(long id, String name, Gender gender, PartialDate birth, PartialDate death) {
		members.add(new Member(id, new PersonDetails(name, null, gender, birth, null, death, null, null, null, null, null)));
	}

	private void parent(long parent, long child, Type type) {
		links.add(new ParentLink(parent, child, type));
	}

	private static PartialDate year(int year) {
		return new PartialDate(year, null, null, YEAR);
	}

	private static PartialDate about(int year) {
		return new PartialDate(year, null, null, APPROXIMATE);
	}

	private static PartialDate exact(int year, int month, int day) {
		return new PartialDate(year, month, day, EXACT);
	}
}
