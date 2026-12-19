import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

export const HEART_PATH =
  'M12 21.2c-.3 0-.6-.1-.8-.3C7.6 17.9 2.5 13.9 2.5 9c0-2.9 2.2-5.2 5-5.2 1.8 0 3.4.9 4.5 2.4 1.1-1.5 2.7-2.4 4.5-2.4 2.8 0 5 2.3 5 5.2 0 4.9-5.1 8.9-8.7 11.9-.2.2-.5.3-.8.3z';

interface Unit {
  x: number;
  y: number;
}

/**
 * Ubica exactamente `goal` unidades dentro de un corazón y las ordena desde la punta hacia
 * arriba, del centro hacia afuera. La unidad i representa la posición i + 1 del mural.
 */
export function heartUnits(goal: number): { units: Unit[]; step: number } {
  // Perfil de la campaña, de arriba hacia abajo. El hueco separa los dos lóbulos.
  const widths = [
    10, 18, 24, 28, 32, 34, 36, 36, 37, 37, 37, 37, 36, 36, 35, 34, 33, 32,
    31, 29, 28, 26, 24, 22, 20, 18, 16, 15, 13, 11, 9, 7, 5, 3, 1,
  ];
  const gaps = [13, 9, 6, 4, 2, 1];
  if (goal === widths.reduce((sum, count) => sum + count, 0)) {
    const units: Unit[] = [];
    for (let row = widths.length - 1; row >= 0; row--) {
      const count = widths[row];
      const y = -row * 0.94;
      if (count % 2) units.push({ x: 0, y });
      for (let i = 0; i < Math.floor(count / 2); i++) {
        const x = i + (count % 2 ? 1 : 0.5) + (gaps[row] ?? 0) / 2;
        units.push({ x: -x, y }, { x, y });
      }
    }
    return { units, step: 1 };
  }
  const f = (x: number, y: number) => (x * x + y * y - 1) ** 3 - x * x * y ** 3;
  for (let cols = 8; cols < 400; cols++) {
    const step = 2.7 / cols;
    const points: (Unit & { v: number })[] = [];
    for (let row = 0; ; row++) {
      const y = 1.3 - row * step * 0.88;
      if (y < -1.1) break;
      for (let x = -1.35 + (row % 2 ? step / 2 : 0); x <= 1.35; x += step) {
        const v = f(x, y);
        if (v <= 0) points.push({ x, y, v });
      }
    }
    if (points.length >= goal) {
      const kept = points.sort((a, b) => a.v - b.v).slice(0, goal);
      kept.sort((a, b) => a.y - b.y || Math.abs(a.x) - Math.abs(b.x));
      return { units: kept, step };
    }
  }
  return { units: [], step: 0 };
}

@Component({
  selector: 'app-heart-mosaic',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.complete]': 'complete()' },
  template: `
    <span class="ripple" aria-hidden="true"></span>
    <canvas #canvas role="img" [attr.aria-label]="label()" (click)="pick($event)"></canvas>
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      --mosaic-on: var(--color-accent);
      --mosaic-off: var(--color-surface-strong);
    }
    canvas {
      position: relative;
      display: block;
      width: 100%;
      aspect-ratio: 1 / 0.92;
      cursor: pointer;
      touch-action: manipulation;
      transform-origin: 50% 55%;
    }
    .ripple {
      position: absolute;
      inset: 6% 4% 4%;
      background: var(--mosaic-on);
      opacity: 0;
      mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12%2021.2c-.3%200-.6-.1-.8-.3C7.6%2017.9%202.5%2013.9%202.5%209c0-2.9%202.2-5.2%205-5.2%201.8%200%203.4.9%204.5%202.4%201.1-1.5%202.7-2.4%204.5-2.4%202.8%200%205%202.3%205%205.2%200%204.9-5.1%208.9-8.7%2011.9-.2.2-.5.3-.8.3z'/%3E%3C/svg%3E")
        center / contain no-repeat;
      transform-origin: 50% 55%;
    }
    :host::before {
      content: '';
      position: absolute;
      inset: 0;
      pointer-events: none;
      background: radial-gradient(ellipse at 50% 42%, var(--mosaic-on), transparent 66%);
      opacity: 0.09;
    }
    @media (prefers-reduced-motion: no-preference) {
      :host(:not(.complete)) {
        transform-origin: 50% 52%;
        animation: heartbeat 4s ease-in-out infinite;
      }
      :host(:not(.complete))::before {
        animation: glow 4s ease-in-out infinite;
      }
      :host(:not(.complete):hover), :host(:not(.complete):hover)::before {
        animation-play-state: paused;
      }
    }
    @keyframes heartbeat {
      0%, 33%, 100% { transform: scale(1); }
      7% { transform: scale(1.026); }
      14% { transform: scale(0.998); }
      21% { transform: scale(1.016); }
    }
    @keyframes glow {
      0%, 38%, 100% { opacity: 0.09; }
      8% { opacity: 0.22; }
      15% { opacity: 0.12; }
      23% { opacity: 0.18; }
    }
    canvas.settle {
      animation: lubdub 1.3s ease-in-out 1;
    }
    :host(.complete) canvas {
      animation: lubdub 1.6s ease-in-out infinite;
    }
    :host(.complete) .ripple {
      animation: ripple 1.6s ease-out infinite;
    }
    :host(:not(.complete)), :host(:not(.complete))::before,
    :host(.complete) canvas, :host(.complete) .ripple {
      animation-play-state: var(--mural-play, running);
    }
    @keyframes lubdub {
      0%,
      45%,
      100% {
        transform: scale(1);
      }
      12% {
        transform: scale(1.045);
      }
      24% {
        transform: scale(0.995);
      }
      34% {
        transform: scale(1.03);
      }
    }
    @keyframes ripple {
      0% {
        opacity: 0.22;
        transform: scale(0.96);
      }
      70%,
      100% {
        opacity: 0;
        transform: scale(1.22);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      canvas,
      .ripple {
        animation: none !important;
      }
    }
  `,
})
export class HeartMosaicComponent {
  readonly goal = input.required<number>();
  readonly filled = input.required<number>();
  readonly pickPosition = output<number>();

  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly ready = signal(false);
  private readonly layout = computed(() => heartUnits(this.goal()));
  private readonly target = computed(() => Math.max(0, Math.min(this.filled(), this.goal())));
  protected readonly complete = computed(() => this.goal() > 0 && this.filled() >= this.goal());
  protected readonly label = computed(
    () => `Mosaico de ${this.goal()} corazones: ${this.target()} completos.`,
  );

  private shown = 0;
  private frame = 0;
  private positions: [number, number][] = [];
  private size = 0;
  private silhouettes: Path2D[] = [];
  private readonly path = typeof Path2D === 'undefined' ? null : new Path2D(HEART_PATH);

  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      const resize =
        typeof ResizeObserver === 'undefined'
          ? null
          : new ResizeObserver(() => {
              this.measure();
              this.draw(this.shown);
            });
      resize?.observe(this.canvas().nativeElement);
      // El sitio cambia de tema con la clase `dark` en <html>.
      const theme = new MutationObserver(() => this.draw(this.shown));
      theme.observe(this.document.documentElement, { attributes: true, attributeFilter: ['class'] });
      destroy.onDestroy(() => {
        resize?.disconnect();
        theme.disconnect();
        cancelAnimationFrame(this.frame);
      });
      this.measure();
      this.ready.set(true);
    });
    effect(() => {
      if (!this.ready()) return;
      this.layout();
      const target = this.target();
      untracked(() => {
        this.measure();
        this.animateTo(target);
      });
    });
  }

  protected pick(event: MouseEvent) {
    const canvas = this.canvas().nativeElement;
    const rect = canvas.getBoundingClientRect();
    // El latido escala el elemento, pero las posiciones se guardan en píxeles sin escalar.
    const x = (event.clientX - rect.left) * canvas.clientWidth / rect.width;
    const y = (event.clientY - rect.top) * canvas.clientHeight / rect.height;
    let best = -1;
    let distance = Infinity;
    this.positions.forEach(([px, py], index) => {
      const d = (px - x) ** 2 + (py - y) ** 2;
      if (d < distance) {
        distance = d;
        best = index;
      }
    });
    if (best >= 0 && distance <= (this.size * 1.5) ** 2) this.pickPosition.emit(best + 1);
  }

  private measure() {
    const canvas = this.canvas().nativeElement;
    const width = canvas.clientWidth;
    if (!width) return;
    const height = width * 0.92;
    const ratio = Math.min(2, this.document.defaultView?.devicePixelRatio || 1);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    canvas.getContext('2d')?.setTransform(ratio, 0, 0, ratio, 0, 0);
    const { units, step } = this.layout();
    if (!units.length) {
      this.silhouettes = [];
      this.positions = [];
      return;
    }
    const xs = units.map((u) => u.x);
    const ys = units.map((u) => u.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const pad = width * 0.04;
    const scale = Math.min((width - pad * 2) / (maxX - minX), (height - pad * 2) / (maxY - minY));
    const offsetX = (width - (maxX - minX) * scale) / 2;
    const offsetY = (height - (maxY - minY) * scale) / 2;
    this.size = step * scale * 0.92;
    this.positions = units.map((u) => [
      offsetX + (u.x - minX) * scale,
      offsetY + (maxY - u.y) * scale,
    ]);
    // Guardar las figuras en coordenadas del mural para compartir un único degradado.
    const path = this.path;
    if (!path) return;
    const unitScale = this.size / 24;
    this.silhouettes = this.positions.map(([x, y]) => {
      const shape = new Path2D();
      const matrix = new DOMMatrix()
        .translate(x - this.size / 2, y - this.size / 2)
        .scale(unitScale);
      shape.addPath(path, matrix);
      return shape;
    });
  }

  private draw(count: number) {
    const canvas = this.canvas().nativeElement;
    const context = canvas.getContext('2d');
    if (!context || !this.path) return;
    const style = getComputedStyle(this.host);
    const on = style.getPropertyValue('--mosaic-on').trim();
    const base = style.getPropertyValue('--mosaic-off').trim();
    const off = context.createLinearGradient(0, 0, 0, canvas.clientHeight);
    off.addColorStop(0, 'color-mix(in srgb, ' + on + ' 34%, ' + base + ')');
    off.addColorStop(0.52, 'color-mix(in srgb, ' + on + ' 16%, ' + base + ')');
    off.addColorStop(1, base);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = on;
    this.silhouettes.forEach((shape, index) => {
      if (index === count) context.fillStyle = off;
      context.fill(shape);
    });
  }

  private animateTo(target: number) {
    cancelAnimationFrame(this.frame);
    const from = Math.min(this.shown, target);
    const reduce =
      this.document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true;
    if (reduce || from === target) {
      this.shown = target;
      this.draw(target);
      return;
    }
    const start = performance.now();
    const duration = Math.min(1500, 500 + (target - from) * 2);
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      this.shown = Math.round(from + (target - from) * (1 - (1 - t) ** 3));
      this.draw(this.shown);
      if (t < 1) this.frame = requestAnimationFrame(tick);
      else this.settle();
    };
    this.frame = requestAnimationFrame(tick);
  }

  // Un latido al terminar de llenarse; al completar la meta late en bucle por CSS.
  private settle() {
    if (this.complete()) return;
    const canvas = this.canvas().nativeElement;
    canvas.classList.remove('settle');
    void canvas.offsetWidth;
    canvas.classList.add('settle');
  }
}
