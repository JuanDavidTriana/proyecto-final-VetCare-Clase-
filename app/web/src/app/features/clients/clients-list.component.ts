import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { NgIconComponent, provideIcons } from '@ng-icons/core';
import { lucideUserPlus } from '@ng-icons/lucide';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { ClientsApi } from '../../core/api/clients.api';
import { ACTIVE_LABELS } from '../../core/i18n/labels';
import type { Client, Paginated } from '../../core/models/models';
import { toApiError } from '../../core/utils/api-error';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { PaginationComponent } from '../../shared/components/pagination/pagination.component';
import { HlmButtonDirective } from '../../shared/ui/button/button.directive';
import { HlmInputDirective } from '../../shared/ui/input/input.directive';
import { HlmLabelDirective } from '../../shared/ui/label/label.directive';
import { HlmSkeletonDirective } from '../../shared/ui/skeleton/skeleton.directive';
import { HLM_TABLE } from '../../shared/ui/table/table.directive';
import { ClientFormDialogComponent } from './client-form-dialog.component';

/** HU-12 · Tutores: búsqueda, filtro activo/inactivo y alta. Solo personal. */
@Component({
  selector: 'app-clients-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    NgIconComponent,
    HlmButtonDirective,
    HlmInputDirective,
    HlmLabelDirective,
    HlmSkeletonDirective,
    ...HLM_TABLE,
    EmptyStateComponent,
    ErrorStateComponent,
    PaginationComponent,
    ClientFormDialogComponent,
  ],
  providers: [provideIcons({ lucideUserPlus })],
  templateUrl: './clients-list.component.html',
})
export class ClientsListComponent {
  private readonly api = inject(ClientsApi);
  private readonly router = inject(Router);

  protected readonly activeLabels = ACTIVE_LABELS;
  protected readonly search = signal('');
  protected readonly active = signal<'' | 'true' | 'false'>('');
  protected readonly page = signal(1);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly data = signal<Paginated<Client> | null>(null);
  protected readonly formOpen = signal(false);
  private readonly search$ = new Subject<string>();

  constructor() {
    this.search$.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed()).subscribe((value) => {
      this.search.set(value);
      this.page.set(1);
      this.load();
    });
    this.load();
  }

  protected onSearch(value: string): void {
    this.search$.next(value.trim());
  }

  protected onActive(value: string): void {
    this.active.set(value as '' | 'true' | 'false');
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
    const active = this.active() === '' ? '' : this.active() === 'true';
    this.api.list({ search: this.search(), active, page: this.page(), limit: 20 }).subscribe({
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

  protected onSaved(client: Client): void {
    this.formOpen.set(false);
    void this.router.navigate(['/portal/tutores', client.id]);
  }
}
