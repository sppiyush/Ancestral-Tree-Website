import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink, UrlTree } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageService } from '../../core/language';
import { Person, dateText, lifeSpan } from './family';
import { FamilyStore } from './family-store';
import { LinkEditor } from './link-editor';
import { personUrl } from './person-url';
import { LifePhotos } from '../photos/life-photos';
import { photoUrl } from '../photos/photo';

@Component({
  selector: 'app-person-page',
  imports: [LifePhotos, LinkEditor, RouterLink, TranslocoPipe],
  template: `
    @if (person(); as person) {
      <div class="title" [class.with-photo]="person.photoId">
        @if (person.photoId; as photo) {
          <img [src]="photoUrl(photo, 'thumb')" alt="" />
        }
        @if (inTree()) {
          <h2>{{ store.name(person) }}</h2>
        } @else {
          <h1>{{ store.name(person) }}</h1>
        }
        @if (span()) {
          <p class="span">{{ span() }}</p>
        }
        @if (store.tree()?.status === 'VERIFIED' && person.reviewState === 'NEEDS_REVIEW') {
          <p class="note">{{ 'review.personWaiting' | transloco }}</p>
        }
        @if (store.mine()) {
        <div class="actions">
          <a [routerLink]="url(person, 'edit')">{{ 'person.edit' | transloco }}</a>
          <a [routerLink]="url(person, 'delete')">{{ 'person.delete' | transloco }}</a>
        </div>
        }
      </div>

      @if (store.mine()) {
      <section>
        <div class="add" role="group" [attr.aria-label]="'person.addRelative' | transloco">
          @for (kind of ['parent', 'partner', 'child', 'sibling']; track kind) {
            <a class="button button--plain" [routerLink]="['/trees', treeId(), 'people', 'new']" [queryParams]="{ relation: kind, to: person.id, from: from() }">{{ 'person.add.' + kind | transloco }}</a>
          }
        </div>
        @if (store.graph().people.length > 1) {
          <p><a [routerLink]="url(person, 'connect')">{{ 'person.connect' | transloco }}</a></p>
        }
      </section>
      }

      @if (person.hidden) {
        <p>{{ 'person.livingHidden' | transloco }}</p>
      } @else {
        <app-life-photos [treeId]="treeId()" [person]="person" [from]="from()" />
      }

      <section class="family">
        <h2>{{ 'person.family' | transloco }}</h2>
        @if (parents().length) {
          <h3>{{ 'person.parents' | transloco }}</h3>
          <ul>
            @for (parent of parents(); track parent.link.id) {
              <li>
                <div class="row">
                  <a [routerLink]="url(parent.person)">{{ store.name(parent.person) }}</a>
                  <span class="note">{{ years(parent.person) }}</span>
                  @if (parent.link.type !== 'BIOLOGICAL') {
                    <span class="note">{{ 'person.parentNotes.' + parent.link.type | transloco }}</span>
                  }
                  @if (store.mine()) {
                  <button type="button" class="link-button" [attr.aria-label]="('relationship.change' | transloco) + ': ' + (store.name(parent.person))" [attr.aria-expanded]="editing() === 'l' + parent.link.id" (click)="toggle('l' + parent.link.id)">
                    {{ 'relationship.change' | transloco }}
                  </button>
                  }
                </div>
                @if (editing() === 'l' + parent.link.id) {
                  <app-link-editor [link]="parent.link" (closed)="editing.set(null)" />
                }
              </li>
            }
          </ul>
        }
        @if (partners().length) {
          <h3>{{ 'person.partners' | transloco }}</h3>
          <ul>
            @for (couple of partners(); track couple.partnership.id) {
              <li>
                <div class="row">
                  @if (couple.partner) {
                    <a [routerLink]="url(couple.partner)">{{ store.name(couple.partner) }}</a>
                    <span class="note">{{ years(couple.partner) }}</span>
                  } @else {
                    <span>{{ 'person.partnerNotKnown' | transloco }}</span>
                  }
                  @if (date(couple.partnership.details.start); as start) {
                    <span class="note">{{ 'marriage.startedIn' | transloco: { date: start } }}</span>
                  }
                  @if (couple.partnership.details.endReason; as reason) {
                    <span class="note">{{ 'marriage.notes.' + reason | transloco }} {{ date(couple.partnership.details.end) }}</span>
                  }
                  @if (store.mine()) {
                  <button type="button" class="link-button" [attr.aria-label]="('relationship.change' | transloco) + ': ' + (couple.partner ? store.name(couple.partner) : ('person.partnerNotKnown' | transloco))" [attr.aria-expanded]="editing() === 'p' + couple.partnership.id" (click)="toggle('p' + couple.partnership.id)">
                    {{ 'relationship.change' | transloco }}
                  </button>
                  }
                </div>
                @if (editing() === 'p' + couple.partnership.id) {
                  <app-link-editor [partnership]="couple.partnership" (closed)="editing.set(null)" />
                }
              </li>
            }
          </ul>
        }
        @if (children().length) {
          <h3>{{ 'person.children' | transloco }}</h3>
          <ul>
            @for (child of children(); track child.link.id) {
              <li>
                <div class="row">
                  <a [routerLink]="url(child.person)">{{ store.name(child.person) }}</a>
                  <span class="note">{{ years(child.person) }}</span>
                  @if (child.link.type !== 'BIOLOGICAL') {
                    <span class="note">{{ 'person.childNotes.' + child.link.type | transloco }}</span>
                  }
                  @if (store.mine()) {
                  <button type="button" class="link-button" [attr.aria-label]="('relationship.change' | transloco) + ': ' + (store.name(child.person))" [attr.aria-expanded]="editing() === 'l' + child.link.id" (click)="toggle('l' + child.link.id)">
                    {{ 'relationship.change' | transloco }}
                  </button>
                  }
                </div>
                @if (editing() === 'l' + child.link.id) {
                  <app-link-editor [link]="child.link" (closed)="editing.set(null)" />
                }
              </li>
            }
          </ul>
        }
        @if (siblings().length) {
          <h3>{{ 'person.siblings' | transloco }}</h3>
          <ul>
            @for (sibling of siblings(); track sibling.id) {
              <li><div class="row"><a [routerLink]="url(sibling)">{{ store.name(sibling) }}</a> <span class="note">{{ years(sibling) }}</span></div></li>
            }
          </ul>
        }
        @if (!parents().length && !partners().length && !children().length) {
          <p>{{ 'person.noFamily' | transloco }}</p>
        }
      </section>

      @if (!person.hidden && (facts().length || person.details.biography)) {
        <section class="facts">
          <h2>{{ 'person.about' | transloco }}</h2>
          <dl>
            @for (fact of facts(); track fact.label) {
              <div><dt>{{ fact.label | transloco }}</dt><dd>{{ fact.key ? (fact.key | transloco) : fact.text }}</dd></div>
            }
          </dl>
          @if (person.details.biography) {
            <p class="biography">{{ person.details.biography }}</p>
          }
        </section>
      }
    } @else {
      <h1>{{ 'person.missing' | transloco }}</h1>
      <p><a [routerLink]="['/trees', treeId()]">{{ 'person.backToAll' | transloco }}</a></p>
    }
  `,
  styles: `
    :host { display: grid; gap: var(--space-6); max-width: 46rem; }
    h1, h2, a, dd, .biography { overflow-wrap: anywhere; }
    .title { display: grid; gap: var(--space-2); }
    .with-photo { grid-template-columns: auto minmax(0, 1fr); column-gap: var(--space-4); align-content: center; }
    .with-photo img { grid-row: 1 / span 4; width: 6.5rem; height: 6.5rem; padding: 4px; border: 1.5px solid var(--kajal); border-radius: 50%; background: var(--paper); object-fit: cover; object-position: top; }
    .span { font-size: 1.2rem; }
    .actions { display: flex; flex-wrap: wrap; gap: 0 var(--space-5); }
    .actions a { display: inline-flex; align-items: center; min-height: 2.75rem; }
    section { display: grid; gap: var(--space-3); }
    h3 { margin-top: var(--space-3); font: 600 1.0625rem/1.4 var(--font-body); }
    ul { display: grid; margin: 0; padding: 0; list-style: none; }
    li { padding-inline: var(--space-3); border-radius: var(--radius); }
    li:nth-child(odd) { background: var(--leaf-wash); }
    .row { display: flex; flex-wrap: wrap; align-items: center; gap: 0 var(--space-4); min-height: 3rem; }
    .row a { font-size: 1.15rem; padding-block: var(--space-2); }
    .row button { margin-left: auto; }
    .note { color: var(--kajal-soft); }
    app-link-editor { padding-block: var(--space-3) var(--space-5); }
    .add { display: grid; grid-template-columns: repeat(auto-fit, minmax(8.5rem, 1fr)); gap: var(--space-3); }
    dl { display: grid; gap: var(--space-3); margin: 0; }
    dl div { display: grid; grid-template-columns: minmax(7rem, 11rem) 1fr; gap: var(--space-4); }
    dt { color: var(--kajal-soft); }
    dd { margin: 0; }
    .biography { margin-top: var(--space-3); white-space: pre-line; }
  `,
})
export class PersonPage {
  readonly treeId = input.required<string>();
  readonly personId = input.required<string>();
  /** Shown in the panel beside the drawing, where links stay in the tree. */
  readonly inTree = input(false);
  protected readonly store = inject(FamilyStore);
  private readonly router = inject(Router);
  private readonly language = inject(LanguageService);
  protected readonly photoUrl = photoUrl;
  protected readonly editing = signal<string | null>(null);

  protected readonly from = computed(() => (this.inTree() ? 'tree' : undefined));
  private readonly id = computed(() => Number(this.personId()));
  protected readonly person = computed(() => this.store.index().person(this.id()));
  protected readonly parents = computed(() => this.store.index().parents(this.id()));
  protected readonly partners = computed(() => this.store.index().partnerships(this.id()));
  protected readonly children = computed(() => this.store.index().children(this.id()));
  protected readonly siblings = computed(() => this.store.index().siblings(this.id()));
  protected readonly span = computed(() => this.person() && lifeSpan(this.person()!.details, this.language.current()));

  protected readonly facts = computed<{ label: string; text?: string | null; key?: string }[]>(() => {
    const details = this.person()?.details;
    if (!details) {
      return [];
    }
    const language = this.language.current();
    const otherName = details.nameEn && details.nameHi ? (language === 'hi' ? details.nameEn : details.nameHi) : null;
    return [
      { label: language === 'hi' ? 'person.nameEn' : 'person.nameHi', text: otherName },
      { label: 'person.gender', key: details.gender === 'UNKNOWN' ? undefined : `person.genders.${details.gender}` },
      { label: 'person.lifeStatus', key: details.lifeStatus === 'UNKNOWN' ? undefined : `person.lifeStatuses.${details.lifeStatus}` },
      { label: 'person.birth', text: dateText(details.birth, language) },
      { label: 'person.birthPlace', text: details.birthPlace },
      { label: 'person.death', text: dateText(details.death, language) },
      { label: 'person.deathPlace', text: details.deathPlace },
      { label: 'person.occupation', text: details.occupation },
      { label: 'person.gotra', text: details.gotra },
    ].filter((fact) => fact.text || fact.key);
  });

  constructor() {
    effect(() => {
      this.personId(); // moving to another person closes any open editor
      this.editing.set(null);
    });
  }

  protected toggle(key: string): void {
    this.editing.update((open) => (open === key ? null : key));
  }

  protected url(person: Person, page?: string): UrlTree {
    if (page) {
      return this.router.createUrlTree(['/trees', this.treeId(), 'people', person.id, page], { queryParams: { from: this.from() } });
    }
    return personUrl(this.router, this.treeId(), person.id, this.from());
  }

  protected years(person: Person): string | null {
    return lifeSpan(person.details, this.language.current());
  }

  protected date(date: Parameters<typeof dateText>[0]): string | null {
    return dateText(date, this.language.current());
  }
}
