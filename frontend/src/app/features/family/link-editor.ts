import { Component, OnInit, inject, input, output } from '@angular/core';
import { NonNullableFormBuilder } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { Choice, Option } from '../../shared/choice';
import { SaveFlow } from '../../shared/save-flow';
import { SaveProblems } from '../../shared/save-problems';
import { DateField, DateForm, dateForm, readDate } from './date-field';
import { EndReason, ParentLink, ParentType, Partnership } from './family';
import { FamilyStore } from './family-store';

/** Changes or removes one relationship. Both people always stay in the tree. */
@Component({
  selector: 'app-link-editor',
  imports: [Choice, DateField, SaveProblems, TranslocoPipe],
  styleUrl: './forms.scss',
  template: `
    <form (submit)="save($event)" novalidate>
      @if (partnership()) {
        <app-date-field label="marriage.start" [form]="start" />
        <app-choice label="marriage.ended" [control]="endReason" [options]="endReasons" />
        @if (endReason.value) {
          <app-date-field label="marriage.end" [form]="end" />
        }
      } @else {
        <app-choice label="addPerson.childType" [control]="type" [options]="types" />
      }
      <app-save-problems [flow]="flow" />
      <div class="actions">
        <button class="button" [attr.aria-disabled]="flow.busy()">{{ 'common.save' | transloco }}</button>
        <button type="button" class="link-button" (click)="remove()">{{ 'relationship.remove' | transloco }}</button>
        <button type="button" class="link-button" (click)="closed.emit()">{{ 'common.cancel' | transloco }}</button>
      </div>
      <p class="quiet">{{ 'relationship.removeHint' | transloco }}</p>
    </form>
  `,
})
export class LinkEditor implements OnInit {
  readonly partnership = input<Partnership>();
  readonly link = input<ParentLink>();
  readonly closed = output();
  private readonly store = inject(FamilyStore);
  private readonly forms = inject(NonNullableFormBuilder);
  protected readonly flow = new SaveFlow();
  protected readonly type = this.forms.control<string>('BIOLOGICAL');
  protected readonly endReason = this.forms.control('');
  protected start: DateForm = dateForm(this.forms);
  protected end: DateForm = dateForm(this.forms);
  protected readonly types: Option[] = ['BIOLOGICAL', 'ADOPTED', 'STEP'].map((value) => ({ value, label: `addPerson.childTypes.${value}` }));
  protected readonly endReasons: Option[] = ['', 'DEATH', 'DIVORCE', 'SEPARATION', 'UNKNOWN'].map((value) => ({
    value,
    label: `marriage.reasons.${value || 'NONE'}`,
  }));

  ngOnInit(): void {
    const details = this.partnership()?.details;
    this.start = dateForm(this.forms, details?.start);
    this.end = dateForm(this.forms, details?.end);
    this.endReason.setValue(details?.endReason ?? '');
    this.type.setValue(this.link()?.type ?? 'BIOLOGICAL');
  }

  protected save(event: Event): Promise<void> {
    event.preventDefault();
    const dates = this.forms.group({ start: this.start, end: this.end });
    return this.flow.run(dates, event.target, async (accepted) => {
      const partnership = this.partnership();
      if (partnership) {
        const endReason = (this.endReason.value || null) as EndReason | null;
        const end = readDate(endReason ? this.end : dateForm(this.forms));
        await this.store.updatePartnership(partnership, { start: readDate(this.start), end, endReason }, accepted);
      } else {
        await this.store.updateParentLink(this.link()!.id, this.type.value as ParentType, accepted);
      }
      this.closed.emit();
    });
  }

  protected remove(): Promise<void> {
    return this.flow.run(null, null, async () => {
      const partnership = this.partnership();
      await (partnership ? this.store.deletePartnership(partnership.id) : this.store.deleteParentLink(this.link()!.id));
      this.closed.emit();
    });
  }
}
