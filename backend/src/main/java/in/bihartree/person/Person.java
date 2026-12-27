package in.bihartree.person;

import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Version;
import org.hibernate.annotations.Formula;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.OptimisticLock;
import org.hibernate.type.SqlTypes;

@Entity
class Person {

	enum ReviewState {
		NOT_REVIEWED, VERIFIED, NEEDS_REVIEW
	}

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;
	private Long treeId;
	@Embedded
	private PersonDetails details;
	/** The photo shown on their card, if there is one. */
	@Formula("(select p.id from photo p where p.person_id = id and p.is_profile = 1)")
	private Long photoId;
	@Version
	private int version;
	// A review must not make a form the owner has open look outdated.
	@Enumerated(EnumType.STRING)
	@JdbcTypeCode(SqlTypes.VARCHAR)
	@OptimisticLock(excluded = true)
	private ReviewState reviewState = ReviewState.NOT_REVIEWED;
	@OptimisticLock(excluded = true)
	private String verifiedFacts;

	protected Person() {
	}

	Person(long treeId, PersonDetails details) {
		this.treeId = treeId;
		this.details = details;
	}

	void describe(PersonDetails details) {
		this.details = details;
	}

	/** Facts put back to what was reviewed need no new review. */
	void compareWithReview(String facts) {
		reviewState = facts.equals(verifiedFacts) ? ReviewState.VERIFIED : ReviewState.NEEDS_REVIEW;
	}

	void approve(String facts) {
		verifiedFacts = facts;
		reviewState = ReviewState.VERIFIED;
	}

	/** When their details are removed, the reviewed copy must go too. */
	void forgetReviewedFacts() {
		verifiedFacts = null;
	}

	boolean needsReview() {
		return reviewState == ReviewState.NEEDS_REVIEW;
	}

	ReviewState getReviewState() {
		return reviewState;
	}

	String getVerifiedFacts() {
		return verifiedFacts;
	}

	Long getId() {
		return id;
	}

	PersonDetails getDetails() {
		return details;
	}

	Long getPhotoId() {
		return photoId;
	}

	int getVersion() {
		return version;
	}
}
