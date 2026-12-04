import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  NgZone,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { ThemeService } from '../../../core/services/theme.service';
import {
  ReflectiveRenderer,
  ReflectiveSettings,
  clamp,
  createReflectiveRenderer,
  parseColor,
} from './reflective-card.renderer';

const INTRO_MS = 1400;
const FADE_SECONDS = 0.35;
// Tope propio por debajo del límite de contextos WebGL de los navegadores (~16).
const MAX_ACTIVE_CONTEXTS = 12;
let activeContexts = 0;

interface Axis {
  p: number;
  v: number;
  target: number;
}

/**
 * Placa metálica con reflejo WebGL, inclinación 3D y brillo que sigue al puntero.
 * El contenido proyectado se dibuja encima. `envSrc` es la imagen que refleja el
 * metal (por ejemplo, la foto del producto); si no puede leerse por CORS, la placa
 * queda con el reflejo neutro del estudio.
 */
@Component({
  selector: 'app-reflective-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'reflective-card',
    '[class.reflective-card--dark]': 'isDark()',
    '[style.--rc-radius.px]': 'radiusPx()',
  },
  template: `
    <div #body class="reflective-card__body">
      <div class="reflective-card__content">
        <ng-content />
      </div>
      <span class="reflective-card__rim" aria-hidden="true"></span>
    </div>
  `,
  styles: `
    :host {
      --rc-base: #e7e5ee;
      --rc-shadow:
        0 22px 44px -22px rgba(48, 30, 82, 0.34), 0 6px 16px -10px rgba(48, 30, 82, 0.18);
      --rc-rim: rgba(48, 30, 82, 0.1);
      --rc-rim-highlight: rgba(255, 255, 255, 0.8);
      position: relative;
      display: block;
      box-sizing: border-box;
      max-width: 100%;
      perspective: 900px;
      touch-action: pan-y;
    }

    :host(.reflective-card--dark) {
      --rc-base: #1d1a24;
      --rc-shadow: 0 22px 44px -20px rgba(0, 0, 0, 0.8), 0 6px 16px -8px rgba(0, 0, 0, 0.5);
      --rc-rim: rgba(255, 255, 255, 0.08);
      --rc-rim-highlight: rgba(255, 255, 255, 0.12);
    }

    .reflective-card__body {
      position: relative;
      box-sizing: border-box;
      width: 100%;
      height: 100%;
      overflow: hidden;
      border-radius: var(--rc-radius);
      background: var(--rc-base);
      box-shadow: var(--rc-shadow);
      transform: rotateX(var(--rc-rotate-x, 0deg)) rotateY(var(--rc-rotate-y, 0deg));
      isolation: isolate;
      will-change: transform;
    }

    .reflective-card__content {
      position: relative;
      z-index: 1;
      box-sizing: border-box;
      height: 100%;
      padding: var(--rc-pad, 1rem);
    }

    .reflective-card__rim {
      position: absolute;
      inset: 0;
      z-index: 2;
      border-radius: inherit;
      box-shadow:
        inset 0 0 0 1px var(--rc-rim),
        inset 0 1px 0 var(--rc-rim-highlight);
      pointer-events: none;
    }
  `,
})
export class ReflectiveCardComponent {
  readonly envSrc = input<string | null | undefined>(null);
  readonly tint = input('#ffffff');
  readonly metalness = input(1);
  readonly roughness = input(0.3);
  readonly blurStrength = input(6);
  readonly grayscale = input(1);
  readonly warp = input(0.6);
  readonly warpScale = input(1);
  readonly shine = input(1);
  readonly bevel = input(3);
  readonly glare = input(0.5);
  readonly enableTilt = input(true);
  readonly tiltStrength = input(12);
  readonly intro = input(true);
  readonly radius = input(24);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly zone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);
  private readonly theme = inject(ThemeService);

  private readonly body = viewChild.required<ElementRef<HTMLDivElement>>('body');

  readonly isDark = this.theme.isDark;
  readonly radiusPx = computed(() => Math.max(0, this.radius()));

  private readonly settings = computed<
    ReflectiveSettings & { enableTilt: boolean; tiltStrength: number; glare: number }
  >(() => {
    const [r, g, b] = parseColor(this.tint()).map((channel) => Math.pow(channel, 2.2));
    return {
      tint: [r, g, b],
      metalness: clamp(this.metalness(), 0, 1),
      roughness: clamp(this.roughness(), 0, 1),
      blurStrength: clamp(this.blurStrength(), 0, 40),
      grayscale: clamp(this.grayscale(), 0, 1),
      warp: clamp(this.warp(), 0, 2),
      warpScale: clamp(this.warpScale(), 0.2, 4),
      shine: clamp(this.shine(), 0, 3),
      bevel: clamp(this.bevel(), 0, 16),
      glare: clamp(this.glare(), 0, 1),
      enableTilt: this.enableTilt(),
      tiltStrength: clamp(this.tiltStrength(), 0, 30),
      radius: this.radiusPx(),
      theme: this.isDark() ? 0 : 1,
    };
  });

  private wake: () => void = () => {};
  private loadEnv: (src: string | null | undefined) => void = () => {};

  constructor() {
    effect(() => {
      this.settings();
      this.wake();
    });
    effect(() => {
      const src = this.envSrc();
      this.loadEnv(src);
    });

    afterNextRender(() => {
      this.zone.runOutsideAngular(() => this.start());
    });
  }

  private start(): void {
    const root = this.host.nativeElement;
    const body = this.body().nativeElement;
    if (
      typeof ResizeObserver === 'undefined' ||
      typeof IntersectionObserver === 'undefined' ||
      typeof WebGL2RenderingContext === 'undefined'
    ) {
      // Sin WebGL2 (o en jsdom) queda la placa estática de CSS.
      return;
    }
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    // El canvas y su contexto WebGL existen solo mientras la card está cerca de la
    // pantalla: los navegadores admiten pocos contextos por página y una grilla
    // de cards los agotaría.
    let canvas: HTMLCanvasElement | null = null;
    let renderer: ReflectiveRenderer | null = null;
    const x: Axis = { p: 0, v: 0, target: 0 };
    const y: Axis = { p: 0, v: 0, target: 0 };
    const light = { p: 0, target: 0 };
    const pointer = { x: 0, y: 0 };
    const size = { width: body.offsetWidth, height: body.offsetHeight, scale: 1 };
    const source = { ready: false, width: 0, height: 0, mix: 0 };
    let envImage: HTMLImageElement | null = null;
    let slowUntil = 0;
    let touchId: number | null = null;
    let raf = 0;
    let last = 0;
    let near = false;
    let pageVisible = document.visibilityState !== 'hidden';
    let envKey = '';
    let envFresh = false;
    let resizePending = false;
    let loadToken = 0;

    const angleFor = () => {
      const s = this.settings();
      return s.enableTilt && !reduced ? s.tiltStrength : 0;
    };

    const write = () => {
      const angle = angleFor();
      root.style.setProperty('--rc-rotate-x', `${(y.p * angle).toFixed(3)}deg`);
      root.style.setProperty('--rc-rotate-y', `${(-x.p * angle).toFixed(3)}deg`);
    };

    const applyResize = () => {
      size.width = body.offsetWidth;
      size.height = body.offsetHeight;
      size.scale = Math.min(window.devicePixelRatio || 1, 2);
      if (!canvas) return;
      const w = Math.max(1, Math.round(size.width * size.scale));
      const h = Math.max(1, Math.round(size.height * size.scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      envFresh = true;
    };

    const uploadEnv = () => {
      source.ready = false;
      envFresh = true;
      if (!renderer || !envImage) return;
      if (!renderer.upload(envImage)) return;
      source.width = envImage.naturalWidth;
      source.height = envImage.naturalHeight;
      source.ready = source.width > 0 && source.height > 0;
    };

    const frame = (now: number) => {
      raf = 0;
      if (resizePending) {
        resizePending = false;
        applyResize();
      }
      if (!renderer) return;
      const dt = Math.min(0.05, (now - last) / 1000 || 0);
      last = now;
      const slow = now < slowUntil;
      // Resorte casi crítico: sigue al puntero sin rebote ni latigazo al entrar.
      const stiffness = slow ? 24 : 60;
      const damping = slow ? 9 : 14;
      const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
      const h = dt / steps;
      for (let i = 0; i < steps; i++) {
        for (const axis of [x, y]) {
          axis.v += (stiffness * (axis.target - axis.p) - damping * axis.v) * h;
          axis.p += axis.v * h;
        }
      }
      const tau = light.target > light.p ? 0.28 : slow ? 0.9 : 0.45;
      light.p += (light.target - light.p) * (1 - Math.exp(-dt / tau));

      const moving =
        Math.abs(x.target - x.p) > 0.0005 ||
        Math.abs(y.target - y.p) > 0.0005 ||
        Math.abs(x.v) > 0.0005 ||
        Math.abs(y.v) > 0.0005 ||
        Math.abs(light.target - light.p) > 0.002;
      if (!moving) {
        x.p = x.target;
        y.p = y.target;
        x.v = 0;
        y.v = 0;
        light.p = light.target;
      }
      write();

      const targetMix = source.ready ? 1 : 0;
      const before = source.mix;
      source.mix += (targetMix - source.mix) * (1 - Math.exp(-dt / FADE_SECONDS));
      if (Math.abs(targetMix - source.mix) < 0.002) source.mix = targetMix;
      if (source.mix !== before) envFresh = true;
      const fading = source.mix !== targetMix;

      const s = this.settings();
      const key = `${s.blurStrength}|${s.roughness}|${size.width}|${size.height}|${size.scale}`;
      if (key !== envKey) {
        envKey = key;
        envFresh = true;
      }
      if (envFresh && source.ready) {
        renderer.renderEnv({
          width: size.width,
          height: size.height,
          scale: size.scale,
          blur: s.blurStrength,
          roughness: s.roughness,
          source,
        });
      }
      envFresh = false;
      const angle = angleFor() * (Math.PI / 180);
      renderer.renderPlate({
        width: size.width,
        height: size.height,
        rotateX: y.p * angle,
        rotateY: -x.p * angle,
        capture: source.mix,
        glare: s.glare * light.p,
        pointerX: pointer.x,
        pointerY: pointer.y,
        settings: s,
      });

      if ((moving || fading) && pageVisible) raf = requestAnimationFrame(frame);
    };

    const wake = () => {
      if (raf || !renderer || !pageVisible) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    this.wake = wake;

    const onLost = (event: Event) => {
      // Si el navegador reclama el contexto, la card vuelve a la placa de CSS.
      event.preventDefault();
      deactivate();
    };

    const activate = () => {
      if (renderer || activeContexts >= MAX_ACTIVE_CONTEXTS) return;
      const element = document.createElement('canvas');
      element.className = 'reflective-card__canvas';
      element.style.cssText =
        'position:absolute;inset:0;display:block;width:100%;height:100%;pointer-events:none';
      element.setAttribute('aria-hidden', 'true');
      const created = createReflectiveRenderer(element);
      if (!created) return;
      activeContexts++;
      canvas = element;
      renderer = created;
      canvas.addEventListener('webglcontextlost', onLost);
      body.prepend(canvas);
      envKey = '';
      source.mix = 0;
      resizePending = true;
      uploadEnv();
      wake();
    };

    const deactivate = () => {
      if (!renderer || !canvas) return;
      cancelAnimationFrame(raf);
      raf = 0;
      renderer.dispose();
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
      canvas.remove();
      canvas = null;
      renderer = null;
      source.ready = false;
      activeContexts--;
    };

    const loadEnv = (src: string | null | undefined) => {
      const token = ++loadToken;
      envImage = null;
      uploadEnv();
      wake();
      if (!src) return;
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.decoding = 'async';
      image.onload = () => {
        if (token !== loadToken) return;
        envImage = image;
        uploadEnv();
        wake();
      };
      image.src = src;
    };
    this.loadEnv = loadEnv;

    const aim = (nx: number, ny: number, on = true) => {
      x.target = clamp(nx, -1, 1);
      y.target = clamp(ny, -1, 1);
      light.target = on ? 1 : 0;
      slowUntil = 0;
      if (on && near) activate();
      wake();
    };

    const aimAt = (event: PointerEvent) => {
      const rect = root.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((event.clientY - rect.top) / rect.height) * 2 - 1;
      pointer.x = nx * size.width * 0.5;
      pointer.y = ny * size.height * 0.5;
      aim(nx, ny);
    };

    const release = () => aim(0, 0, false);
    const onEnter = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') aimAt(event);
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' || event.pointerId === touchId) aimAt(event);
    };
    const onLeave = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') release();
    };
    const onDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') return;
      touchId = event.pointerId;
      aimAt(event);
    };
    const onUp = (event: PointerEvent) => {
      if (event.pointerId !== touchId) return;
      touchId = null;
      release();
    };

    root.addEventListener('pointerenter', onEnter);
    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerleave', onLeave);
    root.addEventListener('pointerdown', onDown);
    root.addEventListener('pointerup', onUp);
    root.addEventListener('pointercancel', onUp);

    const resizeObserver = new ResizeObserver(() => {
      resizePending = true;
      wake();
    });
    resizeObserver.observe(body);
    resizePending = true;

    const intersection = new IntersectionObserver(
      (entries) => {
        near = entries.some((entry) => entry.isIntersecting);
        if (near) activate();
        else deactivate();
      },
      { rootMargin: '160px 0px' },
    );
    intersection.observe(root);

    const onVisibility = () => {
      pageVisible = document.visibilityState !== 'hidden';
      wake();
    };
    document.addEventListener('visibilitychange', onVisibility);

    if (this.intro() && !reduced) {
      // Barrido inicial: la placa arranca inclinada y vuelve al centro despacio.
      x.p = 0.62;
      y.p = -0.55;
      light.p = 1;
      pointer.x = 0.62 * size.width * 0.5;
      pointer.y = -0.55 * size.height * 0.5;
      slowUntil = performance.now() + INTRO_MS;
    }
    write();
    loadEnv(this.envSrc());

    this.destroyRef.onDestroy(() => {
      loadToken++;
      deactivate();
      this.wake = () => {};
      this.loadEnv = () => {};
      resizeObserver.disconnect();
      intersection.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      root.removeEventListener('pointerenter', onEnter);
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerleave', onLeave);
      root.removeEventListener('pointerdown', onDown);
      root.removeEventListener('pointerup', onUp);
      root.removeEventListener('pointercancel', onUp);
    });
  }
}
