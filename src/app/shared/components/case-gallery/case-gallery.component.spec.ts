import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { PhotoSwipeService } from '../../../core/services/photo-swipe.service';
import { attachLiquidViewer } from './liquid-viewer';
import { CaseGalleryComponent } from './case-gallery.component';

describe('CaseGalleryComponent', () => {
  const images = ['Tiky', 'Luna', 'Mora'].map((alt) => ({
    src: '/' + alt + '.jpg',
    alt,
    width: 800,
    height: 500,
  }));

  function render(count = 3) {
    const open = vi.fn().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [{ provide: PhotoSwipeService, useValue: { open } }],
    });
    const fixture = TestBed.createComponent(CaseGalleryComponent);
    fixture.componentRef.setInput('cover', images[0]);
    fixture.componentRef.setInput('gallery', images.slice(1, count));
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    return { fixture, open, el, main: el.querySelector<HTMLButtonElement>('.main-photo')! };
  }

  beforeEach(() => vi.stubGlobal('matchMedia', () => ({ matches: true })));
  afterEach(() => vi.unstubAllGlobals());

  it('loops with keyboard and buttons and expands the selected image without motion', () => {
    const { fixture, open, el, main } = render();
    main.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    fixture.detectChanges();
    expect(el.textContent).toContain('3 de 3');
    expect(main.getAttribute('aria-label')).toContain('Mora');
    main.click();
    expect(open).toHaveBeenCalledWith(images, 2, attachLiquidViewer);
    el.querySelector<HTMLButtonElement>('[aria-label="Foto siguiente"]')!.click();
    fixture.detectChanges();
    expect(el.textContent).toContain('1 de 3');
    expect(el.querySelector('canvas')?.hidden).toBe(true);
  });

  it('keeps thumbnail indexes and resets the selection when the case changes', () => {
    const { fixture, open, el, main } = render();
    el.querySelector<HTMLButtonElement>('[aria-label="Foto anterior"]')!.click();
    el.querySelector<HTMLButtonElement>('[aria-label^="Abrir foto 2"]')!.click();
    expect(open).toHaveBeenCalledWith(images, 1, attachLiquidViewer);
    fixture.componentRef.setInput('cover', images[1]);
    fixture.componentRef.setInput('gallery', []);
    fixture.detectChanges();
    expect(main.getAttribute('aria-label')).toContain('Luna');
    expect(el.querySelector('.photo-arrow')).toBeNull();
    main.click();
    expect(open).toHaveBeenLastCalledWith([images[1]], 0, attachLiquidViewer);
  });
});
