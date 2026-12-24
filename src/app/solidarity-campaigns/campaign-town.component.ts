import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  NgZone,
  viewChild,
} from '@angular/core';

/** Tope de ventanas dibujadas. Hasta esta meta, cada corazón tiene la suya. */
const MAX_WINDOWS = 1200;
const FLARE_MS = 1400;

interface Lamp {
  x: number;
  y: number;
  size: number;
}

function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mix(from: string, to: string, amount: number) {
  const channel = (color: string, at: number) => parseInt(color.slice(at, at + 2), 16);
  return (
    '#' +
    [1, 3, 5]
      .map((at) => {
        const start = channel(from, at);
        const value = Math.round(start + (channel(to, at) - start) * amount);
        return value.toString(16).padStart(2, '0');
      })
      .join('')
  );
}

/** Ventanas encendidas para el progreso dado. Con metas mayores al tope se reparte en proporción. */
export function litWindows(goal: number, filled: number): { total: number; lit: number } {
  const total = Math.min(MAX_WINDOWS, Math.max(0, Math.floor(goal)));
  const share = goal > 0 ? Math.max(0, Math.min(1, filled / goal)) : 0;
  return { total, lit: Math.floor(share * total + 1e-9) };
}

/** Orden estable en el que se prenden las ventanas: el corazón n siempre enciende la misma. */
export function windowOrder(total: number): number[] {
  const order = Array.from({ length: total }, (_, index) => index);
  const next = random(7);
  for (let i = total - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/**
 * Fondo del hero: las sierras de Tandil con la Piedra Movediza y un pueblo donde cada corazón
 * prende una ventana. El cielo amanece a medida que se acerca la meta. Es decorativo.
 *
 * El paisaje se dibuja en un canvas y solo se rehace al cambiar tamaño, tema o progreso. Otro
 * canvas, encima, anima estrellas, gatos y ventanas recién prendidas.
 *
 * Hay un fondo alternativo guardado para el futuro («Pelaje»): docs/ideas/fondo-pelaje/README.md
 */
@Component({
  selector: 'app-campaign-town',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `<canvas #scenery></canvas><canvas #motion></canvas>`,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      z-index: -1;
      overflow: hidden;
      pointer-events: none;
    }
    canvas {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
    }
    @media (prefers-reduced-motion: no-preference) {
      :host {
        animation: town-in 600ms ease-out both;
      }
      @keyframes town-in {
        from {
          opacity: 0;
        }
      }
    }
  `,
})
export class CampaignTownComponent {
  readonly goal = input.required<number>();
  readonly filled = input.required<number>();
  /** Posición del corazón elegido en el mural principal. Su ventana queda destacada. */
  readonly highlight = input<number | null>(null);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly document = inject(DOCUMENT);
  private readonly zone = inject(NgZone);
  private readonly scenery = viewChild.required<ElementRef<HTMLCanvasElement>>('scenery');
  private readonly motion = viewChild.required<ElementRef<HTMLCanvasElement>>('motion');

  private ready = false;
  private visible = false;
  private reduce = true;
  private dark = false;
  private width = 0;
  private height = 0;
  private frame = 0;
  private last = 0;
  private shown = 0;
  private from = 0;
  private started = 0;
  private lamps: Lamp[] = [];
  private stars: number[][] = [];
  private flares: { lamp: Lamp; at: number }[] = [];
  private state = { goal: 0, total: 0, lit: 0, dawn: 0, highlight: null as number | null };

  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(() => this.zone.runOutsideAngular(() => this.start(destroy)));
    effect(() => {
      const goal = this.goal();
      const { total, lit } = litWindows(goal, this.filled());
      const previous = this.state;
      this.state = {
        goal,
        total,
        lit,
        dawn: total ? lit / total : 0,
        highlight: this.highlight(),
      };
      if (!this.ready) return;
      if (previous.total !== total || previous.lit !== lit) {
        this.from = previous.total === total ? Math.min(this.shown, lit) : 0;
        this.zone.runOutsideAngular(() => {
          this.shown = this.from;
          this.started = performance.now();
          this.paint();
          this.resume();
        });
      } else {
        this.drawMotion(performance.now());
      }
    });
  }

  private start(destroy: DestroyRef) {
    const view = this.document.defaultView;
    if (!view || typeof Path2D === 'undefined' || typeof ResizeObserver === 'undefined') return;
    const media = view.matchMedia('(prefers-reduced-motion: reduce)');
    const root = this.document.documentElement;
    this.reduce = media.matches;
    this.dark = root.classList.contains('dark');

    const resize = new ResizeObserver(() => this.paint());
    resize.observe(this.host);
    const stage = this.stage();
    if (stage) resize.observe(stage);
    const theme = new MutationObserver(() => {
      if (this.dark === root.classList.contains('dark')) return;
      this.dark = !this.dark;
      this.paint();
    });
    theme.observe(root, { attributes: true, attributeFilter: ['class'] });
    const seen = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.resume();
    });
    seen.observe(this.host);
    const preference = () => {
      this.reduce = media.matches;
      this.paint();
      this.resume();
    };
    media.addEventListener('change', preference);
    this.document.addEventListener('visibilitychange', this.resume);

    destroy.onDestroy(() => {
      resize.disconnect();
      theme.disconnect();
      seen.disconnect();
      media.removeEventListener('change', preference);
      this.document.removeEventListener('visibilitychange', this.resume);
      cancelAnimationFrame(this.frame);
      this.visible = false;
    });
    this.ready = true;
    this.started = performance.now() + 350;
    this.paint();
  }

  private readonly resume = () => {
    cancelAnimationFrame(this.frame);
    if (this.reduce || !this.visible || this.document.hidden) return;
    const tick = (now: number) => {
      this.frame = requestAnimationFrame(tick);
      if (now - this.last < 32) return;
      this.last = now;
      this.lightUp(now);
      this.drawMotion(now);
    };
    this.frame = requestAnimationFrame(tick);
  };

  private stage() {
    return this.host.parentElement?.querySelector('.mosaic-stage') ?? null;
  }

  private context(canvas: HTMLCanvasElement) {
    const ratio = Math.min(1.5, this.document.defaultView?.devicePixelRatio || 1);
    canvas.width = Math.round(this.width * ratio);
    canvas.height = Math.round(this.height * ratio);
    const context = canvas.getContext('2d');
    context?.setTransform(ratio, 0, 0, ratio, 0, 0);
    return context;
  }

  private paint() {
    this.width = this.host.clientWidth;
    this.height = this.host.clientHeight;
    if (!this.width || !this.height) return;
    const context = this.context(this.scenery().nativeElement);
    if (!context) return;
    this.context(this.motion().nativeElement);
    this.drawScenery(context);
    if (this.reduce) this.shown = this.state.lit;
    this.lamps.slice(0, this.shown).forEach((lamp) => this.drawLamp(context, lamp));
    this.flares = [];
    this.drawMotion(performance.now());
  }

  private lightUp(now: number) {
    const { lit } = this.state;
    if (this.shown >= lit || now < this.started) return;
    const duration = Math.min(2400, 500 + (lit - this.from) * 9);
    const progress = Math.min(1, (now - this.started) / duration);
    const next = Math.round(this.from + (lit - this.from) * (1 - (1 - progress) ** 2));
    const context = this.scenery().nativeElement.getContext('2d');
    if (!context) return;
    for (; this.shown < next; this.shown++) {
      const lamp = this.lamps[this.shown];
      if (!lamp) continue;
      this.drawLamp(context, lamp);
      this.flares.push({ lamp, at: now });
    }
  }

  private palette() {
    const { dawn } = this.state;
    return this.dark
      ? {
          sky: [
            mix('#120d1c', '#271a43', dawn),
            mix('#1d1530', '#4d3064', dawn),
            mix('#3a2856', '#c47d8f', dawn),
          ],
          hills: [
            mix('#30234a', '#5d3c68', dawn),
            mix('#261b3b', '#432c52', dawn),
            mix('#1c142c', '#2f1e3b', dawn),
          ],
          front: '#0d0915',
          houses: ['#2b1f40', '#191126'],
          off: '#372a4f',
          on: '#ffd08a',
          rim: '#8f72c9',
        }
      : {
          sky: [
            mix('#efeaf8', '#dcd3f3', dawn),
            mix('#f7f1f4', '#f6dfe0', dawn),
            mix('#fae9df', '#ffc9a8', dawn),
          ],
          hills: [mix('#ddd3ee', '#e6cbdf', dawn), mix('#d3c8e9', '#dac5e4', dawn), '#c9bce3'],
          front: '#4a3870',
          houses: ['#b8a8da', '#9682c2'],
          off: '#7a65aa',
          on: '#fff6d6',
          rim: '#a88ae0',
        };
  }

  private groundAt(x: number) {
    const { width, height } = this;
    return height - 26 - 24 * Math.exp(-(((x - width * 0.45) / (width * 0.24 + 90)) ** 2));
  }

  private drawScenery(c: CanvasRenderingContext2D) {
    const { width, height, dark } = this;
    const { total, dawn } = this.state;
    const colors = this.palette();
    const next = random(21);
    const small = width < 700;
    const scale = Math.min(1, 0.45 + width / 2200);

    // La sierra lejana sube hasta las cifras para que siempre se lean sobre un fondo parejo.
    const own = this.host.getBoundingClientRect();
    const caption = this.host.parentElement?.querySelector('figcaption')?.getBoundingClientRect();
    const horizon = Math.min(height - 225, caption ? caption.top - own.top - 24 : Infinity);

    const sky = c.createLinearGradient(0, 0, 0, horizon - 25);
    colors.sky.forEach((color, index) => sky.addColorStop([0, 0.55, 1][index], color));
    c.fillStyle = sky;
    c.fillRect(0, 0, width, height);

    // El corazón ilumina el cielo como una luna.
    const stage = this.stage()?.getBoundingClientRect();
    const size = stage?.width || width * 0.4;
    const moonX = stage ? stage.left - own.left + size / 2 : width * 0.67;
    const moonY = stage ? stage.top - own.top + stage.height * 0.45 : height * 0.35;
    const glow = c.createRadialGradient(moonX, moonY, 0, moonX, moonY, size * 1.05);
    const tone = dark ? '168,138,224' : '255,255,255';
    glow.addColorStop(0, `rgba(${tone},${dark ? 0.26 - dawn * 0.08 : 0.75})`);
    glow.addColorStop(1, `rgba(${tone},0)`);
    c.fillStyle = glow;
    c.fillRect(0, 0, width, height);

    this.stars = [];
    if (dark) {
      for (let i = 0; i < Math.min(190, width / 8); i++) {
        const x = next() * width;
        const y = next() ** 1.5 * (horizon - 155);
        const star = [x, y, 0.4 + next() * 0.8, next() * 6.3];
        if (Math.hypot(x - moonX, (y - moonY) * 1.05) > size * 0.54) this.stars.push(star);
      }
    }

    const ridge = (base: number, rise: number, phase: number, color: string, low: string) => {
      const at = (x: number) => {
        const q = x / 1500;
        return (
          base -
          rise *
            scale *
            (0.5 + 0.5 * Math.sin(q * 3.1 + phase)) *
            (0.65 + 0.35 * Math.sin(q * 7.3 + phase * 2)) -
          rise * 0.1 * Math.sin(q * 19 + phase) -
          rise * 0.035 * Math.sin(q * 47 + phase * 3)
        );
      };
      const fill = c.createLinearGradient(0, base - rise, 0, base + 90);
      fill.addColorStop(0, color);
      fill.addColorStop(1, low);
      c.fillStyle = fill;
      c.beginPath();
      c.moveTo(0, height);
      for (let x = 0; x <= width + 4; x += 4) c.lineTo(x, at(x));
      c.lineTo(width + 4, height);
      c.fill();
      return at;
    };
    const [far, middle, near] = colors.hills;
    const crest = ridge(horizon, 165, 4.4, far, middle);

    // Piedra Movediza. La sierra se vuelve a dibujar para enterrar su apoyo.
    const rockX = width * (small ? 0.86 : 0.875);
    const rockScale = 0.55 + 0.35 * scale;
    c.save();
    c.translate(rockX, crest(rockX) + 3);
    c.scale(rockScale, rockScale);
    c.fillStyle = far;
    c.fill(new Path2D('M-70 26L-52 -2L-30 -9L-22 -17L16 -18L25 -12L29 6L52 14L66 34Z'));
    c.fill(
      new Path2D(
        'M0 -17L-19 -25L-37 -39L-42 -50L-35 -61L-17 -68L9 -70L30 -64L42 -53L41 -41L29 -28L14 -17Z',
      ),
    );
    c.globalAlpha = 0.4;
    c.fillStyle = near;
    c.fill(new Path2D('M0 -17L-19 -25L-37 -39L-42 -50L-24 -43L2 -39L41 -41L29 -28L14 -17Z'));
    c.restore();
    ridge(horizon, 165, 4.4, far, middle);
    ridge(height - 190, 95, 1.2, middle, near);
    ridge(height - 150, 46, 2.9, near, colors.houses[1]);

    // Dos ventanas por casa.
    const count = Math.ceil(total / 2);
    const rows = small ? 10 : width < 1200 ? 7 : 5;
    const perRow = Math.max(1, Math.ceil(count / rows));
    const lot = width / perRow;
    const pane = Math.max(1.5, Math.min(3.6, lot * 0.13));
    const houses = Array.from({ length: count }, (_, i) => [
      ((i % perRow) + next() * 1.1) * lot,
      (Math.floor(i / perRow) + next() * 1.3) / (rows + 0.3),
    ]).sort((a, b) => a[1] - b[1]);
    const windows: Lamp[] = [];
    c.fillStyle = colors.off;
    for (const [x, depth] of houses) {
      const w = lot * (0.6 + next() * 0.5);
      const h = Math.min(20, lot * 0.62) * (0.75 + next() * 0.65);
      const y = height - 143 + depth * 84 + Math.sin(x / 210) * 7;
      c.fillStyle = mix(
        colors.houses[0],
        colors.houses[1],
        Math.min(1, depth * 0.8 + next() * 0.2),
      );
      c.beginPath();
      c.moveTo(x, y + 18);
      c.lineTo(x, y - h);
      if (next() < 0.6) c.lineTo(x + w / 2, y - h - w * 0.26);
      c.lineTo(x + w, y - h);
      c.lineTo(x + w, y + 18);
      c.fill();
      if (next() < 0.22) {
        c.fillStyle = mix(colors.houses[1], near, 0.5);
        c.beginPath();
        c.ellipse(x + w + lot * 0.1, y - h * 0.4, lot * 0.17, h * 0.75, 0, 0, 7);
        c.fill();
      }
      for (const side of [0.2, 0.62]) {
        // Las casas del borde pueden quedar cortadas; su ventana se corre hacia adentro.
        const lampX = Math.max(2, Math.min(width - pane - 2, x + w * side));
        windows.push({ x: lampX, y: y - h * 0.72, size: pane });
      }
    }
    windows.length = Math.min(windows.length, total);
    c.fillStyle = colors.off;
    for (const lamp of windows) c.fillRect(lamp.x, lamp.y, pane, pane * 1.25);
    this.lamps = windowOrder(total).map((index) => windows[index]);

    c.fillStyle = c.strokeStyle = colors.front;
    c.beginPath();
    c.moveTo(0, height);
    for (let x = 0; x <= width + 4; x += 4) c.lineTo(x, this.groundAt(x));
    c.lineTo(width + 4, height);
    c.fill();
    c.lineWidth = 1.4;
    for (let x = 0; x < width; x += 3 + next() * 7) {
      const y = this.groundAt(x) + 2;
      const h = 3 + next() * 9;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + 1, y - h * 0.6, x + (next() - 0.35) * 8, y - h);
      c.stroke();
    }
  }

  private halo(c: CanvasRenderingContext2D, lamp: Lamp, radius: number, alpha: number) {
    const x = lamp.x + lamp.size / 2;
    const y = lamp.y + lamp.size / 2;
    const tone = this.dark ? '255,190,110' : '255,250,225';
    const glow = c.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, `rgba(${tone},${alpha})`);
    glow.addColorStop(1, `rgba(${tone},0)`);
    c.fillStyle = glow;
    c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  private drawLamp(c: CanvasRenderingContext2D, lamp: Lamp) {
    this.halo(c, lamp, lamp.size * (this.dark ? 4.5 : 3), this.dark ? 0.36 : 0.5);
    c.fillStyle = this.dark ? '#ffd08a' : '#fff6d6';
    c.fillRect(lamp.x, lamp.y, lamp.size, lamp.size * 1.25);
  }

  private drawMotion(now: number) {
    const c = this.motion().nativeElement.getContext('2d');
    if (!c || !this.width) return;
    const { width, height } = this;
    const { dawn, highlight, goal, total, lit } = this.state;
    const colors = this.palette();
    const t = this.reduce ? 0 : now / 1000;
    c.clearRect(0, 0, width, height);

    c.fillStyle = '#e9defc';
    for (const [x, y, radius, phase] of this.stars) {
      c.globalAlpha = (1 - dawn * 0.8) * (0.35 + 0.3 * Math.sin(t * 0.7 + phase));
      c.beginPath();
      c.arc(x, y, radius, 0, 7);
      c.fill();
    }
    c.globalAlpha = 1;

    this.flares = this.flares.filter(({ at }) => now - at < FLARE_MS);
    for (const { lamp, at } of this.flares) {
      const fade = 1 - (now - at) / FLARE_MS;
      this.halo(c, lamp, lamp.size * (5 + 5 * fade), 0.7 * fade);
    }
    if (highlight && total === goal && highlight <= lit) {
      const lamp = this.lamps[highlight - 1];
      if (lamp) {
        this.halo(c, lamp, lamp.size * 9, 0.75 + 0.2 * Math.sin(t * 2.2));
        c.fillStyle = '#fffdf2';
        c.fillRect(lamp.x - 1, lamp.y - 1, lamp.size + 2, lamp.size * 1.25 + 2);
      }
    }

    const small = width < 700;
    const scale = small ? 0.66 : 0.92;
    const catX = width * (small ? 0.4 : 0.445);
    const kittenX = catX + scale * 82;
    const glance = Math.max(0, Math.sin(t * 0.45) - 0.8) * 1.2;
    this.drawCat(c, catX, scale, Math.sin(t * 0.9), 0.13, colors);
    this.drawCat(c, kittenX, scale * 0.62, Math.sin(t * 1.6 + 2) * 1.2, 0.16 - glance, colors);
  }

  /** Gato sentado de espaldas, mirando al corazón. */
  private drawCat(
    c: CanvasRenderingContext2D,
    x: number,
    scale: number,
    sway: number,
    tilt: number,
    colors: { front: string; rim: string },
  ) {
    const body = new Path2D(
      'M-31 2C-46 -16 -40 -48 -25 -68C-19 -77 -18 -85 -18 -96L18 -96C18 -85 19 -77 25 -68C40 -48 46 -16 31 2Z',
    );
    const head = new Path2D(
      'M-24 -12C-26 -24 -26 -38 -23 -44C-21 -46 -12 -37 -8 -33C-3 -35 3 -35 8 -33C12 -37 21 -46 23 -44C26 -38 26 -24 24 -12C21 2 10 8 0 8C-10 8 -21 2 -24 -12Z',
    );
    c.save();
    c.translate(x, this.groundAt(x) + 3);
    c.scale(scale, scale);
    c.fillStyle = c.strokeStyle = colors.front;
    c.lineCap = 'round';
    c.lineWidth = 11;
    c.beginPath();
    c.moveTo(-20, -7);
    c.bezierCurveTo(-52, -2, -70, -8, -68 - sway * 4, -32);
    c.bezierCurveTo(-66 - sway * 6, -48, -80 - sway * 12, -52, -84 - sway * 14, -42);
    c.stroke();
    c.fill(body);

    // La luz del corazón marca el borde derecho.
    c.strokeStyle = colors.rim;
    c.lineWidth = 3;
    c.save();
    c.clip(body);
    c.beginPath();
    c.moveTo(18, -90);
    c.bezierCurveTo(18, -84, 19, -77, 25, -68);
    c.bezierCurveTo(40, -48, 46, -16, 31, 2);
    c.stroke();
    c.restore();

    c.translate(0, -94);
    c.rotate(tilt);
    c.fill(head);
    c.clip(head);
    c.translate(-2, 1.5);
    c.stroke(head);
    c.restore();
  }
}
