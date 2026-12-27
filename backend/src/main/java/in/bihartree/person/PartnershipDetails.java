package in.bihartree.person;

import in.bihartree.common.ApiException;
import jakarta.persistence.AttributeOverride;
import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.Embedded;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** When a marriage or partnership began and ended. An end reason without a date is fine. */
@Embeddable
public record PartnershipDetails(
		@Embedded
		@AttributeOverride(name = "year", column = @Column(name = "start_year"))
		@AttributeOverride(name = "month", column = @Column(name = "start_month"))
		@AttributeOverride(name = "day", column = @Column(name = "start_day"))
		@AttributeOverride(name = "precision", column = @Column(name = "start_precision")) PartialDate start,
		@Embedded
		@AttributeOverride(name = "year", column = @Column(name = "end_year"))
		@AttributeOverride(name = "month", column = @Column(name = "end_month"))
		@AttributeOverride(name = "day", column = @Column(name = "end_day"))
		@AttributeOverride(name = "precision", column = @Column(name = "end_precision")) PartialDate end,
		@Enumerated(EnumType.STRING) @JdbcTypeCode(SqlTypes.VARCHAR) EndReason endReason) {

	public enum EndReason {
		DEATH, DIVORCE, SEPARATION, UNKNOWN
	}

	static final PartnershipDetails NOTHING_KNOWN = new PartnershipDetails(null, null, null);

	public PartnershipDetails {
		start = PartialDate.orUnknown(start);
		end = PartialDate.orUnknown(end);
		endReason = endReason == null && end.known() ? EndReason.UNKNOWN : endReason;
	}

	void requireValid() {
		if (!start.wellFormed()) {
			throw ApiException.invalidField("start", "That date does not exist or is incomplete.");
		}
		if (!end.wellFormed()) {
			throw ApiException.invalidField("end", "That date does not exist or is incomplete.");
		}
	}

	boolean ended() {
		return endReason != null;
	}
}
