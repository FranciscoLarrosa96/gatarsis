import { NgOptimizedImage } from '@angular/common';
import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { RescueCase } from '../../../core/models/rescue-case.model';
import { IconComponent } from '../icon/icon.component';
import { ReflectiveCardComponent } from '../reflective-card/reflective-card.component';
import { StatusBadgeComponent } from '../status-badge/status-badge.component';

@Component({
  selector: 'app-case-card',
  imports: [
    RouterLink,
    NgOptimizedImage,
    IconComponent,
    ReflectiveCardComponent,
    StatusBadgeComponent,
  ],
  template: `
    <article class="case-card">
      <app-reflective-card
        class="case-plate"
        [envSrc]="item().coverImage.src"
        tint="#efe6ff"
        [grayscale]="0.5"
        [glare]="0.45"
        [tiltStrength]="6"
        [intro]="false"
        [radius]="20"
      >
        <a [routerLink]="['/casos', item().slug]" class="case-link group">
          <div class="case-photo relative aspect-[7/5] overflow-hidden bg-[var(--color-surface)]">
            <img
              class="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
              [ngSrc]="item().coverImage.src"
              [alt]="item().coverImage.alt"
              [style.object-position]="item().coverImage.objectPosition ?? 'center'"
              fill
              loading="lazy"
            />
            <div class="absolute left-3 top-3 flex max-w-[calc(100%-1.5rem)] flex-wrap gap-2">
              @for (status of item().statuses; track status) {
                <app-status-badge [status]="status" />
              }
            </div>
          </div>
          <div class="case-copy relative p-4">
            <span
              class="case-card-heart absolute right-4 top-3 grid size-10 place-items-center rounded-full border border-[var(--color-border)] text-[var(--color-accent)]"
              aria-hidden="true"
            >
              <app-icon name="heart" class="size-5" />
            </span>
            <h3 class="pr-12 text-2xl font-extrabold text-[var(--color-text)]">
              {{ item().name }}
            </h3>
            <p class="mt-2 line-clamp-3 text-sm leading-6 text-[var(--color-text-muted)]">
              {{ item().summary }}
            </p>
            <div class="mt-auto border-t border-[var(--color-border)] pt-4">
              <span
                class="inline-flex items-center gap-2 text-sm font-extrabold text-[var(--color-accent)]"
              >
                Ver historia
                <app-icon name="arrow" class="size-4" />
              </span>
            </div>
          </div>
        </a>
      </app-reflective-card>
    </article>
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
    }

    .case-card {
      display: flex;
      height: 100%;
    }

    /* Placa metálica reflectiva (app-reflective-card): refleja la foto del caso. */
    .case-plate {
      --rc-pad: 0.55rem;
      --rc-rim: color-mix(in srgb, var(--color-accent) 26%, transparent);
      flex: 1;
      min-width: 0;
    }

    :host-context(.dark) .case-plate {
      --rc-rim: color-mix(in srgb, var(--color-accent) 20%, transparent);
    }

    .case-link {
      display: flex;
      height: 100%;
      flex-direction: column;
      border-radius: 0.95rem;
    }

    .case-link:focus-visible {
      outline: 3px solid var(--color-accent);
      outline-offset: 3px;
    }

    .case-photo {
      border-radius: 0.95rem;
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-text) 8%, transparent);
    }

    .case-copy {
      display: flex;
      flex: 1;
      flex-direction: column;
      margin-top: var(--rc-pad, 0.55rem);
      border-radius: 0.95rem;
      /* Velo translúcido: el metal se intuye detrás, pero los reflejos no tapan el texto. */
      background: color-mix(in srgb, var(--color-card) 80%, transparent);
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-text) 6%, transparent);
      backdrop-filter: blur(10px);
    }

    .case-copy > p {
      margin-bottom: 1.25rem;
    }

    .case-card-heart {
      background: color-mix(in srgb, var(--color-card) 88%, transparent);
    }

    :host-context(.dark) .case-card-heart {
      background: rgba(42, 33, 58, 0.9);
    }
  `,
})
export class CaseCardComponent {
  readonly item = input.required<RescueCase>();
}
