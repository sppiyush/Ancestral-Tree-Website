import { Component, input } from '@angular/core';
import { FormControl, FormGroup, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { Choice, Option } from '../../shared/choice';
import { Field } from '../../shared/field';
import { DateField, DateForm, dateForm, readDate } from './date-field';
import { Gender, LifeStatus, PersonDetails, UNKNOWN_DATE } from './family';

type Text = FormControl<string>;
export type PersonForm = FormGroup<{
  nameEn: Text;
  nameHi: Text;
  gender: Text;
  lifeStatus: Text;
  birth: DateForm;
  birthPlace: Text;
  death: DateForm;
  deathPlace: Text;
  occupation: Text;
  biography: Text;
  gotra: Text;
}>;

export function personForm(forms: NonNullableFormBuilder, details?: PersonDetails): PersonForm {
  const text = (value: string | null | undefined, max: number) => forms.control(value ?? '', Validators.maxLength(max));
  return forms.group({
    nameEn: text(details?.nameEn, 120),
    nameHi: text(details?.nameHi, 120),
    gender: forms.control<string>(details?.gender ?? 'UNKNOWN'),
    lifeStatus: forms.control<string>(details?.lifeStatus ?? 'UNKNOWN'),
    birth: dateForm(forms, details?.birth),
    birthPlace: text(details?.birthPlace, 160),
    death: dateForm(forms, details?.death),
    deathPlace: text(details?.deathPlace, 160),
    occupation: text(details?.occupation, 160),
    biography: text(details?.biography, 4000),
    gotra: text(details?.gotra, 80),
  });
}

export function readPerson(form: PersonForm): PersonDetails {
  const value = form.getRawValue();
  const orNull = (text: string) => text.trim() || null;
  const died = value.lifeStatus === 'DECEASED';
  return {
    nameEn: orNull(value.nameEn),
    nameHi: orNull(value.nameHi),
    gender: value.gender as Gender,
    birth: readDate(form.controls.birth),
    birthPlace: orNull(value.birthPlace),
    // The death fields are hidden unless the person has died, so hidden text is not sent.
    death: died ? readDate(form.controls.death) : UNKNOWN_DATE,
    deathPlace: died ? orNull(value.deathPlace) : null,
    lifeStatus: value.lifeStatus as LifeStatus,
    occupation: orNull(value.occupation),
    biography: orNull(value.biography),
    gotra: orNull(value.gotra),
  };
}

/** The quick questions first. Everything else waits behind "Add more details". */
@Component({
  selector: 'app-person-fields',
  imports: [Choice, DateField, Field, ReactiveFormsModule, TranslocoPipe],
  styleUrl: './forms.scss',
  template: `
    <app-field label="person.nameEn" hint="person.nameHint" [control]="form().controls.nameEn" />
    <app-choice label="person.gender" [control]="form().controls.gender" [options]="genders" />
    <app-choice label="person.lifeStatus" [control]="form().controls.lifeStatus" [options]="lifeStatuses" />
    <app-date-field label="person.birth" [form]="form().controls.birth" />
    @if (form().controls.lifeStatus.value === 'DECEASED') {
      <app-date-field label="person.death" [form]="form().controls.death" />
    }
    <ng-content />
    <details [open]="showAll()">
      <summary>{{ 'person.more' | transloco }}</summary>
      <div>
        <app-field label="person.nameHi" [control]="form().controls.nameHi" />
        <app-field label="person.birthPlace" [control]="form().controls.birthPlace" />
        @if (form().controls.lifeStatus.value === 'DECEASED') {
          <app-field label="person.deathPlace" [control]="form().controls.deathPlace" />
        }
        <app-field label="person.occupation" [control]="form().controls.occupation" />
        <app-field label="person.biography" type="multiline" [control]="form().controls.biography" />
        <app-field label="person.gotra" hint="person.gotraHint" [control]="form().controls.gotra" />
      </div>
    </details>
  `,
})
export class PersonFields {
  readonly form = input.required<PersonForm>();
  readonly showAll = input(false);
  protected readonly genders: Option[] = ['FEMALE', 'MALE', 'OTHER', 'UNKNOWN'].map((value) => ({ value, label: `person.genders.${value}` }));
  protected readonly lifeStatuses: Option[] = ['LIVING', 'DECEASED', 'UNKNOWN'].map((value) => ({ value, label: `person.lifeStatuses.${value}` }));
}
