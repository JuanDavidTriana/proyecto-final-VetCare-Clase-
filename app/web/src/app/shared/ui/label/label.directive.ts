import { Directive, computed, input } from '@angular/core';
import type { ClassValue } from 'clsx';
import { hlm } from '../../../core/utils/hlm';

/** Etiqueta de formulario. Siempre se asocia al campo con `for` / `id` (RD-05). */
@Directive({
  selector: '[hlmLabel]',
  standalone: true,
  host: { '[class]': '_computedClass()' },
})
export class HlmLabelDirective {
  readonly userClass = input<ClassValue>('', { alias: 'class' });

  protected readonly _computedClass = computed(() =>
    hlm('block text-xs font-semibold text-slate-700 mb-1', this.userClass()),
  );
}
