import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, inject, input } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { LanguageService } from '../../core/language';
import { Field } from '../../shared/field';
import { Notice } from '../../shared/notice';
import { SaveFlow } from '../../shared/save-flow';
import { PartialDate, ParentType, dateText } from '../family/family';
import { FamilyStore } from '../family/family-store';
import { ReviewEvent, ReviewHistory } from './review-history';

interface Facts {
  nameEn: string | null;
  nameHi: string | null;
  birth: PartialDate;
  death: PartialDate;
  parents: { id: number; type: ParentType }[];
}

interface ReviewDetail {
  revision: number;
  submitter: { name: string; email: string };
  waiting: { personId: number; before: Facts | null }[];
  doubts: { code: string; people: { id: number }[] }[];
  events: ReviewEvent[];
}

/** Everything a moderator needs to decide about one tree. */
@Component({
  selector: 'app-review-page',
  imports: [Field, Notice, ReactiveFormsModule, ReviewHistory, RouterLink, TranslocoPipe],
  template: `
    <h1>{{ 'moderate.heading' | transloco }}</h1>
    @if (detail.error()) {
      <p role="alert">{{ 'common.loadFailed' | transloco }} <button type="button" class="link-button" (click)="detail.reload()">{{ 'common.retry' | transloco }}</button></p>
    } @else if (detail.hasValue()) {
      <section>
        <p>{{ 'moderate.intro' | transloco }}</p>
        <ul class="plain">
          @for (step of ['fit', 'plausible', 'contact']; track step) {
            <li>{{ 'moderate.steps.' + step | transloco }}</li>
          }
        </ul>
        <p>{{ 'moderate.submitter' | transloco: { name: detail.value().submitter.name } }} <a [href]="'mailto:' + detail.value().submitter.email">{{ detail.value().submitter.email }}</a></p>
        <p><a class="button button--plain" [routerLink]="['/trees', treeId()]">{{ 'moderate.open' | transloco }}</a></p>
      </section>

      @if (detail.value().doubts.length) {
        <section>
          <h2>{{ 'moderate.doubts' | transloco }}</h2>
          <p>{{ 'moderate.doubtsText' | transloco }}</p>
          <ul class="lines">
            @for (doubt of detail.value().doubts; track $index) {
              <li>
                {{ 'issues.' + doubt.code | transloco }}
                @for (person of doubt.people; track person.id) {
                  <a [routerLink]="['/trees', treeId()]" [queryParams]="{ person: person.id }">{{ name(person.id) }}</a>{{ $last ? '' : ', ' }}
                }
              </li>
            }
          </ul>
        </section>
      }

      @if (waiting().length) {
        <section>
          <h2>{{ 'moderate.changed' | transloco }}</h2>
          <ul class="lines">
            @for (person of waiting(); track person.id) {
              <li class="change">
                <h3><a [routerLink]="['/trees', treeId()]" [queryParams]="{ person: person.id }">{{ name(person.id) }}</a></h3>
                @if (person.isNew) {
                  <p>{{ 'moderate.new' | transloco }}</p>
                }
                <dl>
                  @for (fact of person.facts; track fact.label) {
                    <div>
                      <dt>{{ fact.label | transloco }}</dt>
                      <dd>
                        @if (!person.isNew) {
                          <del><span class="visually-hidden">{{ 'moderate.was' | transloco }} </span>{{ fact.before || ('moderate.blank' | transloco) }}</del>
                        }
                        <ins><span class="visually-hidden">{{ 'moderate.now' | transloco }} </span>{{ fact.now || ('moderate.blank' | transloco) }}</ins>
                      </dd>
                    </div>
                  }
                </dl>
                <button type="button" class="button button--plain" [attr.aria-label]="('moderate.approvePerson' | transloco) + ': ' + name(person.id)" (click)="approvePerson(person.id)">{{ 'moderate.approvePerson' | transloco }}</button>
              </li>
            }
          </ul>
        </section>
      }

      <app-notice [text]="flow.problem() ? ('problems.' + flow.problem() | transloco) : null" />
      @if (store.tree()?.status === 'SUBMITTED') {
        <section>
          <h2>{{ 'moderate.approveHeading' | transloco }}</h2>
          <p>{{ 'moderate.approveText' | transloco }}</p>
          <div><button type="button" class="button" [attr.aria-disabled]="flow.busy()" (click)="approve()">{{ 'moderate.approve' | transloco }}</button></div>
        </section>
      }
      @if (store.tree()?.status === 'SUBMITTED' || store.tree()?.status === 'VERIFIED') {
        <section>
          <h2>{{ 'moderate.askHeading' | transloco }}</h2>
          <form [formGroup]="form" (ngSubmit)="requestChanges($event)" novalidate>
            <app-field label="moderate.reason" hint="moderate.reasonHint" type="multiline" [control]="form.controls.reason" />
            <div><button class="button button--plain" [attr.aria-disabled]="flow.busy()">{{ 'moderate.ask' | transloco }}</button></div>
          </form>
        </section>
      }
      <app-review-history [events]="detail.value().events" />
    } @else {
      <p role="status">{{ 'common.loading' | transloco }}</p>
    }
  `,
  styles: `
    :host { display: grid; gap: var(--space-6); max-width: 46rem; }
    section, form { display: grid; gap: var(--space-4); }
    a { overflow-wrap: anywhere; }
    .plain { margin: 0; padding-left: 1.3rem; }
    .lines { margin: 0; padding: 0; list-style: none; }
    .lines li { padding-block: var(--space-3); padding-inline: var(--space-4); border-radius: var(--radius); }
    .lines li:nth-child(odd) { background: var(--leaf-wash); }
    .change { display: grid; gap: var(--space-3); justify-items: start; }
    h3 { font: 400 1.25rem/1.4 var(--font-display); }
    dl { display: grid; gap: var(--space-2); width: 100%; margin: 0; }
    dl div { display: grid; grid-template-columns: minmax(7rem, 11rem) 1fr; gap: var(--space-4); }
    dt { color: var(--kajal-soft); }
    dd { display: flex; flex-wrap: wrap; gap: 0 var(--space-4); margin: 0; overflow-wrap: anywhere; }
    del { color: var(--kajal-soft); }
    ins { font-weight: 600; text-decoration: none; }
  `,
})
export class ReviewPage {
  readonly treeId = input.required<string>();
  protected readonly store = inject(FamilyStore);
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly language = inject(LanguageService);
  protected readonly flow = new SaveFlow();
  protected readonly form = inject(NonNullableFormBuilder).group({ reason: ['', [Validators.required, Validators.maxLength(1000)]] });
  protected readonly detail = httpResource<ReviewDetail>(() => `/api/moderation/trees/${this.treeId()}`);

  /** Only the facts that differ, so a moderator sees at once what was changed. */
  protected readonly waiting = computed(() =>
    (this.detail.hasValue() ? this.detail.value().waiting : []).flatMap(({ personId, before }) => {
      const person = this.store.index().person(personId);
      if (!person) {
        return [];
      }
      const parents = this.store.index().parents(personId).map(({ link }) => ({ id: link.parentId, type: link.type }));
      const now = this.describe({ ...person.details, parents });
      const old = before && this.describe(before);
      const facts = now.map((fact, i) => ({ label: fact.label, now: fact.text, before: old?.[i].text ?? '' }));
      return [{ id: personId, isNew: !before, facts: facts.filter((fact) => (before ? fact.now !== fact.before : fact.now)) }];
    }),
  );

  protected name(id: number): string {
    return this.store.name(this.store.index().person(id));
  }

  private describe(facts: Facts): { label: string; text: string }[] {
    const language = this.language.current();
    return [
      { label: 'person.nameEn', text: facts.nameEn ?? '' },
      { label: 'person.nameHi', text: facts.nameHi ?? '' },
      { label: 'person.birth', text: dateText(facts.birth, language) ?? '' },
      { label: 'person.death', text: dateText(facts.death, language) ?? '' },
      { label: 'person.parents', text: facts.parents.map(({ id }) => this.name(id)).sort().join(', ') },
    ];
  }

  protected approve(): Promise<void> {
    return this.send('verify', {}, true);
  }

  protected approvePerson(id: number): Promise<void> {
    return this.send(`people/${id}/verify`, {}, false);
  }

  protected requestChanges(event: Event): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      (event.target as HTMLElement).querySelector('textarea')?.focus();
      return Promise.resolve();
    }
    return this.send('request-changes', { reason: this.form.controls.reason.value }, true);
  }

  private send(action: string, body: object, finished: boolean): Promise<void> {
    return this.flow.run(null, null, async () => {
      const { revision } = this.detail.value()!;
      await firstValueFrom(this.http.post(`/api/moderation/trees/${this.treeId()}/${action}`, { ...body, revision }));
      if (finished) {
        await this.router.navigateByUrl('/moderation');
      } else {
        await this.store.refresh();
        this.detail.reload();
      }
    });
  }
}
