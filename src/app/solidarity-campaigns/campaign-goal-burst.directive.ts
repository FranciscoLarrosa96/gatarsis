import { afterNextRender, Directive, ElementRef, inject, Input, NgZone, OnDestroy } from '@angular/core';
import { HEART_PATH } from './campaign-heart-mosaic.component';

const palette = ['#7945d9', '#a764ff', '#c191ff', '#efd9ff', '#f6a5ed', '#9955ef'];

@Directive({ selector: 'canvas[appGoalBurst]' })
export class CampaignGoalBurstDirective implements OnDestroy {
  private readonly canvas = inject<ElementRef<HTMLCanvasElement>>(ElementRef).nativeElement;
  private readonly zone = inject(NgZone);
  private readonly doc = this.canvas.ownerDocument;
  private readonly motion = this.doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)');
  private observer?: IntersectionObserver;
  private visible = false;
  private reached = false;
  private interval?: number;
  private frame = 0;

  constructor() {
    afterNextRender(() => this.zone.runOutsideAngular(() => {
      const stage = this.canvas.parentElement;
      if (!stage || typeof IntersectionObserver === 'undefined') return;
      this.observer = new IntersectionObserver(([entry]) => {
        this.visible = entry.isIntersecting && entry.intersectionRatio > 0;
        this.sync();
      }, { threshold: [0, 0.01] });
      this.observer.observe(stage);
      this.doc.addEventListener('visibilitychange', this.sync);
      this.motion?.addEventListener('change', this.sync);
    }));
  }

  @Input() set appGoalBurst(reached: boolean | null) {
    this.reached = reached === true;
    this.zone.runOutsideAngular(this.sync);
  }

  private readonly sync = () => {
    const visible = this.visible && !this.doc.hidden;
    this.canvas.parentElement?.style.setProperty('--mural-play', visible ? 'running' : 'paused');
    if (!visible || !this.reached || !this.motion || this.motion.matches) {
      this.pause();
    } else if (this.interval === undefined) {
      this.play();
      this.interval = window.setInterval(() => this.play(), 10_000);
    }
  };

  ngOnDestroy() {
    this.observer?.disconnect();
    this.doc.removeEventListener('visibilitychange', this.sync);
    this.motion?.removeEventListener('change', this.sync);
    this.pause();
  }

  private pause() {
    if (this.interval !== undefined) window.clearInterval(this.interval);
    this.interval = undefined;
    if (this.frame) this.stop();
  }

  private stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.canvas.width = 0;
    this.canvas.height = 0;
  }

  private play() {
    const canvas = this.canvas;
    if (this.frame || !canvas.clientWidth || typeof Path2D === 'undefined') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
    // Coordenadas virtuales comunes para que el vuelo se adapte al ancho del mural.
    ctx.setTransform(canvas.width / 720, 0, 0, canvas.height / 600, 0, 0);
    const heart = new Path2D(HEART_PATH);
    const particles = Array.from({ length: 124 }, (_, i) => {
      const side = i % 2 ? 1 : -1;
      const isHeart = i % 3 === 0;
      return {
        isHeart,
        color: palette[Math.floor(Math.random() * palette.length)],
        size: isHeart ? 17 + Math.random() * 17 : 6 + Math.random() * 5,
        delay: (i < 78 ? 0 : 0.27) + Math.random() * 0.13,
        x: 360 + side * (30 + Math.random() * 55),
        y: 320 + Math.random() * 65,
        vx: side * (Math.random() * 435 - 45),
        vy: 355 + Math.random() * 305,
        spin: Math.random() * 6.28,
        speed: side * (4 + Math.random() * 6),
      };
    });

    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = (now - start) / 1000;
      if (elapsed > 2.85) {
        this.stop();
        return;
      }
      ctx.clearRect(0, 0, 720, 600);
      for (const p of particles) {
        const t = elapsed - p.delay;
        if (t <= 0) continue;
        const angle = p.spin + p.speed * t;
        const x = p.x + p.vx * (1 - Math.exp(-1.65 * t)) + 14 * Math.sin(angle) * t;
        const y = p.y - p.vy * t + 360 * t * t;
        if (y > 600) continue;
        ctx.save();
        ctx.globalAlpha = Math.min(1, t * 12, (600 - y) / 95, (y + 15) / 45);
        ctx.translate(x, y);
        ctx.fillStyle = p.color;
        if (p.isHeart) {
          ctx.rotate(0.55 * Math.sin(angle));
          const scale = p.size / 24 * Math.min(1, t * 6);
          ctx.scale(scale, scale);
          ctx.translate(-12, -12);
          ctx.strokeStyle = 'rgba(255,255,255,0.75)';
          ctx.lineWidth = 1.2;
          ctx.stroke(heart);
          ctx.fill(heart);
        } else {
          ctx.rotate(angle);
          ctx.scale(Math.cos(angle * 1.4), 1);
          ctx.fillRect(-p.size / 2, -p.size, p.size, p.size * 2);
        }
        ctx.restore();
      }
      this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }
}
