import { Component, DestroyRef, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService } from '../../core/auth';
import { problemCode } from '../../core/problem';
import { Field } from '../../shared/field';
import { Notice } from '../../shared/notice';
import { Submission } from '../../shared/submission';
import { AuthPage } from './auth-page';

@Component({
  selector: 'app-verify-email',
  imports: [AuthPage, Field, Notice, ReactiveFormsModule, TranslocoPipe],
  styleUrl: './auth-form.scss',
  template: `
    <app-auth-page heading="verify.heading" motif="bird">
      @if (known; as details) {
        <p class="email">{{ 'verify.sent' | transloco: { email: details.email } }}</p>
      } @else {
        <p>{{ 'verify.enter' | transloco }}</p>
      }
      <form [formGroup]="form" (ngSubmit)="submit($event)" novalidate>
        @if (!known) {
          <app-field label="fields.email" type="email" autocomplete="email" [control]="form.controls.email" />
          <app-field label="fields.password" type="password" autocomplete="current-password" [control]="form.controls.password" />
        }
        <app-field label="fields.code" type="code" autocomplete="one-time-code" [control]="form.controls.code" />
        <app-notice [text]="submission.problem() ? ('problems.' + submission.problem() | transloco) : null" />
        <button class="button" [attr.aria-disabled]="submission.busy()">{{ 'verify.submit' | transloco }}</button>
      </form>
      <app-notice kind="success" [text]="resent() ? ('verify.resent' | transloco) : null" />
      <p class="aside">
        {{ 'verify.spam' | transloco }}
        <button type="button" class="link-button" [disabled]="waiting()" (click)="resend()">{{ 'verify.resend' | transloco }}</button>
      </p>
    </app-auth-page>
  `,
})
export class VerifyEmail {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private timer?: ReturnType<typeof setTimeout>;
  protected readonly known = this.auth.pending();
  protected readonly submission = new Submission();
  protected readonly resent = signal(false);
  protected readonly waiting = signal(false);
  protected readonly form = inject(NonNullableFormBuilder).group({
    email: [this.known?.email ?? '', [Validators.required, Validators.email]],
    password: [this.known?.password ?? '', Validators.required],
    code: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected submit(event: Event): Promise<void> {
    this.resent.set(false);
    return this.submission.run(this.form, event.target, async () => {
      const { email, code, password } = this.form.getRawValue();
      await this.auth.verifyEmail(email.trim(), code, password);
      await this.router.navigateByUrl('/trees');
    });
  }

  protected async resend(): Promise<void> {
    const email = this.form.controls.email;
    if (email.invalid) {
      email.markAsTouched();
      return;
    }
    this.waiting.set(true);
    this.resent.set(false);
    this.submission.problem.set(null);
    try {
      await this.auth.resendCode(email.value.trim());
      this.resent.set(true);
    } catch (error) {
      this.submission.problem.set(problemCode(error));
    }
    this.timer = setTimeout(() => this.waiting.set(false), 30_000);
  }
}
