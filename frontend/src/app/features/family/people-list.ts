import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageService } from '../../core/language';
import { byBirth, lifeSpan } from './family';
import { FamilyStore } from './family-store';

@Component({
  selector: 'app-people-list',
  imports: [RouterLink, TranslocoPipe],
  template: `
    @if (!store.graph().people.length) {
      @if (store.mine()) {
      <h1>{{ 'people.emptyTitle' | transloco }}</h1>
      <p>{{ 'people.emptyText' | transloco }}</p>
      <p><a class="button" routerLink="people/new" [queryParams]="{ from: 'tree' }">{{ 'people.addFirst' | transloco }}</a></p>
      } @else {
        <h1>{{ 'people.nobody' | transloco }}</h1>
      }
    } @else {
      <h1>{{ 'people.heading' | transloco }}</h1>
      <div class="top">
        <label>{{ 'people.search' | transloco }}
          <input type="search" autocomplete="off" [value]="query()" (input)="query.set($any($event.target).value)" />
        </label>
        <p role="status">{{ 'people.count' | transloco: { count: rows().length } }}</p>
      </div>
      <ul>
        @for (row of rows(); track row.person.id) {
          <li>
            <a [routerLink]="['people', row.person.id]">{{ store.name(row.person) }}</a>
            <span>{{ row.years }}{{ store.tree()?.status === 'VERIFIED' && row.person.reviewState === 'NEEDS_REVIEW' ? ' · ' + ('review.personWaiting' | transloco) : '' }}</span>
            <span class="relation">{{ row.key ? (row.key | transloco: { names: row.names }) : '' }}</span>
          </li>
        } @empty {
          <li>{{ 'people.noMatch' | transloco }}</li>
        }
      </ul>
      @if (store.mine()) {
        <p>{{ 'people.addHint' | transloco }} <a routerLink="people/new">{{ 'people.addOther' | transloco }}</a></p>
      }
    }
  `,
  styles: `
    :host { display: grid; gap: var(--space-4); }
    .top { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: var(--space-3) var(--space-5); }
    label { display: grid; flex: 0 1 24rem; gap: var(--space-1); font-weight: 600; }
    input { width: 100%; min-height: 3rem; padding: var(--space-2) var(--space-3); border: 1.5px solid var(--field-border); border-radius: var(--radius); background: var(--paper); color: inherit; font: inherit; }
    ul { margin: 0; padding: 0; list-style: none; }
    li { display: grid; gap: 0 var(--space-5); padding-block: var(--space-3); padding-inline: var(--space-4); border-radius: var(--radius); }
    li:nth-child(odd) { background: var(--leaf-wash); }
    li a { font: 400 1.25rem/1.4 var(--font-display); overflow-wrap: anywhere; }
    .relation { color: var(--kajal-soft); overflow-wrap: anywhere; }
    @media (min-width: 48rem) { li { grid-template-columns: 1.2fr 0.8fr 1.6fr; align-items: baseline; } }
  `,
})
export class PeopleList {
  readonly treeId = input.required<string>();
  protected readonly store = inject(FamilyStore);
  private readonly language = inject(LanguageService);
  protected readonly query = signal('');

  protected readonly rows = computed(() => {
    const words = this.query().trim().toLocaleLowerCase();
    const index = this.store.index();
    const names = (people: Parameters<FamilyStore['name']>[0][]) => people.map((person) => this.store.name(person)).join(', ');
    return this.store
      .graph()
      .people.filter(({ details }) => !words || `${details.nameEn ?? ''} ${details.nameHi ?? ''}`.toLocaleLowerCase().includes(words))
      .sort(byBirth)
      .map((person) => {
        const parents = index.parents(person.id).map((parent) => parent.person);
        const partners = index.partnerships(person.id).flatMap((couple) => couple.partner ?? []);
        const children = index.children(person.id).map((child) => child.person);
        const relation = parents.length
          ? { key: 'people.childOf', names: names(parents) }
          : partners.length
            ? { key: 'people.partnerOf', names: names(partners) }
            : children.length
              ? { key: 'people.parentOf', names: names(children) }
              : { key: null, names: '' };
        return { person, years: lifeSpan(person.details, this.language.current()), ...relation };
      });
  });
}
