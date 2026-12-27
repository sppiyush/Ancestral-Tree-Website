package in.bihartree.auth;

import in.bihartree.common.AppProperties;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

@Component
class EmailCodeSender implements CodeSender {

	private final JavaMailSender mail;
	private final AppProperties properties;

	EmailCodeSender(JavaMailSender mail, AppProperties properties) {
		this.mail = mail;
		this.properties = properties;
	}

	@Override
	public void sendCode(String recipient, CodePurpose purpose, String code) {
		String action = switch (purpose) {
			case VERIFY_EMAIL -> "confirm your email address";
			case RESET_PASSWORD -> "choose a new password";
		};
		send(recipient, code + " is your Bihar Family Tree code", """
				Use this code to %s:

				%s

				It works for 10 minutes. If you did not ask for it, you can ignore this email.
				Never share this code with anyone.
				""".formatted(action, code));
	}

	@Override
	public void sendAlreadyRegistered(String recipient) {
		send(recipient, "You already have a Bihar Family Tree account", """
				Someone tried to register with this email address, but it already has an account.

				If it was you, log in instead. If you have forgotten your password, choose "Forgot password" on the login page.
				If it was not you, you can ignore this email. Nothing has changed.
				""");
	}

	private void send(String recipient, String subject, String text) {
		SimpleMailMessage message = new SimpleMailMessage();
		message.setFrom(properties.mailFrom());
		message.setTo(recipient);
		message.setSubject(subject);
		message.setText(text);
		mail.send(message);
	}
}
