import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  input,
  output,
  viewChild,
} from '@angular/core';
import { NgIconComponent, provideIcons } from '@ng-icons/core';
import { lucideX } from '@ng-icons/lucide';
import { HlmButtonDirective } from '../../ui/button/button.directive';

let nextId = 0;

/**
 * Diálogo modal sobre el elemento nativo <dialog> con showModal(): el navegador maneja el foco,
 * la tecla Escape y el fondo inerte, así no se reinventa la accesibilidad (AGENTS.md §5.3).
 */
@Component({
  selector: 'app-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgIconComponent, HlmButtonDirective],
  providers: [provideIcons({ lucideX })],
  template: `
    <dialog
      #dialog
      [attr.aria-labelledby]="titleId"
      (close)="closed.emit()"
      (cancel)="closed.emit()"
      class="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-lg backdrop:bg-slate-900/40"
    >
      @if (open()) {
        <div class="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 [id]="titleId" class="text-lg font-bold tracking-tight text-slate-900">{{ title() }}</h2>
            @if (description()) {
              <p class="text-sm text-slate-500 mt-0.5">{{ description() }}</p>
            }
          </div>
          <button hlmBtn variant="ghost" size="icon" type="button" aria-label="Cerrar" (click)="closed.emit()">
            <ng-icon name="lucideX" class="text-lg" />
          </button>
        </div>
        <div class="px-5 py-4">
          <ng-content />
        </div>
      }
    </dialog>
  `,
})
export class DialogComponent {
  readonly open = input<boolean>(false);
  readonly title = input.required<string>();
  readonly description = input<string>('');
  readonly closed = output<void>();
  protected readonly titleId = `dialog-title-${++nextId}`;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    effect(() => {
      const el = this.dialog().nativeElement;
      if (this.open() && !el.open) {
        if (typeof el.showModal === 'function') el.showModal();
        else el.setAttribute('open', '');
      } else if (!this.open() && el.open) {
        el.close();
      }
    });
  }
}
