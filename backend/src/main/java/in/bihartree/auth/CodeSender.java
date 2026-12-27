package in.bihartree.auth;

/** Delivers messages about an account. Email today; SMS can be added as another implementation. */
public interface CodeSender {

	void sendCode(String recipient, CodePurpose purpose, String code);

	/** Someone tried to register an address that already has an account. */
	void sendAlreadyRegistered(String recipient);
}
