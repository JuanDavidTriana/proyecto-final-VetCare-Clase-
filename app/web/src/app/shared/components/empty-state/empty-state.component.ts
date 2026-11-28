import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Estado vacío (AGENTS.md §7): ilustración pequeña, título, frase y la acción principal (ng-content). */
@Component({
  selector: 'app-empty-state',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col items-center text-center gap-3 py-10 px-4">
      <img
        [src]="'illustrations/' + illustration() + '.svg'"
        alt=""
        aria-hidden="true"
        class="max-h-40 w-auto object-contain select-none drop-shadow-sm"
      />
      <h2 class="text-base font-bold text-slate-900">{{ title() }}</h2>
      <p class="text-sm text-slate-600 max-w-sm">{{ description() }}</p>
      <ng-content />
    </div>
  `,
})
export class EmptyStateComponent {
  readonly title = input.required<string>();
  readonly description = input<string>('');
  readonly illustration = input<string>('undraw-medical-records');
}
