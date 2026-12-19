import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';

import { ClipboardService } from '../core/services/clipboard.service';
import { ShareService } from '../core/services/share.service';
import { AppFooterComponent } from '../shared/components/app-footer/app-footer.component';
import { BottomNavigationComponent } from '../shared/components/bottom-navigation/bottom-navigation.component';
import { AppHeaderComponent } from '../shared/components/app-header/app-header.component';
import { IconComponent } from '../shared/components/icon/icon.component';
import {
  overviewRows,
  PreviewActivity,
  previewActivity,
  previewCampaign,
  PreviewOutcome,
  previewOutcomes,
} from './campaign-preview.data';

type Stage = 'amount' | 'recognition' | 'summary' | 'result';

@Component({
  imports: [AppFooterComponent, AppHeaderComponent, BottomNavigationComponent, IconComponent, RouterLink],
  templateUrl: './campaign-preview.component.html',
  styleUrls: ['./campaign-preview.component.css', './campaign-preview-donation.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CampaignPreviewComponent {
  private readonly document = inject(DOCUMENT);
  private readonly sharing = inject(ShareService);
  private readonly clipboard = inject(ClipboardService);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly moneyFormatter = new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: previewCampaign.currency,
    minimumFractionDigits: 0,
  });

  protected readonly campaign = previewCampaign;
  protected readonly outcomes = previewOutcomes;
  protected readonly quickAmounts = [1, 3, 5, 10].filter(
    (count) => count <= this.campaign.maxQuantity,
  );
  protected readonly overview = overviewRows.join('').split('');
  protected readonly overviewHearts = this.overview.filter((cell) => cell === '1').length;
  protected readonly cellCountFromBottom = this.overview.reduceRight<number[]>(
    (counts, cell, index) => {
      counts[index] = (counts[index + 1] ?? 0) + (cell === '1' ? 1 : 0);
      return counts;
    },
    [],
  );
  private readonly heroButton = viewChild.required<ElementRef<HTMLButtonElement>>('heroButton');
  protected readonly showMobileAction = signal(false);

  protected readonly activity = signal<PreviewActivity[]>(previewActivity);
  protected readonly completed = signal(previewActivity[0].to);
  protected readonly progress = computed(() =>
    Math.min(100, Math.floor((this.completed() / this.campaign.heartGoal) * 100)),
  );
  protected readonly gross = computed(() => this.completed() * this.campaign.unitAmountInCents);
  protected readonly remaining = computed(() =>
    Math.max(0, this.campaign.heartGoal - this.completed()),
  );
  protected readonly blocks = computed(() =>
    Array.from(
      {
        length: Math.ceil(
          Math.max(this.campaign.heartGoal, this.completed()) / this.campaign.blockSize,
        ),
      },
      (_, index) => index + 1,
    ),
  );

  private readonly pageSize = 25;
  protected readonly columns = 5;
  protected readonly selectedHeart = signal(this.completed());
  protected readonly block = signal(this.blockFor(this.selectedHeart() + 1));
  protected readonly page = signal(this.pageFor(this.selectedHeart() + 1));
  protected readonly blockStart = computed(() => (this.block() - 1) * this.campaign.blockSize + 1);
  protected readonly blockEnd = computed(() =>
    Math.min(
      this.block() * this.campaign.blockSize,
      Math.max(this.campaign.heartGoal, this.completed()),
    ),
  );
  protected readonly blockCompleted = computed(() =>
    Math.max(0, Math.min(this.blockEnd(), this.completed()) - this.blockStart() + 1),
  );
  protected readonly pageCount = computed(() =>
    Math.ceil((this.blockEnd() - this.blockStart() + 1) / this.pageSize),
  );
  protected readonly visibleHearts = computed(() => {
    const first = this.blockStart() + this.page() * this.pageSize;
    const last = Math.min(first + this.pageSize - 1, this.blockEnd());
    return Array.from({ length: last - first + 1 }, (_, index) => first + index);
  });
  protected readonly tabHeart = computed(() =>
    this.visibleHearts().includes(this.selectedHeart())
      ? this.selectedHeart()
      : this.visibleHearts()[0],
  );
  protected readonly dedication = computed(() =>
    this.activity().find(
      ({ from, to }) => from <= this.selectedHeart() && this.selectedHeart() <= to,
    ),
  );
  protected readonly recentActivity = computed(() => this.activity().slice(0, 4));

  protected readonly stage = signal<Stage>('amount');
  protected readonly quantity = signal('1');
  protected readonly count = computed(() => Number(this.quantity()));
  protected readonly validQuantity = computed(
    () =>
      /^\d+$/.test(this.quantity()) &&
      this.count() >= 1 &&
      this.count() <= this.campaign.maxQuantity,
  );
  protected readonly total = computed(() =>
    this.validQuantity() ? this.count() * this.campaign.unitAmountInCents : 0,
  );
  protected readonly displayName = signal('');
  protected readonly message = signal('');
  protected readonly anonymous = signal(true);
  protected readonly publishName = signal(false);
  protected readonly publishMessage = signal(false);
  protected readonly outcome = signal<PreviewOutcome>('CONFIRMED');
  protected readonly receipt = signal<PreviewActivity | null>(null);
  protected readonly shareStatus = signal('');
  protected readonly campaignUrl = new URL('/' + this.campaign.slug, this.document.baseURI).href;
  protected readonly whatsappUrl =
    'https://wa.me/?text=' + encodeURIComponent(this.campaign.title + ' ' + this.campaignUrl);

  constructor() {
    const previousTitle = this.title.getTitle();
    this.title.setTitle(this.campaign.title + ' | Gatarsis');
    const previousRobots = this.meta.getTag('name="robots"')?.content;
    const robots = this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });

    const destroy = inject(DestroyRef);
    destroy.onDestroy(() => {
      this.title.setTitle(previousTitle);
      if (robots && previousRobots === undefined) this.meta.removeTagElement(robots);
      else if (robots && previousRobots !== undefined) robots.content = previousRobots;
    });
    afterNextRender(() => {
      if (!globalThis.IntersectionObserver) return;
      const observer = new IntersectionObserver(([entry]) => {
        this.showMobileAction.set(!entry.isIntersecting);
      });
      observer.observe(this.heroButton().nativeElement);
      destroy.onDestroy(() => observer.disconnect());
    });
  }

  protected money(cents: number): string {
    return this.moneyFormatter.format(cents / 100);
  }

  protected heartNumber(number: number): string {
    return String(number).padStart(String(this.campaign.heartGoal).length + 1, '0');
  }

  private blockFor(number: number): number {
    return Math.ceil(number / this.campaign.blockSize);
  }

  private pageFor(number: number): number {
    return Math.floor(((number - 1) % this.campaign.blockSize) / this.pageSize);
  }

  protected changeBlock(value: string): void {
    this.block.set(Number(value));
    this.changePage(0);
  }

  protected changePage(page: number): void {
    this.page.set(page);
    this.selectedHeart.set(this.blockStart() + page * this.pageSize);
  }

  protected moveHeart(event: KeyboardEvent, number: number): void {
    const offsets: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -this.columns,
      ArrowDown: this.columns,
    };
    const offset = offsets[event.key];
    if (offset === undefined) return;

    event.preventDefault();
    const next = number + offset;
    if (!this.visibleHearts().includes(next)) return;

    this.selectedHeart.set(next);
    this.document.getElementById('heart-' + next)?.focus();
  }

  protected start(dialog: HTMLDialogElement): void {
    this.quantity.set('1');
    this.anonymous.set(true);
    this.displayName.set('');
    this.message.set('');
    this.publishName.set(false);
    this.publishMessage.set(false);
    this.receipt.set(null);
    this.outcome.set('CONFIRMED');
    this.shareStatus.set('');
    this.stage.set('amount');
    dialog.showModal();
    this.focusStep();
  }

  protected goTo(stage: Stage): void {
    this.stage.set(stage);
    this.focusStep();
  }

  protected continueAmount(event: Event): void {
    event.preventDefault();
    if (this.validQuantity()) this.goTo('recognition');
  }

  protected continueRecognition(event: Event): void {
    event.preventDefault();
    this.goTo('summary');
  }

  protected chooseOutcome(value: string): void {
    this.outcome.set(value as PreviewOutcome);
  }

  protected simulatePayment(): void {
    if (this.stage() !== 'summary' || !this.validQuantity()) return;

    if (this.outcome() === 'CONFIRMED') {
      const donation: PreviewActivity = {
        from: this.completed() + 1,
        to: this.completed() + this.count(),
        displayName:
          !this.anonymous() && this.publishName() ? this.displayName().trim() : undefined,
      };
      this.completed.set(donation.to);
      this.receipt.set(donation);
      this.activity.update((activity) => [donation, ...activity]);
    }
    this.goTo('result');
  }

  protected showHeart(dialog: HTMLDialogElement, number: number): void {
    this.block.set(this.blockFor(number));
    this.page.set(this.pageFor(number));
    this.selectedHeart.set(number);
    dialog.close();
    this.document.defaultView?.requestAnimationFrame(() => {
      this.document.getElementById('heart-' + number)?.focus();
    });
  }

  protected async share(): Promise<void> {
    try {
      const result = await this.sharing.share({
        title: this.campaign.title,
        text: this.campaign.description,
        url: this.campaignUrl,
      });
      this.shareStatus.set(
        result === 'copied' ? 'Enlace de prueba copiado.' : 'Enlace compartido.',
      );
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      this.shareStatus.set('El navegador no pudo compartir. Probá copiar el enlace.');
    }
  }

  protected async copyLink(): Promise<void> {
    try {
      await this.clipboard.copy(this.campaignUrl);
      this.shareStatus.set('Enlace de prueba copiado.');
    } catch {
      this.shareStatus.set('Copiá la dirección desde la barra del navegador.');
    }
  }

  private focusStep(): void {
    this.document.defaultView?.requestAnimationFrame(() => {
      this.document.getElementById('donation-title')?.focus();
    });
  }
}
