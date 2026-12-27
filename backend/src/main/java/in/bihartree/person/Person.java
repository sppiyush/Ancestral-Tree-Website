package in.bihartree.person;

import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Version;

@Entity
class Person {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;
	private Long treeId;
	@Embedded
	private PersonDetails details;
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

	int getVersion() {
		return version;
	}
}
