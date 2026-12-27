import { Component, input } from '@angular/core';

export type MotifName = 'lotus' | 'fish' | 'bird' | 'bamboo';

/** Original drawings that borrow Mithila painting's double outlines and fine hatching. 64 x 64 units. */
@Component({
  selector: 'svg:g[app-motif]',
  template: `
    @switch (name()) {
      @case ('lotus') {
        <svg:path class="leaf" d="M28 49C14 51 5 43 3 31c12 0 21 6 25 18ZM36 49c14 2 23-6 25-18-12 0-21 6-25 18Z" />
        <svg:path class="red" d="M30 49C18 44 12 32 14 18c11 5 16 16 16 31ZM34 49c12-5 18-17 16-31-11 5-16 16-16 31Z" />
        <svg:path class="yellow" d="M32 10c9 11 9 27 0 39-9-12-9-28 0-39Z" />
        <svg:path class="line" d="M32 17c5 8 5 18 0 26-5-8-5-18 0-26ZM18 25c5 4 8 10 9 17M46 25c-5 4-8 10-9 17M9 35c6 1 11 4 15 9M55 35c-6 1-11 4-15 9" />
        <svg:path class="line" d="M12 55h40M17 59h30" />
      }
      @case ('fish') {
        <svg:path class="red" d="M48 32 61 19c-3 9-3 17 0 26Z" />
        <svg:path class="yellow" d="M22 20c5-8 13-9 18-6l-3 8ZM24 45c4 6 10 7 14 5l-2-6Z" />
        <svg:path class="leaf" d="M4 32C13 14 38 13 50 32 38 51 13 50 4 32Z" />
        <svg:path class="paper" d="M8 32c3-5 7-9 11-11 4 7 4 15 0 22-4-2-8-6-11-11Z" />
        <svg:circle class="line" cx="14" cy="30" r="2.2" />
        <svg:path class="line light" d="M25 22c4 6 4 14 0 20M31 21c4 7 4 15 0 22M37 23c3 6 3 12 0 18M43 27c2 3 2 7 0 10" />
        <svg:path class="line" d="m53 28 4-4M53 32h5M53 36l4 4" />
      }
      @case ('bird') {
        <svg:path class="leaf" d="M24 42C14 44 7 51 3 60c11 1 21-3 29-13Z" />
        <svg:path class="red" d="M17 38c-1-13 9-22 20-19 1-9 13-12 17-4l7 4-7 3c1 15-9 27-22 27-8 0-14-4-15-11Z" />
        <svg:path class="yellow" d="M23 37c4-9 13-12 21-9 0 9-7 15-14 15-4 0-6-2-7-6Z" />
        <svg:path class="line" d="M28 37c3-4 7-6 12-6M30 40c3-3 6-4 9-5M10 55l12-9M15 57l12-9" />
        <svg:circle class="paper" cx="48" cy="17" r="2.4" />
        <svg:path class="line" d="M32 49v9m-4 0h8M40 47v11m-4 0h8" />
      }
      @case ('bamboo') {
        <svg:path class="leaf" d="M20 4h9v56h-9ZM38 12h8v48h-8Z" />
        <svg:path class="yellow" d="M29 26c4-9 10-13 18-13-2 8-8 13-18 13ZM20 38C15 30 10 27 2 28c3 7 9 11 18 10ZM46 40c4-7 9-10 16-9-2 7-8 10-16 9Z" />
        <svg:path class="line" d="M18 20h13M18 23h13M18 42h13M18 45h13M36 30h12M36 33h12M36 49h12M36 52h12" />
      }
    }
  `,
  styles: `
    path, circle { stroke: var(--kajal); stroke-width: 1.6; stroke-linejoin: round; stroke-linecap: round; }
    .leaf { fill: var(--leaf); }
    .red { fill: var(--sindoor); }
    .yellow { fill: var(--haldi); }
    .paper { fill: var(--paper); }
    .line { fill: none; stroke-width: 1.2; }
    .light { stroke: var(--rice); }
  `,
})
export class Motif {
  readonly name = input.required<MotifName>({ alias: 'app-motif' });
}
