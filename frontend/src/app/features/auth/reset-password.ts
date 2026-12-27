import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService } from '../../core/auth';
import { Field } from '../../shared/field';
import { Notice } from '../../shared/notice';
import { Submission } from '../../shared/submission';
import { AuthPage } from './auth-page';

@Component({
  selector: 'app-reset-password',
  imports: [AuthPage, Field, Notice, ReactiveFormsModule, RouterLink, TranslocoPipe],
  styleUrl: './auth-form.scss',
  template: `
    <app-auth-page heading="reset.heading" motif="bamboo">
      @if (sentTo(); as email) {
        <p class="email" role="status">{{ 'reset.sent' | transloco: { email } }}</p>
        <form [formGroup]="change" (ngSubmit)="save($event)" novalidate>
          <app-field label="fields.code" type="code" autocomplete="one-time-code" [control]="change.controls.code" />
          <app-field label="fields.newPassword" type="password" autocomplete="new-password" hint="fields.passwordHint" [control]="change.controls.password" />
          <app-notice [text]="submission.problem() ? ('problems.' + submission.problem() | transloco) : null" />
          <button class="button" [attr.aria-disabled]="submission.busy()">{{ 'reset.submit' | transloco }}</button>
        </form>
        <p><button type="button" class="link-button" (click)="startAgain()">{{ 'reset.otherEmail' | transloco }}</button></p>
      } @else {
        <p>{{ 'reset.intro' | transloco }}</p>
        <form [formGroup]="request" (ngSubmit)="send($event)" novalidate>
          <app-field label="fields.email" type="email" autocomplete="username" [control]="request.controls.email" />
          <app-notice [text]="submission.problem() ? ('problems.' + submission.problem() | transloco) : null" />
          <button class="button" [attr.aria-disabled]="submission.busy()">{{ 'reset.send' | transloco }}</button>
        </form>
      }
      <p><a routerLink="/login">{{ 'reset.back' | transloco }}</a></p>
    </app-auth-page>
  `,
})
export class ResetPassword {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly forms = inject(NonNullableFormBuilder);
  protected readonly submission = new Submission();
  protected readonly sentTo = signal<string | null>(null);
  protected readonly request = this.forms.group({ email: ['', [Validators.required, Validators.email]] });
  protected readonly change = this.forms.group({
    code: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
    password: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(128)]],
  });

  protected send(event: Event): Promise<void> {
    return this.submission.run(this.request, event.target, async () => {
      const email = this.request.controls.email.value.trim();
      await this.auth.forgotPassword(email);
      this.sentTo.set(email);
    });
  }

  protected save(event: Event): Promise<void> {
    return this.submission.run(this.change, event.target, async () => {
      const { code, password } = this.change.getRawValue();
      await this.auth.resetPassword(this.sentTo()!, code, password);
      await this.router.navigate(['/login'], { queryParams: { reset: '' } });
    });
  }

  protected startAgain(): void {
    this.change.reset();
    this.submission.problem.set(null);
    this.sentTo.set(null);
  }
}
