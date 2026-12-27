package in.bihartree.person;

import java.util.Arrays;
import java.util.List;
import java.util.Locale;

/** Compares names allowing for the many ways Hindi names are spelled in English: Seeta and Sita, Raam and Ram. */
final class NameMatch {

	private static final double CLOSE_ENOUGH = 0.9;

	private NameMatch() {
	}

	static boolean similar(PersonDetails a, PersonDetails b) {
		return similar(a.nameEn(), b.nameEn()) || similar(a.nameHi(), b.nameHi());
	}

	/** Every word of the shorter name must match a word of the longer one. */
	static boolean similar(String a, String b) {
		List<String> first = words(a);
		List<String> second = words(b);
		if (first.isEmpty() || second.isEmpty()) {
			return false;
		}
		List<String> shorter = first.size() <= second.size() ? first : second;
		List<String> longer = shorter == first ? second : first;
		return shorter.stream().allMatch(word -> longer.stream().anyMatch(other -> closeness(word, other) >= CLOSE_ENOUGH));
	}

	private static List<String> words(String name) {
		if (name == null) {
			return List.of();
		}
		String plain = name.toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{M}]+", " ")
				.replace("ee", "i").replace("oo", "u").replaceAll("([a-z])\\1", "$1").strip();
		return plain.isEmpty() ? List.of() : Arrays.asList(plain.split(" "));
	}

	/** Jaro-Winkler similarity, from 0 (nothing alike) to 1 (the same). */
	static double closeness(String a, String b) {
		if (a.equals(b)) {
			return 1;
		}
		int reach = Math.max(0, Math.max(a.length(), b.length()) / 2 - 1);
		boolean[] usedA = new boolean[a.length()];
		boolean[] usedB = new boolean[b.length()];
		int matches = 0;
		for (int i = 0; i < a.length(); i++) {
			for (int j = Math.max(0, i - reach); j < Math.min(b.length(), i + reach + 1); j++) {
				if (!usedB[j] && a.charAt(i) == b.charAt(j)) {
					usedA[i] = usedB[j] = true;
					matches++;
					break;
				}
			}
		}
		if (matches == 0) {
			return 0;
		}
		int outOfOrder = 0;
		for (int i = 0, j = 0; i < a.length(); i++) {
			if (usedA[i]) {
				while (!usedB[j]) {
					j++;
				}
				if (a.charAt(i) != b.charAt(j++)) {
					outOfOrder++;
				}
			}
		}
		double m = matches;
		double jaro = (m / a.length() + m / b.length() + (m - outOfOrder / 2.0) / m) / 3;
		int prefix = 0;
		while (prefix < Math.min(4, Math.min(a.length(), b.length())) && a.charAt(prefix) == b.charAt(prefix)) {
			prefix++;
		}
		return jaro + prefix * 0.1 * (1 - jaro);
	}
}
