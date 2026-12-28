package in.bihartree.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import in.bihartree.common.AppProperties;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;

class EmailCodeSenderTests {

	private final JavaMailSender mail = mock();

	private EmailCodeSender sender(boolean skipMadeUp) {
		return new EmailCodeSender(mail, new AppProperties("site@family.in", "x".repeat(32), "photos", "", skipMadeUp, null));
	}

	@ParameterizedTest
	@ValueSource(strings = { "a@example.test", "a@EXAMPLE.com", "a@mail.example.org", "a@family.invalid", "a@localhost" })
	void realEmailsNeverGoToMadeUpAddresses(String address) {
		sender(true).sendCode(address, CodePurpose.VERIFY_EMAIL, "123456");
		verify(mail, never()).send(any(SimpleMailMessage.class));
	}

	@ParameterizedTest
	@ValueSource(strings = { "a@gmail.com", "a@myexample.com", "a@latest.in", "test@family.in" })
	void realAddressesGetTheirCode(String address) {
		sender(true).sendCode(address, CodePurpose.VERIFY_EMAIL, "123456");
		ArgumentCaptor<SimpleMailMessage> sent = ArgumentCaptor.captor();
		verify(mail).send(sent.capture());
		assertThat(sent.getValue().getTo()).containsExactly(address);
		assertThat(sent.getValue().getFrom()).isEqualTo("site@family.in");
		assertThat(sent.getValue().getSubject()).startsWith("123456");
	}

	@Test
	void theTestInboxStillGetsEverything() {
		sender(false).sendCode("a@example.test", CodePurpose.VERIFY_EMAIL, "123456");
		verify(mail, times(1)).send(any(SimpleMailMessage.class));
	}
}
