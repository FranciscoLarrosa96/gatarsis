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
