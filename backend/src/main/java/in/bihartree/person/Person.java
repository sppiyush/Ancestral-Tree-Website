package in.bihartree.person;

import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Version;
import org.hibernate.annotations.Formula;

@Entity
class Person {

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

	protected Person() {
	}

	Person(long treeId, PersonDetails details) {
		this.treeId = treeId;
		this.details = details;
	}

	void describe(PersonDetails details) {
		this.details = details;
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
