import { Component, computed, inject, model, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { District, Districts } from './districts';

interface DistrictMap {
  width: number;
  height: number;
  paths: Record<string, string>;
}

/**
 * A list to search, with a map beside it. The list is the complete control for keyboards and
 * screen readers. The map is a second way to pick the same thing, so it is hidden from them.
 */
@Component({
  selector: 'app-district-picker',
  imports: [TranslocoPipe],
  template: `
    <div class="list">
      <label class="search">{{ 'districts.search' | transloco }}
        <input type="search" autocomplete="off" [value]="query()" (input)="query.set($any($event.target).value)" />
      </label>
      @if (districts.all.error()) {
        <p role="alert">{{ 'landing.districtsError' | transloco }}
          <button type="button" class="link-button" (click)="districts.all.reload()">{{ 'common.retry' | transloco }}</button>
        </p>
      }
      <fieldset>
        <legend class="visually-hidden">{{ 'districts.label' | transloco }}</legend>
        @for (district of matches(); track district.id) {
          <label class="option" [class.hovered]="hovered() === district.slug">
            <input type="radio" name="district" [checked]="selected() === district.id" (change)="selected.set(district.id)" />
            <span>{{ districts.label(district) }}</span>
          </label>
        } @empty {
          @if (districts.all.hasValue()) {
            <p>{{ 'districts.noMatch' | transloco }}</p>
          }
        }
      </fieldset>
    </div>
    @if (map(); as map) {
      <figure>
        <p class="current" aria-hidden="true">{{ caption() }}</p>
        <svg [attr.viewBox]="'-6 -6 ' + (map.width + 12) + ' ' + (map.height + 12)" aria-hidden="true" (mouseleave)="hovered.set(null)">
          @for (shape of shapes(); track shape.district.id) {
            <path
              [attr.d]="shape.path"
              [class.selected]="selected() === shape.district.id"
              [class.dimmed]="query() && !shape.matches"
              (mouseenter)="hovered.set(shape.district.slug)"
              (click)="selected.set(shape.district.id)"
            />
          }
        </svg>
        <figcaption>
          {{ 'districts.credit' | transloco }}
          <a href="https://www.geoboundaries.org" rel="noopener">geoBoundaries</a>,
          <a href="https://opendatacommons.org/licenses/odbl/1-0/" rel="noopener">ODbL</a>
        </figcaption>
      </figure>
    }
  `,
  styles: `
    :host { display: grid; gap: var(--space-5); }
    .list { display: grid; gap: var(--space-3); align-content: start; }
    .search { display: grid; gap: var(--space-1); font-weight: 600; }
    .search input { width: 100%; min-height: 3rem; padding: var(--space-2) var(--space-3); border: 1.5px solid var(--field-border); border-radius: var(--radius); background: var(--paper); color: inherit; font: inherit; }
    fieldset { min-width: 0; max-height: 18rem; margin: 0; padding: 0; overflow-y: auto; border: 1.5px solid var(--rule); border-radius: var(--radius); background: var(--paper); }
    fieldset p { padding: var(--space-3); }
    .option { position: relative; display: block; cursor: pointer; }
    .option input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: pointer; }
    .option span { display: flex; align-items: center; min-height: 2.75rem; padding-inline: var(--space-3); }
    .option:hover span, .hovered span { background: var(--rice); }
    .option input:checked + span { background: var(--sindoor); color: var(--paper); font-weight: 600; }
    .option input:focus-visible + span { outline: 3px solid var(--leaf); outline-offset: -3px; }
    figure { display: grid; gap: var(--space-2); margin: 0; }
    .current { min-height: 2.2rem; font: 400 1.5rem/1.4 var(--font-display); }
    svg { width: 100%; height: auto; }
    path { fill: var(--paper); stroke: var(--kajal); stroke-width: 2.5; stroke-linejoin: round; cursor: pointer; transition: fill 120ms; }
    path:hover { fill: var(--haldi); }
    .dimmed { fill: var(--rule); }
    .selected, .selected:hover { fill: var(--sindoor); }
    figcaption { color: var(--kajal-soft); font-size: 0.92rem; }
    @media (min-width: 54rem) {
      :host { grid-template-columns: 1fr 2fr; gap: var(--space-6); }
      fieldset { max-height: 28rem; }
    }
  `,
})
export class DistrictPicker {
  readonly selected = model<number | null>(null);
  protected readonly districts = inject(Districts);
  protected readonly query = signal('');
  protected readonly hovered = signal<string | null>(null);
  protected readonly map = signal<DistrictMap | null>(null);

  private readonly all = computed(() => (this.districts.all.hasValue() ? this.districts.all.value() : []));
  protected readonly matches = computed(() => this.all().filter((district) => this.isMatch(district)));
  protected readonly shapes = computed(() =>
    this.all().map((district) => ({ district, path: this.map()?.paths[district.slug] ?? '', matches: this.isMatch(district) })),
  );
  protected readonly caption = computed(() => {
    const district = this.all().find((d) => d.slug === this.hovered()) ?? this.all().find((d) => d.id === this.selected());
    return district ? this.districts.label(district) : '';
  });

  constructor() {
    // The list works alone if the map cannot load.
    import('./district-map.json').then((file) => this.map.set(file.default), () => undefined);
  }

  private isMatch(district: District): boolean {
    const query = this.query().trim().toLocaleLowerCase();
    return !query || district.nameEn.toLocaleLowerCase().includes(query) || district.nameHi.includes(query);
  }
}
