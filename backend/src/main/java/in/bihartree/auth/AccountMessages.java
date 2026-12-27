package in.bihartree.auth;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Sends messages after the database change is saved, on another thread. Response times
 * therefore do not reveal whether an email address has an account.
 */
@Component
class AccountMessages {

	record CodeIssued(String recipient, CodePurpose purpose, String code) {
		@Override
		public String toString() {
			return "CodeIssued[" + purpose + "]"; // keep the address and code out of logs
		}
	}

	record AlreadyRegistered(String recipient) {
		@Override
		public String toString() {
			return "AlreadyRegistered";
		}
	}

	private static final Logger log = LoggerFactory.getLogger(AccountMessages.class);

	private final CodeSender sender;

	AccountMessages(CodeSender sender) {
		this.sender = sender;
	}

	@Async
	@TransactionalEventListener
	void on(CodeIssued event) {
		deliver(() -> sender.sendCode(event.recipient(), event.purpose(), event.code()));
	}

	@Async
	@TransactionalEventListener
	void on(AlreadyRegistered event) {
		deliver(() -> sender.sendAlreadyRegistered(event.recipient()));
	}

	private void deliver(Runnable message) {
		try {
			message.run();
		} catch (RuntimeException e) {
			// The exception text can contain the address, so only its type is logged.
			log.error("Could not send an account message: {}", e.getClass().getSimpleName());
		}
	}
}
