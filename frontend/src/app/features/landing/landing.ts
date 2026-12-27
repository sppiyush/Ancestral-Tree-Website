import { httpResource } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService } from '../../core/auth';
import { LanguageService } from '../../core/language';
import { SampleTree } from './sample-tree';

interface District {
  id: number;
  slug: string;
  nameEn: string;
  nameHi: string;
}

@Component({
  selector: 'app-landing',
  imports: [RouterLink, TranslocoPipe, SampleTree],
  template: `
    <section class="hero">
      <div class="words">
        <h1>{{ 'landing.heading' | transloco }}</h1>
        <p>{{ 'landing.intro' | transloco }}</p>
        <div class="actions">
          @if (auth.user()) {
            <a class="button" routerLink="/trees">{{ 'nav.trees' | transloco }}</a>
          } @else {
            <a class="button" routerLink="/register">{{ 'landing.start' | transloco }}</a>
            <a routerLink="/login">{{ 'landing.haveAccount' | transloco }}</a>
          }
        </div>
      </div>
      <app-sample-tree />
    </section>

    <section class="promises">
      @for (item of ['partial', 'private', 'checked']; track item) {
        <div>
          <h2>{{ 'landing.' + item + 'Title' | transloco }}</h2>
          <p>{{ 'landing.' + item + 'Text' | transloco }}</p>
        </div>
      }
    </section>

    <section class="districts" [attr.aria-busy]="districts.isLoading()">
      <h2>{{ 'landing.districtsTitle' | transloco }}</h2>
      @if (districts.error()) {
        <p role="alert">
          {{ 'landing.districtsError' | transloco }}
          <button type="button" class="link-button" (click)="districts.reload()">{{ 'landing.retry' | transloco }}</button>
        </p>
      } @else {
        <ul>
          @for (district of districts.value(); track district.id) {
            <li>{{ language.current() === 'hi' ? district.nameHi : district.nameEn }}</li>
          }
        </ul>
      }
    </section>
  `,
  styles: `
    :host { display: grid; gap: var(--space-7); }
    .hero { display: grid; gap: var(--space-6); align-items: center; }
    .words { display: grid; gap: var(--space-5); max-width: 34rem; }
    .words p { font-size: 1.2rem; }
    h1 { font-size: clamp(2.2rem, 1.5rem + 3.2vw, 3.6rem); line-height: 1.18; }
    .actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-4) var(--space-5); }
    app-sample-tree { width: 100%; max-width: 32rem; justify-self: center; }
    .promises { display: grid; gap: var(--space-6); padding-block: var(--space-6); border-block: 4px double var(--kajal); }
    .promises div { display: grid; gap: var(--space-2); align-content: start; }
    .promises p { max-width: 34rem; }
    .districts { display: grid; gap: var(--space-4); min-height: 16rem; align-content: start; }
    ul { margin: 0; padding: 0; list-style: none; columns: 9.5rem; column-gap: var(--space-5); }
    li { padding-block: 0.2rem; break-inside: avoid; }
    @media (min-width: 54rem) {
      .hero { grid-template-columns: 1.05fr 1fr; }
      .promises { grid-template-columns: repeat(3, 1fr); }
    }
  `,
})
export class Landing {
  protected readonly auth = inject(AuthService);
  protected readonly language = inject(LanguageService);
  protected readonly districts = httpResource<District[]>(() => '/api/districts');
}
