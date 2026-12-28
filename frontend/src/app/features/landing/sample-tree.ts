import { Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Language, LanguageService } from '../../core/language';
import { Motif, MotifName } from '../../shared/motif';

interface SamplePerson {
  x: number;
  y: number;
  name: Record<Language, string>;
  years: Record<Language, string>;
  motif: MotifName;
}

/** A still picture of an invented family. The interactive tree arrives with its own layout code. */
@Component({
  selector: 'app-sample-tree',
  imports: [Motif, TranslocoPipe],
  template: `
    <svg viewBox="0 0 520 590" role="img" [attr.aria-label]="'landing.treeLabel' | transloco">
      <!-- One layer at a time across all branches, so forks join without seams. -->
      @for (layer of ['outline', 'core', 'hatch']; track layer) {
        <g class="branch">
          @for (d of branches; track d; let i = $index) {
            <path [class]="layer" [style.--order]="i" [attr.d]="d" [attr.pathLength]="layer === 'hatch' ? null : 1" />
          }
        </g>
      }
      @for (leaf of leaves; track $index) {
        <g class="sprig" [attr.transform]="leaf">
          <path d="M0 0C5-12 16-17 29-15 25-3 14 4 0 0Z" />
          <path class="vein" d="M3-1 21-11M9-3l2-7M14-6l1-6" />
        </g>
      }
      @for (person of people; track $index) {
        <g [attr.transform]="'translate(' + person.x + ' ' + person.y + ')'">
          <g class="card">
            <circle r="42" class="ring" />
            <circle r="37" class="ring inner" />
            <g [app-motif]="person.motif" transform="translate(-25 -25) scale(0.78)" />
            <text y="64" class="name">{{ person.name[language.current()] }}</text>
            <text y="84" class="years">{{ person.years[language.current()] }}</text>
          </g>
        </g>
      }
    </svg>
  `,
  styles: `
    svg { display: block; width: 100%; height: auto; overflow: visible; }
    .branch path { fill: none; stroke-linecap: round; }
    .outline { stroke: var(--kajal); stroke-width: 13; }
    .core { stroke: var(--rice); stroke-width: 9; }
    .hatch { stroke: var(--leaf); stroke-width: 5; stroke-dasharray: 1.4 5; stroke-linecap: butt !important; }
    .outline, .core { stroke-dasharray: 1; animation: grow 900ms calc(var(--order) * 160ms) ease-out backwards; }
    .hatch { animation: appear 500ms calc(var(--order) * 160ms + 700ms) backwards; }
    .card, .sprig path { animation: appear 500ms 500ms backwards; }
    .ring { fill: var(--rice); stroke: var(--kajal); stroke-width: 2; }
    .inner { fill: var(--paper); stroke-width: 1.2; }
    .sprig path { fill: var(--leaf); stroke: var(--kajal); stroke-width: 1.5; stroke-linejoin: round; }
    .sprig .vein { fill: none; stroke: var(--rice); stroke-width: 1; }
    text { text-anchor: middle; fill: var(--kajal); paint-order: stroke; stroke: var(--leaf-wash); stroke-width: 6px; stroke-linejoin: round; }
    .name { font: 400 20px var(--font-display); }
    .years { font: 400 16px var(--font-body); }
    @keyframes grow { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
    @keyframes appear { from { opacity: 0; } }
  `,
})
export class SampleTree {
  protected readonly language = inject(LanguageService);
  protected readonly people: SamplePerson[] = [
    { x: 135, y: 50, name: { en: 'Ramdhani', hi: 'रामधनी' }, years: { en: '1898 – 1971', hi: '1898 – 1971' }, motif: 'fish' },
    { x: 385, y: 50, name: { en: 'Sugiya', hi: 'सुगिया' }, years: { en: 'about 1905 – 1983', hi: 'लगभग 1905 – 1983' }, motif: 'lotus' },
    { x: 75, y: 260, name: { en: 'Baleshwar', hi: 'बालेश्वर' }, years: { en: '1926 – 1999', hi: '1926 – 1999' }, motif: 'bamboo' },
    { x: 260, y: 260, name: { en: 'Phulmati', hi: 'फूलमती' }, years: { en: '1931 – 2014', hi: '1931 – 2014' }, motif: 'bird' },
    { x: 445, y: 260, name: { en: 'Jagdish', hi: 'जगदीश' }, years: { en: '1937 – 2009', hi: '1937 – 2009' }, motif: 'fish' },
    { x: 165, y: 470, name: { en: 'Shanti', hi: 'शांति' }, years: { en: '1954 – 2020', hi: '1954 – 2020' }, motif: 'lotus' },
    { x: 355, y: 470, name: { en: 'Mohan', hi: 'मोहन' }, years: { en: '1958 – 2021', hi: '1958 – 2021' }, motif: 'bird' },
  ];

  /** Each branch starts at the parents and ends behind the child's portrait. */
  protected readonly branches = [
    'M135 50H385',
    'M260 50C260 120 254 190 260 250',
    'M260 80C258 210 92 140 75 250',
    'M260 80C262 210 428 140 445 250',
    'M260 362C258 410 180 390 165 460',
    'M260 362C262 410 340 390 355 460',
  ];

  protected readonly leaves = [
    'translate(130 176) rotate(-150)',
    'translate(390 176) rotate(8)',
    'translate(198 408) rotate(-160)',
    'translate(322 408) rotate(12)',
  ];
}
