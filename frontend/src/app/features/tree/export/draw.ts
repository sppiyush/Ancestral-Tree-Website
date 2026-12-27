import { MOTIFS, MotifStyle, motifFor } from '../../../shared/motif';
import { CARD, Drop, Segment, TreeLayout } from '../layout/types';
import { CardText } from '../tree-canvas';

/** Everything on the sheet, already worded and loaded. */
export interface Drawing {
  layout: TreeLayout;
  texts: Map<number, CardText>;
  kind: (drop: Drop) => string;
  hidden: Map<number, number>;
  /** By address. */
  photos: Map<string, HTMLImageElement>;
  title: string;
  place: string;
  /** Resolves a design token, such as "--kajal". */
  token: (name: string) => string;
}

export interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

const MARGIN = 48;
const HEADING = 118;

export function sheetSize({ layout }: Pick<Drawing, 'layout'>): { width: number; height: number } {
  return { width: Math.max(layout.width, 420) + 2 * MARGIN, height: layout.height + HEADING + 2 * MARGIN };
}

/** Draws one part of the family sheet, looking the same as the tree on screen. */
export function drawSheet(context: CanvasRenderingContext2D, drawing: Drawing, area: Area, background: string): void {
  const { layout, texts, token } = drawing;
  const sheet = sheetSize(drawing);
  const colour = { kajal: token('--kajal'), soft: token('--kajal-soft'), leaf: token('--leaf'), paper: token('--paper'), rice: token('--rice') };
  const display = token('--font-display');
  const body = token('--font-body');
  const write = (words: string, x: number, y: number, font: string, fill = colour.kajal) => {
    context.font = font;
    context.fillStyle = fill;
    context.fillText(words, x, y);
  };
  const line = (segments: Segment[], stroke: string, width: number, dash: number[] = []) => {
    context.beginPath();
    for (const { x1, y1, x2, y2 } of segments) {
      context.moveTo(x1, y1);
      context.lineTo(x2, y2);
    }
    context.strokeStyle = stroke;
    context.lineWidth = width;
    context.setLineDash(dash);
    context.lineCap = dash.length ? 'butt' : 'round';
    context.stroke();
    context.setLineDash([]);
  };
  const circle = (radius: number, stroke: string, width: number, fill?: string) => {
    context.beginPath();
    context.arc(68, 43, radius, 0, 2 * Math.PI);
    if (fill) {
      context.fillStyle = fill;
      context.fill();
    }
    context.strokeStyle = stroke;
    context.lineWidth = width;
    context.stroke();
  };

  context.save();
  context.textAlign = 'center';
  context.fillStyle = background;
  context.fillRect(area.x, area.y, area.width, area.height);
  write(drawing.title, sheet.width / 2, MARGIN + 34, `400 38px ${display}`);
  write(drawing.place, sheet.width / 2, MARGIN + 66, `400 19px ${body}`, colour.soft);
  for (const y of [MARGIN + 86, MARGIN + 91]) {
    line([{ x1: sheet.width / 2 - 90, x2: sheet.width / 2 + 90, y1: y, y2: y }], colour.kajal, 1.5);
  }

  const left = (sheet.width - layout.width) / 2;
  const top = MARGIN + HEADING;
  context.translate(left, top);
  const near = (x: number, y: number, width: number, height: number) =>
    x + left < area.x + area.width && x + left + width > area.x && y + top < area.y + area.height && y + top + height > area.y;

  for (const family of layout.families) {
    const special = family.drops.filter((drop) => drop.links.some((link) => link.type !== 'BIOLOGICAL'));
    const shared = [...(family.marriage ? [family.marriage] : []), ...family.trunk];
    line([...shared, ...family.drops.filter((drop) => !special.includes(drop))], colour.kajal, 9);
    line(special, colour.kajal, 9, [9, 6]);
    line([...shared, ...family.drops], background, 6);
    line(family.drops.filter((drop) => texts.get(drop.childId)?.living), colour.leaf, 3.4, [1.4, 4]);
    context.textAlign = 'left';
    for (const drop of special) {
      context.font = `400 14px ${body}`;
      context.strokeStyle = background;
      context.lineWidth = 5;
      context.lineJoin = 'round';
      context.strokeText(drawing.kind(drop), drop.x2 + 9, drop.y2 - 9);
      write(drawing.kind(drop), drop.x2 + 9, drop.y2 - 9, context.font);
    }
    context.textAlign = 'center';
  }

  for (const card of layout.cards) {
    if (!near(card.x - 30, card.y, CARD.width + 60, CARD.height + 20)) {
      continue;
    }
    const text = texts.get(card.id)!;
    context.save();
    context.translate(card.x, card.y);
    context.beginPath();
    context.roundRect(0, 0, CARD.width, CARD.height, 6);
    context.fillStyle = colour.paper;
    context.fill();
    context.strokeStyle = colour.kajal;
    context.lineWidth = 1.4;
    context.stroke();

    context.translate(0, (4 - text.name.length - text.years.length) * 5);
    const ring = text.living ? { colour: colour.leaf, width: 2.4 } : { colour: colour.kajal, width: 1.6 };
    circle(34, ring.colour, ring.width, colour.rice);
    circle(30, ring.colour, text.living ? 2.4 : 1, colour.paper);
    const photo = text.photo && drawing.photos.get(text.photo);
    if (photo) {
      context.save();
      context.beginPath();
      context.arc(68, 43, 30, 0, 2 * Math.PI);
      context.clip();
      // Fills the circle and keeps the top of the picture, where the face usually is.
      const side = Math.min(photo.naturalWidth, photo.naturalHeight);
      context.drawImage(photo, (photo.naturalWidth - side) / 2, 0, side, side, 38, 13, 60, 60);
      context.restore();
      circle(30, colour.kajal, 1);
    } else {
      context.save();
      context.globalAlpha = text.known ? 1 : 0.35;
      context.translate(48, 23);
      context.scale(0.62, 0.62);
      drawMotif(context, card.id, token);
      context.restore();
    }
    text.name.forEach((words, i) => write(words, 68, 96 + i * 18, `400 17px ${display}`, text.known ? colour.kajal : colour.soft));
    text.years.forEach((words, i) => write(words, 68, 96 + text.name.length * 18 + i * 15, `400 14px ${body}`));
    context.restore();

    const count = drawing.hidden.get(card.id);
    if (count) {
      context.beginPath();
      context.roundRect(card.x + CARD.width / 2 - 26, card.y + CARD.height - 15, 52, 30, 15);
      context.fillStyle = colour.kajal;
      context.fill();
      write(`+${count}`, card.x + CARD.width / 2, card.y + CARD.height + 5, `600 15px ${body}`, colour.paper);
    }
  }
  context.restore();
}

function drawMotif(context: CanvasRenderingContext2D, id: number, token: Drawing['token']): void {
  const fills: Partial<Record<MotifStyle, string>> = { leaf: '--leaf', red: '--sindoor', yellow: '--haldi', paper: '--paper' };
  context.lineJoin = 'round';
  context.lineCap = 'round';
  for (const { style, d } of MOTIFS[motifFor(id)]) {
    const path = new Path2D(d);
    const fill = fills[style];
    if (fill) {
      context.fillStyle = token(fill);
      context.fill(path);
    }
    context.strokeStyle = token(style === 'light' ? '--rice' : '--kajal');
    context.lineWidth = fill ? 1.6 : 1.2;
    context.stroke(path);
  }
}
