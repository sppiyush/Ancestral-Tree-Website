package in.bihartree.auth;

import java.io.Serializable;
import org.springframework.security.core.AuthenticatedPrincipal;

/** Who is logged in. Stored in the session, so it holds only what identifies the account. */
public record CurrentUser(long id) implements AuthenticatedPrincipal, Serializable {

	@Override
	public String getName() {
		return Long.toString(id);
	}
}
