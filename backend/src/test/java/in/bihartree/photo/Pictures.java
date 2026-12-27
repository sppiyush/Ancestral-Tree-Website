package in.bihartree.photo;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import javax.imageio.ImageIO;

/** Makes pictures for tests: red on the left half, blue on the right. */
public final class Pictures {

	static final String SECRET_PLACE = "GPS 26.3543N 86.0717E";

	private Pictures() {
	}

	public static byte[] redAndBlue(int width, int height, String format) {
		BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
		Graphics2D graphics = image.createGraphics();
		graphics.setColor(Color.RED);
		graphics.fillRect(0, 0, width / 2, height);
		graphics.setColor(Color.BLUE);
		graphics.fillRect(width / 2, 0, width - width / 2, height);
		graphics.dispose();
		return write(image, format);
	}

	static byte[] write(BufferedImage image, String format) {
		try {
			ByteArrayOutputStream out = new ByteArrayOutputStream();
			ImageIO.write(image, format, out);
			return out.toByteArray();
		} catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	static BufferedImage open(byte[] file) {
		try {
			return ImageIO.read(new ByteArrayInputStream(file));
		} catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	/** Adds the notes a phone writes: which way is up, and where the picture was taken. */
	static byte[] withPhoneDetails(byte[] jpeg, int orientation) {
		byte[] place = SECRET_PLACE.getBytes(StandardCharsets.US_ASCII);
		ByteBuffer exif = ByteBuffer.allocate(6 + 8 + 2 + 12 + 4 + place.length);
		exif.put("Exif\0\0".getBytes(StandardCharsets.US_ASCII)).put("MM".getBytes(StandardCharsets.US_ASCII))
				.putShort((short) 42).putInt(8).putShort((short) 1)
				.putShort((short) 0x0112).putShort((short) 3).putInt(1).putShort((short) orientation).putShort((short) 0)
				.putInt(0).put(place);
		return ByteBuffer.allocate(jpeg.length + 4 + exif.capacity()).put(jpeg, 0, 2)
				.putShort((short) 0xffe1).putShort((short) (exif.capacity() + 2)).put(exif.array())
				.put(jpeg, 2, jpeg.length - 2).array();
	}
}
