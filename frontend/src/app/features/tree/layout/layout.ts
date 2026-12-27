import { arrange, personX } from './arrange';
import { buildFamilies } from './families';
import { route } from './route';
import { assignRows } from './rows';
import { CARD, FamilyInput, Segment, TreeLayout } from './types';

const PART_GAP = 80;

/** Turns a family into card positions and lines. The same family always gives the same drawing. */
export function layoutTree(input: FamilyInput): TreeLayout {
  const ids = input.people.map((person) => person.id).sort((a, b) => a - b);
  const birth = new Map(input.people.map((person) => [person.id, person.birthYear ?? Infinity]));
  const families = buildFamilies(input);
  const { rows, parts } = assignRows(ids, families);
  const partOf = new Map(parts.flatMap((part, i) => part.map((id) => [id, i] as const)));

  const layout: TreeLayout = { cards: [], families: [], width: 0, height: 0 };
  const order = parts.map((_, i) => i).sort((a, b) => parts[b].length - parts[a].length || parts[a][0] - parts[b][0]);
  for (const index of order) {
    const part = parts[index];
    const own = families.filter((family) => partOf.get(family.parents[0]) === index);
    const arrangement = arrange(part, own, rows, birth);
    const { rowTops, lines } = route(own, rows, arrangement);

    // Line everything up from the left edge, one part of the family after another.
    const cards = part.map((id) => ({
      id,
      x: personX(id, arrangement.blockOf) - CARD.width / 2,
      y: rowTops[rows.get(id)!],
      row: rows.get(id)!,
    }));
    const xs = lines.flatMap((family) => [...family.trunk, ...family.drops].flatMap(({ x1, x2 }) => [x1, x2]));
    const left = Math.min(...cards.map((card) => card.x), ...xs);
    const right = Math.max(...cards.map((card) => card.x + CARD.width), ...xs);
    const bottom = Math.max(
      ...cards.map((card) => card.y + CARD.height),
      ...lines.flatMap((family) => family.trunk.map((segment) => segment.y2)),
    );
    const shift = (layout.width ? layout.width + PART_GAP : 0) - left;
    const move = <T extends Segment>(segment: T): T => ({ ...segment, x1: segment.x1 + shift, x2: segment.x2 + shift });
    layout.cards.push(...cards.map((card) => ({ ...card, x: card.x + shift })));
    layout.families.push(
      ...lines.map((family) => ({
        ...family,
        marriage: family.marriage && move(family.marriage),
        trunk: family.trunk.map(move),
        drops: family.drops.map(move),
      })),
    );
    layout.width = right + shift;
    layout.height = Math.max(layout.height, bottom);
  }
  return layout;
}
