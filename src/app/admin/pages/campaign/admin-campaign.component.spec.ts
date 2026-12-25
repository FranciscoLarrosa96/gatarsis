import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminCampaignComponent, exactCents } from './admin-campaign.component';

describe('campaign administration amount inputs', () => {
  it('keeps centavos exact using decimal comma or point', () => {
    expect(exactCents('1500,05')).toBe(150005);
    expect(exactCents('2800.10')).toBe(280010);
    expect(exactCents('500')).toBe(50000);
    expect(exactCents('0.00')).toBe(0);
    expect(exactCents('-500.01', true)).toBe(-50001);
  });

  it('rejects ambiguous or overflowing input and negative contributions', () => {
    for (const input of ['1.500,12', '1e3', '500,001', '21474836.48', '-500.01', '']) {
      expect(exactCents(input)).toBeUndefined();
    }
  });
});

describe('campaign publication', () => {
  it('only posts after confirmation of the draft', () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AdminCampaignComponent);
    fixture.detectChanges();
    http.expectOne(r => r.url.endsWith('/by-slug/corazones')).flush({
      id: 'draft-id', title: 'Corazones', status: 'DRAFT', checkoutAvailable: false,
    });
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    const dialog = page.querySelector('dialog')!;
    dialog.showModal = () => dialog.setAttribute('open', '');
    page.querySelector<HTMLButtonElement>('header .button-primary')!.click();
    fixture.detectChanges();
    expect(dialog.textContent).toContain('Publicar campaña');
    http.expectNone(r => r.method === 'POST');
    dialog.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    const publish = http.expectOne(r => r.method === 'POST' && r.url.endsWith('/draft-id/publish'));
    expect(publish.request.body).toEqual({});
    publish.flush({}, {status: 409, statusText: 'Conflict'});
    fixture.detectChanges();
    expect(dialog.open).toBe(true);
  });
});

describe('manual contributions', () => {
  const recognition = {
    anonymous: false,
    displayName: 'Luna',
    publishName: true,
    message: null,
    publishMessage: false,
  };
  const donation = {
    id: 'donation-id',
    origin: 'MANUAL',
    status: 'CONFIRMED',
    moderation: 'PENDING',
    amountInCents: 300000,
    balanceInCents: 300000,
    heartCount: 0,
    hearts: [],
    recognition,
  };

  function setup() {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AdminCampaignComponent);
    fixture.detectChanges();
    http
      .expectOne((r) => r.url.endsWith('/by-slug/corazones'))
      .flush({ id: 'c', title: 'Corazones', status: 'ACTIVE' });
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    const dialog = page.querySelector('dialog')!;
    dialog.showModal = () => dialog.setAttribute('open', '');
    dialog.close = () => dialog.removeAttribute('open');
    const click = (text: string) => {
      const button = [...page.querySelectorAll('button')].find((b) => b.textContent!.includes(text));
      expect(button, text).toBeTruthy();
      button!.click();
      fixture.detectChanges();
    };
    const fill = (name: string, value: string) => {
      const input = dialog.querySelector<HTMLInputElement>(`[name=${name}]`)!;
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();
    };
    const submit = () => {
      dialog.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
      fixture.detectChanges();
    };
    return { http, fixture, page, dialog, click, fill, submit };
  }

  it.each([
    [
      'Luna',
      'Por los michis',
      {
        anonymous: false,
        displayName: 'Luna',
        publishName: true,
        message: 'Por los michis',
        publishMessage: true,
      },
    ],
    ['', '', { anonymous: true, publishName: false, publishMessage: false }],
  ])('needs no permission checkboxes and publishes what was typed (%s)', (name, message, expected) => {
    const { http, dialog, click, fill, submit } = setup();
    click('Registrar aporte');
    expect(dialog.querySelectorAll('input[type=checkbox]').length).toBe(0);
    fill('amount', '3000');
    fill('reference', '12345');
    fill('displayName', name);
    fill('message', message);
    submit();
    http.expectNone((r) => r.method === 'POST');
    const summary = dialog.querySelector('#manual-summary')!.textContent!;
    expect(summary).toContain(name || 'Anónimo');
    expect(summary).toContain(message || 'Sin dedicatoria');
    submit();
    const body = http.expectOne((r) => r.url.endsWith('/c/donations/manual')).request.body;
    expect(JSON.parse(JSON.stringify(body.recognition))).toEqual(expected);
  });

  it('adds a dedication to a recorded contribution', () => {
    const { http, fixture, dialog, click, fill, submit } = setup();
    fixture.componentInstance['seeDonation'](donation.id);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/donations/donation-id')).flush(donation);
    fixture.detectChanges();
    click('Agregar dedicatoria');
    submit();
    expect(dialog.textContent).toContain('Escribí la dedicatoria.');
    fill('message', ' Por los michis ');
    submit();
    const request = http.expectOne((r) => r.url.endsWith('/donation-id/dedication'));
    expect(request.request.body).toEqual({ message: 'Por los michis' });
    request.flush({});
    expect(dialog.open).toBe(false);
  });

  it('does not offer to rewrite the text of an online donor', () => {
    const { http, fixture, page } = setup();
    fixture.componentInstance['seeDonation'](donation.id);
    fixture.detectChanges();
    http
      .expectOne((r) => r.url.endsWith('/donations/donation-id'))
      .flush({ ...donation, origin: 'ONLINE' });
    fixture.detectChanges();
    expect(page.textContent).not.toContain('Agregar dedicatoria');
  });
});
