import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NgIconComponent, provideIcons } from '@ng-icons/core';
import { lucidePencil, lucideUserCheck, lucideUserPlus, lucideUserX } from '@ng-icons/lucide';
import { StaffApi } from '../../core/api/staff.api';
import { ACTIVE_LABELS, ROLE_LABELS, label } from '../../core/i18n/labels';
import type { Paginated, Role, StaffMember } from '../../core/models/models';
import { ToastService } from '../../core/ui/toast.service';
import { toApiError } from '../../core/utils/api-error';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { PaginationComponent } from '../../shared/components/pagination/pagination.component';
import { HlmBadgeDirective } from '../../shared/ui/badge/badge.directive';
import { HlmButtonDirective } from '../../shared/ui/button/button.directive';
import { HlmInputDirective } from '../../shared/ui/input/input.directive';
import { HlmLabelDirective } from '../../shared/ui/label/label.directive';
import { HlmSkeletonDirective } from '../../shared/ui/skeleton/skeleton.directive';
import { HLM_TABLE } from '../../shared/ui/table/table.directive';
import { StaffFormDialogComponent } from './staff-form-dialog.component';

/** HU-05 / HU-06 · Personal de la clínica. No se borra: se desactiva (regla 4 de 02-roles-permisos). */
@Component({
  selector: 'app-staff-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgIconComponent,
    HlmBadgeDirective,
    HlmButtonDirective,
    HlmInputDirective,
    HlmLabelDirective,
    HlmSkeletonDirective,
    ...HLM_TABLE,
    EmptyStateComponent,
    ErrorStateComponent,
    PaginationComponent,
    ConfirmDialogComponent,
    StaffFormDialogComponent,
  ],
  providers: [provideIcons({ lucideUserPlus, lucidePencil, lucideUserX, lucideUserCheck })],
  templateUrl: './staff-list.component.html',
})
export class StaffListComponent {
  private readonly api = inject(StaffApi);
  private readonly toast = inject(ToastService);

  protected readonly roleLabels = ROLE_LABELS;
  protected readonly activeLabels = ACTIVE_LABELS;
  protected readonly roleFilter = signal<'' | 'vet' | 'assistant'>('');
  protected readonly activeFilter = signal<'' | 'true' | 'false'>('');
  protected readonly page = signal(1);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly data = signal<Paginated<StaffMember> | null>(null);
  protected readonly formOpen = signal(false);
  protected readonly editing = signal<StaffMember | null>(null);
  protected readonly toggling = signal<StaffMember | null>(null);
  protected readonly busy = signal(false);

  constructor() {
    this.load();
  }

  protected roleText(role: Role): string {
    return label(ROLE_LABELS, role);
  }

  protected setRole(value: string): void {
    this.roleFilter.set(value as '' | 'vet' | 'assistant');
    this.page.set(1);
    this.load();
  }

  protected setActive(value: string): void {
    this.activeFilter.set(value as '' | 'true' | 'false');
    this.page.set(1);
    this.load();
  }

  protected goTo(page: number): void {
    this.page.set(page);
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    const active = this.activeFilter() === '' ? '' : this.activeFilter() === 'true';
    this.api.list({ role: this.roleFilter(), active, page: this.page(), limit: 20 }).subscribe({
      next: (data) => {
        this.data.set(data);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(toApiError(err).message);
        this.loading.set(false);
      },
    });
  }

  protected openCreate(): void {
    this.editing.set(null);
    this.formOpen.set(true);
  }

  protected openEdit(member: StaffMember): void {
    this.editing.set(member);
    this.formOpen.set(true);
  }

  protected onSaved(): void {
    this.formOpen.set(false);
    this.load();
  }

  protected confirmToggle(): void {
    const member = this.toggling();
    if (!member) return;
    this.busy.set(true);
    this.api.update(member.id, { active: !member.active }).subscribe({
      next: () => {
        this.busy.set(false);
        this.toggling.set(null);
        this.toast.success(member.active ? `${member.name} fue desactivado` : `${member.name} fue activado`);
        this.load();
      },
      error: (err) => {
        this.busy.set(false);
        this.toggling.set(null);
        this.toast.error(toApiError(err).message);
      },
    });
  }
}
