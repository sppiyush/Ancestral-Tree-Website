import { DOCUMENT, Component, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { LanguageService } from '../../core/language';
import { lifeSpan } from '../family/family';
import { FamilyStore } from '../family/family-store';
import { PeopleList } from '../family/people-list';
import { PersonPage } from '../family/person-page';
import { TreeExport } from './export/tree-export';
import { collapse } from './layout/collapse';
import { layoutTree } from './layout/layout';
import { CARD, Drop, FamilyInput } from './layout/types';
import { CardText, TreeCanvas } from './tree-canvas';
import { photoUrl } from '../photos/photo';
import { wrapText } from './wrap-text';

const MAX_MATCHES = 8;

/** The family as a drawing with a panel for the chosen person, or as a list. */
@Component({
  selector: 'app-tree-page',
  imports: [PeopleList, PersonPage, RouterLink, TranslocoPipe, TreeCanvas, TreeExport],
  template: `
    @if (!store.graph().people.length) {
      <app-people-list [treeId]="treeId()" />
    } @else {
      <div class="bar">
        <nav [attr.aria-label]="'treeView.views' | transloco">
          <a [routerLink]="[]" [attr.aria-current]="showList() ? null : 'page'">{{ 'treeView.tree' | transloco }}</a>
          <a [routerLink]="[]" [queryParams]="{ view: 'list' }" [attr.aria-current]="showList() ? 'page' : null">{{ 'treeView.list' | transloco }}</a>
          @if (!showList()) {
            <app-tree-export [layout]="layout()" [texts]="texts()" [kind]="kind" [hidden]="view().hidden" />
          }
        </nav>
        @if (!showList()) {
          <form class="search" role="search" (submit)="$event.preventDefault(); matches()[0] && jumpTo(matches()[0].id)" (keydown.escape)="query.set('')">
            <input
              type="search"
              autocomplete="off"
              [attr.aria-label]="'treeView.find' | transloco"
              [placeholder]="'treeView.find' | transloco"
              [value]="query()"
              (input)="query.set($any($event.target).value)"
            />
            @if (query().trim()) {
              <div class="matches">
                <p role="status" [class.visually-hidden]="matches().length">
                  {{ matches().length ? ('people.count' | transloco: { count: matches().length }) : ('people.noMatch' | transloco) }}
                </p>
                <ul>
                  @for (match of matches().slice(0, max); track match.id) {
                    <li><button type="button" (click)="jumpTo(match.id)">{{ match.name }} <span>{{ match.years }}</span></button></li>
                  }
                </ul>
              </div>
            }
          </form>
        }
      </div>
      @if (showList()) {
        <app-people-list [treeId]="treeId()" />
      } @else {
        <h1 class="visually-hidden">{{ 'tree.title' | transloco: { name: store.tree()?.familyName } }}</h1>
        <div class="frame" [class.open]="chosen()">
          <app-tree-canvas
            [layout]="layout()"
            [texts]="texts()"
            [selected]="chosen()?.id ?? null"
            [added]="added"
            [hidden]="view().hidden"
            [kind]="kind"
            [cover]="panel()?.nativeElement ?? null"
            (chosen)="select($event)"
            (expand)="toggleBranch($event)"
          />
          @if (chosen(); as person) {
            <aside #panel tabindex="-1" [attr.aria-label]="store.name(person)" (keydown.escape)="select(null)">
              <div class="panel-bar">
                @if (hasChildren()) {
                  <button type="button" class="link-button" [attr.aria-expanded]="!view().hidden.has(person.id)" (click)="toggleBranch(person.id)">
                    {{ (view().hidden.has(person.id) ? 'treeView.showBranch' : 'treeView.hideBranch') | transloco }}
                  </button>
                }
                <button type="button" class="link-button close" (click)="select(null)">{{ 'treeView.close' | transloco }}</button>
              </div>
              <app-person-page [treeId]="treeId()" [personId]="'' + person.id" [inTree]="true" />
            </aside>
          }
        </div>
      }
    }
  `,
  styles: `
    :host { display: grid; gap: var(--space-4); min-width: 0; }
    .bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-2) var(--space-5); }
    nav { display: flex; gap: var(--space-5); }
    nav a { display: inline-flex; align-items: center; min-height: 2.75rem; color: var(--kajal-soft); text-decoration: none; }
    nav a[aria-current] { color: var(--kajal); font-weight: 600; text-decoration: underline double; text-underline-offset: 0.35em; }
    .search { position: relative; flex: 1 1 11rem; max-width: 22rem; }
    .search input { width: 100%; min-height: 2.75rem; padding: var(--space-1) var(--space-3); border: 1.5px solid var(--field-border); border-radius: var(--radius); background: var(--paper); color: inherit; font: inherit; }
    .search input::placeholder { color: var(--kajal-soft); opacity: 1; }
    .matches { position: absolute; inset: calc(100% + 4px) 0 auto; z-index: 3; border: 1.5px solid var(--kajal); border-radius: var(--radius); background: var(--paper); }
    .matches p { padding: var(--space-3); }
    .matches ul { margin: 0; padding: 0; list-style: none; }
    .matches button { width: 100%; min-height: 2.75rem; padding: var(--space-2) var(--space-3); border: 0; background: none; color: inherit; font: inherit; text-align: start; overflow-wrap: anywhere; cursor: pointer; }
    .matches button:hover { background: var(--rice); }
    .matches span { color: var(--kajal-soft); }
    .frame { display: grid; height: calc(100dvh - 6rem); min-height: 26rem; border-block: 1.5px solid var(--rule); scroll-margin-top: 0; }
    app-tree-canvas { height: 100%; min-height: 0; }
    aside { position: fixed; inset: auto 0 0; z-index: 2; height: 52dvh; padding: 0 var(--space-4) var(--space-5); overflow-y: auto; overscroll-behavior: contain; border-top: 4px double var(--kajal); background: var(--rice); animation: rise 220ms ease-out; }
    aside:focus { outline: none; }
    aside:focus-visible { outline: 3px solid var(--leaf); outline-offset: -3px; }
    .panel-bar { position: sticky; top: 0; z-index: 1; display: flex; gap: var(--space-5); background: var(--rice); }
    .close { margin-left: auto; }
    app-person-page { gap: var(--space-5); }
    @keyframes rise { from { transform: translateY(40%); opacity: 0; } }
    @media (min-width: 54rem) {
      .frame { height: max(30rem, calc(100dvh - 17rem)); }
      .frame.open { grid-template-columns: minmax(0, 1fr) 25rem; }
      aside { position: static; height: 100%; min-height: 0; padding-inline: var(--space-5); border-top: 0; border-left: 4px double var(--kajal); animation: none; }
    }
  `,
})
export class TreePage {
  readonly treeId = input.required<string>();
  readonly person = input<string>();
  // Named for the address: /trees/1?view=list
  readonly viewName = input<string | undefined>(undefined, { alias: 'view' });

  protected readonly store = inject(FamilyStore);
  private readonly router = inject(Router);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly document = inject(DOCUMENT);
  private readonly canvas = viewChild(TreeCanvas);
  private readonly canvasElement = viewChild(TreeCanvas, { read: ElementRef<HTMLElement> });
  protected readonly panel = viewChild<string, ElementRef<HTMLElement>>('panel', { read: ElementRef });
  /** Someone added a moment ago, who grows in from their branch. */
  protected readonly added: number | null = this.router.getCurrentNavigation()?.extras.state?.['added'] ?? null;
  protected readonly max = MAX_MATCHES;
  protected readonly query = signal('');
  private readonly fontsReady = signal(false);

  protected readonly showList = computed(() => this.viewName() === 'list');
  protected readonly chosen = computed(() => this.store.index().person(Number(this.person())) ?? null);
  protected readonly hasChildren = computed(() => !!this.chosen() && this.store.index().children(this.chosen()!.id).length > 0);

  private readonly input = computed<FamilyInput>(() => {
    const { people, partnerships, parentLinks } = this.store.graph();
    return {
      people: people.map(({ id, details }) => ({ id, birthYear: details.birth.year })),
      partnerships: partnerships.map((p) => ({ id: p.id, partner1Id: p.partner1Id, partner2Id: p.partner2Id, startYear: p.details.start.year })),
      parentLinks,
    };
  });
  protected readonly view = computed(() => collapse(this.input(), this.store.collapsed()));
  protected readonly layout = computed(() => layoutTree(this.view().visible));

  protected readonly texts = computed(() => {
    this.fontsReady();
    const language = this.language.current();
    const context = this.document.createElement('canvas').getContext('2d');
    const style = getComputedStyle(this.document.documentElement);
    const measure = (font: string) => (text: string) => {
      if (!context) {
        return text.length * 8;
      }
      context.font = font;
      return context.measureText(text).width;
    };
    const nameWidth = measure(`17px ${style.getPropertyValue('--font-display') || 'serif'}`);
    const yearsWidth = measure(`14px ${style.getPropertyValue('--font-body') || 'sans-serif'}`);
    return new Map<number, CardText>(
      this.store.graph().people.map((person) => {
        const name = this.store.name(person);
        const years = lifeSpan(person.details, language);
        return [
          person.id,
          {
            label: years ? `${name}, ${years}` : name,
            name: wrapText(name, CARD.width - 16, 2, nameWidth),
            years: years ? wrapText(years, CARD.width - 12, 2, yearsWidth) : [],
            known: person.hidden || !!(person.details.nameEn || person.details.nameHi),
            living: person.details.lifeStatus === 'LIVING',
            photo: person.photoId ? photoUrl(person.photoId, 'thumb') : null,
          },
        ];
      }),
    );
  });

  protected readonly kind = (drop: Drop): string => {
    const special = drop.links.filter((link) => link.type !== 'BIOLOGICAL');
    const word = this.transloco.translate(`treeView.kinds.${special[0].type}`);
    // When only one of the two parents adopted the child, or is a step-parent, say which.
    return special.length < drop.links.length ? `${word} (${this.store.name(this.store.index().person(special[0].parentId))})` : word;
  };

  protected readonly matches = computed(() => {
    const words = this.query().trim().toLocaleLowerCase();
    if (!words) {
      return [];
    }
    return this.store
      .graph()
      .people.filter(({ details }) => `${details.nameEn ?? ''} ${details.nameHi ?? ''}`.toLocaleLowerCase().includes(words))
      .map((person) => ({ id: person.id, name: this.store.name(person), years: lifeSpan(person.details, this.language.current()) }));
  });

  constructor() {
    void this.document.fonts?.ready.then(() => this.fontsReady.set(true));

    let previous: number | null | undefined;
    effect(() => {
      const id = this.chosen()?.id ?? null;
      const panel = this.panel()?.nativeElement;
      if (id === previous || (id !== null && !panel)) {
        return;
      }
      const last = previous;
      previous = id;
      untracked(() => {
        if (id !== null) {
          this.reveal(id);
          this.bringIntoView();
        }
        if (last === undefined) {
          return; // the page has just opened, so leave the focus alone
        }
        if (id !== null) {
          panel!.scrollTop = 0;
          panel!.focus({ preventScroll: true });
        } else if (last !== null) {
          this.canvas()?.focusCard(last);
        }
      });
    });
  }

  protected select(id: number | null): void {
    void this.router.navigate(['/trees', this.treeId()], { queryParams: { person: id } });
  }

  protected jumpTo(id: number): void {
    this.query.set('');
    this.select(id);
  }

  protected toggleBranch(id: number): void {
    this.store.collapsed.update((collapsed) => {
      const next = new Set(collapsed);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });
  }

  /** Opens any collapsed branch this person is hidden in. */
  private reveal(id: number): void {
    const hides = (root: number) => !collapse(this.input(), new Set([root])).visible.people.some((person) => person.id === id);
    if (!this.view().visible.people.some((person) => person.id === id)) {
      this.store.collapsed.update((collapsed) => new Set([...collapsed].filter((root) => !hides(root))));
    }
  }

  /** On phones the sheet covers the lower half of the screen, so the drawing moves to the top. */
  private bringIntoView(): void {
    const panel = this.panel()?.nativeElement;
    if (panel && getComputedStyle(panel).position === 'fixed') {
      this.canvasElement()?.nativeElement.scrollIntoView({ block: 'start' });
    }
  }
}
