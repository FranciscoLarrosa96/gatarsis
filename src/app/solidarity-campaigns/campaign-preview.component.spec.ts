import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { routes } from '../app.routes';
import { ClipboardService } from '../core/services/clipboard.service';
import { ShareService } from '../core/services/share.service';
import { CampaignPreviewComponent } from './campaign-preview.component';
import { campaignPreviewRoutes } from './campaign-preview.routes.development';

describe('campaign preview', () => {
  let fixture: ComponentFixture<CampaignPreviewComponent>;
  let page: HTMLElement;
  const share = vi.fn().mockResolvedValue('shared');
  const copy = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    share.mockClear();
    copy.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ShareService, useValue: { share } },
        { provide: ClipboardService, useValue: { copy } },
      ],
    });

    fixture = TestBed.createComponent(CampaignPreviewComponent);
    page = fixture.nativeElement;
    fixture.detectChanges();
    const dialog = page.querySelector('dialog')!;
    dialog.showModal ??= () => {
      dialog.open = true;
    };
    dialog.close ??= () => {
      dialog.open = false;
    };
  });

  function button(label: string): HTMLButtonElement {
    return Array.from(page.querySelectorAll('button')).find((item) =>
      item.textContent?.includes(label),
    )!;
  }

  function press(label: string): void {
    button(label).click();
    fixture.detectChanges();
  }

  function setValue(selector: string, value: string, event = 'input'): void {
    const control = page.querySelector<HTMLInputElement | HTMLSelectElement>(selector)!;
    control.value = value;
    control.dispatchEvent(new Event(event));
    fixture.detectChanges();
  }

  function submitForm(): void {
    page.querySelector('dialog form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();
  }

  function goToSummary(quantity: string): void {
    press('Quiero sumar mi corazón');
    setValue('#heart-count', quantity);
    submitForm();
    submitForm();
  }

  it('registers the preview before the fallback when the development routes are active', () => {
    expect(campaignPreviewRoutes[0].path).toBe('corazones');
    const previewIndex = routes.findIndex((route) => route.path === 'corazones');
    expect(previewIndex).toBeGreaterThanOrEqual(0);
    expect(previewIndex).toBeLessThan(routes.findIndex((route) => route.path === '**'));
  });

  it('explores only one page of a block and finds a fixture dedication', () => {
    expect(page.querySelectorAll('.heart-cell')).toHaveLength(25);
    expect(page.querySelector<HTMLSelectElement>('#heart-block')?.value).toBe('3');
    expect(page.querySelector('#heart-237')).toBeTruthy();
    expect(page.querySelector('.heart-detail')?.textContent).toContain('Mariana');
    setValue('#heart-block', '1', 'change');
    expect(page.querySelector('#heart-1')).toBeTruthy();
    expect(page.querySelector('#heart-237')).toBeNull();
  });

  it('rejects invalid amounts and credits a valid anonymous donation exactly once', () => {
    press('Quiero sumar mi corazón');
    setValue('#heart-count', '2.5');
    expect(button('Continuar').disabled).toBe(true);
    setValue('#heart-count', '3');
    submitForm();
    submitForm();
    expect(page.querySelector('.summary')?.textContent).toContain('Anónimo');
    const pay = button('Simular donación');
    pay.click();
    pay.click();
    fixture.detectChanges();
    expect(page.querySelector('.receipt')?.textContent).toContain('3 corazones');
    expect(page.querySelector('.progress-notes')?.textContent).toContain('240');
    press('Ver aporte en el mural');
    expect(page.querySelector('#heart-238')?.getAttribute('aria-pressed')).toBe('true');
    expect(page.querySelector('.heart-detail')?.textContent).toContain('Donante anónimo');
  });

  it.each(['VERIFYING', 'PENDING', 'REJECTED', 'CANCELED', 'EXPIRED', 'ERROR'])(
    'keeps the mural unchanged when the payment result is %s',
    (outcome) => {
      goToSummary('1');
      setValue('#simulation-outcome', outcome, 'change');
      press('Simular donación');
      expect(page.querySelector('.receipt')).toBeNull();
      expect(page.querySelector('.progress-notes')?.textContent).toContain('237');
    },
  );

  it('shows the authorized name and keeps the new dedication pending moderation', () => {
    press('Quiero sumar mi corazón');
    submitForm();
    const checkboxes = page.querySelectorAll<HTMLInputElement>('dialog input[type=checkbox]');
    checkboxes[0].click();
    fixture.detectChanges();
    setValue('#donor-name', 'Luna');
    setValue('#dedication', '<b>Mensaje de prueba</b>');
    const consent = page.querySelectorAll<HTMLInputElement>('dialog input[type=checkbox]');
    consent[1].click();
    consent[2].click();
    submitForm();
    expect(page.querySelector('.summary')?.textContent).toContain('Luna');
    expect(page.querySelector('.summary')?.textContent).toContain('<b>Mensaje de prueba</b>');
    expect(page.querySelector('.summary dd b')).toBeNull();
    press('Simular donación');
    press('Ver aporte en el mural');
    expect(page.querySelector('.heart-detail')?.textContent).toContain('Luna');
    expect(page.querySelector('.heart-detail')?.textContent).not.toContain('Mensaje de prueba');
  });

  it('shares the campaign URL without a receipt or personal details', async () => {
    goToSummary('1');
    press('Simular donación');
    press('Compartir mi aporte');
    press('Copiar enlace');
    await fixture.whenStable();
    expect(share).toHaveBeenCalledWith(
      expect.objectContaining({ url: expect.stringMatching(/\/corazones$/) }),
    );
    expect(copy).toHaveBeenCalledWith(expect.stringMatching(/\/corazones$/));
  });
});
