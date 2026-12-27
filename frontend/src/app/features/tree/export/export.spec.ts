import { CARD } from '../layout/types';
import { planPages } from './pages';
import { pdfOfPictures } from './pdf';

describe('printed pages', () => {
  it('puts a small family on one page', () => {
    const plan = planPages(1000, 700);
    expect(plan.pages.length).toBe(1);
    const [page] = plan.pages;
    expect(page.x).toBeLessThanOrEqual(0);
    expect(page.x + page.width).toBeGreaterThanOrEqual(1000);
    expect(page.y + page.height).toBeGreaterThanOrEqual(700);
  });

  it('turns the page for a tall family', () => {
    const { paper } = planPages(600, 1500);
    expect(paper.height).toBeGreaterThan(paper.width);
  });

  it('shows every card whole on some page, however large the tree', () => {
    for (const [width, height] of [[2100, 900], [5000, 1400], [21000, 1700], [3000, 5000]]) {
      const { pages, scale } = planPages(width, height);
      expect(scale * 17).toBeGreaterThan(7);
      for (let x = 0; x <= width - CARD.width; x += 37) {
        for (let y = 0; y <= height - CARD.height; y += 41) {
          const whole = pages.some((p) => p.x <= x && p.y <= y && p.x + p.width >= x + CARD.width && p.y + p.height >= y + CARD.height);
          if (!whole) {
            throw new Error(`A card at ${x}, ${y} in ${width} x ${height} is cut on every page`);
          }
        }
      }
    }
  });
});

describe('PDF file', () => {
  it('lists every object at the place where it starts', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const file = pdfOfPictures([1, 2].map(() => ({ jpeg, width: 10, height: 5 })), { width: 842, height: 595 }, 'कमलपुरी');
    const text = Array.from(file, (byte) => String.fromCharCode(byte)).join('');
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text).toContain('/Count 2');
    expect(text).toContain('<FEFF0915092E0932092A094109300940>');
    const table = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(table, table + 4)).toBe('xref');
    const offsets = [...text.slice(table).matchAll(/^(\d{10}) 00000 n $/gm)].map((match) => Number(match[1]));
    expect(offsets.length).toBe(9);
    offsets.forEach((offset, i) => expect(text.slice(offset).startsWith(`${i + 1} 0 obj`)).toBe(true));
  });
});
