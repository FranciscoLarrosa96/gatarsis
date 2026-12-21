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
  signal,
  untracked,
} from '@angular/core';
import { HEART_PATH } from './campaign-heart-mosaic.component';

export interface RoadMilestone {
  target: number;
  label: string;
}

const firstLabel = 'Los primeros latidos';
const middleLabels = [
  'Tomamos impulso',
  'Late más fuerte',
  'Sumamos latidos',
  'Cada vez somos más',
  'Más cerca de la meta',
];
const lastLabels = ['La recta final', 'Un deseo hecho realidad'];

/** Paso redondo (1, 2, 2,5 o 5 por potencia de 10) que deja unas ocho paradas. */
function roundStep(goal: number) {
  const raw = goal / 8;
  const power = 10 ** Math.floor(Math.log10(Math.max(1, raw)));
  return [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= raw * 0.85) ?? power * 10;
}

/**
 * Hitos en números redondos y la meta como última parada. Un múltiplo demasiado
 * cerca de la meta se omite para que no se pisen (para 850: 100 a 700 y 850).
 */
export function roadMilestones(goal: number): RoadMilestone[] {
  if (goal <= 0) return [];
  const step = Math.max(1, Math.round(roundStep(goal)));
  const targets: number[] = [];
  for (let target = step; goal - target > step / 2; target += step) targets.push(target);
  targets.push(goal);
  return targets.map((target, index) => {
    const fromEnd = targets.length - 1 - index;
    const label =
      fromEnd < lastLabels.length && index > 0
        ? lastLabels[lastLabels.length - 1 - fromEnd]
        : index === 0
          ? firstLabel
          : middleLabels[(index - 1) % middleLabels.length];
    return { target, label };
  });
}

interface Track {
  width: number;
  height: number;
  d: string;
  at: (ratio: number) => [number, number];
}

/** Muestrea una curva y permite ubicar puntos por fracción de su largo real. */
function track(width: number, height: number, curve: (t: number) => [number, number]): Track {
  const points = Array.from({ length: 241 }, (_, i) => curve(i / 240));
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    lengths.push(lengths[i - 1] + Math.hypot(x1 - x0, y1 - y0));
  }
  const total = lengths[lengths.length - 1];
  const at = (ratio: number): [number, number] => {
    const goal = Math.max(0, Math.min(1, ratio)) * total;
    let i = lengths.findIndex((length) => length >= goal);
    if (i <= 0) i = 1;
    const span = lengths[i] - lengths[i - 1] || 1;
    const k = (goal - lengths[i - 1]) / span;
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    return [((x0 + (x1 - x0) * k) / width) * 100, ((y0 + (y1 - y0) * k) / height) * 100];
  };
  const d = points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
  return { width, height, d, at };
}

const wide = track(1000, 110, (t) => [45 + t * 910, 55 + 31 * Math.sin(t * Math.PI * 4)]);

@Component({
  selector: 'app-campaign-road',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './campaign-road.component.html',
  styleUrl: './campaign-road.component.css',
})
export class CampaignRoadComponent {
  readonly goal = input.required<number>();
  readonly hearts = input.required<number>();

  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly heartPath = HEART_PATH;
  /** Fracción del camino dibujada; se anima hasta el progreso real al entrar en pantalla. */
  protected readonly shown = signal(0);
  private readonly visible = signal(false);
  private frame = 0;

  private readonly ratio = computed(() =>
    this.goal() > 0 ? Math.min(1, this.hearts() / this.goal()) : 0,
  );
  protected readonly stones = computed(() => {
    const hearts = this.hearts();
    const all = roadMilestones(this.goal());
    const next = all.find((stone) => hearts < stone.target);
    return all.map((stone) => ({
      ...stone,
      reached: hearts >= stone.target,
      next: stone === next,
    }));
  });
  protected readonly nextStone = computed(() => this.stones().find((stone) => stone.next));

  private readonly layouts = computed(() => {
    const stones = this.stones();
    const height = Math.max(350, stones.length * 76);
    const tall = track(152, height, (t) => [
      104 + 17 * Math.sin(t * Math.PI * 4),
      36 + t * (height - 72),
    ]);
    return [
      { name: 'wide', track: wide },
      { name: 'tall', track: tall },
    ].map(({ name, track }) => ({
      name,
      track,
      nodes: stones.map((stone) => {
        const [x, y] = track.at(stone.target / this.goal());
        return { ...stone, x, y };
      }),
    }));
  });

  protected readonly scenes = computed(() =>
    this.layouts().map((layout) => ({ ...layout, cat: layout.track.at(this.shown()) })),
  );

  constructor() {
    const destroy = inject(DestroyRef);
    destroy.onDestroy(() => this.stopAnimation());
    afterNextRender(() => {
      if (typeof IntersectionObserver === 'undefined') {
        this.visible.set(true);
        return;
      }
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry?.isIntersecting) {
            this.visible.set(true);
            observer.disconnect();
          }
        },
        { threshold: 0.25 },
      );
      observer.observe(this.host);
      destroy.onDestroy(() => observer.disconnect());
    });
    effect(() => {
      if (!this.visible()) return;
      const target = this.ratio();
      untracked(() => this.animateTo(target));
    });
  }

  protected number(value: number) {
    return value.toLocaleString('es-AR');
  }

  private stopAnimation() {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private animateTo(target: number) {
    this.stopAnimation();
    const from = this.shown();
    const reduce =
      this.document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true;
    if (reduce || typeof requestAnimationFrame === 'undefined' || from === target) {
      this.shown.set(target);
      return;
    }
    const start = performance.now();
    const duration = 1600;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      this.shown.set(t === 1 ? target : from + (target - from) * (1 - (1 - t) ** 3));
      if (t < 1) this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }
}
