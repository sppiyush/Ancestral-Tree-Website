import { Arrangement, personX, sideBySide } from './arrange';
import { Family } from './families';
import { CARD, COUPLE_GAP, Drop, FamilyLines, LINE_SPACE, Segment } from './types';

const LANE = 18;
const ABOVE_LANES = 30;
const BELOW_LANES = 40;
/** Space between two lines that meet the same card. */
const SPREAD = 28;

/** One family's line in the space between two rows. */
interface Net {
  family: Family;
  tops: { x: number; y: 'card' | 'marriage' }[];
  bottoms: { x: number; child: Family['children'][number] | null }[];
  low: number;
  high: number;
  lane: number;
}

/** Draws every family's line with its own lane, so lines from two families never join up. */
export function route(
  families: Family[],
  rowOf: Map<number, number>,
  { rows, blockOf, passages }: Arrangement,
): { rowTops: number[]; lines: FamilyLines[] } {
  const landings = spreadLandings(families, blockOf);
  const departures = new Map<number, string[]>();
  for (const family of families) {
    if (!sideBySide(family, blockOf)) {
      family.parents.forEach((parent) => departures.set(parent, [...(departures.get(parent) ?? []), family.key]));
    }
  }

  const gaps: Net[][] = rows.map(() => []);
  for (const family of families) {
    const own = passages.get(family.key)!;
    const parentRows = family.parents.map((parent) => rowOf.get(parent)!);
    const joined = sideBySide(family, blockOf);
    const last = Math.max(...parentRows, ...family.children.map((child) => rowOf.get(child.id)! - 1));
    if (joined && !family.children.length) {
      continue;
    }
    for (let row = Math.min(...parentRows); row <= last; row++) {
      const net: Net = { family, tops: [], bottoms: [], low: 0, high: 0, lane: 0 };
      if (own.has(row)) {
        net.tops.push({ x: own.get(row)!.x, y: 'card' });
      }
      net.bottoms = family.children
        .filter((child) => rowOf.get(child.id) === row + 1)
        .map((child) => ({ x: landings.get(`${family.key}/${child.id}`)!, child }));
      if (own.has(row + 1)) {
        net.bottoms.push({ x: own.get(row + 1)!.x, child: null });
      }
      gaps[row].push(net);
    }
  }

  const rowTops = [0];
  gaps.forEach((nets, row) => {
    attachParents(nets, row, rowOf, blockOf, departures);
    const lanes = assignLanes(nets);
    rowTops.push(rowTops[row] + CARD.height + ABOVE_LANES + Math.max(0, lanes - 1) * LANE + BELOW_LANES);
  });

  const lines = new Map<string, FamilyLines>(
    families.map((family) => [
      family.key,
      { key: family.key, parentIds: family.parents, marriage: marriageLine(family, rowOf, blockOf, rowTops), trunk: [], drops: [] },
    ]),
  );
  gaps.forEach((nets, row) => nets.forEach((net) => draw(net, row, rowTops, lines.get(net.family.key)!)));
  return { rowTops, lines: [...lines.values()] };
}

function marriageLine(family: Family, rowOf: Map<number, number>, blockOf: Arrangement['blockOf'], rowTops: number[]): Segment | null {
  if (!sideBySide(family, blockOf)) {
    return null;
  }
  const [left, right] = family.parents.map((parent) => personX(parent, blockOf)).sort((a, b) => a - b);
  const y = rowTops[rowOf.get(family.parents[0])!] + CARD.height / 2;
  return { x1: left + CARD.width / 2, y1: y, x2: right - CARD.width / 2, y2: y };
}

/** A child with two sets of parents gets two separate lines. */
function spreadLandings(families: Family[], blockOf: Arrangement['blockOf']): Map<string, number> {
  const arriving = new Map<number, string[]>();
  families.forEach((family) => family.children.forEach(({ id }) => arriving.set(id, [...(arriving.get(id) ?? []), family.key])));
  const result = new Map<string, number>();
  const from = new Map(families.map((family) => [family.key, Math.min(...family.parents.map((parent) => personX(parent, blockOf)))]));
  arriving.forEach((keys, id) => {
    keys.sort((a, b) => from.get(a)! - from.get(b)!);
    keys.forEach((key, i) => result.set(`${key}/${id}`, personX(id, blockOf) + (i - (keys.length - 1) / 2) * SPREAD));
  });
  return result;
}

function attachParents(
  nets: Net[],
  row: number,
  rowOf: Map<number, number>,
  blockOf: Arrangement['blockOf'],
  departures: Map<number, string[]>,
): void {
  const taken: { net: Net; x: number }[] = nets.flatMap((net) => [...net.bottoms, ...net.tops].map(({ x }) => ({ net, x })));
  const attach = (net: Net, wanted: number, centre: number, reach: number): number => {
    const free = (x: number) => taken.every((other) => other.net === net || Math.abs(other.x - x) >= LINE_SPACE);
    // A straight line looks best, so use one when a child is nearly below, but keep clear of the cards.
    const own = net.bottoms.find(({ x }) => Math.abs(x - wanted) < LINE_SPACE && Math.abs(x - centre) <= reach - 4);
    const choices = own ? [own.x] : [];
    for (let shift = 0; shift <= 2 * reach; shift++) {
      choices.push(...[wanted + shift, wanted - shift].filter((x) => Math.abs(x - centre) <= reach));
    }
    const x = choices.find(free) ?? wanted;
    taken.push({ net, x });
    return x;
  };
  for (const net of nets) {
    const { parents, key } = net.family;
    if (sideBySide(net.family, blockOf)) {
      if (rowOf.get(parents[0]) === row) {
        const centre = (personX(parents[0], blockOf) + personX(parents[1], blockOf)) / 2;
        net.tops.push({ x: attach(net, centre, centre, COUPLE_GAP / 2 - 6), y: 'marriage' });
      }
      continue;
    }
    for (const parent of parents.filter((id) => rowOf.get(id) === row)) {
      const keys = departures.get(parent)!;
      const centre = personX(parent, blockOf);
      const wanted = centre + (keys.indexOf(key) - (keys.length - 1) / 2) * Math.min(SPREAD, (CARD.width - 40) / keys.length);
      net.tops.push({ x: attach(net, wanted, centre, CARD.width / 2 - 16), y: 'card' });
    }
  }
}

/** Orders the lanes to avoid needless crossings, then shares a lane where lines are far apart. */
function assignLanes(nets: Net[]): number {
  const order: Net[] = [];
  for (const net of nets) {
    const points = [...net.tops, ...net.bottoms].map(({ x }) => x);
    net.low = Math.min(...points);
    net.high = Math.max(...points);
    if (net.low === net.high) {
      continue;
    }
    // Try every place in the order. Moving past one other line changes only that pair's crossings.
    let cost = 0;
    let best = { cost: 0, place: 0 };
    order.forEach((other, i) => {
      cost += crossingsWhenAbove(other, net) - crossingsWhenAbove(net, other);
      if (cost <= best.cost) {
        best = { cost, place: i + 1 };
      }
    });
    order.splice(best.place, 0, net);
  }
  let lanes = 0;
  order.forEach((net, i) => {
    for (const other of order.slice(0, i)) {
      if (other.low < net.high + LINE_SPACE && other.high > net.low - LINE_SPACE) {
        net.lane = Math.max(net.lane, other.lane + 1);
      }
    }
    lanes = Math.max(lanes, net.lane + 1);
  });
  return lanes;
}

function crossingsWhenAbove(upper: Net, lower: Net): number {
  const within = (points: { x: number }[], net: Net) => points.filter(({ x }) => x > net.low && x < net.high).length;
  return within(upper.bottoms, lower) + within(lower.tops, upper);
}

function draw(net: Net, row: number, rowTops: number[], lines: FamilyLines): void {
  const cardBottom = rowTops[row] + CARD.height;
  const lane = cardBottom + ABOVE_LANES + net.lane * LANE;
  const down = (x: number, y1: number, y2: number): Segment => ({ x1: x, y1, x2: x, y2 });
  net.tops.forEach(({ x, y }) => lines.trunk.push(down(x, y === 'card' ? cardBottom : rowTops[row] + CARD.height / 2, lane)));
  if (net.high > net.low) {
    lines.trunk.push({ x1: net.low, y1: lane, x2: net.high, y2: lane });
  }
  for (const { x, child } of net.bottoms) {
    if (child) {
      lines.drops.push({ ...down(x, lane, rowTops[row + 1]), childId: child.id, links: child.links } satisfies Drop);
    } else {
      lines.trunk.push(down(x, lane, rowTops[row + 1] + CARD.height));
    }
  }
}
