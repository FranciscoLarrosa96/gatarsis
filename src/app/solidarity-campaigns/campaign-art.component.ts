import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
} from '@angular/core';

export type CampaignArtKind = 'cat' | 'sparkles' | 'stethoscope' | 'paws' | 'heartbeat';

/**
 * Ilustraciones vectoriales de la campaña. Son decorativas (aria-hidden) y se animan
 * recién al entrar en pantalla; con movimiento reducido quedan quietas y completas.
 */
@Component({
  selector: 'app-campaign-art',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', '[class]': '"art art-" + kind()' },
  template: `
    @switch (kind()) {
      @case ('cat') {
        <svg viewBox="0 0 120 150" focusable="false">
          <g class="cat-tail">
            <path class="ink" d="M30 138c-16 2-26-8-24-22 1-9 8-14 14-12" />
          </g>
          <g class="cat-body">
            <path
              class="fill ink"
              d="M36 146c-17 0-23-16-19-36 4-20 16-35 32-37 17-2 31 13 35 33 4 21-1 40-22 40z"
            />
            <path class="ink thin" d="M55 106v38M69 108l1 36" />
            <path class="ink thin" d="M50 145h10M64 145h11" />
          </g>
          <g class="cat-head">
            <path class="fill ink ear-l" d="M46 44 43 18l19 14" />
            <path class="fill ink ear-r" d="m70 31 19-10-2 27" />
            <path class="fill ink" d="M40 52c0-15 11-25 25-25s24 10 24 25-11 24-24 24-25-9-25-24z" />
            <path class="ink thin" d="M52 50q4-4 8 0M70 48q4-4 8 0" />
            <path class="nose" d="m65 57-3-2.4h6z" />
            <path class="ink thin" d="M65 58q-2 4-5 3M65 58q2 4 5 3" />
            <path class="ink whisker" d="M50 60 33 57M50 64l-16 2M80 58l16-4M80 62l16 1" />
          </g>
        </svg>
      }
      @case ('sparkles') {
        @for (spark of sparks; track $index) {
          <svg
            class="spark"
            viewBox="0 0 24 24"
            focusable="false"
            [style.left.%]="spark.x"
            [style.top.%]="spark.y"
            [style.width.px]="spark.size"
            [style.animation-delay.ms]="spark.delay"
          >
            <path d="M12 0c1 8 4 11 12 12-8 1-11 4-12 12-1-8-4-11-12-12 8-1 11-4 12-12z" />
          </svg>
        }
      }
      @case ('stethoscope') {
        <svg viewBox="0 0 220 220" focusable="false">
          <path
            class="draw tube"
            pathLength="1"
            d="M110 186C68 152 34 124 34 86c0-25 19-43 42-43 15 0 27 8 34 20 7-12 19-20 34-20 23 0 42 18 42 43 0 38-34 66-76 100"
          />
          <path class="draw thin" pathLength="1" d="M76 43 66 16M144 43l10-27" />
          <circle class="tip" cx="66" cy="14" r="6" />
          <circle class="tip" cx="154" cy="14" r="6" />
          <path class="draw thin" pathLength="1" d="M110 186v14" />
          <circle class="bell" cx="110" cy="206" r="10" />
          <g class="paw">
            <ellipse cx="110" cy="112" rx="17" ry="14" />
            <ellipse cx="86" cy="90" rx="7" ry="9" />
            <ellipse cx="102" cy="80" rx="7" ry="9" />
            <ellipse cx="118" cy="80" rx="7" ry="9" />
            <ellipse cx="134" cy="90" rx="7" ry="9" />
          </g>
        </svg>
      }
      @case ('paws') {
        <svg viewBox="0 0 420 60" focusable="false">
          @for (paw of paws; track $index) {
            <g
              class="paw-step"
              [attr.transform]="'translate(' + paw.x + ' ' + paw.y + ') rotate(80)'"
              [style.animation-delay.ms]="$index * 140"
            >
              <ellipse cx="0" cy="4" rx="7" ry="6" />
              <ellipse cx="-8" cy="-5" rx="2.8" ry="3.6" />
              <ellipse cx="-2.6" cy="-9" rx="2.8" ry="3.6" />
              <ellipse cx="3.4" cy="-9" rx="2.8" ry="3.6" />
              <ellipse cx="8.6" cy="-5" rx="2.8" ry="3.6" />
            </g>
          }
        </svg>
      }
      @case ('heartbeat') {
        <svg viewBox="0 0 200 200" focusable="false">
          <circle class="ring" cx="100" cy="100" r="56" />
          <circle class="ring ring-2" cx="100" cy="100" r="56" />
          <g class="beat">
            <path
              class="heart"
              d="M100 158c-4 0-7-1-10-4-26-21-52-42-52-71 0-20 15-36 34-36 12 0 22 6 28 16 6-10 16-16 28-16 19 0 34 16 34 36 0 29-26 50-52 71-3 3-6 4-10 4z"
            />
            <path class="shine" d="M64 74c2-9 9-15 17-16" />
          </g>
          <path class="spark s1" d="M32 40c1 6 3 8 9 9-6 1-8 3-9 9-1-6-3-8-9-9 6-1 8-3 9-9z" />
          <path class="spark s2" d="M170 50c1 5 3 7 8 8-5 1-7 3-8 8-1-5-3-7-8-8 5-1 7-3 8-8z" />
          <path class="spark s3" d="M160 160c1 4 2 6 6 7-4 1-5 2-6 6-1-4-2-5-6-6 4-1 5-3 6-7z" />
        </svg>
      }
    }
  `,
  styles: `
    :host {
      display: block;
      pointer-events: none;
      --art-ink: var(--color-text);
      --art-fill: var(--color-bg);
      --art-accent: var(--color-accent);
      --art-soft: var(--color-surface-strong);
    }
    svg {
      display: block;
      width: 100%;
      height: auto;
      overflow: visible;
    }
    .ink {
      fill: none;
      stroke: var(--art-ink);
      stroke-width: 3;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .fill {
      fill: var(--art-fill);
    }
    .thin {
      stroke-width: 2.2;
    }
    .whisker {
      stroke-width: 1.4;
      opacity: 0.7;
    }
    .nose {
      fill: #e58fb0;
    }

    /* Gato: respira, mueve la cola y de vez en cuando una oreja. */
    .cat-tail {
      transform-origin: 20px 104px;
      transform-box: view-box;
    }
    .cat-body {
      transform-origin: 50% 100%;
      transform-box: fill-box;
    }
    .cat-head {
      transform-origin: 64px 72px;
      transform-box: view-box;
    }
    .ear-r {
      transform-origin: 80px 46px;
      transform-box: view-box;
    }

    /* Destellos alrededor del mosaico */
    :host(.art-sparkles) {
      position: absolute;
      inset: 0;
    }
    .spark {
      position: absolute;
      fill: var(--art-accent);
      opacity: 0.85;
      transform: translate(-50%, -50%) scale(0.85);
    }

    /* Estetoscopio que dibuja un corazón y una huella que aparece */
    .draw {
      fill: none;
      stroke: var(--art-accent);
      stroke-width: 5;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .draw.thin {
      stroke-width: 4;
    }
    .tip,
    .bell {
      fill: var(--art-fill);
      stroke: var(--art-accent);
      stroke-width: 4;
    }
    .paw {
      fill: var(--art-soft);
      transform-origin: 110px 100px;
      transform-box: view-box;
    }

    /* Rastro de huellitas */
    .paw-step {
      fill: var(--art-soft);
    }

    /* Corazón que late */
    .heart {
      fill: var(--art-accent);
    }
    .shine {
      fill: none;
      stroke: rgba(255, 255, 255, 0.55);
      stroke-width: 5;
      stroke-linecap: round;
    }
    .beat,
    .ring {
      transform-origin: 100px 104px;
      transform-box: view-box;
    }
    .ring {
      fill: none;
      stroke: var(--art-accent);
      stroke-width: 2;
      opacity: 0;
    }
    :host(.art-heartbeat) .spark {
      position: static;
      transform: none;
      transform-box: fill-box;
      transform-origin: center;
    }

    .cat-tail {
      animation: tail 3.4s ease-in-out infinite alternate;
    }
    .cat-body {
      animation: breathe 4s ease-in-out infinite;
    }
    .cat-head {
      animation: look 7s ease-in-out infinite;
    }
    .ear-r {
      animation: twitch 5.5s ease-out infinite;
    }
    .spark {
      animation: twinkle 2.8s ease-in-out infinite both;
    }

    :host(.art-stethoscope) .draw {
      stroke-dasharray: 1;
      stroke-dashoffset: 1;
    }
    :host(.art-stethoscope) .tip,
    :host(.art-stethoscope) .bell,
    :host(.art-stethoscope) .paw {
      opacity: 0;
      transform: scale(0.6);
    }
    :host(.art-stethoscope.in-view) .draw {
      animation: draw 1.6s cubic-bezier(0.65, 0, 0.35, 1) forwards;
    }
    :host(.art-stethoscope.in-view) .draw.thin {
      animation-delay: 1s;
      animation-duration: 0.7s;
    }
    :host(.art-stethoscope.in-view) :is(.tip, .bell) {
      animation: pop 360ms 1.55s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
    }
    :host(.art-stethoscope.in-view) .paw {
      animation: pop 520ms 1.8s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
    }

    :host(.art-paws) .paw-step {
      opacity: 0;
    }
    :host(.art-paws.in-view) .paw-step {
      animation: step 420ms ease-out forwards;
    }

    :host(.art-heartbeat) .beat {
      animation: lubdub 1.5s ease-in-out infinite;
    }
    :host(.art-heartbeat) .ring {
      animation: ripple 1.5s ease-out infinite;
    }
    :host(.art-heartbeat) .ring-2 {
      animation-delay: 0.22s;
    }
    :host(.art-heartbeat) .spark {
      animation: glint 2.4s ease-in-out infinite both;
    }
    :host(.art-heartbeat) .s2 {
      animation-delay: 0.6s;
    }
    :host(.art-heartbeat) .s3 {
      animation-delay: 1.2s;
    }

    @keyframes tail {
      from {
        transform: rotate(-6deg);
      }
      to {
        transform: rotate(10deg);
      }
    }
    @keyframes breathe {
      0%,
      100% {
        transform: scaleY(1);
      }
      50% {
        transform: scaleY(1.025);
      }
    }
    @keyframes look {
      0%,
      40%,
      100% {
        transform: rotate(0deg);
      }
      50%,
      80% {
        transform: rotate(-7deg);
      }
    }
    @keyframes twitch {
      0%,
      90%,
      100% {
        transform: rotate(0deg);
      }
      93% {
        transform: rotate(-14deg);
      }
      96% {
        transform: rotate(4deg);
      }
    }
    @keyframes twinkle {
      0%,
      100% {
        opacity: 0.25;
        transform: translate(-50%, -50%) scale(0.5) rotate(0deg);
      }
      50% {
        opacity: 1;
        transform: translate(-50%, -50%) scale(1) rotate(45deg);
      }
    }
    @keyframes draw {
      to {
        stroke-dashoffset: 0;
      }
    }
    @keyframes pop {
      to {
        opacity: 1;
        transform: scale(1);
      }
    }
    @keyframes step {
      to {
        opacity: 1;
      }
    }
    @keyframes glint {
      0%,
      100% {
        opacity: 0.2;
        transform: scale(0.5);
      }
      50% {
        opacity: 1;
        transform: scale(1);
      }
    }
    @keyframes lubdub {
      0%,
      40%,
      100% {
        transform: scale(1);
      }
      12% {
        transform: scale(1.1);
      }
      24% {
        transform: scale(0.98);
      }
      32% {
        transform: scale(1.06);
      }
    }
    @keyframes ripple {
      0% {
        opacity: 0.5;
        transform: scale(0.9);
      }
      100% {
        opacity: 0;
        transform: scale(1.7);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      :host *,
      :host *::before {
        animation: none !important;
      }
      :host(.art-stethoscope) .draw {
        stroke-dashoffset: 0;
      }
      :host(.art-stethoscope) :is(.tip, .bell, .paw),
      :host(.art-paws) .paw-step {
        opacity: 1;
        transform: none;
      }
    }
  `,
})
export class CampaignArtComponent {
  readonly kind = input.required<CampaignArtKind>();

  protected readonly sparks = [
    { x: 8, y: 18, size: 18, delay: 0 },
    { x: 92, y: 12, size: 22, delay: 700 },
    { x: 96, y: 58, size: 14, delay: 1400 },
    { x: 4, y: 52, size: 12, delay: 2000 },
    { x: 52, y: 2, size: 12, delay: 1100 },
  ];
  protected readonly paws = Array.from({ length: 8 }, (_, index) => ({
    x: 24 + index * 52,
    y: index % 2 ? 40 : 22,
  }));

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      if (typeof IntersectionObserver === 'undefined') {
        host.classList.add('in-view');
        return;
      }
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (!entry.isIntersecting) return;
          host.classList.add('in-view');
          observer.disconnect();
        },
        { threshold: 0.35 },
      );
      observer.observe(host);
      destroy.onDestroy(() => observer.disconnect());
    });
  }
}
