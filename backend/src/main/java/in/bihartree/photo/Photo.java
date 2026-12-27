package in.bihartree.photo;

import in.bihartree.person.PartialDate;
import jakarta.persistence.AttributeOverride;
import jakarta.persistence.Column;
import jakarta.persistence.Embedded;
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
class Photo {

	enum LifeStage {
		INFANCY, CHILDHOOD, YOUTH, ADULTHOOD, LATER_LIFE
	}

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;
	private Long treeId;
	private Long personId;
	private String storageKey;
	private int width;
	private int height;
	private String caption;
	@Embedded
	@AttributeOverride(name = "year", column = @Column(name = "taken_year"))
	@AttributeOverride(name = "month", column = @Column(name = "taken_month"))
	@AttributeOverride(name = "day", column = @Column(name = "taken_day"))
	@AttributeOverride(name = "precision", column = @Column(name = "taken_precision"))
	private PartialDate taken;
	@Enumerated(EnumType.STRING)
	@JdbcTypeCode(SqlTypes.VARCHAR)
	private LifeStage lifeStage;
	@Column(name = "is_profile")
	private boolean profile;
	@Version
	private int version;
	private Instant createdAt;

	protected Photo() {
	}

	Photo(long treeId, long personId, String storageKey, int width, int height, Instant createdAt) {
		this.treeId = treeId;
		this.personId = personId;
		this.storageKey = storageKey;
		this.width = width;
		this.height = height;
		this.createdAt = createdAt;
	}

	void describe(String caption, PartialDate taken, LifeStage lifeStage, boolean profile) {
		this.caption = caption;
		this.taken = taken;
		this.lifeStage = lifeStage;
		this.profile = profile;
	}

	Long getId() {
		return id;
	}

	Long getPersonId() {
		return personId;
	}

	String getStorageKey() {
		return storageKey;
	}

	int getWidth() {
		return width;
	}

	int getHeight() {
		return height;
	}

	String getCaption() {
		return caption;
	}

	PartialDate getTaken() {
		return taken;
	}

	LifeStage getLifeStage() {
		return lifeStage;
	}

	boolean isProfile() {
		return profile;
	}

	int getVersion() {
		return version;
	}
}
