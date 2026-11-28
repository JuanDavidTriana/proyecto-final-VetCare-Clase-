import { Component, signal, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgIconComponent, provideIcons } from '@ng-icons/core';
import {
  lucideCalendar,
  lucideCheckCircle2,
  lucideShieldCheck,
  lucideHeart,
  lucideActivity,
  lucideUser,
  lucideArrowRight,
  lucideClock,
  lucideSparkles,
  lucideFileText,
  lucidePhone,
  lucideMapPin,
  lucideAlertCircle,
  lucideRefreshCw,
  lucideCheck,
} from '@ng-icons/lucide';
import { HlmButtonDirective } from '../../shared/ui/button/button.directive';
import {
  HlmCardDirective,
  HlmCardHeaderDirective,
  HlmCardTitleDirective,
  HlmCardDescriptionDirective,
  HlmCardFooterDirective,
} from '../../shared/ui/card/card.directive';
import { HlmBadgeDirective } from '../../shared/ui/badge/badge.directive';
import { HealthApi, type HealthResponse } from '../../core/api/health.api';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    FormsModule,
    NgIconComponent,
    HlmButtonDirective,
    HlmCardDirective,
    HlmCardHeaderDirective,
    HlmCardTitleDirective,
    HlmCardDescriptionDirective,
    HlmCardFooterDirective,
    HlmBadgeDirective,
  ],
  providers: [
    provideIcons({
      lucideCalendar,
      lucideCheckCircle2,
      lucideShieldCheck,
      lucideHeart,
      lucideActivity,
      lucideUser,
      lucideArrowRight,
      lucideClock,
      lucideSparkles,
      lucideFileText,
      lucidePhone,
      lucideMapPin,
      lucideAlertCircle,
      lucideRefreshCw,
      lucideCheck,
    }),
  ],
  templateUrl: './home.component.html',
})
export class HomeComponent implements OnInit {
  private readonly healthApi = inject(HealthApi);

  // Live API Connection state to validate backend
  readonly apiStatus = signal<'checking' | 'connected' | 'disconnected'>('checking');
  readonly apiDetails = signal<HealthResponse | null>(null);
  apiEndpoint = this.healthApi.endpoint;

  // Booking quick demo form state
  bookingForm = {
    tutorName: '',
    petName: '',
    species: 'dog',
    reason: 'Consulta general y chequeo',
    preferredDate: '',
  };
  readonly bookingSubmitted = signal<boolean>(false);

  ngOnInit(): void {
    this.checkApiStatus();
  }

  checkApiStatus(): void {
    this.apiStatus.set('checking');
    this.healthApi.get().subscribe({
      next: (res) => {
        this.apiDetails.set(res);
        this.apiStatus.set('connected');
      },
      error: () => {
        this.apiStatus.set('disconnected');
        this.apiDetails.set(null);
      },
    });
  }

  submitBooking(): void {
    if (!this.bookingForm.petName || !this.bookingForm.tutorName) return;
    this.bookingSubmitted.set(true);
  }

  resetBooking(): void {
    this.bookingSubmitted.set(false);
    this.bookingForm.tutorName = '';
    this.bookingForm.petName = '';
    this.bookingForm.preferredDate = '';
  }
}
