import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  CAMPAIGN_ENVIRONMENT,
  CampaignApi,
  CampaignDetail,
  CampaignProgress,
} from './campaign-api';
import { heartUnits } from './campaign-heart-mosaic.component';
import { CampaignPageComponent } from './campaign-page.component';

const apiBase = '/api/v1';
const campaignPath = apiBase + '/campaigns/corazones';
const detail: CampaignDetail = {
  slug: 'corazones',
  title: '850 corazones, un deseo.',
  description: 'Cada corazón nos acerca a reducir la deuda veterinaria de Gatarsis.',
  story: ['Con esta campaña buscamos reducir la deuda veterinaria.'],
  fundsPurpose: 'Reducción de la deuda veterinaria',
  surplusPurpose: 'Reducción de la deuda veterinaria',
  currency: 'ARS',
  unitAmountInCents: 100000,
  heartGoal: 850,
  goalInCents: 85000000,
  blockSize: 25,
  status: 'ACTIVE',
  acceptingDonations: true,
  checkoutAvailable: false,
  maxOnlineQuantity: 100,
  heroImageUrl: null,
  heroImageAlt: null,
};

function progress(completedHearts: number): CampaignProgress {
  return {
    grossRaisedInCents: completedHearts * 100000,
    goalInCents: 85000000,
    completedHearts,
    remainingHearts: Math.max(0, 850 - completedHearts),
    extraHearts: Math.max(0, completedHearts - 850),
    excessInCents: Math.max(0, completedHearts - 850) * 100000,
    highestHeartNumber: completedHearts,
  };
}

describe('campaign living mural', () => {
  let http: HttpTestingController;

  async function render(completedHearts: number) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        CampaignApi,
        {
          provide: CAMPAIGN_ENVIRONMENT,
          useValue: { slug: 'corazones', path: '/corazones', apiBase, checkoutEnabled: false },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(CampaignPageComponent);
    fixture.detectChanges();
    http.expectOne(campaignPath).flush(detail);
    await new Promise((resolve) => setTimeout(resolve));
    http.expectOne(campaignPath + '/progress').flush(progress(completedHearts));
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  afterEach(() => http?.verify({ ignoreCancelled: true }));

  // El bloque inicial se elige al conocer el progreso; el pedido previo queda cancelado.
  function lastMuralRequest() {
    const requests = http.match((request) => request.url === campaignPath + '/hearts');
    return requests[requests.length - 1];
  }

  it('links the centered rescue and wraps in both directions with reduced motion', async () => {
    const fixture = await render(0);
    lastMuralRequest().flush({ section: 'MAIN', page: 1, pageSize: 25, totalCount: 0, hearts: [] });
    const gallery: HTMLElement = fixture.nativeElement.querySelector('app-campaign-cases');
    const photos = gallery.querySelectorAll('img');
    expect(photos.length).toBeGreaterThan(2);
    expect([...photos].every(photo => photo.alt)).toBe(true);
    const link = gallery.querySelector('a')!;
    expect(link.getAttribute('href')).toBe('/casos/tiky');
    gallery.querySelector<HTMLButtonElement>('[aria-label="Caso anterior"]')!.click();
    fixture.detectChanges();
    expect(link.getAttribute('href')).toBe('/casos/tom');
    gallery.querySelector<HTMLButtonElement>('[aria-label="Caso siguiente"]')!.click();
    fixture.detectChanges();
    expect(link.getAttribute('href')).toBe('/casos/tiky');
  });

  it('places exactly the goal inside the heart, filling from the tip', () => {
    const { units } = heartUnits(850);
    expect(units).toHaveLength(850);
    expect(units[0].y).toBeLessThanOrEqual(units[849].y);
  });

  it('derives blocks from the configuration and shows no activity or collective hearts', async () => {
    const fixture = await render(237);
    const page: HTMLElement = fixture.nativeElement;
    const blocks = page.querySelectorAll('.block');
    expect(blocks).toHaveLength(34);
    expect(page.querySelector('.block[aria-pressed="true"]')?.getAttribute('aria-label')).toBe(
      'Bloque 226 a 250: 12 de 25',
    );
    const mural = lastMuralRequest();
    expect(mural.request.params.get('page')).toBe('10');
    mural.flush({ section: 'MAIN', page: 10, pageSize: 25, totalCount: 237, hearts: [] });
    http.expectNone(campaignPath + '/recent-donations');
    fixture.detectChanges();
    expect(page.textContent).not.toMatch(/colectiv|actividad/i);
    expect(page.querySelector('app-heart-mosaic')?.classList.contains('complete')).toBe(false);
  });

  it('shows extra hearts as their own section and beats once the goal is reached', async () => {
    const fixture = await render(875);
    const page: HTMLElement = fixture.nativeElement;
    lastMuralRequest().flush({
      section: 'MAIN',
      page: 34,
      pageSize: 25,
      totalCount: 850,
      hearts: [],
    });
    fixture.detectChanges();
    expect(page.querySelector('.block-extra')?.getAttribute('aria-label')).toBe(
      'Corazones adicionales: 25',
    );
    expect(page.querySelector('.mosaic-badge')?.textContent).toContain('+25');
    expect(page.querySelector('app-heart-mosaic')?.classList.contains('complete')).toBe(true);
    expect(page.textContent).toContain('100%');
  });
});
