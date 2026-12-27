package in.bihartree.auth;

import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import java.time.Instant;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
public class AppUser {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;
	private String name;
	private String email;
	private String passwordHash;
	@Enumerated(EnumType.STRING)
	@JdbcTypeCode(SqlTypes.VARCHAR)
	private Role role = Role.USER;
	private Instant emailVerifiedAt;
	private Instant createdAt;

	protected AppUser() {
	}

	AppUser(String name, String email, String passwordHash, Instant createdAt) {
		this.name = name;
		this.email = email;
		this.passwordHash = passwordHash;
		this.createdAt = createdAt;
	}

	/** Someone registered again before verifying. The newest details win. */
	void replaceUnverifiedDetails(String name, String passwordHash) {
		if (isEmailVerified()) {
			throw new IllegalStateException("Account is already verified");
		}
		this.name = name;
		this.passwordHash = passwordHash;
	}

	void changePassword(String passwordHash) {
		this.passwordHash = passwordHash;
	}

	void makeAdmin() {
		this.role = Role.ADMIN;
	}

	void markEmailVerified(Instant when) {
		if (emailVerifiedAt == null) {
			emailVerifiedAt = when;
		}
	}

	boolean isEmailVerified() {
		return emailVerifiedAt != null;
	}

	public Long getId() {
		return id;
	}

	public String getName() {
		return name;
	}

	public String getEmail() {
		return email;
	}

	String getPasswordHash() {
		return passwordHash;
	}

	public Role getRole() {
		return role;
	}
}
