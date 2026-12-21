import type PhotoSwipe from 'photoswipe';
import { createLiquidRenderer } from './liquid-renderer';

/** PhotoSwipe controla los gestos y la foto seleccionada. Solo sustituimos la transición visual. */
export function attachLiquidViewer(viewer: PhotoSwipe) {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.createElement('canvas');
  canvas.className = 'case-liquid-viewer';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2';
  canvas.hidden = true;
  const photos = new Map<number, HTMLImageElement>();
  let renderer: ReturnType<typeof createLiquidRenderer> | undefined;
  let current = -1;
  let origin = 0;
  let drag = false;
  let pair = 0;
  let frame = 0;
  let y = 0.5;

  // Las fotos de PhotoSwipe pueden mostrarse sin CORS, pero no sirven como texturas.
  // Solo se conservan las tres imágenes cercanas, sin modificar las del visor.
  function preload() {
    if (motion.matches || current < 0) return;
    const indexes = [current, viewer.getLoopedIndex(current - 1), viewer.getLoopedIndex(current + 1)];
    for (const index of photos.keys()) {
      if (!indexes.includes(index)) photos.delete(index);
    }
    for (const index of indexes) {
      if (photos.has(index)) continue;
      const src = viewer.getItemData(index).src;
      if (!src) continue;
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.src = src;
      photos.set(index, image);
    }
  }

  function reset() {
    cancelAnimationFrame(frame);
    frame = pair = 0;
    canvas.hidden = true;
    if (viewer.container) viewer.container.style.opacity = '';
  }

  function prepare(from: number, to: number, direction: number) {
    if (pair === direction) return true;
    reset();
    const a = photos.get(from), b = photos.get(to);
    if (motion.matches || !a?.naturalWidth || !b?.naturalWidth || !viewer.container) return false;
    if (renderer === undefined) renderer = createLiquidRenderer(canvas, true);
    if (!renderer) return false;
    canvas.hidden = false;
    const padding = viewer.options.padding?.top ?? 0;
    if (!renderer.prepare(direction > 0 ? [a, b] : [b, a], padding)) {
      reset();
      return false;
    }
    viewer.container.style.opacity = '0';
    pair = direction;
    return true;
  }

  function transition(from: number, to: number) {
    const direction = viewer.getLoopedIndex(from + 1) === to ? 1 : -1;
    if (!prepare(from, to, direction)) return;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.max(0, (now - start) / 720);
      if (t >= 1) return reset();
      const progress = t * t * (3 - 2 * t);
      renderer?.draw(direction > 0 ? progress : 1 - progress, direction * 6 * t * (1 - t), 0.5);
      frame = requestAnimationFrame(tick);
    };
    tick(start);
  }

  viewer.on('afterInit', () => viewer.scrollWrap?.append(canvas));
  viewer.on('change', () => {
    const from = current;
    current = viewer.currIndex;
    origin = viewer.mainScroll.x;
    reset();
    if (from >= 0 && current !== from && !drag) transition(from, current);
    drag = false;
    preload();
  });

  viewer.on('pointerDown', () => {
    if (frame) reset();
    y = 0.5;
  });
  viewer.on('pointerMove', ({ originalEvent }) => {
    if (Number.isFinite(originalEvent.clientY)) y = originalEvent.clientY / viewer.viewportSize.y;
  });
  viewer.on('moveMainScroll', ({ x, dragging }) => {
    const { slideWidth } = viewer.mainScroll;
    if (current < 0 || !slideWidth || (!drag && !dragging)) return;
    drag = true;
    const offset = (origin - x) / slideWidth;
    const amount = Math.min(1, Math.abs(offset));
    if (amount < 0.001) {
      reset();
      drag = false;
      return;
    }
    const slide = viewer.currSlide;
    if (!slide || slide.currZoomLevel !== slide.zoomLevels.initial) return reset();
    const direction = Math.sign(offset);
    const to = viewer.getLoopedIndex(current + direction);
    if (to !== current && prepare(current, to, direction)) {
      renderer?.draw(direction > 0 ? amount : 1 - amount, direction * Math.sin(amount * Math.PI), y);
    }
  });

  function interrupt() {
    reset();
    drag = false;
    origin = viewer.mainScroll.getCurrSlideX();
  }
  function preferenceChanged() {
    interrupt();
    if (motion.matches) photos.clear();
    else preload();
  }
  motion.addEventListener('change', preferenceChanged);
  viewer.on('resize', interrupt);
  viewer.on('beforeZoomTo', interrupt);
  viewer.on('close', interrupt);
  canvas.addEventListener('webglcontextlost', interrupt);
  viewer.on('destroy', () => {
    reset();
    motion.removeEventListener('change', preferenceChanged);
    photos.clear();
    renderer?.dispose();
    canvas.remove();
  });
}
