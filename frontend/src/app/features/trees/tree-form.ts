import { HttpClient } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { problemCode } from '../../core/problem';
import { Field } from '../../shared/field';
import { Notice } from '../../shared/notice';
import { Submission } from '../../shared/submission';
import { Tree } from '../family/family';
import { FamilyStore } from '../family/family-store';
import { DistrictPicker } from './district-picker';

/** Starts a tree, or changes one when opened inside it. */
@Component({
  selector: 'app-tree-form',
  imports: [DistrictPicker, Field, Notice, ReactiveFormsModule, RouterLink, TranslocoPipe],
  template: `
    <h1>{{ (tree() ? 'treeForm.editHeading' : 'treeForm.heading') | transloco }}</h1>
    <form [formGroup]="form" (ngSubmit)="save($event)" novalidate>
      <section>
        <h2>{{ 'treeForm.district' | transloco }}</h2>
        <app-district-picker [(selected)]="district" />
      </section>
      <section class="narrow">
        <h2>{{ 'treeForm.place' | transloco }}</h2>
        <app-field label="treeForm.familyName" hint="treeForm.familyNameHint" [control]="form.controls.familyName" />
        <app-field label="treeForm.village" [control]="form.controls.village" />
        <app-field label="treeForm.block" [control]="form.controls.block" />
        <app-field label="treeForm.ownerRelationship" hint="treeForm.ownerRelationshipHint" [control]="form.controls.ownerRelationship" />
        @if (tree()?.status === 'VERIFIED') {
          <p>{{ 'treeForm.reviewAgain' | transloco }}</p>
        }
        <app-notice [text]="message() ? (message()! | transloco) : null" />
        <div class="actions">
          <button class="button" [attr.aria-disabled]="submission.busy()">{{ (tree() ? 'common.save' : 'treeForm.submit') | transloco }}</button>
          <a [routerLink]="tree() ? ['/trees', tree()!.id] : ['/trees']">{{ 'common.cancel' | transloco }}</a>
        </div>
      </section>
    </form>
    @if (tree(); as tree) {
      <section class="narrow danger">
        <h2>{{ 'treeForm.deleteHeading' | transloco }}</h2>
        <p>{{ 'treeForm.deleteText' | transloco: { count: tree.people } }}</p>
        <app-field label="treeForm.deleteConfirm" [control]="confirmation" />
        <p class="quiet">{{ 'treeForm.deleteName' | transloco: { name: tree.familyName } }}</p>
        <app-notice [text]="deleteProblem() ? (deleteProblem()! | transloco) : null" />
        <div class="actions"><button type="button" class="button button--plain" (click)="remove(tree)">{{ 'treeForm.delete' | transloco }}</button></div>
      </section>
    }
  `,
  styles: `
    :host, form { display: grid; gap: var(--space-6); }
    section { display: grid; gap: var(--space-4); }
    .narrow { max-width: 36rem; }
    .actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3) var(--space-5); }
    .danger { padding: var(--space-5) var(--space-4); border-radius: var(--radius); background: var(--sindoor-wash); }
    .quiet { color: var(--kajal-soft); overflow-wrap: anywhere; }
  `,
})
export class TreeForm implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly store = inject(FamilyStore, { optional: true });
  private readonly forms = inject(NonNullableFormBuilder);
  protected readonly tree = signal<Tree | null>(null);
  protected readonly submission = new Submission();
  protected readonly district = signal<number | null>(null);
  private readonly districtMissing = signal(false);
  protected readonly deleteProblem = signal<string | null>(null);
  protected readonly confirmation = this.forms.control('');
  protected readonly form = this.forms.group({
    familyName: ['', [Validators.required, Validators.maxLength(120)]],
    village: ['', Validators.maxLength(120)],
    block: ['', Validators.maxLength(120)],
    ownerRelationship: ['', Validators.maxLength(120)],
  });
  protected readonly message = computed(() => {
    const problem = this.submission.problem();
    return problem ? `problems.${problem}` : this.districtMissing() && !this.district() ? 'treeForm.districtMissing' : null;
  });

  ngOnInit(): void {
    const tree = this.store?.tree() ?? null;
    this.tree.set(tree);
    if (tree) {
      this.district.set(tree.districtId);
      this.form.setValue({
        familyName: tree.familyName,
        village: tree.village ?? '',
        block: tree.block ?? '',
        ownerRelationship: tree.ownerRelationship ?? '',
      });
    }
  }

  protected save(event: Event): Promise<void> | void {
    this.districtMissing.set(!this.district());
    if (!this.district()) {
      this.form.markAllAsTouched();
      return;
    }
    return this.submission.run(this.form, event.target, async () => {
      const tree = this.tree();
      const body = { districtId: this.district(), ...this.form.getRawValue(), version: tree?.version };
      const saved = await firstValueFrom(
        tree ? this.http.put<Tree>(`/api/trees/${tree.id}`, body) : this.http.post<Tree>('/api/trees', body),
      );
      await this.store?.refresh();
      await this.router.navigate(['/trees', saved.id]);
    });
  }

  protected async remove(tree: Tree): Promise<void> {
    if (this.confirmation.value.trim() !== tree.familyName) {
      this.deleteProblem.set('treeForm.deleteMismatch');
      return;
    }
    try {
      await firstValueFrom(this.http.delete(`/api/trees/${tree.id}`));
      await this.router.navigateByUrl('/trees');
    } catch (error) {
      this.deleteProblem.set(`problems.${problemCode(error)}`);
    }
  }
}
