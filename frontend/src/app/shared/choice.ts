import { Component, input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';

let nextId = 0;

export interface Option {
  value: string;
  /** A translation key, or the exact text when plain is set (such as a person's name). */
  label: string;
  plain?: boolean;
}

/** One choice from a few. Options sit side by side when there is room. */
@Component({
  selector: 'app-choice',
  imports: [ReactiveFormsModule, TranslocoPipe],
  template: `
    <fieldset>
      <legend>{{ label() | transloco }}</legend>
      <div class="options">
        @for (option of options(); track option.value) {
          <label>
            <input type="radio" [name]="name" [value]="option.value" [formControl]="control()" />
            <span>{{ option.plain ? option.label : (option.label | transloco) }}</span>
          </label>
        }
      </div>
    </fieldset>
  `,
  styles: `
    fieldset { margin: 0; padding: 0; border: 0; min-width: 0; }
    legend { padding: 0 0 var(--space-1); font-weight: 600; }
    .options { display: flex; flex-wrap: wrap; gap: var(--space-2); }
    label { position: relative; display: flex; cursor: pointer; }
    input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: pointer; }
    span { display: flex; align-items: center; min-height: 2.75rem; padding: var(--space-1) var(--space-4); border: 1.5px solid var(--field-border); border-radius: var(--radius); background: var(--paper); }
    input:checked + span { border-color: var(--kajal); background: var(--kajal); color: var(--paper); }
    input:focus-visible + span { outline: 3px solid var(--leaf); outline-offset: 2px; }
  `,
})
export class Choice {
  readonly control = input.required<FormControl<string>>();
  readonly label = input.required<string>();
  readonly options = input.required<Option[]>();
  protected readonly name = `choice-${nextId++}`;
}
