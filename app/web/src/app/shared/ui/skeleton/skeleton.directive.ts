import { Directive, computed, input } from '@angular/core';
import type { ClassValue } from 'clsx';
import { hlm } from '../../../core/utils/hlm';

/** Estado de carga (AGENTS.md §7): bloque gris animado con la forma del contenido. */
@Directive({
  selector: '[hlmSkeleton]',
  standalone: true,
  host: { '[class]': '_computedClass()', 'aria-hidden': 'true' },
})
export class HlmSkeletonDirective {
  readonly userClass = input<ClassValue>('', { alias: 'class' });

  protected readonly _computedClass = computed(() =>
    hlm('block animate-pulse bg-slate-100 rounded-xl', this.userClass()),
  );
}
