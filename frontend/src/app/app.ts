import { Component, ElementRef, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { distinctUntilChanged, filter, map, skip } from 'rxjs';
import { AuthService } from './core/auth';
import { LanguageService } from './core/language';
import { Motif } from './shared/motif';

@Component({
  selector: 'app-root',
  imports: [Motif, RouterLink, RouterOutlet, TranslocoPipe],
  template: `
    <a class="skip" href="#content" (click)="focusContent($event)">{{ 'app.skip' | transloco }}</a>
    <header>
      <a class="brand" routerLink="/">
        <svg viewBox="0 0 64 64" aria-hidden="true"><g app-motif="lotus" /></svg>
        <span>{{ 'app.name' | transloco }}<small>{{ 'app.tagline' | transloco }}</small></span>
      </a>
      <div class="languages" role="group" [attr.aria-label]="'nav.language' | transloco">
        <button type="button" lang="en" [attr.aria-pressed]="language.current() === 'en'" (click)="language.use('en')">English</button>
        <button type="button" lang="hi" [attr.aria-pressed]="language.current() === 'hi'" (click)="language.use('hi')">हिन्दी</button>
      </div>
      <nav>
        <a routerLink="/families">{{ 'nav.find' | transloco }}</a>
        @if (auth.user(); as user) {
          @if (user.role === 'MODERATOR') {
            <a routerLink="/moderation">{{ 'nav.moderation' | transloco }}</a>
          } @else if (user.role === 'ADMIN') {
            <a routerLink="/admin">{{ 'nav.admin' | transloco }}</a>
          }
          <a routerLink="/account">{{ 'nav.account' | transloco }}</a>
          <button type="button" class="link-button" (click)="logout()">{{ 'nav.logout' | transloco }}</button>
          <a class="main-action" routerLink="/trees">{{ 'nav.trees' | transloco }}</a>
        } @else {
          <a routerLink="/login">{{ 'nav.login' | transloco }}</a>
          <a class="main-action" routerLink="/register">{{ 'nav.register' | transloco }}</a>
        }
      </nav>
    </header>
    <main #content id="content" tabindex="-1"><router-outlet /></main>
    <footer>
      <div class="about">
        <p class="name">{{ 'app.name' | transloco }}</p>
        <p>{{ 'footer.about' | transloco }}</p>
      </div>
      <nav [attr.aria-label]="'footer.links' | transloco">
        <a routerLink="/families">{{ 'nav.find' | transloco }}</a>
        <a routerLink="/removal-request">{{ 'nav.removal' | transloco }}</a>
      </nav>
      <div>
        <p>{{ 'footer.contact' | transloco }}</p>
        <a [href]="'mailto:' + contact">{{ contact }}</a>
      </div>
      <p class="rights">{{ 'footer.rights' | transloco: { year } }}</p>
    </footer>
  `,
  styles: `
    :host { display: block; }
    main { width: 100%; max-width: var(--page); margin-inline: auto; padding-inline: var(--space-4); }
    /* Their colour reaches both edges of the screen; their contents line up with the page. */
    header, footer { --edge: var(--space-4); padding-inline: max(var(--edge), calc((100% - var(--page)) / 2 + var(--edge))); }
    header { background: var(--leaf-wash); display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 var(--space-5); padding-block: var(--space-3); }
    .brand { display: inline-flex; align-items: center; gap: var(--space-2); min-height: 2.75rem; color: var(--kajal); font: 400 1.2rem/1.2 var(--font-display); text-decoration: none; }
    .brand svg { flex: none; width: 2.25rem; height: 2.25rem; }
    .brand small { display: block; color: var(--kajal-soft); font: 400 0.875rem/1.3 var(--font-body); }
    header nav { display: flex; flex-wrap: wrap; align-items: center; gap: 0 var(--space-3); }
    header nav > a { display: inline-flex; align-items: center; min-height: 2.75rem; }
    header nav > * { color: var(--kajal); text-decoration: none; }
    header nav > :hover { text-decoration: underline; }
    header nav > .main-action { padding: var(--space-1) var(--space-3); border-radius: 999px; background: var(--kajal); color: var(--paper); font-weight: 600; }
    header nav > .main-action:hover { background: var(--sindoor-deep); color: var(--paper); text-decoration: none; }
    .languages { display: flex; margin-left: auto; }
    .languages button { min-height: 2.75rem; padding: 0 var(--space-2); border: 0; background: none; color: var(--kajal-soft); font: inherit; cursor: pointer; }
    .languages button[aria-pressed='true'] { color: var(--kajal); font-weight: 600; text-decoration: underline double; text-underline-offset: 0.35em; }
    .languages button:last-child { margin-right: calc(-1 * var(--space-2)); }
    main { min-height: calc(100dvh - 4rem); padding-block: var(--space-5) var(--space-7); } /* keeps the footer from jumping while a page loads */
    footer { display: grid; gap: var(--space-5); padding-block: var(--space-6); background: var(--kajal); color: var(--rice); }
    footer p { margin: 0; }
    footer nav { display: grid; justify-items: start; align-content: start; }
    .about { max-width: 24rem; }
    .name { font: 400 1.4rem/1.4 var(--font-display); }
    .rights { color: var(--rule); }
    footer a { display: inline-flex; align-items: center; min-height: 2.75rem; color: inherit; overflow-wrap: anywhere; }
    footer a:hover { color: var(--paper); text-decoration-thickness: 2px; }
    footer a:focus-visible { outline-color: var(--rice); }
    .skip { position: absolute; left: var(--space-4); top: -5rem; z-index: 1; padding: var(--space-3) var(--space-4); background: var(--kajal); color: var(--paper); }
    .skip:focus { top: var(--space-2); }
    @media (min-width: 48rem) { footer { grid-template-columns: 1.4fr 1fr 1fr; } .rights { grid-column: 1 / -1; } }
    @media (min-width: 54rem) { .languages button:last-child { margin-right: 0; } header nav { gap: var(--space-2) var(--space-5); } header nav > .main-action { padding-inline: var(--space-5); } .brand { font-size: 1.4rem; } .brand svg { width: 2.75rem; height: 2.75rem; } header, footer { --edge: var(--space-5); } main { padding-inline: var(--space-5); } main { padding-block-start: var(--space-6); } }
  `,
})
export class App {
  protected readonly contact = 'piyushpkcorp@gmail.com';
  protected readonly year = new Date().getFullYear();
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
