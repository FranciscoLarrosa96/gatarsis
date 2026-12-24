import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  CAMPAIGN_ENVIRONMENT,
  CampaignApi,
  campaignSessionKey,
  CampaignDetail,
} from './campaign-api';
import { CampaignDonationComponent } from './campaign-donation.component';
import { CampaignReturnComponent } from './campaign-return.component';

const slug = 'corazones';
const apiBase = '/api/v1';
const env = { slug, path: '/corazones', apiBase, checkoutEnabled: true };
const detail: CampaignDetail = {
  slug,
  title: 'Corazones',
  description: '',
  story: [],
  fundsPurpose: '',
  surplusPurpose: '',
  currency: 'ARS',
  unitAmountInCents: 125000,
  heartGoal: 850,
  goalInCents: 106250000,
  blockSize: 25,
  status: 'ACTIVE',
  acceptingDonations: true,
  maxOnlineQuantity: 10,
  heroImageUrl: null,
  heroImageAlt: null,
};
const token = 'a'.repeat(64);
const pending = {
  status: 'PENDING',
  paymentState: 'PENDING',
  requiresReview: false,
  heartNumbers: [],
};

describe('campaign payment interface with controlled HTTP responses', () => {
  let http: HttpTestingController;

  function configure(checkoutEnabled = true) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        CampaignApi,
        { provide: CAMPAIGN_ENVIRONMENT, useValue: { ...env, checkoutEnabled } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  }

  afterEach(() => {
    http.verify({ ignoreCancelled: true });
    sessionStorage.removeItem(campaignSessionKey(slug));
    history.replaceState(null, '', '/');
  });

  function donation() {
    const fixture = TestBed.createComponent(CampaignDonationComponent);
    fixture.componentRef.setInput('campaign', detail);
    fixture.detectChanges();
    return fixture;
  }

  it('keeps the selector inaccessible when payments are disabled', () => {
    configure(false);
    const fixture = donation();
    expect(fixture.nativeElement.querySelector('button.primary:not(dialog button)')).toBeNull();
    expect(fixture.nativeElement.querySelector('dialog').open).toBe(false);
    http.expectNone((request) => request.method === 'POST');
  });

  it('uses integer quantities and the dynamic price, then retries the same intent after a checkout failure', () => {
    configure();
    const fixture = donation();
    const host: HTMLElement = fixture.nativeElement;
    const instance = fixture.componentInstance as unknown as {
      go(stage: string): void;
      quantity: { set(value: string): void };
      submit(event: Event): void;
    };
    instance.go('summary');
    instance.quantity.set('2.5');
    instance.submit(new Event('submit'));
    http.expectNone((request) => request.method === 'POST');
    instance.quantity.set('3');
    fixture.detectChanges();
    expect(host.textContent).toMatch(/3[.]750/);
    instance.submit(new Event('submit'));
    instance.submit(new Event('submit'));
    const intent = http.expectOne(apiBase + '/campaigns/corazones/donations');
    const key = intent.request.headers.get('Idempotency-Key');
    expect(key).toBeTruthy();
    expect(intent.request.body).toEqual({
      quantity: 3,
      recognition: {
        anonymous: true,
        displayName: undefined,
        message: undefined,
        publishName: false,
        publishMessage: false,
      },
    });
    intent.flush({ publicToken: token, amountInCents: 375000, currency: 'ARS' });
    const checkout = http.expectOne(apiBase + '/campaign-payments/checkout');
    expect(checkout.request.headers.get('Authorization')).toBe(`Bearer ${token}`);
    expect(checkout.request.body).toEqual({});
    checkout.flush({}, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(host.textContent).toContain('Podés reintentar');
    instance.submit(new Event('submit'));
    const retry = http.expectOne(apiBase + '/campaigns/corazones/donations');
    expect(retry.request.headers.get('Idempotency-Key')).toBe(key);
    retry.flush({ publicToken: token, amountInCents: 375001, currency: 'ARS' });
    http.expectNone(apiBase + '/campaign-payments/checkout');
  });

  it.each([false, true])('sends the dedication and respects the anonymous option (%s)', (anonymous) => {
    configure();
    const fixture = donation();
    const host: HTMLElement = fixture.nativeElement;
    const instance = fixture.componentInstance as unknown as {
      go(stage: string): void;
      submit(event: Event): void;
    };
    instance.go('recognition');
    fixture.detectChanges();
    const checkboxes = host.querySelectorAll<HTMLInputElement>('dialog input[type=checkbox]');
    expect(checkboxes).toHaveLength(1);
    expect(checkboxes[0].checked).toBe(false);
    const name = host.querySelector<HTMLInputElement>('#campaign-donor')!;
    name.value = ' Luna ';
    name.dispatchEvent(new Event('input'));
    if (anonymous) {
      checkboxes[0].click();
      fixture.detectChanges();
      expect(host.querySelector('#campaign-donor')).toBeNull();
    }
    const message = host.querySelector<HTMLTextAreaElement>('#campaign-message')!;
    message.value = ' Por más rescates. ';
    message.dispatchEvent(new Event('input'));
    instance.go('summary');
    fixture.detectChanges();
    expect(host.querySelector('.summary')?.textContent).toContain(anonymous ? 'Anónimo' : 'Luna');

    instance.submit(new Event('submit'));
    const intent = http.expectOne(apiBase + '/campaigns/corazones/donations');
    expect(intent.request.body.recognition).toEqual({
      anonymous,
      displayName: anonymous ? undefined : 'Luna',
      publishName: !anonymous,
      message: 'Por más rescates.',
      publishMessage: true,
    });
    intent.flush({}, { status: 503, statusText: 'Unavailable' });
  });

  it('ignores a successful query-string return and displays confirmation only from the authenticated API', async () => {
    configure();
    sessionStorage.setItem(
      campaignSessionKey(slug),
      JSON.stringify({ token, savedAt: Date.now() }),
    );
    history.replaceState(null, '', '/corazones/retorno?status=approved');
    const fixture = TestBed.createComponent(CampaignReturnComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const request = http.expectOne(apiBase + '/campaign-payments/status');
    expect(request.request.headers.get('Authorization')).toBe(`Bearer ${token}`);
    expect(request.request.urlWithParams).not.toContain(token);
    request.flush(pending);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('pendiente de confirmación');
    expect(fixture.nativeElement.textContent).not.toContain('Gracias');
    fixture.nativeElement.querySelector('button.secondary').click();
    fixture.detectChanges();
    const refresh = http.expectOne(apiBase + '/campaign-payments/status');
    refresh.flush({
      status: 'CONFIRMED',
      paymentState: 'APPROVED',
      currency: 'ARS',
      requiresReview: false,
      heartNumbers: [851, 852, 853],
      balanceInCents: 375000,
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('¡Gracias por sumar tu corazón!');
    expect(fixture.nativeElement.querySelector('a[href*="corazon=851"]')).toBeTruthy();
    expect(fixture.nativeElement.innerHTML).not.toContain(token);
    expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
      'noindex, nofollow',
    );
  });

  it('does not trust a payment identifier in the URL when no private session exists', async () => {
    configure();
    history.replaceState(null, '', '/corazones/retorno?status=approved&payment_id=123');
    const fixture = TestBed.createComponent(CampaignReturnComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('No encontramos un aporte');
    http.expectNone(apiBase + '/campaign-payments/status');
  });
});
