import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink, TranslocoPipe],
  template: `
    <h1>{{ 'notFound.heading' | transloco }}</h1>
    <p>{{ 'notFound.text' | transloco }}</p>
    <p><a routerLink="/">{{ 'notFound.home' | transloco }}</a></p>
  `,
  styles: `:host { display: grid; gap: var(--space-4); }`,
})
export class NotFound {}
