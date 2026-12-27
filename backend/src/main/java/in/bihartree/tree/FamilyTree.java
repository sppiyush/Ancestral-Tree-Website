package in.bihartree.tree;

import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Version;
import java.time.Instant;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.OptimisticLock;
import org.hibernate.type.SqlTypes;

@Entity
public class FamilyTree {

	public enum Visibility {
		PRIVATE, MEMBERS, PUBLIC
	}

	public enum Status {
		DRAFT, SUBMITTED, VERIFIED, CHANGES_REQUESTED
	}

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;
	private Long ownerId;
	private Integer districtId;
	private String block;
	private String village;
	private String familyName;
	private String ownerRelationship;
	@Enumerated(EnumType.STRING)
	@JdbcTypeCode(SqlTypes.VARCHAR)
	private Visibility visibility = Visibility.PRIVATE;
	@Enumerated(EnumType.STRING)
	@JdbcTypeCode(SqlTypes.VARCHAR)
	private Status status = Status.DRAFT;
	@Version
	private int version;
	private Instant createdAt;
	private Instant declaredAt;
	private Instant submittedAt;
	private Instant verifiedAt;
	/** Counts changes to the people in the tree. It must not make an open tree form look outdated. */
	@OptimisticLock(excluded = true)
	private int revision;

	protected FamilyTree() {
	}

	FamilyTree(long ownerId, Instant createdAt) {
		this.ownerId = ownerId;
		this.createdAt = createdAt;
	}

	void describe(int districtId, String block, String village, String familyName, String ownerRelationship) {
		this.districtId = districtId;
		this.block = block;
		this.village = village;
		this.familyName = familyName;
		this.ownerRelationship = ownerRelationship;
	}

	void share(Visibility visibility) {
		this.visibility = visibility;
	}

	/** Only reviewed trees can be read without an account. */
	boolean isOpenToEveryone() {
		return visibility == Visibility.PUBLIC && status == Status.VERIFIED;
	}

	/** The owner has just declared that the details are true to the best of their knowledge. */
	public void submit(Instant now) {
		declaredAt = now;
		submitAgain(now);
	}

	void submitAgain(Instant now) {
		status = Status.SUBMITTED;
		submittedAt = now;
		verifiedAt = null;
	}

	public void verify(Instant now) {
		status = Status.VERIFIED;
		verifiedAt = now;
	}

	public void requestChanges() {
		status = Status.CHANGES_REQUESTED;
		verifiedAt = null;
	}

	public void familyChanged() {
		revision++;
	}

	public int getRevision() {
		return revision;
	}

	Instant getVerifiedAt() {
		return verifiedAt;
	}

	public Long getId() {
		return id;
	}

	Long getOwnerId() {
		return ownerId;
	}

	Integer getDistrictId() {
		return districtId;
	}

	String getBlock() {
		return block;
	}

	String getVillage() {
		return village;
	}

	String getFamilyName() {
		return familyName;
	}

	String getOwnerRelationship() {
		return ownerRelationship;
	}

	Visibility getVisibility() {
		return visibility;
	}

	public Status getStatus() {
		return status;
	}

	int getVersion() {
		return version;
	}
}
