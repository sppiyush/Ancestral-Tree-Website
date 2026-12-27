package in.bihartree.photo;

import java.io.IOException;
import org.springframework.core.io.Resource;

/** Where photo files live. Disk for now; another version can use S3. */
interface PhotoStorage {

	enum Size {
		FULL, THUMB
	}

	void save(String key, Size size, byte[] jpeg) throws IOException;

	Resource open(String key, Size size);

	/** Deletes every size. Does nothing if the files are already gone. */
	void delete(String key) throws IOException;
}
