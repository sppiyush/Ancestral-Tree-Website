package in.bihartree.person;

import in.bihartree.common.ApiException;
import jakarta.persistence.AttributeOverride;
import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.Embedded;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.validation.constraints.Size;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** What is recorded about a person. Everything may be left out. */
@Embeddable
public record PersonDetails(
		@Size(max = 120, message = "That is too long.") String nameEn,
		@Size(max = 120, message = "That is too long.") String nameHi,
		@Enumerated(EnumType.STRING) @JdbcTypeCode(SqlTypes.VARCHAR) Gender gender,
		@Embedded
		@AttributeOverride(name = "year", column = @Column(name = "birth_year"))
		@AttributeOverride(name = "month", column = @Column(name = "birth_month"))
		@AttributeOverride(name = "day", column = @Column(name = "birth_day"))
		@AttributeOverride(name = "precision", column = @Column(name = "birth_precision")) PartialDate birth,
		@Size(max = 160, message = "That is too long.") String birthPlace,
		@Embedded
		@AttributeOverride(name = "year", column = @Column(name = "death_year"))
		@AttributeOverride(name = "month", column = @Column(name = "death_month"))
		@AttributeOverride(name = "day", column = @Column(name = "death_day"))
		@AttributeOverride(name = "precision", column = @Column(name = "death_precision")) PartialDate death,
		@Size(max = 160, message = "That is too long.") String deathPlace,
		@Enumerated(EnumType.STRING) @JdbcTypeCode(SqlTypes.VARCHAR) LifeStatus lifeStatus,
		@Size(max = 160, message = "That is too long.") String occupation,
		@Size(max = 4000, message = "That is too long.") String biography,
		@Size(max = 80, message = "That is too long.") String gotra) {

	public enum Gender {
		MALE, FEMALE, OTHER, UNKNOWN
	}

	public enum LifeStatus {
		LIVING, DECEASED, UNKNOWN
	}

	static final PersonDetails NOTHING_KNOWN =
			new PersonDetails(null, null, null, null, null, null, null, null, null, null, null);

	public PersonDetails {
		nameEn = clean(nameEn);
		nameHi = clean(nameHi);
		gender = gender == null ? Gender.UNKNOWN : gender;
		birth = PartialDate.orUnknown(birth);
		birthPlace = clean(birthPlace);
		death = PartialDate.orUnknown(death);
		deathPlace = clean(deathPlace);
		occupation = clean(occupation);
		biography = clean(biography);
		gotra = clean(gotra);
		boolean diedSomewhere = death.known() || deathPlace != null;
		if (lifeStatus == null || lifeStatus == LifeStatus.UNKNOWN) {
			lifeStatus = diedSomewhere ? LifeStatus.DECEASED : LifeStatus.UNKNOWN;
		}
	}

	void requireValid() {
		if (!birth.wellFormed()) {
			throw ApiException.invalidField("birth", "That date does not exist or is incomplete.");
		}
		if (!death.wellFormed()) {
			throw ApiException.invalidField("death", "That date does not exist or is incomplete.");
		}
		if (lifeStatus == LifeStatus.LIVING && (death.known() || deathPlace != null)) {
			throw ApiException.invalidField("lifeStatus", "A living person cannot have details of a death.");
		}
	}

	PersonDetails withoutGotra() {
		return new PersonDetails(nameEn, nameHi, gender, birth, birthPlace, death, deathPlace, lifeStatus, occupation,
				biography, null);
	}

	String anyName() {
		return nameEn != null ? nameEn : nameHi;
	}

	private static String clean(String text) {
		return text == null || text.isBlank() ? null : text.strip();
	}
}
