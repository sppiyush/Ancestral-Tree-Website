package in.bihartree.photo;

import in.bihartree.common.ApiException;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.geom.AffineTransform;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.concurrent.Semaphore;
import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageReadParam;
import javax.imageio.ImageReader;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.MemoryCacheImageOutputStream;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/**
 * Turns an upload into two clean JPEGs. Only pixels are carried over, so camera details such as
 * the GPS position, and anything hidden in the file, are left behind.
 */
@Component
class PhotoProcessor {

	record Processed(byte[] full, byte[] thumb, int width, int height) {
	}

	static final int MAX_BYTES = 5 * 1024 * 1024;
	static final int FULL_SIDE = 2048;
	static final int THUMB_SIDE = 480;
	/** A small file can unpack into an enormous picture. Phone cameras stay well below this. */
	private static final long MAX_PIXELS = 120_000_000;
	private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n'};

	/** Large pictures need a lot of memory, so only a few are opened at once. */
	private final Semaphore working = new Semaphore(2);

	Processed process(byte[] upload) {
		if (upload.length > MAX_BYTES) {
			throw tooLarge();
		}
		String format = format(upload);
		working.acquireUninterruptibly();
		try {
			BufferedImage picture = read(upload, format);
			BufferedImage full = clean(picture, FULL_SIDE, format.equals("jpeg") ? orientation(upload) : 1);
			BufferedImage thumb = clean(full, THUMB_SIDE, 1);
			return new Processed(jpeg(full, 0.86f), jpeg(thumb, 0.82f), full.getWidth(), full.getHeight());
		} catch (IOException | RuntimeException e) {
			if (e instanceof ApiException known) {
				throw known;
			}
			throw unreadable(); // image libraries fail in many ways on damaged files
		} finally {
			working.release();
		}
	}

	static ApiException tooLarge() {
		return new ApiException(HttpStatus.CONTENT_TOO_LARGE, "PHOTO_TOO_LARGE", "Photos can be up to 5 MB.");
	}

	private static ApiException unreadable() {
		return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "PHOTO_UNREADABLE",
				"We could not open this photo. The file may be damaged.");
	}

	/** Goes by what the file contains. Its name and stated type are ignored. */
	private static String format(byte[] upload) {
		if (upload.length > 3 && (upload[0] & 0xff) == 0xff && (upload[1] & 0xff) == 0xd8 && (upload[2] & 0xff) == 0xff) {
			return "jpeg";
		}
		if (upload.length > PNG.length && Arrays.equals(upload, 0, PNG.length, PNG, 0, PNG.length)) {
			return "png";
		}
		throw new ApiException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "PHOTO_WRONG_TYPE", "Please choose a JPEG or PNG photo.");
	}

	private static BufferedImage read(byte[] upload, String format) throws IOException {
		ImageReader reader = ImageIO.getImageReadersByFormatName(format).next();
		try (ImageInputStream in = ImageIO.createImageInputStream(new ByteArrayInputStream(upload))) {
			reader.setInput(in, true, true);
			int width = reader.getWidth(0);
			int height = reader.getHeight(0);
			if ((long) width * height > MAX_PIXELS) {
				throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "PHOTO_TOO_MANY_PIXELS",
						"This picture is too large to open. Please choose a smaller version.");
			}
			// Skip pixels we would throw away anyway, keeping enough for a smooth result.
			ImageReadParam param = reader.getDefaultReadParam();
			int step = Math.max(1, Math.max(width, height) / (FULL_SIDE * 2));
			param.setSourceSubsampling(step, step, 0, 0);
			return reader.read(0, param);
		} finally {
			reader.dispose();
		}
	}

	/** Redraws in ordinary colours on white, the right way up, no larger than asked. */
	private static BufferedImage clean(BufferedImage picture, int side, int orientation) {
		BufferedImage current = picture;
		double scale = Math.min(1, (double) side / Math.max(picture.getWidth(), picture.getHeight()));
		int width = Math.max(1, (int) Math.round(picture.getWidth() * scale));
		int height = Math.max(1, (int) Math.round(picture.getHeight() * scale));
		while (current.getWidth() > width * 2 && current.getHeight() > height * 2) {
			current = draw(current, current.getWidth() / 2, current.getHeight() / 2, 1);
		}
		return draw(current, width, height, orientation);
	}

	private static BufferedImage draw(BufferedImage from, int width, int height, int orientation) {
		boolean sideways = orientation >= 5;
		BufferedImage to = new BufferedImage(sideways ? height : width, sideways ? width : height, BufferedImage.TYPE_INT_RGB);
		Graphics2D graphics = to.createGraphics();
		try {
			graphics.setColor(Color.WHITE);
			graphics.fillRect(0, 0, to.getWidth(), to.getHeight());
			graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
			graphics.transform(upright(orientation, width, height));
			graphics.drawImage(from, 0, 0, width, height, null);
		} finally {
			graphics.dispose();
		}
		return to;
	}

	private static AffineTransform upright(int orientation, int width, int height) {
		return switch (orientation) {
			case 2 -> new AffineTransform(-1, 0, 0, 1, width, 0);
			case 3 -> new AffineTransform(-1, 0, 0, -1, width, height);
			case 4 -> new AffineTransform(1, 0, 0, -1, 0, height);
			case 5 -> new AffineTransform(0, 1, 1, 0, 0, 0);
			case 6 -> new AffineTransform(0, 1, -1, 0, height, 0);
			case 7 -> new AffineTransform(0, -1, -1, 0, height, width);
			case 8 -> new AffineTransform(0, -1, 1, 0, 0, width);
			default -> new AffineTransform();
		};
	}

	/** Phones store sideways pictures with a note saying which way is up. Finds that note, or returns 1. */
	private static int orientation(byte[] jpeg) {
		ByteBuffer data = ByteBuffer.wrap(jpeg);
		try {
			int at = 2;
			while ((jpeg[at] & 0xff) == 0xff && (jpeg[at + 1] & 0xff) != 0xda) {
				int length = data.getShort(at + 2) & 0xffff;
				if ((jpeg[at + 1] & 0xff) == 0xe1 && new String(jpeg, at + 4, 4, StandardCharsets.US_ASCII).equals("Exif")) {
					int start = at + 10;
					data.order(jpeg[start] == 'I' ? ByteOrder.LITTLE_ENDIAN : ByteOrder.BIG_ENDIAN);
					int directory = start + data.getInt(start + 4);
					int entries = data.getShort(directory) & 0xffff;
					for (int i = 0; i < entries; i++) {
						int entry = directory + 2 + i * 12;
						if ((data.getShort(entry) & 0xffff) == 0x0112) {
							int value = data.getShort(entry + 8) & 0xffff;
							return value >= 1 && value <= 8 ? value : 1;
						}
					}
					return 1;
				}
				at += 2 + length;
			}
		} catch (IndexOutOfBoundsException e) {
			return 1; // a damaged note is ignored
		}
		return 1;
	}

	private static byte[] jpeg(BufferedImage picture, float quality) throws IOException {
		ImageWriter writer = ImageIO.getImageWritersByFormatName("jpeg").next();
		ByteArrayOutputStream bytes = new ByteArrayOutputStream();
		try (MemoryCacheImageOutputStream out = new MemoryCacheImageOutputStream(bytes)) {
			writer.setOutput(out);
			ImageWriteParam param = writer.getDefaultWriteParam();
			param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
			param.setCompressionQuality(quality);
			writer.write(null, new IIOImage(picture, null, null), param);
		} finally {
			writer.dispose();
		}
		return bytes.toByteArray();
	}
}
