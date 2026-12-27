package in.bihartree.photo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import in.bihartree.common.ApiException;
import in.bihartree.photo.PhotoProcessor.Processed;
import java.awt.Color;
import java.awt.image.BufferedImage;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.zip.CRC32;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class PhotoProcessorTests {

	private final PhotoProcessor processor = new PhotoProcessor();

	@Test
	void leavesBehindWhereAPhotoWasTaken() {
		byte[] upload = Pictures.withPhoneDetails(Pictures.redAndBlue(300, 200, "jpeg"), 1);
		assertThat(text(upload)).contains("Exif", Pictures.SECRET_PLACE);
		Processed result = processor.process(upload);
		for (byte[] file : new byte[][] {result.full(), result.thumb()}) {
			assertThat(text(file)).doesNotContain("Exif", "GPS");
		}
	}

	/** Each case says where red, which was stored on the left, must end up. */
	@ParameterizedTest
	@CsvSource({"1,LEFT", "2,RIGHT", "3,RIGHT", "4,LEFT", "5,TOP", "6,TOP", "7,BOTTOM", "8,BOTTOM"})
	void turnsPhonePicturesTheRightWayUp(int orientation, String red) {
		Processed result = processor.process(Pictures.withPhoneDetails(Pictures.redAndBlue(300, 200, "jpeg"), orientation));
		BufferedImage picture = Pictures.open(result.full());
		int w = picture.getWidth();
		int h = picture.getHeight();
		assertThat(w).isEqualTo(orientation >= 5 ? 200 : 300).isEqualTo(result.width());
		assertThat(h).isEqualTo(orientation >= 5 ? 300 : 200).isEqualTo(result.height());
		Color found = switch (red) {
			case "LEFT" -> new Color(picture.getRGB(w / 6, h / 2));
			case "RIGHT" -> new Color(picture.getRGB(w * 5 / 6, h / 2));
			case "TOP" -> new Color(picture.getRGB(w / 2, h / 6));
			default -> new Color(picture.getRGB(w / 2, h * 5 / 6));
		};
		assertThat(found.getRed()).isGreaterThan(200);
		assertThat(found.getBlue()).isLessThan(60);
	}

	@Test
	void shrinksLargePicturesAndNeverEnlargesSmallOnes() {
		Processed large = processor.process(Pictures.redAndBlue(6000, 4000, "jpeg"));
		assertThat(large.width()).isEqualTo(2048);
		assertThat(large.height()).isBetween(1364, 1366);
		BufferedImage thumb = Pictures.open(large.thumb());
		assertThat(Math.max(thumb.getWidth(), thumb.getHeight())).isEqualTo(480);
		Processed small = processor.process(Pictures.redAndBlue(40, 30, "png"));
		assertThat(small.width()).isEqualTo(40);
	}

	@Test
	void putsTransparentPicturesOnWhite() {
		byte[] clear = Pictures.write(new BufferedImage(50, 50, BufferedImage.TYPE_INT_ARGB), "png");
		assertThat(new Color(Pictures.open(processor.process(clear).full()).getRGB(25, 25)).getRed()).isGreaterThan(250);
	}

	@ParameterizedTest
	@ValueSource(strings = {"<html><script>alert(1)</script></html>", "GIF89a.........", "%PDF-1.7 ........", ""})
	void refusesOtherFilesWhateverTheyAreCalled(String content) {
		refused(content.getBytes(StandardCharsets.US_ASCII), "PHOTO_WRONG_TYPE");
	}

	@Test
	void refusesDamagedAndOversizedFiles() {
		refused(Arrays.copyOf(Pictures.redAndBlue(300, 200, "png"), 60), "PHOTO_UNREADABLE");
		refused(new byte[PhotoProcessor.MAX_BYTES + 1], "PHOTO_TOO_LARGE");
	}

	@Test
	void refusesATinyFileThatClaimsToBeAnEnormousPicture() {
		byte[] png = Pictures.redAndBlue(10, 10, "png");
		ByteBuffer header = ByteBuffer.wrap(png);
		header.putInt(16, 50_000).putInt(20, 50_000);
		CRC32 crc = new CRC32();
		crc.update(png, 12, 17);
		header.putInt(29, (int) crc.getValue());
		refused(png, "PHOTO_TOO_MANY_PIXELS");
	}

	private void refused(byte[] upload, String code) {
		assertThatThrownBy(() -> processor.process(upload))
				.isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo(code));
	}

	private static String text(byte[] file) {
		return new String(file, StandardCharsets.ISO_8859_1);
	}
}
