import { Directive, computed, input } from '@angular/core';
import type { ClassValue } from 'clsx';
import { hlm } from '../../../core/utils/hlm';

@Directive()
abstract class HlmClassDirective {
  protected abstract readonly base: string;
  readonly userClass = input<ClassValue>('', { alias: 'class' });

  protected readonly _computedClass = computed(() => hlm(this.base, this.userClass()));
}

/** Contenedor con scroll horizontal para tablas en móvil (RD-10). */
@Directive({ selector: '[hlmTableContainer]', standalone: true, host: { '[class]': '_computedClass()' } })
export class HlmTableContainerDirective extends HlmClassDirective {
  protected readonly base = 'overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm';
}

@Directive({ selector: 'table[hlmTable]', standalone: true, host: { '[class]': '_computedClass()' } })
export class HlmTableDirective extends HlmClassDirective {
  protected readonly base = 'w-full text-sm text-left text-slate-700';
}

@Directive({ selector: 'th[hlmTh]', standalone: true, host: { '[class]': '_computedClass()' } })
export class HlmThDirective extends HlmClassDirective {
  protected readonly base =
    'px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 bg-slate-50 border-b border-slate-200 whitespace-nowrap';
}

@Directive({ selector: 'td[hlmTd]', standalone: true, host: { '[class]': '_computedClass()' } })
export class HlmTdDirective extends HlmClassDirective {
  protected readonly base = 'px-4 py-3 border-b border-slate-100 align-middle';
}

export const HLM_TABLE = [HlmTableContainerDirective, HlmTableDirective, HlmThDirective, HlmTdDirective] as const;
