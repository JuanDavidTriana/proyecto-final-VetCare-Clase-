import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { HlmButtonDirective } from '../../ui/button/button.directive';
import { DialogComponent } from '../dialog/dialog.component';

/** Confirmación de acciones destructivas (RD-03): la acción va en rojo y se pregunta antes. */
@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogComponent, HlmButtonDirective],
  template: `
    <app-dialog [open]="open()" [title]="title()" (closed)="cancelled.emit()">
      <p class="text-sm text-slate-600">{{ message() }}</p>
      <div class="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
        <button hlmBtn variant="outline" type="button" (click)="cancelled.emit()">Volver</button>
        <button hlmBtn variant="destructive" type="button" [disabled]="busy()" (click)="confirmed.emit()">
          {{ busy() ? 'Procesando…' : confirmLabel() }}
        </button>
      </div>
    </app-dialog>
  `,
})
export class ConfirmDialogComponent {
  readonly open = input<boolean>(false);
  readonly title = input.required<string>();
  readonly message = input<string>('');
  readonly confirmLabel = input<string>('Confirmar');
  readonly busy = input<boolean>(false);
  readonly confirmed = output<void>();
  readonly cancelled = output<void>();
}
