import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { STATUS_LABELS, label } from '../../../core/i18n/labels';
import type { AppointmentStatus } from '../../../core/models/models';

const STYLES: Record<AppointmentStatus, string> = {
  scheduled: 'bg-sky-50 text-sky-700 border-sky-200',
  done: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
};

/** Estado de una cita con su color semántico (AGENTS.md §2 y §9). */
@Component({
  selector: 'app-status-badge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span [class]="classes()">{{ text() }}</span>`,
})
export class StatusBadgeComponent {
  readonly status = input.required<AppointmentStatus>();
  protected readonly text = computed(() => label(STATUS_LABELS, this.status()));
  protected readonly classes = computed(
    () => `inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${STYLES[this.status()] ?? STYLES.cancelled}`,
  );
}
