package in.bihartree.auth;

import in.bihartree.common.AppProperties;
import java.util.regex.Pattern;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

/** Every email is in both languages, because we do not know which one the reader prefers. */
@Component
class EmailCodeSender implements CodeSender {

	/** Endings reserved for testing, which never belong to a real person (RFC 2606). */
	private static final Pattern MADE_UP = Pattern.compile("[@.](test|example|invalid|localhost|example\\.(com|net|org))$",
			Pattern.CASE_INSENSITIVE);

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
		// Hindi needs review by a native speaker
		String hindiAction = switch (purpose) {
			case VERIFY_EMAIL -> "अपने ईमेल की पुष्टि करने";
			case RESET_PASSWORD -> "नया पासवर्ड चुनने";
		};
		send(recipient, code + " is your Bihar Family Tree code", """
				Use this code to %s:

				%s

				It works for 10 minutes. If you did not ask for it, you can ignore this email.
				Never share this code with anyone.

				---

				%s के लिए यह कोड डालें:

				%s

				यह 10 मिनट तक चलेगा। अगर आपने इसे नहीं माँगा था, तो इस ईमेल को अनदेखा कर सकते हैं।
				यह कोड किसी को न बताएँ।
				""".formatted(action, code, hindiAction, code));
	}

	@Override
	public void sendAlreadyRegistered(String recipient) {
		send(recipient, "You already have a Bihar Family Tree account", """
				Someone tried to register with this email address, but it already has an account.

				If it was you, log in instead. If you have forgotten your password, choose "Forgot password" on the login page.
				If it was not you, you can ignore this email. Nothing has changed.

				---

				किसी ने इस ईमेल से पंजीकरण करने की कोशिश की, लेकिन इससे पहले से एक खाता बना हुआ है।

				अगर वह आप थे, तो लॉग इन करें। पासवर्ड याद न हो, तो लॉग इन पृष्ठ पर उसे बदलने का विकल्प चुनें।
				अगर वह आप नहीं थे, तो इस ईमेल को अनदेखा कर सकते हैं। कुछ नहीं बदला है।
				""");
	}

	private void send(String recipient, String subject, String text) {
		if (properties.skipMadeUpAddresses() && MADE_UP.matcher(recipient).find()) {
			return;
		}
		SimpleMailMessage message = new SimpleMailMessage();
		message.setFrom(properties.mailFrom());
		message.setTo(recipient);
		message.setSubject(subject);
		message.setText(text);
		mail.send(message);
	}
}
