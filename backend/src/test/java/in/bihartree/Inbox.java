package in.bihartree;

import in.bihartree.auth.CodePurpose;
import in.bihartree.auth.CodeSender;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

/** Collects messages instead of sending them. */
public class Inbox implements CodeSender {

	public static final String ALREADY_REGISTERED = "ALREADY_REGISTERED";

	private final Map<String, BlockingQueue<String>> messages = new ConcurrentHashMap<>();

	@Override
	public void sendCode(String recipient, CodePurpose purpose, String code) {
		queue(recipient).add(code);
	}

	@Override
	public void sendAlreadyRegistered(String recipient) {
		queue(recipient).add(ALREADY_REGISTERED);
	}

	public String next(String recipient) throws InterruptedException {
		String message = queue(recipient).poll(10, TimeUnit.SECONDS);
		if (message == null) {
			throw new AssertionError("No message arrived");
		}
		return message;
	}

	public boolean staysEmpty(String recipient) throws InterruptedException {
		return queue(recipient).poll(1, TimeUnit.SECONDS) == null;
	}

	private BlockingQueue<String> queue(String recipient) {
		return messages.computeIfAbsent(recipient, key -> new LinkedBlockingQueue<>());
	}
}
