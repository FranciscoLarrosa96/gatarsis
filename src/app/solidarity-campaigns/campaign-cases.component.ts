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
import { RESCUE_CASES } from '../data/rescue-cases.data';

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
        <div class="camera">
          <div class="case-ring">
            @for (item of cases; track item.slug; let i = $index) {
              <div
                class="card"
                [attr.data-index]="i"
                [style.transform]="'rotateY(' + i * angle + 'deg) translateZ(var(--radius))'"
              >
                <img
                  [src]="item.photo"
                  [alt]="item.coverImage.alt"
                  loading="lazy"
                  decoding="async"
                  draggable="false"
                  (error)="fallback($event, i)"
                />
                <span aria-hidden="true">{{ item.name }}</span>
              </div>
            }
          </div>
        </div>
      </div>
      <div class="controls">
        <button type="button" aria-label="Caso anterior" (click)="step(-1)">
          <svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <a [routerLink]="['/casos', cases[index()].slug]" (focus)="paused.set(true)">
          Conocé a {{ cases[index()].name }} <span aria-hidden="true">↗</span>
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
  readonly cases = RESCUE_CASES.map((item) => ({
    ...item,
    photo: item.coverImage.src.replace(
      '/upload/',
      '/upload/c_fill,g_auto,w_520,h_520,f_auto,q_auto/',
    ),
  }));
  readonly angle = 360 / this.cases.length;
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
      const ring = this.host.querySelector<HTMLElement>('.case-ring')!;
      const cards = Array.from(this.host.querySelectorAll<HTMLElement>('.card'));
      const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
      const motion = () => {
        this.reduced = !!media?.matches || !window.IntersectionObserver;
        if (this.reduced) this.paused.set(true);
      };
      motion();
      media?.addEventListener('change', motion);
      this.host.style.setProperty('--factor', String(this.cases.length / (2 * Math.PI)));
      this.paint = () => {
        ring.style.transform = 'rotateY(' + -this.position * this.angle + 'deg)';
        this.index.set(((Math.round(this.position) % cards.length) + cards.length) % cards.length);
        cards.forEach((card, i) => {
          const rad = ((i - this.position) * this.angle * Math.PI) / 180;
          card.style.setProperty('--shade', String(0.55 * (1 - Math.max(0, Math.cos(rad)))));
          card.style.setProperty('--shift', -6 * Math.sin(rad) + '%');
        });
      };
      this.paint();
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
            this.position = this.target += (dt * 14) / this.angle;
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
        if (visible) this.host.classList.add('entered');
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
    const original = this.cases[i].coverImage.src;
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
    const pitch = this.host.querySelector<HTMLElement>('.card')!.offsetWidth + 25;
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
      this.target = Math.round(this.position);
      this.wake();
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
