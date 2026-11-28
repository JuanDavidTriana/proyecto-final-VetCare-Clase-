import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NgIconComponent, provideIcons } from '@ng-icons/core';
import { lucideCircleAlert, lucideCircleCheck, lucideX } from '@ng-icons/lucide';
import { ToastService } from '../../../core/ui/toast.service';

@Component({
  selector: 'app-toast-outlet',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgIconComponent],
  providers: [provideIcons({ lucideCircleCheck, lucideCircleAlert, lucideX })],
  template: `
    <div class="fixed bottom-4 right-4 left-4 sm:left-auto z-50 flex flex-col gap-2 sm:w-96" aria-live="polite">
      @for (toast of toasts.toasts(); track toast.id) {
        <div
          role="status"
          [class]="
            'flex items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-md ' +
            (toast.kind === 'success'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-red-50 text-red-700 border-red-200')
          "
        >
          <ng-icon [name]="toast.kind === 'success' ? 'lucideCircleCheck' : 'lucideCircleAlert'" class="text-lg shrink-0" />
          <span class="flex-1">{{ toast.text }}</span>
          <button type="button" class="rounded-lg p-0.5 hover:bg-white/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            aria-label="Cerrar mensaje" (click)="toasts.dismiss(toast.id)">
            <ng-icon name="lucideX" class="text-base" />
          </button>
        </div>
      }
    </div>
  `,
})
export class ToastOutletComponent {
  protected readonly toasts = inject(ToastService);
}
