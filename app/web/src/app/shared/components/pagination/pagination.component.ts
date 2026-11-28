import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { NgIconComponent, provideIcons } from '@ng-icons/core';
import { lucideChevronLeft, lucideChevronRight } from '@ng-icons/lucide';
import { HlmButtonDirective } from '../../ui/button/button.directive';

@Component({
  selector: 'app-pagination',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgIconComponent, HlmButtonDirective],
  providers: [provideIcons({ lucideChevronLeft, lucideChevronRight })],
  template: `
    @if (pages() > 1) {
      <nav class="flex items-center justify-between gap-3 text-sm text-slate-600" aria-label="Paginación">
        <span>Página {{ page() }} de {{ pages() }} · {{ total() }} en total</span>
        <div class="flex gap-2">
          <button hlmBtn variant="outline" size="icon" type="button" aria-label="Página anterior"
            [disabled]="page() <= 1" (click)="pageChange.emit(page() - 1)">
            <ng-icon name="lucideChevronLeft" class="text-lg" />
          </button>
          <button hlmBtn variant="outline" size="icon" type="button" aria-label="Página siguiente"
            [disabled]="page() >= pages()" (click)="pageChange.emit(page() + 1)">
            <ng-icon name="lucideChevronRight" class="text-lg" />
          </button>
        </div>
      </nav>
    }
  `,
})
export class PaginationComponent {
  readonly page = input.required<number>();
  readonly pages = input.required<number>();
  readonly total = input<number>(0);
  readonly pageChange = output<number>();
}
