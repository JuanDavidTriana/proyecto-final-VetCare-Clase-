import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { NgIconComponent, provideIcons } from '@ng-icons/core';
import { lucideCircleAlert, lucideRefreshCw } from '@ng-icons/lucide';
import { HlmButtonDirective } from '../../ui/button/button.directive';

/** Estado de error (AGENTS.md §7): mensaje en español y botón "Reintentar". */
@Component({
  selector: 'app-error-state',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgIconComponent, HlmButtonDirective],
  providers: [provideIcons({ lucideCircleAlert, lucideRefreshCw })],
  template: `
    <div role="alert" class="rounded-2xl border border-red-200 bg-red-50 p-5 flex flex-col sm:flex-row sm:items-center gap-4">
      <div class="flex items-start gap-3 flex-1">
        <ng-icon name="lucideCircleAlert" class="text-xl text-red-600 shrink-0 mt-0.5" />
        <p class="text-sm text-red-700">{{ message() }}</p>
      </div>
      <button hlmBtn variant="outline" size="sm" type="button" (click)="retry.emit()">
        <ng-icon name="lucideRefreshCw" class="text-base" />
        Reintentar
      </button>
    </div>
  `,
})
export class ErrorStateComponent {
  readonly message = input<string>('No pudimos cargar la información.');
  readonly retry = output<void>();
}
