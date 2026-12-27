/** A PDF with one JPEG picture filling each page. Pictures keep Hindi exactly as the browser shaped it. */
export function pdfOfPictures(
  pictures: { jpeg: Uint8Array; width: number; height: number }[],
  paper: { width: number; height: number },
  title: string,
): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const write = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part;
    parts.push(bytes);
    length += bytes.length;
  };
  const object = (id: number, ...body: (string | Uint8Array)[]) => {
    offsets[id] = length;
    write(`${id} 0 obj\n`);
    body.forEach(write);
    write('\nendobj\n');
  };

  const size = `${paper.width.toFixed(2)} ${paper.height.toFixed(2)}`;
  const page = (i: number) => 4 + i * 3;
  write('%PDF-1.4\n');
  write(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])); // marks the file as binary
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, `<< /Type /Pages /Count ${pictures.length} /Kids [${pictures.map((_, i) => `${page(i)} 0 R`).join(' ')}] >>`);
  object(3, `<< /Title <${utf16(title)}> >>`);
  pictures.forEach(({ jpeg, width, height }, i) => {
    const draw = `q ${size.replace(' ', ' 0 0 ')} 0 0 cm /P Do Q`;
    object(page(i), `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${size}] /Contents ${page(i) + 1} 0 R /Resources << /XObject << /P ${page(i) + 2} 0 R >> >> >>`);
    object(page(i) + 1, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
    object(
      page(i) + 2,
      `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
      jpeg,
      '\nendstream',
    );
  });
  const table = length;
  write(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  offsets.slice(1).forEach((offset) => write(`${String(offset).padStart(10, '0')} 00000 n \n`));
  write(`trailer\n<< /Size ${offsets.length} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${table}\n%%EOF\n`);

  const file = new Uint8Array(length);
  let position = 0;
  for (const part of parts) {
    file.set(part, position);
    position += part.length;
  }
  return file;
}

function utf16(text: string): string {
  return 'FEFF' + Array.from({ length: text.length }, (_, i) => text.charCodeAt(i).toString(16).padStart(4, '0')).join('').toUpperCase();
}
