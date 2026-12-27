package in.bihartree.person;

import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
class ParentChild {

	enum Type {
		BIOLOGICAL, ADOPTED, STEP
	}

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;
	private Long treeId;
	private Long parentId;
	private Long childId;
	@Enumerated(EnumType.STRING)
	@JdbcTypeCode(SqlTypes.VARCHAR)
	private Type type;
	private Long partnershipId;

	protected ParentChild() {
	}

	ParentChild(long treeId, long parentId, long childId, Type type, Long partnershipId) {
		this.treeId = treeId;
		this.parentId = parentId;
		this.childId = childId;
		this.type = type;
		this.partnershipId = partnershipId;
	}

	void describe(Type type, Long partnershipId) {
		this.type = type;
		this.partnershipId = partnershipId;
	}

	Long getId() {
		return id;
	}

	Long getParentId() {
		return parentId;
	}

	Long getChildId() {
		return childId;
	}

	Type getType() {
		return type;
	}

	Long getPartnershipId() {
		return partnershipId;
	}
}
