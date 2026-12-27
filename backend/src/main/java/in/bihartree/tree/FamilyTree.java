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
import org.hibernate.type.SqlTypes;

@Entity
public class FamilyTree {

	enum Visibility {
		PRIVATE, MEMBERS, PUBLIC
	}

	enum Status {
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

	Status getStatus() {
		return status;
	}

	int getVersion() {
		return version;
	}
}
