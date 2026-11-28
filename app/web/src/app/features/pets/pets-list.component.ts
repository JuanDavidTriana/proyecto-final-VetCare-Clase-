import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { NgIconComponent, provideIcons } from '@ng-icons/core';
import { lucidePlus, lucideSearch } from '@ng-icons/lucide';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { PetsApi } from '../../core/api/pets.api';
import { SEX_LABELS, SPECIES_LABELS, label } from '../../core/i18n/labels';
import { SPECIES, type Paginated, type Pet, type Species } from '../../core/models/models';
import { toApiError } from '../../core/utils/api-error';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { PaginationComponent } from '../../shared/components/pagination/pagination.component';
import { HlmButtonDirective } from '../../shared/ui/button/button.directive';
import { HlmInputDirective } from '../../shared/ui/input/input.directive';
import { HlmLabelDirective } from '../../shared/ui/label/label.directive';
import { HlmSkeletonDirective } from '../../shared/ui/skeleton/skeleton.directive';
import { HLM_TABLE } from '../../shared/ui/table/table.directive';
import { PetFormDialogComponent } from './pet-form-dialog.component';

/** HU-12 · Tabla de mascotas con búsqueda. Para el tutor es "Mis mascotas", en solo lectura (D-01). */
@Component({
  selector: 'app-pets-list',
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
    PetFormDialogComponent,
  ],
  providers: [provideIcons({ lucidePlus, lucideSearch })],
  templateUrl: './pets-list.component.html',
})
export class PetsListComponent {
  private readonly api = inject(PetsApi);
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthService);

  protected readonly species = SPECIES;
  protected readonly speciesLabels = SPECIES_LABELS;
  protected readonly canCreate = computed(() => this.auth.can('pets.create'));
  protected readonly title = computed(() => (this.auth.isStaff() ? 'Mascotas' : 'Mis mascotas'));

  protected readonly search = signal('');
  protected readonly speciesFilter = signal<Species | ''>('');
  protected readonly page = signal(1);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly data = signal<Paginated<Pet> | null>(null);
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

  protected speciesText(value: Species): string {
    return label(SPECIES_LABELS, value);
  }

  protected sexText(value: Pet['sex']): string {
    return label(SEX_LABELS, value);
  }

  protected onSearch(value: string): void {
    this.search$.next(value.trim());
  }

  protected onSpecies(value: string): void {
    this.speciesFilter.set(value as Species | '');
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
    this.api
      .list({ search: this.search(), species: this.speciesFilter(), page: this.page(), limit: 20 })
      .subscribe({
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

  protected onSaved(pet: Pet): void {
    this.formOpen.set(false);
    void this.router.navigate(['/portal/mascotas', pet.id]);
  }
}
