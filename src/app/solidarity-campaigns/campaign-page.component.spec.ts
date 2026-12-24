import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RESCUE_CASES } from '../data/rescue-cases.data';
import {
  CAMPAIGN_ENVIRONMENT,
  CampaignApi,
  CampaignDetail,
  CampaignProgress,
} from './campaign-api';
import { CampaignRoadComponent, roadMilestones } from './campaign-road.component';
import { heartUnits } from './campaign-heart-mosaic.component';
import { CampaignPageComponent } from './campaign-page.component';
import { litWindows, windowOrder } from './campaign-town.component';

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

  it('keeps the shared desktop and mobile destinations on the mural', async () => {
    const fixture = await render(0);
    lastMuralRequest().flush({ section: 'MAIN', page: 1, pageSize: 25, totalCount: 0, hearts: [] });
    for (const selector of ['app-header nav', 'app-bottom-navigation nav']) {
      const nav: HTMLElement = fixture.nativeElement.querySelector(selector);
      const links = [...nav.querySelectorAll('a')].map(link => link.getAttribute('href'));
      expect(links).toEqual(expect.arrayContaining([
        '/', '/casos', '/adopciones', '/donde-va-tu-ayuda', '/rifa', '/tienda', '/carrito',
      ]));
    }
  });

  it('shows the campaign spiral and wraps in both directions with reduced motion', async () => {
    const fixture = await render(0);
    lastMuralRequest().flush({ section: 'MAIN', page: 1, pageSize: 25, totalCount: 0, hearts: [] });
    const gallery: HTMLElement = fixture.nativeElement.querySelector('app-campaign-cases');
    const photos = gallery.querySelectorAll('img');
    expect(photos).toHaveLength(13 + RESCUE_CASES.length);
    expect(new Set([...photos].map(photo => photo.src)).size).toBe(photos.length);
    const centered = () => gallery.querySelector('[aria-current="true"] img');
    expect([...photos].every(photo => photo.alt)).toBe(true);
    const link = gallery.querySelector('a')!;
    expect(link.getAttribute('href')).toBe('/casos/' + RESCUE_CASES[0].slug);
    gallery.querySelector<HTMLButtonElement>('[aria-label="Caso anterior"]')!.click();
    fixture.detectChanges();
    expect(centered()).toBe(photos[photos.length - 1]);
    gallery.querySelector<HTMLButtonElement>('[aria-label="Caso siguiente"]')!.click();
    fixture.detectChanges();
    expect(centered()).toBe(photos[0]);
    const next = gallery.querySelector<HTMLButtonElement>('[aria-label="Caso siguiente"]')!;
    for (const photo of photos) {
      const rescue = RESCUE_CASES.find(item => item.coverImage.src ===
        photo.src.replace('/upload/w_320,f_auto,q_auto/', '/upload/'));
      expect(centered()).toBe(photo);
      expect(link.getAttribute('href')).toBe(rescue ? '/casos/' + rescue.slug : '/casos');
      next.click();
      fixture.detectChanges();
    }
    expect(centered()).toBe(photos[0]);
  });

  it('uses round stops and merges the last half-step into the goal', () => {
    expect(roadMilestones(850).map(s => s.target)).toEqual([100, 200, 300, 400, 500, 600, 700, 850]);
    expect(roadMilestones(1000).map(s => s.target)).toEqual([200, 400, 600, 800, 1000]);
    expect(roadMilestones(40).map(s => s.target)).toEqual([5, 10, 15, 20, 25, 30, 35, 40]);
  });

  it.each([
    [0, 'Vamos por los primeros 100 corazones'],
    [700, 'Faltan 150 corazones para llegar a 850'],
    [849, 'Falta 1 corazón para llegar a 850'],
    [850, '¡Meta cumplida!'],
    [870, '¡Meta cumplida!'],
  ] as const)('shows the next milestone at %i hearts', async (hearts, message) => {
    const fixture = await render(hearts);
    lastMuralRequest();
    const road = fixture.nativeElement.querySelector('app-campaign-road');
    expect(road.querySelector('p').textContent.replace(/\s+/g, ' ')).toContain(message);
    expect(road.querySelectorAll('ol li')).toHaveLength(8);
    expect(road.querySelectorAll('.wide .next')).toHaveLength(hearts < 850 ? 1 : 0);
  });

  it.each([
    [40, null],
    [100, '¡Llegamos a los 100!'],
    [115, '¡Ya pasamos los 100!'],
    [850, null],
  ] as const)('keeps the last milestone written at %i hearts', async (hearts, message) => {
    const fixture = await render(hearts);
    lastMuralRequest();
    const text = fixture.nativeElement.querySelector('app-campaign-road .milestone')?.textContent;
    expect(text?.replace(/\s+/g, ' ').trim() ?? null).toBe(message);
  });

  describe('milestone celebration', () => {
    const original = document.defaultView!.matchMedia;

    function road(hearts: number, reduce: boolean) {
      vi.useFakeTimers({
        toFake: [
          'setTimeout',
          'clearTimeout',
          'performance',
          'requestAnimationFrame',
          'cancelAnimationFrame',
        ],
      });
      document.defaultView!.matchMedia = ((() => ({
        matches: reduce,
        addEventListener: () => {},
        removeEventListener: () => {},
      })) as unknown) as typeof window.matchMedia;
      const fixture = TestBed.createComponent(CampaignRoadComponent);
      fixture.componentRef.setInput('goal', 850);
      fixture.componentRef.setInput('hearts', hearts);
      fixture.detectChanges();
      const partyAfter = (ms: number) => {
        fixture.detectChanges();
        vi.advanceTimersByTime(ms);
        fixture.detectChanges();
        return fixture.nativeElement.querySelector('.wide .burst')?.parentElement.dataset.target;
      };
      return { fixture, partyAfter };
    }

    afterEach(() => {
      vi.useRealTimers();
      document.defaultView!.matchMedia = original;
    });

    it('celebrates only the last milestone, then the next one when it is crossed', () => {
      const { fixture, partyAfter } = road(215, false);
      expect(partyAfter(1700)).toBe('200');
      expect(partyAfter(2300)).toBeUndefined();
      fixture.componentRef.setInput('hearts', 301);
      expect(partyAfter(1700)).toBe('300');
    });

    it('does not celebrate with reduced motion', () => {
      const { partyAfter } = road(115, true);
      expect(partyAfter(1700)).toBeUndefined();
    });
  });

  it('places exactly the goal inside the heart, filling from the tip', () => {
    const { units } = heartUnits(850);
    expect(units).toHaveLength(850);
    expect(units[0].x).toBe(0);
    const positions = new Set(units.map(({ x, y }) => x + ',' + y));
    expect(positions.size).toBe(850);
    expect(units.every(({ x, y }) => positions.has(-x + ',' + y))).toBe(true);
    expect(units[0].y).toBeLessThanOrEqual(units[849].y);
  });

  it('lights one window per heart and keeps the same window for each position', () => {
    expect(litWindows(850, 0)).toEqual({ total: 850, lit: 0 });
    expect(litWindows(850, 118)).toEqual({ total: 850, lit: 118 });
    expect(litWindows(850, 849)).toEqual({ total: 850, lit: 849 });
    expect(litWindows(850, 875)).toEqual({ total: 850, lit: 850 });
    expect(litWindows(5000, 2500)).toEqual({ total: 1200, lit: 600 });
    for (let filled = 0; filled <= 850; filled++) expect(litWindows(850, filled).lit).toBe(filled);
    const order = windowOrder(850);
    expect(new Set(order).size).toBe(850);
    expect(windowOrder(850)).toEqual(order);
  });

  it('keeps the town decorative behind the hero', async () => {
    const fixture = await render(118);
    lastMuralRequest();
    const town = fixture.nativeElement.querySelector('.scene > app-campaign-town');
    expect(town?.getAttribute('aria-hidden')).toBe('true');
    expect(town?.querySelector('a, button, [tabindex]')).toBeNull();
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
    expect(page.querySelector('.goal-thanks')?.textContent).toContain('¡Lo logramos!');
    expect(page.querySelector('.goal-thanks')?.textContent).toContain('850 corazones');
    expect(page.textContent).toContain('25 adicionales');
  });
});
