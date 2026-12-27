import { Component, inject, input } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors } from '@angular/forms';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe } from '@jsverse/transloco';
import { map, startWith, switchMap } from 'rxjs';
import { LanguageService } from '../../core/language';
import { Picker } from '../../shared/picker';
import { PartialDate, UNKNOWN_DATE } from './family';

export type DateForm = FormGroup<{
  kind: FormControl<string>;
  day: FormControl<string>;
  month: FormControl<string>;
  year: FormControl<string>;
}>;

export function dateForm(forms: NonNullableFormBuilder, date: PartialDate = UNKNOWN_DATE): DateForm {
  const text = (part: number | null) => (part === null ? '' : String(part));
  return forms.group(
    {
      kind: forms.control<string>(date.precision === 'UNKNOWN' ? 'YEAR' : date.precision),
      day: text(date.day),
      month: text(date.month),
      year: text(date.year),
    },
    { validators: validDate },
  );
}

/** An empty year means the date is not known. Nothing is filled in on the user's behalf. */
export function readDate(form: DateForm): PartialDate {
  const { kind, day, month, year } = form.getRawValue();
  if (!year.trim()) {
    return UNKNOWN_DATE;
  }
  const exact = kind === 'EXACT' && month !== '';
  return {
    year: Number(year),
    month: exact ? Number(month) : null,
    day: exact && day.trim() ? Number(day) : null,
    precision: exact ? 'EXACT' : kind === 'EXACT' ? 'YEAR' : (kind as PartialDate['precision']),
  };
}

function validDate(control: AbstractControl): ValidationErrors | null {
  const { kind, day, month, year } = (control as DateForm).getRawValue();
  const exact = kind === 'EXACT';
  if (!year.trim()) {
    return exact && (day.trim() || month) ? { yearNeeded: true } : null;
  }
  if (!/^\d{4}$/.test(year.trim())) {
    return { year: true };
  }
  if (exact && day.trim()) {
    if (!month) {
      return { monthNeeded: true };
    }
    const date = new Date(Number(year), Number(month) - 1, Number(day));
    if (!/^\d{1,2}$/.test(day.trim()) || date.getMonth() !== Number(month) - 1 || date.getDate() !== Number(day)) {
      return { noSuchDate: true };
    }
  }
  return null;
}

let nextId = 0;

@Component({
  selector: 'app-date-field',
  imports: [Picker, ReactiveFormsModule, TranslocoPipe],
  template: `
    <fieldset [formGroup]="form()" [attr.aria-describedby]="id">
      <legend>{{ label() | transloco }}</legend>
      <div class="parts">
        <app-picker class="kind" [part]="true" label="dates.kind" [control]="form().controls.kind" [options]="kinds" />
        @if (form().controls.kind.value === 'EXACT') {
          <label class="day">{{ 'dates.day' | transloco }}
            <input formControlName="day" inputmode="numeric" maxlength="2" autocomplete="off" />
          </label>
          <app-picker class="month" [part]="true" label="dates.month" [control]="form().controls.month" [options]="months()" />
        }
        <label class="year">{{ 'dates.year' | transloco }}
          <input formControlName="year" inputmode="numeric" maxlength="4" autocomplete="off" [attr.aria-invalid]="error() ? true : null" />
        </label>
      </div>
      <p [id]="id" [class.error]="error()">{{ (error() ? 'dates.errors.' + error() : 'dates.hint') | transloco }}</p>
    </fieldset>
  `,
  styles: `
    fieldset { margin: 0; padding: 0; border: 0; min-width: 0; }
    legend { padding: 0; font-weight: 600; }
    .parts { display: flex; flex-wrap: wrap; gap: var(--space-2) var(--space-3); align-items: end; }
    label { display: grid; gap: var(--space-1); }
    input { width: 100%; min-height: 3rem; padding: var(--space-2) var(--space-3); border: 1.5px solid var(--field-border); border-radius: var(--radius); background: var(--paper); color: inherit; font: inherit; }
    input[aria-invalid] { border: 2px solid var(--sindoor); }
    .kind { flex: 1 1 11rem; }
    .month { flex: 1 1 8rem; }
    .day { width: 4rem; }
    .year { width: 6rem; }
    p { margin-top: var(--space-1); color: var(--kajal-soft); font-size: 0.97rem; line-height: 1.45; }
    .error { color: var(--sindoor-deep); font-weight: 600; }
  `,
})
export class DateField {
  readonly form = input.required<DateForm>();
  readonly label = input.required<string>();
  private readonly language = inject(LanguageService);
  protected readonly id = `date-${nextId++}`;
  protected readonly kinds = ['YEAR', 'APPROXIMATE', 'EXACT'].map((value) => ({ value, label: `dates.${value}` }));

  protected months() {
    const names = new Intl.DateTimeFormat(this.language.current() === 'hi' ? 'hi-IN' : 'en-IN', { month: 'long' });
    return [
      { value: '', label: 'dates.monthUnknown' },
      ...Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: names.format(new Date(2000, i, 1)), plain: true })),
    ];
  }

  protected readonly error = toSignal(
    toObservable(this.form).pipe(
      switchMap((form) =>
        form.events.pipe(
          startWith(null),
          map(() => (form.touched && form.errors ? Object.keys(form.errors)[0] : null)),
        ),
      ),
    ),
    { initialValue: null },
  );
}
