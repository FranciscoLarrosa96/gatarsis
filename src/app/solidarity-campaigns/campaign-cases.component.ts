import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  inject,
  signal,
  DestroyRef,
  NgZone,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { RescueCasesService } from '../core/services/rescue-cases.service';

function smoothstep(start: number, value: number) {
  const t = Math.max(0, Math.min(1, (value - start) / (1 - start)));
  return t * t * (3 - 2 * t);
}

@Component({
  selector: 'app-campaign-cases',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <section
      aria-label="Casos de Gatarsis"
      aria-roledescription="carrusel"
      (pointerenter)="hover = $event.pointerType === 'mouse'"
      (pointerleave)="hover = false; wake()"
      (keydown.arrowleft)="step(-1); $event.preventDefault()"
      (keydown.arrowright)="step(1); $event.preventDefault()"
    >
      <div
        class="stage"
        tabindex="0"
        role="group"
        aria-label="Fotos de los casos. Usá las flechas para recorrerlas."
        (focus)="paused.set(true)"
        (pointerdown)="start($event)"
        (pointermove)="move($event)"
        (pointerup)="end($event)"
        (pointercancel)="end($event)"
      >
        @for (item of cases; track item.photo; let i = $index) {
          <div class="card" [attr.data-index]="i" [attr.aria-current]="index() === i ? true : null">
            <img
              [src]="item.photo"
              [alt]="item.alt"
              loading="lazy"
              decoding="async"
              draggable="false"
              (error)="fallback($event, i)"
            />
            <span aria-hidden="true">{{ item.alt }}</span>
          </div>
        }
      </div>
      <div class="controls">
        <button type="button" aria-label="Caso anterior" (click)="step(-1)">
          <svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <a [routerLink]="cases[index()].link" (focus)="paused.set(true)">
          {{ cases[index()].label }} <span aria-hidden="true">↗</span>
        </a>
        <button type="button" aria-label="Caso siguiente" (click)="step(1)">
          <svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" /></svg>
        </button>
        <button
          type="button"
          [attr.aria-label]="paused() ? 'Reproducir carrusel' : 'Pausar carrusel'"
          (click)="paused.set(!paused()); wake()"
        >
          <svg viewBox="0 0 24 24">
            <path [attr.d]="paused() ? 'M7 4l12 8-12 8Z' : 'M8 5v14M16 5v14'" />
          </svg>
        </button>
      </div>
    </section>
  `,
  styleUrl: './campaign-cases.component.css',
})
export class CampaignCasesComponent {
  private readonly campaignPhotos = [
    ['v1797674643/WhatsApp_Image_2026-12-19_at_07.02.00_1.jpg', 'Gata negra con sus crías'],
    ['v1797674643/WhatsApp_Image_2026-12-19_at_07.02.00.jpg', 'Gata atigrada amamantando a sus gatitos'],
    ['v1797675015/WhatsApp_Image_2026-12-19_at_07.07.04.jpg', 'Dos gatitos grises dormidos'],
    ['v1797675015/WhatsApp_Image_2026-12-19_at_07.05.41_2.jpg', 'Dobby, gatito naranja y blanco'],
    ['v1797675015/WhatsApp_Image_2026-12-19_at_07.05.41_1.jpg', 'Canela, gatita tricolor'],
    ['v1797675015/WhatsApp_Image_2026-12-19_at_07.05.41.jpg', 'Pirata, gatito gris y blanco'],
    ['v1797675015/WhatsApp_Image_2026-12-19_at_07.05.41_3.jpg', 'Mango, gatito naranja'],
    ['v1797675015/WhatsApp_Image_2026-12-19_at_07.05.40_1.jpg', 'Bandido, gatito gris'],
    ['v1797675016/WhatsApp_Image_2026-12-19_at_07.05.18.jpg', 'Naranja, gatito blanco con manchas naranjas'],
    ['v1797675016/WhatsApp_Image_2026-12-19_at_07.05.18_1.jpg', 'Uva, gatita blanca de ojos azules'],
    ['v1797675016/WhatsApp_Image_2026-12-19_at_07.05.17.jpg', 'Pomelo, gatito color crema'],
    ['v1797675016/WhatsApp_Image_2026-12-19_at_07.02.43.jpg', 'Gatitos acurrucados en brazos'],
    ['v1797675016/WhatsApp_Image_2026-12-19_at_07.05.40.jpg', 'Parche, gatito blanco y naranja'],
  ].map(([path, alt]) => ({
    alt,
    label: 'Ver casos',
    link: ['/casos'],
    original: 'https://res.cloudinary.com/r7yd5dny/image/upload/' + path,
    photo: 'https://res.cloudinary.com/r7yd5dny/image/upload/w_320,f_auto,q_auto/' + path,
  }));

  private readonly covers = inject(RescueCasesService).cases.map(({ name, slug, coverImage }) => ({
    alt: coverImage.alt,
    label: 'Conocé a ' + name,
    link: ['/casos', slug],
    original: coverImage.src,
    photo: coverImage.src.replace('/upload/', '/upload/w_320,f_auto,q_auto/'),
  }));

  readonly cases = [
    ...this.covers.flatMap((cover, i) => [cover, ...this.campaignPhotos.slice(i, i + 1)]),
    ...this.campaignPhotos.slice(this.covers.length),
  ];
  readonly index = signal(0);
  readonly paused = signal(false);
  hover = false;
  private readonly host: HTMLElement = inject(ElementRef<HTMLElement>).nativeElement;
  private readonly destroy = inject(DestroyRef);
  private readonly zone = inject(NgZone);
  private position = 0;
  private target = 0;
  private reduced = false;
  private drag?: {
    id: number;
    x: number;
    start: number;
    selected: number;
    velocity: number;
    time: number;
  };
  private paint = () => {};

  constructor() {
    afterNextRender(() => {
      const stage = this.host.querySelector<HTMLElement>('.stage')!;
      const cards = Array.from(this.host.querySelectorAll<HTMLElement>('.card'));
      const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
      const motion = () => {
        this.reduced = !!media?.matches || !window.IntersectionObserver;
        if (this.reduced) this.paused.set(true);
      };
      motion();
      media?.addEventListener('change', motion);
      // InfiniteSpiral (React Bits), adaptado al perfil de la campaña.
      const half = cards.length / 2;
      let fit = 1;
      let radius = 170;
      this.paint = () => {
        this.index.set(((Math.round(this.position) % cards.length) + cards.length) % cards.length);
        cards.forEach((card, i) => {
          // Reciclar cada tarjeta en el extremo opuesto cuando ya es transparente.
          const delta = i - this.position;
          const offset = delta - cards.length * Math.floor((delta + half) / cards.length);
          const edge = Math.min(1, Math.abs(offset) / Math.min(half, 6.5));
          const focus = Math.max(0, 1 - Math.abs(offset) / (7 * 0.65));
          const angle = (offset * 2 * Math.PI) / 7;
          const x = Math.sin(angle) * radius;
          const z = Math.cos(angle) * radius;
          const scale = (1 + 0.2 * focus) * fit * 1000 / (1000 - z);
          const opacity = 1 - smoothstep(0.7, edge);
          const blur = 6 * smoothstep(0.35, edge);
          card.style.transform = 'translate(-50%, -50%) translate3d(' + x + 'px, ' +
            offset * 60 * fit + 'px, 0) scale(' + scale + ')';
          card.style.opacity = opacity.toFixed(3);
          card.style.filter = blur > 0.01 ? 'blur(' + blur.toFixed(2) + 'px)' : 'none';
          card.style.zIndex = String(Math.round(1000 + z * 5));
          card.style.pointerEvents = opacity > 0.25 ? 'auto' : 'none';
        });
      };
      const resize = () => {
        const width = stage.clientWidth;
        if (!width || !stage.clientHeight) return this.paint();
        fit = Math.min(1, width / 320, stage.clientHeight / 600);
        radius = Math.min(170, width * 0.34) * fit;
        this.paint();
      };
      resize();
      const sizes = window.ResizeObserver ? new ResizeObserver(resize) : undefined;
      sizes?.observe(stage);
      this.destroy.onDestroy(() => sizes?.disconnect());
      let frame = 0;
      let previous = 0;
      const tick = (time: number) => {
        const dt = Math.min(0.05, (time - previous) / 1000);
        previous = time;
        if (!this.drag) {
          const distance = this.target - this.position;
          if (Math.abs(distance) > 0.001) {
            this.position += distance * (1 - Math.exp(-12 * dt));
            this.paint();
          } else if (!this.hover && !this.paused()) {
            this.position = this.target += dt * 0.55;
            this.paint();
          } else return;
          frame = requestAnimationFrame(tick);
        }
      };
      this.wake = () =>
        this.zone.runOutsideAngular(() => {
          cancelAnimationFrame(frame);
          if (visible) frame = requestAnimationFrame(tick);
        });
      let visible = false;
      if (!window.IntersectionObserver) {
        this.destroy.onDestroy(() => media?.removeEventListener('change', motion));
        return;
      }
      const observer = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        this.wake();
      });
      observer.observe(this.host);
      this.destroy.onDestroy(() => {
        media?.removeEventListener('change', motion);
        observer.disconnect();
        cancelAnimationFrame(frame);
      });
    });
  }

  wake: () => void = () => {};

  fallback(event: Event, i: number) {
    const image = event.target as HTMLImageElement;
    const original = this.cases[i].original;
    if (image.src !== original) image.src = original;
    else image.hidden = true;
  }

  step(direction: number) {
    this.focusCard(Math.round(this.target) + direction);
  }

  private focusCard(position: number) {
    this.paused.set(true);
    this.target = position;
    if (this.reduced) {
      this.position = position;
      this.paint();
    }
    this.wake();
  }

  start(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0) return;
    this.paused.set(true);
    const selected = (event.target as HTMLElement).closest<HTMLElement>('.card')?.dataset['index'];
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.drag = {
      id: event.pointerId,
      x: event.clientX,
      start: this.position,
      selected: selected == null ? this.index() : Number(selected),
      velocity: 0,
      time: event.timeStamp,
    };
  }

  move(event: PointerEvent) {
    const drag = this.drag;
    if (!drag || drag.id !== event.pointerId) return;
    const pitch = 100;
    const next = drag.start + (drag.x - event.clientX) / pitch;
    drag.velocity = (next - this.position) / Math.max(12, event.timeStamp - drag.time);
    drag.time = event.timeStamp;
    this.position = next;
    this.paint();
  }

  end(event: PointerEvent) {
    const drag = this.drag;
    if (!drag || drag.id !== event.pointerId) return;
    this.drag = undefined;
    if (event.type === 'pointercancel') {
      this.focusCard(Math.round(this.position));
      return;
    }
    const momentum =
      this.reduced || event.timeStamp - drag.time > 100
        ? 0
        : Math.max(-1, Math.min(1, drag.velocity * 120));
    this.focusCard(
      Math.abs(event.clientX - drag.x) < 5
        ? drag.selected +
            this.cases.length * Math.round((this.position - drag.selected) / this.cases.length)
        : Math.round(this.position + momentum),
    );
  }
}
