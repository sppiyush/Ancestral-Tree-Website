import { Component, computed, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { map, startWith, switchMap } from 'rxjs';

let nextId = 0;

@Component({
  selector: 'app-field',
  imports: [ReactiveFormsModule, TranslocoPipe],
  template: `
    <label [for]="id">{{ label() | transloco }}</label>
    <div class="box">
      @if (type() === 'multiline') {
        <textarea
          [id]="id"
          rows="5"
          [formControl]="control()"
          [attr.aria-invalid]="error() ? true : null"
          [attr.aria-describedby]="describedBy()"
        ></textarea>
      } @else {
      <input
        [id]="id"
        [type]="inputType()"
        [class.code]="type() === 'code'"
        [formControl]="control()"
        [attr.autocomplete]="autocomplete()"
        [attr.inputmode]="type() === 'code' ? 'numeric' : null"
        [attr.maxlength]="type() === 'code' ? 6 : null"
        [attr.aria-invalid]="error() ? true : null"
        [attr.aria-describedby]="describedBy()"
      />
      }
      @if (type() === 'password') {
        <button
          type="button"
          [attr.aria-label]="(visible() ? 'fields.hideLabel' : 'fields.showLabel') | transloco"
          (click)="visible.set(!visible())"
        >
          {{ (visible() ? 'fields.hide' : 'fields.show') | transloco }}
        </button>
      }
    </div>
    @if (error(); as key) {
      <p class="error" [id]="id + '-error'">{{ 'fieldErrors.' + key | transloco }}</p>
    }
    @if (hint(); as key) {
      <p class="hint" [id]="id + '-hint'">{{ key | transloco }}</p>
    }
  `,
  styles: `
    :host { display: grid; gap: var(--space-1); }
    label { font-weight: 600; }
    .box { position: relative; }
    input, textarea {
      display: block;
      width: 100%;
      min-height: 3rem;
      padding: var(--space-2) var(--space-3);
      border: 1.5px solid var(--field-border);
      border-radius: var(--radius);
      background: var(--paper);
      color: inherit;
      font: inherit;
    }
    textarea { resize: vertical; }
    input[aria-invalid], textarea[aria-invalid] { border-color: var(--sindoor); border-width: 2px; }
    input:has(+ button) { padding-right: 5.5rem; }
    .code { font-size: 1.5rem; font-variant-numeric: tabular-nums; letter-spacing: 0.35em; }
    button {
      position: absolute;
      inset: 2px 2px 2px auto;
      min-width: 5rem;
      border: 0;
      border-radius: var(--radius);
      background: none;
      color: var(--kajal);
      font: 600 0.95rem var(--font-body);
      cursor: pointer;
    }
    .error { color: var(--sindoor-deep); font-weight: 600; }
    .hint { color: var(--kajal-soft); }
    .error, .hint { font-size: 0.97rem; line-height: 1.45; }
  `,
})
export class Field {
  readonly control = input.required<FormControl<string>>();
  readonly label = input.required<string>();
  readonly type = input<'text' | 'email' | 'password' | 'code' | 'multiline'>('text');
  readonly autocomplete = input('off');
  readonly hint = input<string>();

  protected readonly id = `field-${nextId++}`;
  protected readonly visible = signal(false);
  protected readonly inputType = computed(() => {
    const type = this.type();
    return type === 'code' || (type === 'password' && this.visible()) ? 'text' : type;
  });

  protected readonly error = toSignal(
    toObservable(this.control).pipe(
      switchMap((control) =>
        control.events.pipe(
          startWith(null),
          map(() => (control.touched && control.errors ? Object.keys(control.errors)[0] : null)),
        ),
      ),
    ),
    { initialValue: null },
  );

  protected readonly describedBy = computed(
    () => [this.error() && `${this.id}-error`, this.hint() && `${this.id}-hint`].filter(Boolean).join(' ') || null,
  );
}
