package in.bihartree.person;

import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.time.YearMonth;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** A date as well as it is known. EXACT may leave out the day: "March 1950" is exact as far as it goes. */
@Embeddable
public record PartialDate(Integer year, Integer month, Integer day,
		@Enumerated(EnumType.STRING) @JdbcTypeCode(SqlTypes.VARCHAR) Precision precision) {

	public enum Precision {
		EXACT, YEAR, APPROXIMATE, UNKNOWN
	}

	public static final PartialDate UNKNOWN = new PartialDate(null, null, null, Precision.UNKNOWN);

	/** How far off "about 1920" could be before we call something impossible. */
	private static final int APPROXIMATE_YEARS = 10;

	public static PartialDate orUnknown(PartialDate date) {
		return date == null || date.precision == null ? UNKNOWN : date;
	}

	public boolean known() {
		return precision != Precision.UNKNOWN;
	}

	public boolean wellFormed() {
		if (!known()) {
			return year == null && month == null && day == null;
		}
		if (year == null || year < 1000 || year > 2200) {
			return false;
		}
		if (precision != Precision.EXACT) {
			return month == null && day == null;
		}
		try {
			return month != null && earliest() != null;
		} catch (DateTimeException e) {
			return false; // such as 31 February
		}
	}

	/** The first day this could be, or null when unknown. */
	public LocalDate earliest() {
		return switch (precision) {
			case UNKNOWN -> null;
			case APPROXIMATE -> LocalDate.of(year - APPROXIMATE_YEARS, 1, 1);
			case YEAR -> LocalDate.of(year, 1, 1);
			case EXACT -> LocalDate.of(year, month, day == null ? 1 : day);
		};
	}

	/** The last day this could be, or null when unknown. */
	LocalDate latest() {
		return switch (precision) {
			case UNKNOWN -> null;
			case APPROXIMATE -> LocalDate.of(year + APPROXIMATE_YEARS, 12, 31);
			case YEAR -> LocalDate.of(year, 12, 31);
			case EXACT -> day == null ? YearMonth.of(year, month).atEndOfMonth() : LocalDate.of(year, month, day);
		};
	}

	/** True only when no reading of the two dates could put this one on or after the other. */
	public boolean certainlyBefore(PartialDate other) {
		return known() && other.known() && latest().isBefore(other.earliest());
	}
}
