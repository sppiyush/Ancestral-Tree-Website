import { Component, ElementRef, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { distinctUntilChanged, filter, map, skip } from 'rxjs';
import { AuthService } from './core/auth';
import { LanguageService } from './core/language';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterOutlet, TranslocoPipe],
  template: `
    <a class="skip" href="#content" (click)="focusContent($event)">{{ 'app.skip' | transloco }}</a>
    <header>
      <a class="brand" routerLink="/" [attr.aria-label]="'app.home' | transloco">{{ 'app.name' | transloco }}</a>
      <div class="languages" role="group" [attr.aria-label]="'nav.language' | transloco">
        <button type="button" lang="en" [attr.aria-pressed]="language.current() === 'en'" (click)="language.use('en')">English</button>
        <button type="button" lang="hi" [attr.aria-pressed]="language.current() === 'hi'" (click)="language.use('hi')">हिन्दी</button>
      </div>
      <nav>
        <a routerLink="/families">{{ 'nav.find' | transloco }}</a>
        @if (auth.user(); as user) {
          <a routerLink="/trees">{{ 'nav.trees' | transloco }}</a>
          @if (user.role === 'MODERATOR') {
            <a routerLink="/moderation">{{ 'nav.moderation' | transloco }}</a>
          } @else if (user.role === 'ADMIN') {
            <a routerLink="/admin">{{ 'nav.admin' | transloco }}</a>
          }
          <a routerLink="/account">{{ 'nav.account' | transloco }}</a>
          <button type="button" class="link-button" (click)="logout()">{{ 'nav.logout' | transloco }}</button>
        } @else {
          <a routerLink="/login">{{ 'nav.login' | transloco }}</a>
        }
      </nav>
    </header>
    <main #content id="content" tabindex="-1"><router-outlet /></main>
    <footer><a routerLink="/removal-request">{{ 'nav.removal' | transloco }}</a></footer>
  `,
  styles: `
    :host { display: block; }
    header, main, footer { width: 100%; max-width: var(--page); margin-inline: auto; padding-inline: var(--space-4); }
    header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 var(--space-5); padding-block: var(--space-3); }
    .brand { display: inline-flex; align-items: center; min-height: 2.75rem; color: var(--kajal); font: 400 1.4rem/1.2 var(--font-display); text-decoration: none; }
    nav { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2) var(--space-5); }
    nav > a { display: inline-flex; align-items: center; min-height: 2.75rem; }
    .languages { display: flex; margin-left: auto; }
    .languages button { min-height: 2.75rem; padding: 0 var(--space-3); border: 0; background: none; color: var(--kajal-soft); font: inherit; cursor: pointer; }
    .languages button[aria-pressed='true'] { color: var(--kajal); font-weight: 600; text-decoration: underline double; text-underline-offset: 0.35em; }
    .languages button:last-child { margin-right: calc(-1 * var(--space-3)); }
    main { min-height: calc(100dvh - 4rem); padding-block: var(--space-5) var(--space-7); } /* keeps the footer from jumping while a page loads */
    footer { padding-block: var(--space-4) var(--space-5); border-top: 1.5px solid var(--rule); }
    footer a { display: inline-flex; align-items: center; min-height: 2.75rem; }
    .skip { position: absolute; left: var(--space-4); top: -5rem; z-index: 1; padding: var(--space-3) var(--space-4); background: var(--kajal); color: var(--paper); }
    .skip:focus { top: var(--space-2); }
    @media (min-width: 54rem) { .languages button:last-child { margin-right: 0; } header, main, footer { padding-inline: var(--space-5); } main { padding-block-start: var(--space-6); } }
  `,
})
export class App {
  protected readonly auth = inject(AuthService);
  protected readonly language = inject(LanguageService);
  private readonly router = inject(Router);
  private readonly content = viewChild.required<ElementRef<HTMLElement>>('content');

  constructor() {
    // After moving to a new page, keyboard and screen reader users start at its content.
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        map((event) => event.urlAfterRedirects.split('?')[0]),
        distinctUntilChanged(), // choosing someone in the tree changes only the query
        skip(1),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.content().nativeElement.focus({ preventScroll: true }));
  }

  protected focusContent(event: Event): void {
    event.preventDefault();
    this.content().nativeElement.focus();
  }

  protected async logout(): Promise<void> {
    try {
      await this.auth.logout();
    } catch {
      await this.auth.load(); // the header must show whether we are really logged out
    }
    if (!this.auth.user()) {
      await this.router.navigateByUrl('/');
    }
  }
}
