import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { HlmLabelDirective } from '../../ui/label/label.directive';

/** Label + campo + error bajo el campo (RD-05). El campo proyectado debe tener el mismo `id` que `for`. */
@Component({
  selector: 'app-form-field',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HlmLabelDirective],
  template: `
    <div>
      <label hlmLabel [attr.for]="for()">
        {{ label() }}
        @if (optional()) {
          <span class="font-normal text-slate-500">(opcional)</span>
        }
      </label>
      <ng-content />
      @if (error()) {
        <p class="text-xs text-red-600 mt-1" [id]="for() + '-error'">{{ error() }}</p>
      } @else if (hint()) {
        <p class="text-xs text-slate-500 mt-1">{{ hint() }}</p>
      }
    </div>
  `,
})
export class FormFieldComponent {
  readonly label = input.required<string>();
  readonly for = input.required<string>();
  readonly error = input<string | null>(null);
  readonly hint = input<string>('');
  readonly optional = input<boolean>(false);
}
