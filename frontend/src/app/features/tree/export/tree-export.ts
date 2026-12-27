import { DOCUMENT, Component, computed, inject, input, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { LanguageService } from '../../../core/language';
import { saveFile } from '../../../shared/save-file';
import { Notice } from '../../../shared/notice';
import { dayText } from '../../family/family';
import { FamilyStore } from '../../family/family-store';
import { Districts } from '../../trees/districts';
import { CardText } from '../tree-canvas';
import { Drop, TreeLayout } from '../layout/types';
import { Drawing, sheetSize } from './draw';
import { loadPhotos, pictureScale, treePdf, treePng } from './save-tree';

/** Saves the tree as it is drawn now, as a picture or as pages to print. */
@Component({
  selector: 'app-tree-export',
  imports: [Notice, TranslocoPipe],
  template: `
    <button type="button" class="link-button" (click)="problem.set(false); dialog.showModal()">{{ 'treeExport.open' | transloco }}</button>
    <dialog #dialog aria-labelledby="export-heading">
      <h2 id="export-heading">{{ 'treeExport.heading' | transloco }}</h2>
      <p>{{ 'treeExport.text' | transloco }}</p>
      @if (tooWide()) {
        <p>{{ 'treeExport.tooWide' | transloco }}</p>
      }
      @if (hidden().size) {
        <p>{{ 'treeExport.hiddenBranches' | transloco }}</p>
      }
      @if (showsLiving()) {
        <p>{{ 'treeExport.living' | transloco }}</p>
      }
      <app-notice [text]="problem() ? ('treeExport.failed' | transloco) : null" />
      <p role="status" [class.visually-hidden]="!busy()">{{ busy() ? ('treeExport.working' | transloco) : '' }}</p>
      <div class="actions">
        <button type="button" class="button" [attr.aria-disabled]="busy()" (click)="save('pdf', dialog)">{{ 'treeExport.pdf' | transloco }}</button>
        <button type="button" class="button button--plain" [attr.aria-disabled]="busy()" (click)="save('png', dialog)">{{ 'treeExport.png' | transloco }}</button>
        <button type="button" class="link-button" (click)="dialog.close()">{{ 'treeView.close' | transloco }}</button>
      </div>
    </dialog>
  `,
  styles: `
    dialog { width: min(30rem, calc(100vw - 2rem)); padding: var(--space-5); border: 4px double var(--kajal); border-radius: var(--radius); background: var(--paper); color: inherit; }
    dialog[open] { display: grid; gap: var(--space-4); }
    dialog::backdrop { background: rgb(0 0 0 / 0.5); }
    .actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3) var(--space-5); }
  `,
})
export class TreeExport {
  readonly layout = input.required<TreeLayout>();
  readonly texts = input.required<Map<number, CardText>>();
  readonly kind = input.required<(drop: Drop) => string>();
  readonly hidden = input(new Map<number, number>());
  private readonly store = inject(FamilyStore);
  private readonly districts = inject(Districts);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly document = inject(DOCUMENT);
  protected readonly busy = signal(false);
  protected readonly problem = signal(false);
  /** Names 17 units high would be under 10 pixels. */
  protected readonly tooWide = computed(() => pictureScale(sheetSize({ layout: this.layout() })) < 0.6);
  /** Owners and moderators see living relatives in full, so their file contains them too. */
  protected readonly showsLiving = computed(() => this.store.graph().people.some((person) => person.details.lifeStatus !== 'DECEASED' && !person.hidden));

  protected async save(type: 'pdf' | 'png', dialog: HTMLDialogElement): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.problem.set(false);
    try {
      const drawing = await this.prepare();
      const site = this.transloco.translate('app.name');
      const day = dayText(new Date().toISOString(), this.language.current());
      const file =
        type === 'png'
          ? await treePng(drawing)
          : await treePdf(drawing, (page, pages) =>
              [drawing.title, site, day, ...(pages > 1 ? [this.transloco.translate('treeExport.page', { page, pages })] : [])].join(' · '),
            );
      saveFile(this.document, file, `${this.store.tree()!.familyName.replace(/[\\/:*?"<>|\p{Cc}]/gu, ' ').trim() || 'family'}-tree.${type}`);
      dialog.close();
    } catch {
      this.problem.set(true);
    } finally {
      this.busy.set(false);
    }
  }

  private async prepare(): Promise<Drawing> {
    const tree = this.store.tree()!;
    const styles = getComputedStyle(this.document.documentElement);
    const token = (name: string) => styles.getPropertyValue(name).trim();
    const texts = [...this.texts().values()];
    const title = this.transloco.translate<string>('tree.title', { name: tree.familyName });
    const place = [tree.village, tree.block, this.districts.name(tree.districtId)].filter(Boolean).join(', ');
    // Hindi and English letters are in separate font files, loaded only when a text needs them.
    const words = texts.flatMap((text) => [...text.name, ...text.years]).join('') + title + place;
    const fonts = [`400 17px ${token('--font-display')}`, `400 17px ${token('--font-body')}`, `600 15px ${token('--font-body')}`];
    const [photos] = await Promise.all([
      loadPhotos(this.layout().cards.flatMap(({ id }) => this.texts().get(id)?.photo ?? [])),
      ...fonts.map((font) => this.document.fonts.load(font, words)),
    ]);
    return { layout: this.layout(), texts: this.texts(), kind: this.kind(), hidden: this.hidden(), photos, title, place, token };
  }
}
