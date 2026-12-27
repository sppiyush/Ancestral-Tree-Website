import { CARD } from '../layout/types';

/** Sizes on paper are in points: 72 to an inch. */
const A4 = { short: 595.28, long: 841.89 };
export const PAGE_MARGIN = 28;
const LABEL = 16;
/** Points per unit of the drawing. Names are 17 units high, so this prints them at 7 points. */
const SMALLEST = 0.42;
const LARGEST = 0.8;
/** Neighbouring pages repeat a strip this wide, so every card is whole on at least one page. */
const OVERLAP = { x: CARD.width + 8, y: CARD.height + 8 };

export interface PagePlan {
  paper: { width: number; height: number };
  scale: number;
  rows: number;
  columns: number;
  /** The part of the drawing on each page. */
  pages: { x: number; y: number; width: number; height: number }[];
}

/** One A4 page if names stay readable, otherwise as few pages as possible to join together. */
export function planPages(width: number, height: number): PagePlan {
  const plans = [
    { width: A4.long, height: A4.short },
    { width: A4.short, height: A4.long },
  ].map((paper) => {
    const room = { width: paper.width - 2 * PAGE_MARGIN, height: paper.height - 2 * PAGE_MARGIN - LABEL };
    const fit = Math.min(LARGEST, room.width / width, room.height / height);
    const scale = Math.max(SMALLEST, fit);
    const view = { width: room.width / scale, height: room.height / scale };
    const count = (whole: number, page: number, overlap: number) =>
      whole <= page + 0.001 ? 1 : Math.ceil((whole - overlap) / (page - overlap));
    const columns = count(width, view.width, OVERLAP.x);
    const rows = count(height, view.height, OVERLAP.y);
    // Spare room is shared out evenly, so the drawing is centred over all the pages together.
    const start = (whole: number, page: number, overlap: number, pages: number) =>
      (whole - (pages * (page - overlap) + overlap)) / 2;
    const left = start(width, view.width, OVERLAP.x, columns);
    const top = start(height, view.height, OVERLAP.y, rows);
    const pages = Array.from({ length: rows * columns }, (_, i) => ({
      x: left + (i % columns) * (view.width - OVERLAP.x),
      y: top + Math.floor(i / columns) * (view.height - OVERLAP.y),
      ...view,
    }));
    return { paper, scale, rows, columns, pages };
  });
  return plans.sort((a, b) => a.pages.length - b.pages.length || b.scale - a.scale)[0];
}
