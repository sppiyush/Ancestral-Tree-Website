import { Component, input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { Option } from './choice';

let nextId = 0;

/** One choice from many, as a native drop-down. */
@Component({
  selector: 'app-picker',
  imports: [ReactiveFormsModule, TranslocoPipe],
  template: `
    <label [for]="id" [class.part]="part()">{{ label() | transloco }}</label>
    <select [id]="id" [formControl]="control()">
      @for (option of options(); track option.value) {
        <option [value]="option.value">{{ option.plain ? option.label : (option.label | transloco) }}</option>
      }
    </select>
  `,
  styles: `
    :host { display: grid; gap: var(--space-1); }
    label { font-weight: 600; }
    .part { font-weight: 400; }
    select { width: 100%; min-height: 3rem; padding: var(--space-2) var(--space-3); border: 1.5px solid var(--field-border); border-radius: var(--radius); background: var(--paper); color: inherit; font: inherit; }
  `,
})
export class Picker {
  readonly control = input.required<FormControl<string>>();
  readonly label = input.required<string>();
  readonly options = input.required<Option[]>();
  /** Set when this is one part of a larger question that has its own heading. */
  readonly part = input(false);
  protected readonly id = `picker-${nextId++}`;
}
