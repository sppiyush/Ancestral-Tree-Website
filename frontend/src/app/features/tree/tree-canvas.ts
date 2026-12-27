import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { select } from 'd3-selection';
import 'd3-transition';
import { ZoomTransform, zoom, zoomIdentity } from 'd3-zoom';
import { Motif, MotifName } from '../../shared/motif';
import { CARD, Card, Drop, FamilyLines, Segment, TreeLayout } from './layout/types';

export interface CardText {
  label: string;
  name: string[];
  years: string[];
  known: boolean;
  living: boolean;
  photo: string | null;
}

const MOTIFS: MotifName[] = ['lotus', 'fish', 'bird', 'bamboo'];
const MARGIN = 28;
/** Below this size names cannot be read, so cards are drawn without them. */
const READABLE = 0.28;
const COMFORTABLE = 0.85;

/** Draws a family tree that can be moved and zoomed. Only what is near the screen is drawn. */
@Component({
  selector: 'app-tree-canvas',
  imports: [Motif, TranslocoPipe],
  host: { '(keydown)': 'move($event)' },
  template: `
    <svg #svg role="group" [attr.aria-label]="'treeView.drawing' | transloco">
      <defs><clipPath id="portrait"><circle cx="68" cy="43" r="30" /></clipPath></defs>
      <g [attr.transform]="transform().toString()">
        @for (family of visibleFamilies(); track family.key) {
          <g class="branch">
            <path class="outline" [attr.d]="family.solid" />
            @for (drop of family.special; track drop.childId) {
              <path class="outline dashed" [attr.d]="path([drop])" />
            }
            <path class="core" [attr.d]="family.all" />
            @for (drop of family.living; track drop.childId) {
              <path class="hatch" [attr.d]="path([drop])" />
            }
            @if (readable()) {
              @for (drop of family.special; track drop.childId) {
                <text class="kind" [attr.x]="drop.x2 + 9" [attr.y]="drop.y2 - 9">{{ kind()(drop) }}</text>
              }
            }
          </g>
        }
        @for (card of visibleCards(); track card.id) {
          <g
            class="card"
            role="button"
            [attr.data-person]="card.id"
            [attr.tabindex]="card.id === active() ? 0 : -1"
            [attr.aria-label]="texts().get(card.id)!.label"
            [attr.aria-pressed]="card.id === selected()"
            [attr.transform]="'translate(' + card.x + ' ' + card.y + ')'"
            [class.living]="texts().get(card.id)!.living"
            [class.unknown]="!texts().get(card.id)!.known"
            (click)="choose(card.id)"
            (keydown.enter)="choose(card.id)"
            (keydown.space)="$event.preventDefault(); choose(card.id)"
          >
            <g [class.new]="card.id === added()">
              <rect class="frame" [attr.width]="size.width" [attr.height]="size.height" rx="6" />
              @if (readable()) {
                <!-- Fewer lines of text sit lower, so every card looks balanced. -->
                <g [attr.transform]="'translate(0 ' + (4 - texts().get(card.id)!.name.length - texts().get(card.id)!.years.length) * 5 + ')'">
                  <circle class="ring" cx="68" cy="43" r="34" />
                  <circle class="ring inner" cx="68" cy="43" r="30" />
                  @if (texts().get(card.id)!.photo; as photo) {
                    <image [attr.href]="photo" x="38" y="13" width="60" height="60" preserveAspectRatio="xMidYMin slice" clip-path="url(#portrait)" />
                    <circle class="edge" cx="68" cy="43" r="30" />
                  } @else {
                    <g [app-motif]="motif(card.id)" transform="translate(48 23) scale(0.62)" />
                  }
                  @for (line of texts().get(card.id)!.name; track $index) {
                    <text class="name" x="68" [attr.y]="96 + $index * 18">{{ line + ' ' }}</text>
                  }
                  @for (line of texts().get(card.id)!.years; track $index) {
                    <text class="years" x="68" [attr.y]="96 + texts().get(card.id)!.name.length * 18 + $index * 15">{{ line + ' ' }}</text>
                  }
                </g>
              }
            </g>
          </g>
        }
        @for (badge of badges(); track badge.id) {
          <g
            class="badge"
            role="button"
            tabindex="0"
            [attr.aria-label]="'treeView.showHidden' | transloco: { count: badge.count, name: texts().get(badge.id)!.name.join(' ') }"
            [attr.transform]="'translate(' + badge.x + ' ' + badge.y + ')'"
            (click)="expand.emit(badge.id)"
            (keydown.enter)="expand.emit(badge.id)"
            (keydown.space)="$event.preventDefault(); expand.emit(badge.id)"
          >
            <rect x="-26" y="-15" width="52" height="30" rx="15" />
            <text y="5">+{{ badge.count }}</text>
          </g>
        }
      </g>
    </svg>
    <div class="controls">
      <button type="button" [attr.aria-label]="'treeView.zoomIn' | transloco" (click)="zoomBy(1.4)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></button>
      <button type="button" [attr.aria-label]="'treeView.zoomOut' | transloco" (click)="zoomBy(1 / 1.4)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg></button>
      <button type="button" [attr.aria-label]="'treeView.fit' | transloco" (click)="fit()"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg></button>
    </div>
  `,
  styles: `
    :host { position: relative; display: block; min-width: 0; overflow: hidden; }
    :host > svg { display: block; width: 100%; height: 100%; touch-action: none; cursor: grab; user-select: none; -webkit-user-select: none; }
    :host > svg:active { cursor: grabbing; }
    .branch path { fill: none; stroke-linecap: round; }
    .outline { stroke: var(--kajal); stroke-width: 9; }
    .outline.dashed { stroke-dasharray: 9 6; stroke-linecap: butt !important; }
    .core { stroke: var(--rice); stroke-width: 6; }
    .hatch { stroke: var(--leaf); stroke-width: 3.4; stroke-dasharray: 1.4 4; stroke-linecap: butt !important; }
    text { text-anchor: middle; fill: var(--kajal); }
    .kind { text-anchor: start; font: 400 14px var(--font-body); paint-order: stroke; stroke: var(--rice); stroke-width: 5px; stroke-linejoin: round; }
    .card, .badge { cursor: pointer; }
    .card:focus, .badge:focus { outline: none; }
    .frame { fill: var(--paper); stroke: var(--kajal); stroke-width: 1.4; }
    .card:hover .frame { fill: var(--rice); }
    .card[aria-pressed='true'] .frame { stroke: var(--sindoor); stroke-width: 4; }
    .card:focus-visible .frame, .badge:focus-visible rect { stroke: var(--leaf); stroke-width: 5; }
    .ring { fill: var(--rice); stroke: var(--kajal); stroke-width: 1.6; }
    .inner { fill: var(--paper); stroke-width: 1; }
    .edge { fill: none; stroke: var(--kajal); stroke-width: 1; }
    .living .ring { stroke: var(--leaf); stroke-width: 2.4; }
    .name { font: 400 17px var(--font-display); }
    .years { font: 400 14px var(--font-body); }
    .unknown .name { fill: var(--kajal-soft); }
    .unknown [app-motif] { opacity: 0.35; }
    .badge rect { fill: var(--kajal); stroke: var(--rice); stroke-width: 2; }
    .badge text { fill: var(--paper); font: 600 15px var(--font-body); }
    .new { transform-origin: 68px 0; animation: grow 650ms cubic-bezier(0.2, 0.8, 0.3, 1.1) backwards 250ms; }
    @keyframes grow { from { transform: scale(0.05); opacity: 0; } }
    .controls { position: absolute; top: var(--space-3); right: var(--space-3); display: grid; border: 1.5px solid var(--kajal); border-radius: var(--radius); background: var(--paper); overflow: hidden; }
    .controls button { display: grid; place-items: center; width: 2.75rem; height: 2.75rem; padding: 0; border: 0; background: none; cursor: pointer; }
    .controls button:focus-visible { outline-offset: -3px; }
    .controls button + button { border-top: 1.5px solid var(--rule); }
    .controls button:hover { background: var(--rice); }
    .controls svg { width: 1.4rem; height: 1.4rem; fill: none; stroke: var(--kajal); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  `,
})
export class TreeCanvas {
  readonly layout = input.required<TreeLayout>();
  readonly texts = input.required<Map<number, CardText>>();
  readonly selected = input<number | null>(null);
  readonly added = input<number | null>(null);
  /** How many people each collapsed person is hiding. */
  readonly hidden = input(new Map<number, number>());
  /** Words for a line that is not a birth relationship. */
  readonly kind = input.required<(drop: Drop) => string>();
  /** Something lying over the drawing, such as the bottom sheet, which must not hide the chosen person. */
  readonly cover = input<HTMLElement | null>(null);
  readonly chosen = output<number>();
  readonly expand = output<number>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly svg = viewChild.required<ElementRef<SVGSVGElement>>('svg');
  private readonly focused = signal<number | null>(null);
  protected readonly size = CARD;
  protected readonly transform = signal<ZoomTransform>(zoomIdentity);
  private readonly screen = signal({ width: 0, height: 0 });
  private placed = false;

  private readonly cards = computed(() => new Map(this.layout().cards.map((card) => [card.id, card])));
  /** The card that Tab reaches. Arrow keys move on from there. */
  protected readonly active = computed(
    () => [this.focused(), this.selected(), this.layout().cards[0]?.id].find((id) => id != null && this.cards().has(id)) ?? null,
  );
  protected readonly readable = computed(() => this.transform().k >= READABLE);

  /** The part of the drawing on screen, in large steps so that small movements change nothing. */
  private readonly view = computed(
    () => {
      const { x, y, k } = this.transform();
      const { width, height } = this.screen();
      const step = 300 / k;
      return {
        left: (Math.floor(-x / k / step) - 1) * step,
        right: (Math.ceil((width - x) / k / step) + 1) * step,
        top: (Math.floor(-y / k / step) - 1) * step,
        bottom: (Math.ceil((height - y) / k / step) + 1) * step,
      };
    },
    { equal: (a, b) => a.left === b.left && a.right === b.right && a.top === b.top && a.bottom === b.bottom },
  );
  protected readonly visibleCards = computed(() => {
    const view = this.view();
    const active = this.active();
    return this.layout().cards.filter(
      ({ id, x, y }) => id === active || (x < view.right && x + CARD.width > view.left && y < view.bottom && y + CARD.height > view.top),
    );
  });
  private readonly drawnFamilies = computed(() => this.layout().families.map((family) => this.prepare(family)));
  protected readonly visibleFamilies = computed(() => {
    const view = this.view();
    return this.drawnFamilies().filter(
      ({ box }) => box.left < view.right && box.right > view.left && box.top < view.bottom && box.bottom > view.top,
    );
  });
  protected readonly badges = computed(() =>
    [...this.hidden()].flatMap(([id, count]) => {
      const card = this.cards().get(id);
      return card ? [{ id, count, x: card.x + CARD.width / 2, y: card.y + CARD.height }] : [];
    }),
  );

  private readonly zoom = zoom<SVGSVGElement, unknown>()
    .scaleExtent([0.2, 2.5])
    .on('zoom', (event) => this.transform.set(event.transform));

  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      const svg = this.svg().nativeElement;
      select(svg).call(this.zoom).on('dblclick.zoom', null);
      const observer = new ResizeObserver(() => {
        this.screen.set({ width: svg.clientWidth, height: svg.clientHeight });
        this.arrive();
      });
      observer.observe(svg);
      destroy.onDestroy(() => observer.disconnect());
    });
    // Follow the chosen person, also when the family around them changes.
    effect(() => {
      const id = this.selected();
      this.cards();
      this.cover();
      if (id !== null && untracked(() => this.placed)) {
        afterNextRender(() => this.show(id), { injector: this.injector });
      }
    });
  }

  /** The first view: everything if it stays readable, otherwise the chosen or oldest person. */
  private arrive(): void {
    if (this.placed || !this.screen().width || !this.layout().cards.length) {
      return;
    }
    this.placed = true;
    const id = this.selected();
    if (this.fitScale() >= 0.5 && id === null) {
      this.fit(false);
    } else {
      const card = this.cards().get(id ?? -1);
      const oldest = this.layout().cards.find((candidate) => candidate.row === 0)!;
      const start = this.centredOn(card ?? oldest, COMFORTABLE);
      // The oldest generation goes at the top, with the family growing down from it.
      this.goTo(card ? start : zoomIdentity.translate(start.x, MARGIN).scale(start.k), false);
    }
  }

  protected choose(id: number): void {
    this.focused.set(id);
    this.chosen.emit(id);
  }

  focusCard(id: number): void {
    this.focused.set(id);
    const focus = () => {
      const card = this.host.nativeElement.querySelector<SVGElement>(`[data-person="${id}"]`);
      card?.focus({ preventScroll: true });
      return !!card;
    };
    // Straight away if possible, so that quick key presses each start from the right person.
    if (!focus()) {
      afterNextRender(focus, { injector: this.injector });
    }
  }

  fit(animate = true): void {
    const { width, height } = this.layout();
    const free = this.freeArea();
    const k = this.fitScale();
    this.zoom.scaleExtent([Math.min(0.2, k), 2.5]);
    this.goTo(
      zoomIdentity.translate((free.width - width * k) / 2, Math.max(MARGIN, (free.height - height * k) / 2)).scale(k),
      animate,
    );
  }

  protected zoomBy(factor: number): void {
    const free = this.freeArea();
    this.withMotion(true, (target) => this.zoom.scaleBy(target, factor, [free.width / 2, free.height / 2]));
  }

  /** Up goes to a parent, down to a child, left and right to the next person in the row. */
  protected move(event: KeyboardEvent): void {
    const id = Number((event.target as Element).getAttribute('data-person'));
    const from = this.cards().get(id);
    if (!from) {
      return;
    }
    const centre = (card: Card) => card.x + CARD.width / 2;
    const nearest = (cards: (Card | undefined)[]) =>
      (cards.filter(Boolean) as Card[]).sort((a, b) => Math.abs(centre(a) - centre(from)) - Math.abs(centre(b) - centre(from)))[0];
    const families = this.layout().families;
    let to: Card | undefined;
    if (event.key === 'ArrowUp') {
      to = nearest(families.filter((f) => f.drops.some((d) => d.childId === id)).flatMap((f) => f.parentIds.map((parent) => this.cards().get(parent))));
    } else if (event.key === 'ArrowDown') {
      to = nearest(families.filter((f) => f.parentIds.includes(id)).flatMap((f) => f.drops.map((d) => this.cards().get(d.childId))));
    } else if (event.key === 'ArrowLeft') {
      to = nearest(this.layout().cards.filter((card) => card.y === from.y && card.x < from.x));
    } else if (event.key === 'ArrowRight') {
      to = nearest(this.layout().cards.filter((card) => card.y === from.y && card.x > from.x));
    } else {
      return;
    }
    event.preventDefault();
    if (to) {
      this.focusCard(to.id);
      this.show(to.id);
    }
  }

  /** Moves the drawing only if this person is not already in clear view. */
  private show(id: number): void {
    const card = this.cards().get(id);
    if (!card) {
      return;
    }
    const { x, y, k } = this.transform();
    const free = this.freeArea();
    const left = card.x * k + x;
    const top = card.y * k + y;
    const clear = left >= 0 && top >= 0 && left + CARD.width * k <= free.width && top + CARD.height * k <= free.height;
    if (!clear || k < READABLE) {
      this.goTo(this.centredOn(card, k < READABLE ? COMFORTABLE : k));
    }
  }

  private centredOn(card: Card, k: number): ZoomTransform {
    const free = this.freeArea();
    return zoomIdentity
      .translate(free.width / 2 - (card.x + CARD.width / 2) * k, free.height / 2 - (card.y + CARD.height / 2) * k)
      .scale(k);
  }

  private fitScale(): number {
    const { width, height } = this.layout();
    const free = this.freeArea();
    return Math.min(1, (free.width - 2 * MARGIN) / width, (free.height - 2 * MARGIN) / height);
  }

  private freeArea(): { width: number; height: number } {
    const { width, height } = this.screen();
    const cover = this.cover()?.getBoundingClientRect();
    const own = this.svg().nativeElement.getBoundingClientRect();
    const overlaps = cover && cover.top < own.bottom && cover.left < own.right && cover.right > own.left;
    return { width, height: overlaps ? Math.max(CARD.height, cover.top - own.top) : height };
  }

  private goTo(transform: ZoomTransform, animate = true): void {
    this.withMotion(animate, (target) => this.zoom.transform(target, transform));
  }

  private withMotion(animate: boolean, action: (target: Parameters<typeof this.zoom.transform>[0]) => void): void {
    const svg = select(this.svg().nativeElement);
    const still = !animate || matchMedia('(prefers-reduced-motion: reduce)').matches;
    svg.interrupt();
    action(still ? svg : svg.transition().duration(350));
  }

  protected motif(id: number): MotifName {
    return MOTIFS[id % MOTIFS.length];
  }

  protected path(segments: Segment[]): string {
    return segments.map(({ x1, y1, x2, y2 }) => `M${x1} ${y1}L${x2} ${y2}`).join('');
  }

  private prepare(family: FamilyLines) {
    const special = family.drops.filter((drop) => drop.links.some((link) => link.type !== 'BIOLOGICAL'));
    const shared = [...(family.marriage ? [family.marriage] : []), ...family.trunk];
    const all = [...shared, ...family.drops];
    const xs = all.flatMap(({ x1, x2 }) => [x1, x2]);
    const ys = all.flatMap(({ y1, y2 }) => [y1, y2]);
    return {
      key: family.key,
      special,
      living: family.drops.filter((drop) => this.texts().get(drop.childId)?.living),
      solid: this.path([...shared, ...family.drops.filter((drop) => !special.includes(drop))]),
      all: this.path(all),
      box: { left: Math.min(...xs) - 10, right: Math.max(...xs) + 10, top: Math.min(...ys) - 10, bottom: Math.max(...ys) + 10 },
    };
  }
}
