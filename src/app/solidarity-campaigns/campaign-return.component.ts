import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Meta, Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { catchError, EMPTY, expand, map, of, startWith, switchMap, timer } from 'rxjs';
import { ClipboardService } from '../core/services/clipboard.service';
import { ShareService } from '../core/services/share.service';
import { AppFooterComponent } from '../shared/components/app-footer/app-footer.component';
import { BottomNavigationComponent } from '../shared/components/bottom-navigation/bottom-navigation.component';
import { AppHeaderComponent } from '../shared/components/app-header/app-header.component';
import {
  CAMPAIGN_ENVIRONMENT,
  CampaignApi,
  campaignSessionKey,
  DonationStatus,
} from './campaign-api';
import { CampaignArtComponent } from './campaign-art.component';
import { campaignMoney, preventCampaignIndexing } from './campaign-presentation';

const pollDelays = [2000, 4000, 8000, 12000];
type StatusResult =
  | { kind: 'loading' | 'error' | 'missing' | 'disabled' }
  | { kind: 'status'; donation: DonationStatus };

function pending(donation: DonationStatus) {
  return (
    donation.status === 'PENDING' &&
    !donation.requiresReview &&
    !['REJECTED', 'CANCELLED', 'CANCELED', 'REFUNDED', 'CHARGED_BACK'].includes(
      donation.paymentState,
    )
  );
}

@Component({
  imports: [AppHeaderComponent, BottomNavigationComponent, AppFooterComponent, RouterLink, CampaignArtComponent],
  templateUrl: './campaign-return.component.html',
  styleUrl: './campaign-return.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CampaignReturnComponent {
  protected readonly env = inject(CAMPAIGN_ENVIRONMENT);
  private readonly document = inject(DOCUMENT);
  private readonly api = inject(CampaignApi);
  private readonly sharing = inject(ShareService);
  private readonly clipboard = inject(ClipboardService);
  private readonly token = this.readToken();
  private readonly retry = signal(0);
  protected readonly shareStatus = signal('');
  protected readonly campaignUrl = new URL(this.env.path, this.document.baseURI).href;
  protected readonly whatsapp = 'https://wa.me/?text=' + encodeURIComponent(this.campaignUrl);
  protected readonly money = campaignMoney;
  protected readonly result = toSignal(
    toObservable(this.retry).pipe(
      switchMap(() => {
        const token = this.token;
        if (!this.env.checkoutEnabled) return of<StatusResult>({ kind: 'disabled' });
        if (!token) return of<StatusResult>({ kind: 'missing' });
        return this.api.status(token).pipe(
          expand((status, index) => {
            const delay = pollDelays[index];
            return pending(status) && delay !== undefined
              ? timer(delay).pipe(switchMap(() => this.api.status(token)))
              : EMPTY;
          }),
          map((donation): StatusResult => ({ kind: 'status', donation })),
          startWith({ kind: 'loading' } as StatusResult),
          catchError((error) =>
            of<StatusResult>({
              kind:
                error instanceof HttpErrorResponse &&
                error.status === 503 &&
                error.error?.code === 'CAMPAIGN_SANDBOX_DISABLED'
                  ? 'disabled'
                  : error instanceof HttpErrorResponse && error.status === 404
                    ? 'missing'
                    : 'error',
            }),
          ),
        );
      }),
    ),
    { initialValue: { kind: 'loading' } as StatusResult },
  );
  protected readonly donation = computed(() => {
    const value = this.result();
    return value.kind === 'status' ? value.donation : null;
  });
  protected readonly label = computed(() => {
    const status = this.donation();
    if (!status) return '';
    if (status.status === 'REVERSED') return 'El aporte fue devuelto o revertido';
    if (status.status === 'PARTIALLY_REVERSED') return 'El aporte tiene una devolución parcial';
    if (status.requiresReview) return 'Tu aporte está en revisión';
    if (status.status === 'CONFIRMED') return '¡Gracias por sumar tu corazón!';
    if (status.status === 'EXPIRED') return 'Tu intención de aporte venció';
    if (status.paymentState === 'REJECTED') return 'El pago fue rechazado';
    if (['CANCELLED', 'CANCELED'].includes(status.paymentState)) return 'El pago fue cancelado';
    return 'Tu aporte está pendiente de confirmación';
  });
  protected readonly confirmed = computed(() => {
    const status = this.donation();
    return status?.status === 'CONFIRMED' && !status.requiresReview;
  });

  constructor() {
    preventCampaignIndexing();
    const title = inject(Title);
    const previousTitle = title.getTitle();
    title.setTitle('Estado de tu aporte | Gatarsis');
    const meta = inject(Meta);
    const previousReferrer = meta.getTag('name="referrer"')?.content;
    const referrer = meta.updateTag({ name: 'referrer', content: 'no-referrer' });
    inject(DestroyRef).onDestroy(() => {
      title.setTitle(previousTitle);
      if (!referrer) return;
      if (previousReferrer === undefined) meta.removeTagElement(referrer);
      else referrer.content = previousReferrer;
    });
  }

  protected recheck() {
    this.retry.update((current) => current + 1);
  }

  protected async share(copy = false) {
    try {
      const result = copy
        ? await this.clipboard.copy(this.campaignUrl).then(() => 'copied')
        : await this.sharing.share({
            title: 'Campaña solidaria de Gatarsis',
            text: '',
            url: this.campaignUrl,
          });
      this.shareStatus.set(result === 'copied' ? 'Enlace copiado.' : 'Enlace compartido.');
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        this.shareStatus.set('No pudimos compartir el enlace.');
      }
    }
  }

  private readToken(): string | null {
    if (!this.env.checkoutEnabled) return null;
    try {
      const storage = this.document.defaultView?.sessionStorage;
      const key = campaignSessionKey(this.env.slug);
      const value = JSON.parse(storage?.getItem(key) ?? 'null');
      const age = Date.now() - value?.savedAt;
      if (
        typeof value?.token === 'string' &&
        /^[a-f0-9]{64}$/.test(value.token) &&
        age >= 0 &&
        age < 60 * 86400000
      )
        return value.token;
      storage?.removeItem(key);
    } catch {
      // Storage can be unavailable in a private or embedded browser.
    }
    return null;
  }
}
