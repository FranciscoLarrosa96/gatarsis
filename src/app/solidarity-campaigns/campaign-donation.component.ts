import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, map, switchMap } from 'rxjs';
import {
  CAMPAIGN_ENVIRONMENT,
  CampaignApi,
  campaignSessionKey,
  CampaignDetail,
  CampaignIntent,
} from './campaign-api';
import { IconComponent } from '../shared/components/icon/icon.component';
import { campaignMoney } from './campaign-presentation';

@Component({
  selector: 'app-campaign-donation',
  imports: [IconComponent],
  templateUrl: './campaign-donation.component.html',
  styleUrl: './campaign-donation.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CampaignDonationComponent {
  readonly campaign = input.required<CampaignDetail>();
  protected readonly env = inject(CAMPAIGN_ENVIRONMENT);
  private readonly api = inject(CampaignApi);
  private readonly document = inject(DOCUMENT);
  private readonly destroy = inject(DestroyRef);
  private lastSubmission?: { fingerprint: string; key: string };
  protected readonly stage = signal<'amount' | 'recognition' | 'summary'>('amount');
  protected readonly quantity = signal('1');
  protected readonly name = signal('');
  protected readonly message = signal('');
  protected readonly anonymous = signal(true);
  protected readonly publishName = signal(false);
  protected readonly publishMessage = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly quote = signal<{ amountInCents: number; currency: string } | null>(null);
  protected readonly enabled = computed(
    () => this.env.checkoutEnabled && this.campaign().acceptingDonations &&
      (!this.env.release || this.campaign().checkoutAvailable === true),
  );
  protected readonly count = computed(() => Number(this.quantity()));
  protected readonly valid = computed(
    () =>
      /^[0-9]+$/.test(this.quantity()) &&
      this.count() > 0 &&
      this.count() <= this.campaign().maxOnlineQuantity,
  );
  protected readonly messageLimit = 500;
  protected readonly validRecognition = computed(
    () => this.name().length <= 60 && this.message().length <= this.messageLimit,
  );
  protected readonly suggested = computed(() =>
    [1, 3, 5, 10].filter((quantity) => quantity <= this.campaign().maxOnlineQuantity),
  );
  /** Corazones que se dibujan en la vista previa (hasta 12; el resto se resume). */
  protected readonly previewHearts = computed(() =>
    Array.from({ length: this.valid() ? Math.min(this.count(), 12) : 0 }),
  );
  protected readonly money = campaignMoney;

  protected open(dialog: HTMLDialogElement) {
    if (!this.enabled() || dialog.open) return;
    this.go('amount');
    dialog.showModal();
  }

  // Tocar el fondo cierra el panel. No devuelve un valor para no cancelar otros clics.
  protected closeOnBackdrop(event: MouseEvent, dialog: HTMLDialogElement): void {
    if (!this.busy() && event.target === dialog) dialog.close();
  }

  protected go(stage: 'amount' | 'recognition' | 'summary') {
    this.stage.set(stage);
    this.error.set('');
    this.document.defaultView?.requestAnimationFrame(() =>
      this.document.getElementById('campaign-donation-title')?.focus(),
    );
  }

  protected submit(event: Event) {
    event.preventDefault();
    if (!this.enabled() || !this.valid() || !this.validRecognition() || this.busy()) return;
    const body: CampaignIntent = {
      quantity: this.count(),
      recognition: {
        anonymous: this.anonymous(),
        displayName: this.anonymous() ? undefined : this.name().trim() || undefined,
        publishName: !this.anonymous() && this.publishName(),
        message: this.publishMessage() ? this.message().trim() || undefined : undefined,
        publishMessage: this.publishMessage(),
      },
    };
    const browser = this.document.defaultView;
    if (!browser) return;
    try {
      // Verify that the tab can preserve private state before creating an intention.
      void browser.sessionStorage.length;
    } catch {
      this.error.set('Habilitá el almacenamiento de esta pestaña para continuar.');
      return;
    }
    const fingerprint = JSON.stringify(body);
    if (this.lastSubmission?.fingerprint !== fingerprint) {
      this.lastSubmission = { fingerprint, key: browser.crypto.randomUUID() };
    }
    this.error.set('');
    this.busy.set(true);
    this.quote.set(null);
    this.api
      .intent(body, this.lastSubmission.key)
      .pipe(
        switchMap(({ publicToken, amountInCents, currency }) => {
          if (
            !/^[a-f0-9]{64}$/.test(publicToken) ||
            !Number.isSafeInteger(amountInCents) ||
            amountInCents <= 0 ||
            currency !== this.campaign().currency ||
            amountInCents !== body.quantity * this.campaign().unitAmountInCents
          ) {
            throw new Error('Invalid campaign quote');
          }
          this.quote.set({ amountInCents, currency });
          browser.sessionStorage.setItem(
            campaignSessionKey(this.env.slug),
            JSON.stringify({
              token: publicToken,
              savedAt: Date.now(),
            }),
          );
          return this.api.checkout(publicToken);
        }),
        map((checkout) => {
          if (!checkout.checkoutUrl) throw new Error('Checkout unavailable');
          const url = new URL(checkout.checkoutUrl);
          if (
            url.protocol !== 'https:' ||
            url.username ||
            url.password ||
            url.port ||
            !/(^|\.)mercadopago\.com(\.ar)?$/.test(url.hostname)
          )
            throw new Error('Invalid checkout URL');
          return url;
        }),
        takeUntilDestroyed(this.destroy),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: (url) => browser.location.assign(url.href),
        error: () =>
          this.error.set(
            'No pudimos iniciar el checkout. Podés reintentar sin generar otro aporte.',
          ),
      });
  }
}
