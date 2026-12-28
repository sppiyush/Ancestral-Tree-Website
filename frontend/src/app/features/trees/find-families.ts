import { httpResource } from '@angular/common/http';
import { Component, computed, inject, linkedSignal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Districts } from './districts';

interface SharedTree {
  id: number;
  familyName: string;
  districtId: number;
  block: string | null;
  village: string | null;
  people: number;
}

interface Place {
  name: string;
  trees: number;
}

interface Found {
  trees: SharedTree[];
  total: number;
  districts: { id: number; trees: number }[];
  blocks: Place[];
  villages: Place[];
}

const PAGE = 30;

/** Families that share their tree with everyone, by place. The filters are in the address, so a search can be shared. */
@Component({
  selector: 'app-find-families',
  imports: [RouterLink, TranslocoPipe],
  template: `
    <h1>{{ 'find.heading' | transloco }}</h1>
    <p class="intro">{{ 'find.intro' | transloco }}</p>
    <form role="search" [attr.aria-label]="'find.filters' | transloco" (submit)="$event.preventDefault()">
      <div class="filter">
        <label for="find-district">{{ 'districts.label' | transloco }}</label>
        <select #first id="find-district" (change)="go({ district: $any($event.target).value })">
          <option value="" [selected]="!district()">{{ 'find.allDistricts' | transloco }}</option>
          @for (option of districtOptions(); track option.id) {
            <option [value]="option.id" [selected]="option.id === district()">{{ option.label }} ({{ option.trees }})</option>
          }
        </select>
      </div>
      <div class="filter">
        <label for="find-block">{{ 'find.block' | transloco }}</label>
        <select id="find-block" [disabled]="!district()" (change)="go({ district: district(), block: $any($event.target).value })">
          <option value="" [selected]="!block()">{{ (district() ? 'find.allBlocks' : 'find.districtFirst') | transloco }}</option>
          @for (option of blocks(); track option.name) {
            <option [value]="option.name" [selected]="same(option.name, block())">{{ option.name }} ({{ option.trees }})</option>
          }
        </select>
      </div>
      <div class="filter">
        <label for="find-village">{{ 'treeForm.village' | transloco }}</label>
        <select id="find-village" [disabled]="!district()" (change)="go({ district: district(), block: block(), village: $any($event.target).value })">
          <option value="" [selected]="!village()">{{ (district() ? 'find.allVillages' : 'find.districtFirst') | transloco }}</option>
          @for (option of villages(); track option.name) {
            <option [value]="option.name" [selected]="same(option.name, village())">{{ option.name }} ({{ option.trees }})</option>
          }
        </select>
      </div>
      @if (district()) {
        <button type="button" class="button button--plain" (click)="go({}); first.focus()">{{ 'find.clear' | transloco }}</button>
      }
    </form>
    @if (result.error()) {
      <p role="alert">{{ 'common.loadFailed' | transloco }}
        <button type="button" class="link-button" (click)="result.reload()">{{ 'common.retry' | transloco }}</button>
      </p>
    } @else if (found(); as found) {
      <p role="status">{{ found.total ? ('find.count' | transloco: { count: found.total }) : ((district() ? 'find.noneHere' : 'find.none') | transloco) }}</p>
      @if (found.trees.length) {
        <ul>
          @for (tree of found.trees; track tree.id) {
            <li>
              <a [routerLink]="['/trees', tree.id]">{{ 'tree.title' | transloco: { name: tree.familyName } }}</a>
              <span>{{ place(tree) }}</span>
              <span>{{ 'people.count' | transloco: { count: tree.people } }}</span>
            </li>
          }
        </ul>
      }
      @if (found.total > pageSize) {
        <div class="pages">
          <button type="button" class="link-button" [disabled]="page() === 0" (click)="turn(-1)">{{ 'photos.previous' | transloco }}</button>
          <button type="button" class="link-button" [disabled]="(page() + 1) * pageSize >= found.total" (click)="turn(1)">{{ 'photos.next' | transloco }}</button>
        </div>
      }
    } @else {
      <p role="status">{{ 'common.loading' | transloco }}</p>
    }
  `,
  styles: `
    :host { display: grid; gap: var(--space-5); }
    .intro { max-width: 40rem; }
    form { display: grid; gap: var(--space-4); align-items: end; }
    .filter { display: grid; gap: var(--space-1); min-width: 0; }
    label { font-weight: 600; }
    select { width: 100%; min-width: 0; min-height: 3rem; padding: var(--space-2) var(--space-3); border: 1.5px solid var(--field-border); border-radius: var(--radius); background: var(--paper); color: inherit; font: inherit; }
    select:disabled { background: transparent; color: var(--kajal-soft); }
    form button { justify-self: start; }
    .pages button:disabled { visibility: hidden; }
    ul { margin: 0; padding: 0; list-style: none; }
    li { display: grid; gap: 0 var(--space-5); padding-block: var(--space-4); padding-inline: var(--space-4); border-radius: var(--radius); overflow-wrap: anywhere; }
    li:nth-child(odd) { background: var(--leaf-wash); }
    li a { font: 400 1.4rem/1.4 var(--font-display); }
    li span { color: var(--kajal-soft); }
    .pages { display: flex; gap: var(--space-5); }
    @media (min-width: 48rem) {
      form { grid-template-columns: repeat(3, minmax(0, 1fr)) auto; }
      li { grid-template-columns: 1.6fr 2fr 0.7fr; align-items: baseline; }
    }
  `,
})
export class FindFamilies {
  private readonly districts = inject(Districts);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly query = toSignal(this.route.queryParamMap, { requireSync: true });
  protected readonly pageSize = PAGE;
  protected readonly district = computed(() => Number(this.query().get('district')) || null);
  protected readonly block = computed(() => (this.district() && this.query().get('block')) || '');
  protected readonly village = computed(() => (this.district() && this.query().get('village')) || '');
  protected readonly page = computed(() => Math.max(0, Math.trunc(Number(this.query().get('page'))) || 0));

  protected readonly result = httpResource<Found>(() => {
    const district = this.district();
    return {
      url: '/api/shared-trees',
      params: { ...(district ? { districtId: district } : {}), block: this.block(), village: this.village(), page: this.page() },
    };
  });
  /** Keeps the last answer on the page while the next one loads, so that nothing jumps. */
  protected readonly found = linkedSignal<Found | undefined, Found | undefined>({
    source: () => (this.result.hasValue() ? this.result.value() : undefined),
    computation: (now, before) => now ?? before?.value,
  });

  protected readonly districtOptions = computed(() => {
    const counts = new Map(this.found()?.districts.map(({ id, trees }) => [id, trees]));
    const all = this.districts.all.hasValue() ? this.districts.all.value() : [];
    return all.map((district) => ({ id: district.id, label: this.districts.label(district), trees: counts.get(district.id) ?? 0 }));
  });
  protected readonly blocks = computed(() => this.withChosen(this.found()?.blocks, this.block()));
  protected readonly villages = computed(() => this.withChosen(this.found()?.villages, this.village()));

  /** Choosing a place starts again at the first page, and clears the filters below it. */
  protected go(filters: Params): void {
    const queryParams = Object.fromEntries(Object.entries(filters).filter(([, value]) => value));
    void this.router.navigate([], { relativeTo: this.route, queryParams });
  }

  protected turn(by: number): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { page: this.page() + by || null }, queryParamsHandling: 'merge' });
  }

  protected same(a: string, b: string): boolean {
    return a.localeCompare(b, undefined, { sensitivity: 'base' }) === 0;
  }

  protected place(tree: SharedTree): string {
    return [tree.village, tree.block, this.districts.name(tree.districtId)].filter(Boolean).join(', ');
  }

  /** A shared link can name a place that no longer has a tree. The filter must still show what was asked for. */
  private withChosen(places: Place[] = [], chosen: string): Place[] {
    return !chosen || places.some(({ name }) => this.same(name, chosen)) ? places : [{ name: chosen, trees: 0 }, ...places];
  }
}
