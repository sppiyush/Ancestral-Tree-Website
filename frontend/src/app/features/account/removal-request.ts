import { HttpClient } from '@angular/common/http';
import { Component, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { Field } from '../../shared/field';
import { Notice } from '../../shared/notice';
import { Submission } from '../../shared/submission';

/** For anyone who finds themselves or a relative on the site. No account is needed. */
@Component({
  selector: 'app-removal-request',
  imports: [Field, Notice, ReactiveFormsModule, TranslocoPipe],
  template: `
    <h1>{{ 'removal.heading' | transloco }}</h1>
    <app-notice kind="success" [text]="sent() ? ('removal.sent' | transloco) : null" />
    @if (!sent()) {
      <p>{{ 'removal.intro' | transloco }}</p>
      <form [formGroup]="form" (ngSubmit)="send($event)" novalidate>
        <app-field label="removal.email" hint="removal.emailHint" type="email" autocomplete="email" [control]="form.controls.contactEmail" />
        <app-field label="removal.details" hint="removal.detailsHint" type="multiline" [control]="form.controls.details" />
        <app-notice [text]="submission.problem() ? ('problems.' + submission.problem() | transloco) : null" />
        <div><button class="button" [attr.aria-disabled]="submission.busy()">{{ 'removal.submit' | transloco }}</button></div>
      </form>
    }
  `,
  styles: `
    :host, form { display: grid; gap: var(--space-5); max-width: 40rem; }
  `,
})
export class RemovalRequest {
  /** The tree they were looking at, from the address. */
  readonly tree = input<string>();
  private readonly http = inject(HttpClient);
  protected readonly submission = new Submission();
  protected readonly sent = signal(false);
  protected readonly form = inject(NonNullableFormBuilder).group({
    contactEmail: ['', [Validators.required, Validators.email]],
    details: ['', [Validators.required, Validators.maxLength(2000)]],
  });

  protected send(event: Event): Promise<void> {
    return this.submission.run(this.form, event.target, async () => {
      await firstValueFrom(this.http.post('/api/removal-requests', { ...this.form.getRawValue(), treeId: Number(this.tree()) || null }));
      this.sent.set(true);
    });
  }
}
