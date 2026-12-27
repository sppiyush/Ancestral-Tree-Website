package in.bihartree.photo;

import in.bihartree.common.AppProperties;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Component;

/** Keeps photos in a folder that no web server publishes. */
@Component
class DiskPhotoStorage implements PhotoStorage {

	private final Path root;

	DiskPhotoStorage(AppProperties properties) {
		this.root = Path.of(properties.photoDir()).toAbsolutePath().normalize();
	}

	@Override
	public void save(String key, Size size, byte[] jpeg) throws IOException {
		Path file = file(key, size);
		Files.createDirectories(file.getParent());
		// Written beside its final place first, so a half-written photo is never served.
		Path part = Files.createTempFile(file.getParent(), key, ".part");
		try {
			Files.write(part, jpeg);
			Files.move(part, file, StandardCopyOption.ATOMIC_MOVE);
		} finally {
			Files.deleteIfExists(part);
		}
	}

	@Override
	public Resource open(String key, Size size) {
		return new FileSystemResource(file(key, size));
	}

	@Override
	public void delete(String key) throws IOException {
		for (Size size : Size.values()) {
			Files.deleteIfExists(file(key, size));
		}
	}

	private Path file(String key, Size size) {
		if (!key.matches("[0-9a-f]{32}")) {
			throw new IllegalArgumentException("Not a storage key");
		}
		return root.resolve(key.substring(0, 2)).resolve(key + (size == Size.THUMB ? "-thumb.jpg" : ".jpg"));
	}
}
