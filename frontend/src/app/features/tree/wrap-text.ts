/** Breaks text into at most `maxLines` lines that fit, ending with … if some had to be left out. */
export function wrapText(text: string, width: number, maxLines: number, measure: (text: string) => number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const longer = line ? `${line} ${word}` : word;
    if (!line || measure(longer) <= width) {
      line = longer;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) {
    lines.push(line);
  }
  const kept = lines.slice(0, maxLines);
  return kept.map((current, i) => {
    const cut = i === maxLines - 1 && lines.length > maxLines;
    if (!cut && measure(current) <= width) {
      return current;
    }
    // Whole letters only: in Hindi, a letter and its vowel sign must stay together.
    const letters = Array.from(new Intl.Segmenter().segment(current), (part) => part.segment);
    while (letters.length > 1 && measure(`${letters.join('')}…`) > width) {
      letters.pop();
    }
    return `${letters.join('').trimEnd()}…`;
  });
}
