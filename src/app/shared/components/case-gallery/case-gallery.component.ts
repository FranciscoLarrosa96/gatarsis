import { NgOptimizedImage } from '@angular/common';
import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  NgZone,
  viewChild,
  viewChildren,
} from '@angular/core';

import { RescueImage } from '../../../core/models/rescue-image.model';
import { PhotoSwipeService } from '../../../core/services/photo-swipe.service';
import { IconComponent } from '../icon/icon.component';

import { attachLiquidViewer } from './liquid-viewer';
import { createLiquidRenderer } from './liquid-renderer';

@Component({
  selector: 'app-case-gallery',
  imports: [NgOptimizedImage, IconComponent],
  styles: `
    .main-photo {
      touch-action: pan-y pinch-zoom;
      user-select: none;
      cursor: zoom-in;
    }
    .main-photo > * {
      pointer-events: none;
    }
    .main-photo:active {
      cursor: grabbing;
    }
    .main-photo:focus-visible {
      outline-offset: -4px;
    }
    .photo-arrow {
      position: absolute;
      top: 50%;
      transform: translateY(-50%);
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border-radius: 50%;
      background: rgb(255 255 255 / 92%);
      color: #2b203a;
      box-shadow: 0 2px 12px #160c3240;
    }
    .photo-arrow:hover {
      background: white;
    }
    .photo-arrow:focus-visible {
      outline: 3px solid var(--color-accent);
    }
    .case-gallery-frame {
      background: linear-gradient(
        145deg,
        color-mix(in srgb, var(--color-card) 92%, transparent),
        color-mix(in srgb, var(--color-accent-soft) 21%, var(--color-card))
      );
      box-shadow: 0 18px 38px color-mix(in srgb, var(--color-text) 10%, transparent);
    }

    :host-context(.dark) .case-gallery-frame {
      border-color: var(--dark-neon-border);
      background: linear-gradient(145deg, rgba(43, 34, 59, 0.97), rgba(29, 23, 42, 0.97));
      box-shadow:
        0 0 6px var(--dark-neon-glow-close),
        0 0 24px var(--dark-neon-glow-wide),
        0 18px 42px rgba(0, 0, 0, 0.28);
    }
  `,
  template: `
    <div class="case-gallery-frame rounded-3xl border border-[var(--color-border)] p-2 sm:p-3">
      <div
        class="relative aspect-[4/3] overflow-hidden rounded-2xl bg-[var(--color-surface)] shadow-sm md:aspect-[16/10]"
        role="group"
        aria-roledescription="carrusel"
        aria-label="Fotos del caso"
        (keydown.arrowleft)="step(-1); $event.preventDefault()"
        (keydown.arrowright)="step(1); $event.preventDefault()"
      >
        <button
          type="button"
          class="main-photo group absolute inset-0 h-full w-full"
          (pointerdown)="start($event)"
          (pointermove)="move($event)"
          (pointerup)="end($event)"
          (pointercancel)="end($event)"
          (lostpointercapture)="end($event)"
          (click)="expand($event)"
          [attr.aria-label]="'Ampliar foto ' + (index() + 1) + '. ' + allImages()[index()].alt"
        >
          @for (i of nearby(); track i) {
            <img
              #photo
              class="absolute inset-0 h-full w-full object-cover"
              [class.invisible]="i !== index()"
              [attr.data-index]="i"
              [style.object-position]="allImages()[i].objectPosition ?? 'center'"
              [alt]="allImages()[i].alt"
              crossorigin="anonymous"
              [src]="allImages()[i].src"
              draggable="false"
              loading="lazy"
              (error)="retry($event)"
            />
          }
          <canvas
            #surface
            class="pointer-events-none absolute inset-0 h-full w-full"
            hidden
            aria-hidden="true"
            (webglcontextlost)="contextLost($event)"
          ></canvas>
          <span
            class="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/45 to-transparent opacity-90"
          ></span>
          <span
            class="gallery-expand-control absolute bottom-3 right-3 inline-flex size-10 items-center justify-center rounded-full text-[var(--color-text)] shadow-sm backdrop-blur transition duration-300 group-hover:scale-110"
            title="Ampliar foto"
            aria-hidden="true"
          >
            <app-icon name="expand" class="size-5" />
          </span>
        </button>
        <span
          class="pointer-events-none absolute bottom-3 left-3 rounded-full bg-black/55 px-3 py-1.5 text-xs font-bold tabular-nums text-white backdrop-blur"
          aria-live="polite"
          aria-atomic="true"
        >
          {{ index() + 1 }} de {{ allImages().length }}
        </span>
        @if (allImages().length > 1) {
          <button
            type="button"
            aria-label="Foto anterior"
            class="photo-arrow left-2 sm:left-4"
            (click)="step(-1)"
          >
            <app-icon name="chevron" class="rotate-180" />
          </button>
          <button
            type="button"
            aria-label="Foto siguiente"
            class="photo-arrow right-2 sm:right-4"
            (click)="step(1)"
          >
            <app-icon name="chevron" />
          </button>
        }
      </div>

      @if (gallery().length > 0) {
        <div class="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          @for (image of gallery(); track image.src; let index = $index) {
            <button
              type="button"
              class="group relative aspect-[4/3] overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] text-left shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-md"
              (click)="open(index + 1)"
              [attr.aria-label]="'Abrir foto ' + (index + 2) + ' en tamaño completo'"
            >
              <img
                class="h-full w-full object-cover transition duration-500 group-hover:scale-[1.05]"
                [ngSrc]="image.src"
                [alt]="image.alt"
                [style.object-position]="image.objectPosition ?? 'center'"
                fill
                sizes="(min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw"
                loading="lazy"
              />
              <span class="absolute inset-0 bg-black/0 transition group-hover:bg-black/10"></span>
            </button>
          }
        </div>
      }
    </div>
  `,
})
export class CaseGalleryComponent {
  readonly cover = input.required<RescueImage>();
  readonly gallery = input<readonly RescueImage[]>([]);

  private readonly photoSwipe = inject(PhotoSwipeService);
  protected readonly allImages = computed(() => [this.cover(), ...this.gallery()]);

  protected readonly index = linkedSignal({ source: this.allImages, computation: () => 0 });
  protected readonly nearby = computed(() => [...new Set([this.index(), this.at(1), this.at(-1)])]);
  private readonly surface = viewChild.required<ElementRef<HTMLCanvasElement>>('surface');
  private readonly photos = viewChildren<ElementRef<HTMLImageElement>>('photo');
  private readonly zone = inject(NgZone);
  private renderer?: ReturnType<typeof createLiquidRenderer>;
  private frame = 0;
  private direction = 0;
  private offset = 0;
  private pointerY = 0.5;
  private dragged = false;
  private handledTap = false;
  private drag?: { id: number; x: number; time: number; speed: number };

  constructor() {
    effect((cleanup) => {
      this.allImages();
      cleanup(() => {
        cancelAnimationFrame(this.frame);
        this.frame = this.direction = this.offset = 0;
        this.drag = undefined;
        this.renderer?.dispose();
        this.renderer = undefined;
        const canvas = this.surface()?.nativeElement;
        if (canvas) canvas.hidden = true;
      });
    });
  }

  private at(step: number) {
    const n = this.allImages().length;
    return (this.index() + step + n) % n;
  }

  protected retry(event: Event) {
    const img = event.target as HTMLImageElement;
    if (img.hasAttribute('crossorigin')) {
      img.removeAttribute('crossorigin');
      img.src = img.src;
    }
  }

  protected contextLost(event: Event) {
    event.preventDefault();
    this.renderer = undefined;
    this.surface().nativeElement.hidden = true;
  }

  private prepare(direction: number) {
    const canvas = this.surface().nativeElement;
    if (this.direction === direction && !canvas.hidden) return true;
    canvas.hidden = true;
    this.direction = direction;
    if (!direction || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    const pair = this.photos().map((ref) => ref.nativeElement);
    const current = pair.find((img) => Number(img.dataset['index']) === this.index());
    const next = pair.find((img) => Number(img.dataset['index']) === this.at(direction));
    if (!current?.naturalWidth || !next?.naturalWidth) return false;
    if (this.renderer === undefined) this.renderer = createLiquidRenderer(canvas);
    if (!this.renderer) return false;
    canvas.hidden = false;
    // Al retroceder se recorre el mismo efecto en sentido inverso.
    canvas.hidden = !this.renderer.prepare(direction > 0 ? [current, next] : [next, current]);
    return !canvas.hidden;
  }

  private paint(speed: number) {
    const progress = this.direction < 0 ? 1 + this.offset : this.offset;
    this.renderer?.draw(progress, speed, this.pointerY);
  }

  private finish(step: number) {
    this.surface().nativeElement.hidden = true;
    this.index.set(this.at(step));
    this.offset = this.direction = this.frame = 0;
  }

  private animate(step: number, release = false) {
    const from = this.offset;
    const delta = step - from;
    if (!delta || !this.prepare(Math.sign(step || from))) {
      this.finish(step);
      return;
    }
    const duration = release ? Math.max(150, 520 * Math.abs(delta)) : 850;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.max(0, (now - start) / duration);
      if (t >= 1) {
        this.finish(step);
        return;
      }
      const ease = release ? 1 - (1 - t) ** 3 : t * t * (3 - 2 * t);
      const slope = release ? 3 * (1 - t) ** 2 : 6 * t * (1 - t);
      this.offset = from + delta * ease;
      this.paint((delta * slope * 1000) / duration);
      this.frame = requestAnimationFrame(tick);
    };
    this.paint(0);
    this.zone.runOutsideAngular(() => (this.frame = requestAnimationFrame(tick)));
  }

  protected step(direction: number) {
    if (this.drag || this.frame || this.allImages().length < 2) return;
    this.pointerY = 0.5;
    this.animate(direction);
  }

  protected start(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0) return;
    this.dragged = this.handledTap = false;
    if (this.frame || this.allImages().length < 2) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.drag = { id: event.pointerId, x: event.clientX, time: event.timeStamp, speed: 0 };
  }

  protected move(event: PointerEvent) {
    const drag = this.drag;
    if (!drag || drag.id !== event.pointerId) return;
    const dx = drag.x - event.clientX;
    if (!this.dragged && Math.abs(dx) < 6) return;
    this.dragged = true;
    const bounds = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const next = Math.max(-1, Math.min(1, dx / bounds.width));
    drag.speed = ((next - this.offset) * 1000) / Math.max(8, event.timeStamp - drag.time);
    drag.time = event.timeStamp;
    this.pointerY = Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height));
    this.offset = next;
    if (this.prepare(Math.sign(next))) this.paint(drag.speed);
  }

  protected end(event: PointerEvent) {
    const drag = this.drag;
    if (!drag || drag.id !== event.pointerId) return;
    this.drag = undefined;
    if (!this.dragged) {
      // Tras deslizar, algunos navegadores omiten el clic sintético del siguiente toque.
      if (event.type === 'pointerup' && event.pointerType === 'touch') {
        this.handledTap = true;
        void this.open(this.index());
      }
      return;
    }
    const flick = event.timeStamp - drag.time < 100 && Math.abs(drag.speed) > 0.55;
    const advance = event.type === 'pointerup' && Math.abs(this.offset) > (flick ? 0.035 : 0.15);
    this.animate(advance ? Math.sign(this.offset) : 0, true);
  }

  protected expand(event: MouseEvent) {
    if (!this.frame && (!event.detail || (!this.dragged && !this.handledTap)))
      void this.open(this.index());
  }

  protected async open(index: number): Promise<void> {
    await this.photoSwipe.open(this.allImages(), index, attachLiquidViewer);
  }
}
