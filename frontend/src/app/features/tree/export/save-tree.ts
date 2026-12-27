import { Drawing, drawSheet, sheetSize } from './draw';
import { PAGE_MARGIN, planPages } from './pages';
import { pdfOfPictures } from './pdf';

/** iPhones refuse larger canvases, and drawing them would run out of memory. */
const MOST_PIXELS = 16_000_000;
const LONGEST_SIDE = 16_000;
const PIXELS_PER_POINT = 200 / 72;

export function pictureScale({ width, height }: { width: number; height: number }): number {
  return Math.min(3, Math.sqrt(MOST_PIXELS / (width * height)), LONGEST_SIDE / Math.max(width, height));
}

/** The whole family as one picture, as sharp as the browser can manage. */
export async function treePng(drawing: Drawing): Promise<Blob> {
  const { width, height } = sheetSize(drawing);
  const scale = pictureScale({ width, height });
  const { canvas, context } = newCanvas(Math.floor(width * scale), Math.floor(height * scale));
  context.scale(scale, scale);
  drawSheet(context, drawing, { x: 0, y: 0, width, height }, drawing.token('--rice'));
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('This browser could not save the picture'))), 'image/png'),
  );
}

/** A4 pages for printing. Large trees continue over several pages. */
export async function treePdf(drawing: Drawing, label: (page: number, pages: number) => string): Promise<Blob> {
  const { width, height } = sheetSize(drawing);
  const { paper, scale, pages } = planPages(width, height);
  const pictures = [];
  for (const [i, area] of pages.entries()) {
    const { canvas, context } = newCanvas(Math.round(paper.width * PIXELS_PER_POINT), Math.round(paper.height * PIXELS_PER_POINT));
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.scale(PIXELS_PER_POINT, PIXELS_PER_POINT);
    context.save();
    context.translate(PAGE_MARGIN, PAGE_MARGIN);
    context.scale(scale, scale);
    context.beginPath();
    context.rect(0, 0, area.width, area.height);
    context.clip();
    context.translate(-area.x, -area.y);
    drawSheet(context, drawing, area, 'white');
    context.restore();
    context.font = `400 9px ${drawing.token('--font-body')}`;
    context.fillStyle = drawing.token('--kajal-soft');
    context.textAlign = 'center';
    context.fillText(label(i + 1, pages.length), paper.width / 2, paper.height - PAGE_MARGIN + 4);
    // toBlob may wait up to a second for the browser to be idle, which adds up over many pages.
    const jpeg = Uint8Array.from(atob(canvas.toDataURL('image/jpeg', 0.92).split(',')[1]), (letter) => letter.charCodeAt(0));
    if (!jpeg.length) {
      throw new Error('This browser could not save the page');
    }
    pictures.push({ jpeg, width: canvas.width, height: canvas.height });
    canvas.width = 0; // gives the memory back before the next page
    await new Promise((resolve) => setTimeout(resolve)); // lets the page respond between pages
  }
  return new Blob([pdfOfPictures(pictures, paper, drawing.title)], { type: 'application/pdf' });
}

function newCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('This browser could not make a canvas');
  }
  return { canvas, context };
}

/** Loads every photo. Rejects if one fails, so that nobody prints a tree with a face missing. */
export async function loadPhotos(addresses: string[]): Promise<Map<string, HTMLImageElement>> {
  const photos = new Map<string, HTMLImageElement>();
  const waiting = [...new Set(addresses)];
  const worker = async () => {
    for (let address = waiting.pop(); address; address = waiting.pop()) {
      const image = new Image();
      image.src = address;
      await image.decode();
      photos.set(address, image);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return photos;
}
