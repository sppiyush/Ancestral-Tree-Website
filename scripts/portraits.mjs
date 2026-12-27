// Draws invented faces in a Mithila-like style, for sample data. No photos of real people are used.
import { crc32, deflateSync } from 'node:zlib';

const WIDTH = 360;
const HEIGHT = 450;
const INK = [35, 31, 32];
const SKIN = [[196, 140, 96], [178, 120, 80], [160, 104, 68], [208, 156, 112]];
const CLOTH = [[178, 58, 46], [46, 96, 74], [60, 84, 130], [150, 74, 104], [192, 128, 40]];
const WALL = [[240, 226, 200], [226, 232, 214], [236, 216, 206], [222, 228, 232]];

const ellipse = (cx, cy, rx, ry) => (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
/** An almond, like the large eyes of Mithila paintings. */
const almond = (cx, cy, rx, ry) => (x, y) => Math.abs(x - cx) < rx && Math.abs(y - cy) < ry * (1 - ((x - cx) / rx) ** 2);
/** A curved brush stroke, thinner at the ends. */
const stroke = (cx, cy, half, bend, thick) => (x, y) => {
  const t = (x - cx) / half;
  return Math.abs(t) < 1 && Math.abs(y - cy - bend * t * t) < thick * (1 - 0.6 * t * t);
};

/** @returns {Buffer} a PNG. The same choices always give the same face. */
export function portrait({ seed, female, age, year, married = false }) {
  const pick = (list, salt) => list[(seed * 7 + salt * 13) % list.length];
  const child = age < 13;
  const skin = pick(SKIN, 1);
  const cloth = pick(CLOTH, 2);
  const hair = age > 64 ? [226, 222, 214] : age > 48 ? [128, 122, 118] : INK;
  const rx = (child ? 66 : 58) + (seed % 3) * 3;
  const ry = (child ? 68 : 78) + (seed % 4) * 2;
  const cy = child ? 200 : 188;
  const shapes = [];
  const add = (test, colour) => shapes.push([test, colour]);
  const outlined = (cx, y, w, h, colour) => {
    add(ellipse(cx, y, w + 3, h + 3), INK);
    add(ellipse(cx, y, w, h), colour);
  };

  const veil = female && married;
  if (female && !child && !veil) outlined(180, cy + 40, rx + 24, ry + 52, hair);
  if (veil) {
    outlined(180, cy + 24, rx + 44, ry + 58, cloth);
    add((x, y) => ellipse(180, cy + 24, rx + 34, ry + 48)(x, y) && !ellipse(180, cy + 24, rx + 28, ry + 42)(x, y), [238, 190, 76]);
  }
  add((x, y) => Math.abs(x - 180) < 27 && y > cy + 40 && y < 380, INK);
  add((x, y) => Math.abs(x - 180) < 24 && y > cy + 40 && y < 380, skin);
  const shoulders = child ? 462 : 446;
  outlined(180, shoulders, child ? 112 : 148, 146, cloth);
  add((x, y) => ellipse(180, shoulders, child ? 104 : 140, 138)(x, y) && (x + y) % 26 < 3 && (x - y + 900) % 26 < 13, [250, 240, 220]);
  add((x, y) => almond(180, shoulders - 143, 40, 30)(x, y) && y > shoulders - 143, INK);
  add((x, y) => almond(180, shoulders - 146, 38, 29)(x, y) && y > shoulders - 150, skin);

  if (!veil) outlined(180, cy - 14, rx + 9, ry + 4, hair);
  for (const side of [-1, 1]) {
    if (!veil) outlined(180 + side * rx, cy + 4, 9, 15, skin);
    if (female && !child) outlined(180 + side * (rx + 1), cy + 30, 6, 8, [238, 190, 76]);
  }
  outlined(180, cy, rx, ry, skin);
  // Hair parted in the middle for women and girls, and combed to one side otherwise.
  const parting = female ? 180 : 156;
  const hairline = cy - ry * (age > 58 && !female ? 0.78 : 0.56);
  add((x, y) => ellipse(180, cy, rx + 1, ry + 1)(x, y) && y < hairline + ((x - parting) / rx) ** 2 * 26 - (Math.abs(x - parting) < 2.5 ? 60 : 0), hair);

  const eye = child ? 21 : 19;
  for (const side of [-1, 1]) {
    const ex = 180 + side * 28;
    add(almond(ex, cy, eye + 4, 13), INK);
    add(almond(ex, cy, eye, 9.5), [252, 248, 238]);
    add(ellipse(ex, cy, 6.5, 7), INK);
    add(ellipse(ex + 2, cy - 2.5, 1.8, 1.8), [255, 255, 255]);
    add(stroke(ex, cy - 23, 21, 7, 3), hair);
    if (age > 60) add(stroke(ex, cy + 19, 13, -4, 1.1), [110, 70, 46]);
  }
  add((x, y) => y > cy + 8 && y < cy + 34 && Math.abs(x - 180 + (y - cy - 8) * 0.24) < 1.6, INK);
  add(stroke(177, cy + 36, 9, -4, 1.8), INK);
  add(almond(180, cy + 52, 17, 6), [164, 52, 44]);
  add(stroke(180, cy + 52, 16, -2, 0.9), INK);
  if (!female && age > 24 && seed % 3) add(stroke(180, cy + 43, 25, 5, 4.5), hair);
  if (female && age > 10) add(ellipse(180, cy - 26, 5, 5), [186, 38, 34]);
  if (age > 55 && seed % 2) {
    for (const side of [-1, 1]) {
      const ring = ellipse(180 + side * 28, cy, 27, 22);
      const inner = ellipse(180 + side * 28, cy, 24.5, 19.5);
      add((x, y) => ring(x, y) && !inner(x, y), INK);
    }
  }
  // A double-line border filled with hatching
  const edge = (x, y) => Math.min(x, y, WIDTH - x, HEIGHT - y);
  add((x, y) => edge(x, y) < 17, INK);
  add((x, y) => edge(x, y) < 15 && (x + y) % 9 > 2.4, [246, 238, 222]);

  const wall = pick(WALL, 3);
  const dots = (x, y) => ((x % 36) - 18) ** 2 + ((y % 36) - 18) ** 2 < 7;
  const colourAt = (x, y) => {
    for (let i = shapes.length - 1; i >= 0; i--) if (shapes[i][0](x, y)) return shapes[i][1];
    return dots(x, y) ? cloth : wall;
  };
  return png((x, y) => {
    const sum = [0, 0, 0];
    for (const dx of [0.25, 0.75]) {
      for (const dy of [0.25, 0.75]) colourAt(x + dx, y + dy).forEach((part, i) => (sum[i] += part / 4));
    }
    return aged(sum, year);
  });
}

/** Older pictures are brown or faded. */
function aged([r, g, b], year) {
  const grey = 0.3 * r + 0.59 * g + 0.11 * b;
  if (year < 1968) return [grey * 0.86 + 38, grey * 0.78 + 28, grey * 0.64 + 18];
  if (year < 1990) return [r * 0.8 + 44, g * 0.76 + 38, b * 0.7 + 36];
  return [r, g, b];
}

function png(colour) {
  const rows = Buffer.alloc((WIDTH * 3 + 1) * HEIGHT);
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      colour(x, y).forEach((part, i) => (rows[y * (WIDTH * 3 + 1) + 1 + x * 3 + i] = Math.min(255, Math.round(part))));
    }
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const frame = Buffer.alloc(body.length + 8);
    frame.writeUInt32BE(data.length, 0);
    body.copy(frame, 4);
    frame.writeUInt32BE(crc32(body), body.length + 4);
    return frame;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(WIDTH, 0);
  header.writeUInt32BE(HEIGHT, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
