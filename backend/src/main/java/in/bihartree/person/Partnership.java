package in.bihartree.person;

import jakarta.persistence.Column;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Version;

/** Two partners. The second is empty when nobody knows who they were. */
@Entity
class Partnership {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;
	private Long treeId;
	@Column(name = "partner1_id")
	private Long partner1Id;
	@Column(name = "partner2_id")
	private Long partner2Id;
	@Embedded
	private PartnershipDetails details;
	@Version
	private int version;

	protected Partnership() {
	}

	Partnership(long treeId, long partner1Id, Long partner2Id, PartnershipDetails details) {
		this.treeId = treeId;
		this.partner1Id = partner1Id;
		this.partner2Id = partner2Id;
		this.details = details;
	}

	boolean includes(Long personId) {
		return personId != null && (personId.equals(partner1Id) || personId.equals(partner2Id));
	}

	Long partnerOf(long personId) {
		return partner1Id == personId ? partner2Id : partner1Id;
	}

	void nameUnknownPartner(long personId) {
		this.partner2Id = personId;
	}

	/** Keeps the partnership for its children after one partner is deleted. */
	void forget(long personId) {
		this.partner1Id = partnerOf(personId);
		this.partner2Id = null;
	}

	void describe(PartnershipDetails details) {
		this.details = details;
	}

	Long getId() {
		return id;
	}

	Long getPartner1Id() {
		return partner1Id;
	}

	Long getPartner2Id() {
		return partner2Id;
	}

	PartnershipDetails getDetails() {
		return details;
	}

	int getVersion() {
		return version;
	}
}
