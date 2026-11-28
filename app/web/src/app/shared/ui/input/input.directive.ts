import { Directive, computed, input } from '@angular/core';
import { cva, type VariantProps } from 'class-variance-authority';
import type { ClassValue } from 'clsx';
import { hlm } from '../../../core/utils/hlm';

/** Inputs, selects y textareas del portal (AGENTS.md §5 Formularios). */
export const inputVariants = cva(
  'w-full px-3 py-2 text-sm rounded-xl border bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 disabled:bg-slate-50 disabled:text-slate-500',
  {
    variants: {
      error: {
        false: 'border-emerald-200 focus:ring-emerald-500',
        true: 'border-red-300 focus:ring-red-500',
      },
    },
    defaultVariants: { error: false },
  },
);

export type InputVariants = VariantProps<typeof inputVariants>;

@Directive({
  selector: '[hlmInput]',
  standalone: true,
  host: {
    '[class]': '_computedClass()',
    '[attr.aria-invalid]': 'error() ? "true" : null',
  },
})
export class HlmInputDirective {
  readonly userClass = input<ClassValue>('', { alias: 'class' });
  readonly error = input<boolean, boolean | null | undefined>(false, { transform: (v) => !!v });

  protected readonly _computedClass = computed(() =>
    hlm(inputVariants({ error: this.error() }), this.userClass()),
  );
}
