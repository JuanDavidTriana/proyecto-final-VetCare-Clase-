import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NgIconComponent, provideIcons } from '@ng-icons/core';
import { lucideArrowLeft, lucideMail, lucidePencil, lucidePhone, lucidePlus } from '@ng-icons/lucide';
import { ClientsApi } from '../../core/api/clients.api';
import { ACTIVE_LABELS, SPECIES_LABELS, label } from '../../core/i18n/labels';
import type { Client, Pet, Species, TutorSummary } from '../../core/models/models';
import { toApiError } from '../../core/utils/api-error';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { HlmButtonDirective } from '../../shared/ui/button/button.directive';
import { HlmCardContentDirective, HlmCardDirective, HlmCardHeaderDirective, HlmCardTitleDirective } from '../../shared/ui/card/card.directive';
import { HlmSkeletonDirective } from '../../shared/ui/skeleton/skeleton.directive';
import { PetFormDialogComponent } from '../pets/pet-form-dialog.component';
import { ClientFormDialogComponent } from './client-form-dialog.component';

/** HU-12 · Ficha del tutor con sus mascotas y "Registrar mascota" con el tutor ya elegido. */
@Component({
  selector: 'app-client-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    NgIconComponent,
    HlmButtonDirective,
    HlmCardDirective,
    HlmCardHeaderDirective,
    HlmCardTitleDirective,
    HlmCardContentDirective,
    HlmSkeletonDirective,
    ErrorStateComponent,
    ClientFormDialogComponent,
    PetFormDialogComponent,
  ],
  providers: [provideIcons({ lucideArrowLeft, lucidePencil, lucidePlus, lucidePhone, lucideMail })],
  template: `
    <div class="space-y-6">
      <a routerLink="/portal/tutores" hlmBtn variant="ghost" size="sm" class="-ml-2">
        <ng-icon name="lucideArrowLeft" class="text-base" />
        Tutores
      </a>

      @if (loading()) {
        <span hlmSkeleton class="h-8 w-48"></span>
        <span hlmSkeleton class="h-40 w-full"></span>
      } @else if (error()) {
        <app-error-state [message]="error()!" (retry)="load()" />
      } @else if (client(); as c) {
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 class="text-2xl font-bold tracking-tight text-slate-900">{{ c.name }}</h1>
            <p class="text-sm text-slate-600">Tutor · {{ c.active ? activeLabels.true : activeLabels.false }}</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <button hlmBtn type="button" (click)="petOpen.set(true)" [disabled]="!c.active">
              <ng-icon name="lucidePlus" class="text-lg" />
              Registrar mascota
            </button>
            <button hlmBtn variant="outline" type="button" (click)="editOpen.set(true)">
              <ng-icon name="lucidePencil" class="text-lg" />
              Editar
            </button>
          </div>
        </div>

        <div class="grid lg:grid-cols-3 gap-6">
          <section hlmCard>
            <div hlmCardHeader><h2 hlmCardTitle>Contacto</h2></div>
            <div hlmCardContent class="space-y-2 text-sm text-slate-600">
              <p class="flex items-center gap-2"><ng-icon name="lucideMail" class="text-base text-emerald-600" />{{ c.email }}</p>
              <p class="flex items-center gap-2"><ng-icon name="lucidePhone" class="text-base text-emerald-600" />{{ c.phone || 'Sin teléfono' }}</p>
              <p>Documento: {{ c.document || '—' }}</p>
            </div>
          </section>

          <section hlmCard class="lg:col-span-2">
            <div hlmCardHeader><h2 hlmCardTitle>Mascotas</h2></div>
            <div hlmCardContent>
              @if (!c.pets?.length) {
                <p class="text-sm text-slate-500">Este tutor aún no tiene mascotas registradas.</p>
              } @else {
                <ul class="divide-y divide-slate-100">
                  @for (pet of c.pets; track pet.id) {
                    <li class="py-3 flex items-center justify-between gap-2">
                      <a [routerLink]="['/portal/mascotas', pet.id]" class="font-semibold text-emerald-700 hover:underline">{{ pet.name }}</a>
                      <span class="text-sm text-slate-600">{{ speciesText(pet.species) }}</span>
                    </li>
                  }
                </ul>
              }
            </div>
          </section>
        </div>

        <app-client-form-dialog [open]="editOpen()" [client]="c" (closed)="editOpen.set(false)" (saved)="onEdited()" />
        <app-pet-form-dialog [open]="petOpen()" [presetTutor]="tutor()" (closed)="petOpen.set(false)" (saved)="onPetSaved($event)" />
      }
    </div>
  `,
})
export class ClientDetailComponent {
  private readonly api = inject(ClientsApi);
  private readonly router = inject(Router);

  readonly id = input.required<string>();

  protected readonly activeLabels = ACTIVE_LABELS;
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly client = signal<Client | null>(null);
  protected readonly editOpen = signal(false);
  protected readonly petOpen = signal(false);
  protected readonly tutor = computed<TutorSummary | null>(() => {
    const c = this.client();
    return c ? { id: c.id, name: c.name, phone: c.phone ?? null } : null;
  });

  constructor() {
    effect(() => this.load(this.id()));
  }

  protected speciesText(value: Species): string {
    return label(SPECIES_LABELS, value);
  }

  protected load(id: string = this.id()): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.get(id).subscribe({
      next: (client) => {
        this.client.set(client);
        this.loading.set(false);
      },
      error: (err) => {
        const apiError = toApiError(err);
        this.error.set(apiError.status === 404 ? 'No encontramos este tutor.' : apiError.message);
        this.loading.set(false);
      },
    });
  }

  protected onEdited(): void {
    this.editOpen.set(false);
    this.load();
  }

  protected onPetSaved(pet: Pet): void {
    this.petOpen.set(false);
    void this.router.navigate(['/portal/mascotas', pet.id]);
  }
}
