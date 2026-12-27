package in.bihartree.district;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;

@Entity
public class District {

	@Id
	private Integer id;
	private String slug;
	private String nameEn;
	private String nameHi;

	protected District() {
	}

	Integer getId() {
		return id;
	}

	String getSlug() {
		return slug;
	}

	String getNameEn() {
		return nameEn;
	}

	String getNameHi() {
		return nameHi;
	}
}
