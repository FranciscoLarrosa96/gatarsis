import { DOCUMENT, LowerCasePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  catchError,
  distinctUntilChanged,
  exhaustMap,
  filter,
  map,
  Observable,
  of,
  scan,
  startWith,
  switchMap,
  timer,
} from 'rxjs';
import { ShareService } from '../core/services/share.service';
import { ClipboardService } from '../core/services/clipboard.service';
import { AppFooterComponent } from '../shared/components/app-footer/app-footer.component';
import { BottomNavigationComponent } from '../shared/components/bottom-navigation/bottom-navigation.component';
import { AppHeaderComponent } from '../shared/components/app-header/app-header.component';
import { IconComponent } from '../shared/components/icon/icon.component';
import { CAMPAIGN_ENVIRONMENT, CampaignApi, CampaignHeart, Section } from './campaign-api';
import { CampaignGoalBurstDirective } from './campaign-goal-burst.directive';
import { CampaignCasesComponent } from './campaign-cases.component';
import { CampaignArtComponent } from './campaign-art.component';
import { CampaignDonationComponent } from './campaign-donation.component';
import { HEART_PATH, HeartMosaicComponent } from './campaign-heart-mosaic.component';
import { campaignMoney, preventCampaignIndexing } from './campaign-presentation';

const milestoneLabels = [
  'Los primeros latidos',
  'Un cuarto del camino',
  'Mitad de camino',
  'Cada vez más cerca',
  'Un deseo hecho realidad',
];

type Result<T> =
  { state: 'loading' | 'error' | 'missing'; value: null } | { state: 'ready' | 'stale'; value: T };

function load<T>(request: Observable<T>): Observable<Result<T>> {
  return request.pipe(
    map((value): Result<T> => ({ state: 'ready', value })),
    startWith({ state: 'loading', value: null } as Result<T>),
    catchError((error) =>
      of<Result<T>>({
        state: error instanceof HttpErrorResponse && error.status === 404 ? 'missing' : 'error',
        value: null,
      }),
    ),
  );
}

@Component({
  imports: [
    AppHeaderComponent,
    BottomNavigationComponent,
    AppFooterComponent,
    RouterLink,
    CampaignDonationComponent,
    HeartMosaicComponent,
    CampaignGoalBurstDirective,
    CampaignArtComponent,
    CampaignCasesComponent,
    IconComponent,
    LowerCasePipe,
  ],
  templateUrl: './campaign-page.component.html',
  styleUrl: './campaign-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CampaignPageComponent {
  protected readonly env = inject(CAMPAIGN_ENVIRONMENT);
  private readonly api = inject(CampaignApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly shareService = inject(ShareService);
  private readonly clipboard = inject(ClipboardService);
  protected readonly shareStatus = signal('');
  protected readonly refresh = signal(0);
  protected readonly increment = (value: number) => value + 1;
  private readonly refresh$ = toObservable(this.refresh);
  protected readonly detail = toSignal(
    this.refresh$.pipe(switchMap(() => load(this.api.detail()))),
  );
  protected readonly progress = toSignal(this.live(() => this.api.progress()));
  protected readonly section = signal<Section>('MAIN');
  protected readonly page = signal(1);
  protected readonly checkoutAvailable = computed(
    () => this.env.checkoutEnabled && this.detail()?.value?.acceptingDonations === true &&
      (!this.env.release || this.detail()?.value?.checkoutAvailable === true),
  );
  private initialBlockChosen = false;

  private readonly muralQuery = computed(() => {
    const campaign = this.detail()?.value;
    return campaign
      ? { section: this.section(), page: this.page(), refresh: this.refresh() }
      : null;
  });
  protected readonly mural = toSignal(
    toObservable(this.muralQuery).pipe(
      switchMap((query) => (query ? load(this.api.mural(query.section, query.page)) : of(null))),
    ),
  );

  protected readonly selectedNumber = toSignal(
    this.route.queryParamMap.pipe(
      map((params) => {
        const raw = params.get('corazon');
        const value = Number(raw);
        return raw && /^[0-9]+$/.test(raw) && value > 0 && Number.isSafeInteger(value)
          ? value
          : null;
      }),
      distinctUntilChanged(),
    ),
  );
  private readonly heartQuery = computed(() => ({
    number: this.selectedNumber(),
    refresh: this.refresh(),
  }));
  protected readonly heart = toSignal(
    toObservable(this.heartQuery).pipe(
      switchMap(({ number }) => (number ? load(this.api.heart(number)) : of(null))),
    ),
  );
  protected readonly money = campaignMoney;
  protected readonly heartPath = HEART_PATH;
  protected readonly loadingCells = computed(() =>
    Array.from({ length: this.detail()?.value?.blockSize ?? 0 }, (_, index) => index),
  );
  /** El título se parte en la primera coma para destacar el deseo. */
  protected readonly titleParts = computed(() => {
    const title = this.detail()?.value?.title ?? '';
    const cut = title.indexOf(',');
    return cut > 0 ? [title.slice(0, cut + 1), title.slice(cut + 1).trim()] : [title, ''];
  });
  protected readonly percent = computed(() => {
    const progress = this.progress()?.value;
    return progress
      ? Math.min(100, Math.floor((100 * progress.grossRaisedInCents) / progress.goalInCents))
      : 0;
  });
  protected readonly goalReached = computed(() => {
    const campaign = this.detail()?.value;
    const progress = this.progress()?.value;
    return !!campaign && !!progress && progress.completedHearts >= campaign.heartGoal;
  });
  protected readonly milestones = computed(() => {
    const campaign = this.detail()?.value;
    const hearts = this.progress()?.value?.completedHearts ?? 0;
    if (!campaign) return [];
    const targets = [
      ...new Set(
        [1 / 8, 1 / 4, 1 / 2, 3 / 4, 1].map((part) => Math.ceil(part * campaign.heartGoal)),
      ),
    ];
    const next = targets.find((target) => hearts < target);
    return targets.map((target, index) => ({
      target,
      label: milestoneLabels[index] ?? '',
      reached: hearts >= target,
      next: target === next,
    }));
  });
  /** Bloques del mural principal: el último toma el tamaño que resta hasta la meta. */
  protected readonly blocks = computed(() => {
    const campaign = this.detail()?.value;
    const progress = this.progress()?.value;
    if (!campaign) return [];
    const filled = Math.min(progress?.completedHearts ?? 0, campaign.heartGoal);
    return Array.from({ length: Math.ceil(campaign.heartGoal / campaign.blockSize) }, (_, index) => {
      const start = index * campaign.blockSize + 1;
      const end = Math.min(start + campaign.blockSize - 1, campaign.heartGoal);
      const size = end - start + 1;
      const count = Math.max(0, Math.min(size, filled - start + 1));
      return {
        page: index + 1,
        start,
        end,
        size,
        count,
        dots: Array.from({ length: size }, (_, dot) => dot < count),
      };
    });
  });
  protected readonly dotColumns = computed(() =>
    (this.detail()?.value?.blockSize ?? 100) > 36 ? 10 : 5,
  );
  protected readonly extraDots = computed(() => {
    const extra = this.progress()?.value?.extraHearts ?? 0;
    const size = this.detail()?.value?.blockSize ?? 100;
    return Array.from({ length: Math.min(extra, size) }, () => true);
  });
  protected readonly pageCount = computed(() => {
    const campaign = this.detail()?.value;
    const progress = this.progress()?.value;
    if (!campaign || !progress) return 1;
    const count = this.section() === 'MAIN' ? campaign.heartGoal : progress.extraHearts;
    return Math.max(1, Math.ceil(count / campaign.blockSize));
  });
  protected readonly slots = computed(() => {
    const campaign = this.detail()?.value;
    const mural = this.mural()?.value;
    if (!campaign || !mural || mural.section !== this.section() || mural.page !== this.page())
      return [];
    const offset = (mural.page - 1) * mural.pageSize;
    const count = mural.section === 'MAIN' ? campaign.heartGoal : mural.totalCount;
    const positions = new Map(mural.hearts.map((heart) => [heart.position, heart]));
    return Array.from(
      { length: Math.max(0, Math.min(mural.pageSize, count - offset)) },
      (_, index) => {
        const position = offset + index + 1;
        return { position, heart: positions.get(position) as CampaignHeart | undefined };
      },
    );
  });
  protected readonly blockRange = computed(() => {
    const campaign = this.detail()?.value;
    if (!campaign) return null;
    const total =
      this.section() === 'MAIN' ? campaign.heartGoal : (this.progress()?.value?.extraHearts ?? 0);
    const start = (this.page() - 1) * campaign.blockSize + 1;
    const end = Math.min(start + campaign.blockSize - 1, total);
    const filled = this.slots().filter((slot) => slot.heart).length;
    return { start, end, filled, size: Math.max(0, end - start + 1) };
  });
  protected readonly campaignUrl = new URL(this.env.path, this.document.baseURI).href;
  protected readonly whatsapp = computed(
    () =>
      'https://wa.me/?text=' +
      encodeURIComponent((this.detail()?.value?.title ?? 'Gatarsis') + ' ' + this.campaignUrl),
  );

  constructor() {
    preventCampaignIndexing();
    const title = inject(Title);
    const meta = inject(Meta);
    const previousTitle = title.getTitle();
    const keys = [
      'name="description"',
      'property="og:title"',
      'property="og:description"',
      'property="og:url"',
    ];
    const previousTags = keys.map((key) => meta.getTag(key)?.content);
    const existingCanonical = this.document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    const previousCanonicalUrl = existingCanonical?.href;
    const canonical = existingCanonical ?? this.document.createElement('link');
    canonical.rel = 'canonical';
    canonical.href = this.campaignUrl;
    if (!existingCanonical) this.document.head.append(canonical);
    inject(DestroyRef).onDestroy(() => {
      title.setTitle(previousTitle);
      if (previousCanonicalUrl !== undefined) canonical.href = previousCanonicalUrl;
      else canonical.remove();
      keys.forEach((key, index) => {
        const tag = meta.getTag(key);
        if (!tag) return;
        if (previousTags[index] === undefined) meta.removeTagElement(tag);
        else tag.content = previousTags[index]!;
      });
    });
    effect(() => {
      const campaign = this.detail()?.value;
      if (this.env.release) {
        meta.updateTag({ name: 'robots', content: campaign ? 'index, follow' : 'noindex, nofollow' });
      }
      if (!campaign) return;
      title.setTitle(campaign.title + ' | Gatarsis');
      meta.updateTag({ name: 'description', content: campaign.description });
      meta.updateTag({ property: 'og:title', content: campaign.title });
      meta.updateTag({ property: 'og:description', content: campaign.description });
      meta.updateTag({ property: 'og:url', content: this.campaignUrl });
    });
    effect(() => {
      const campaign = this.detail()?.value;
      const progress = this.progress()?.value;
      if (!campaign || !progress || this.initialBlockChosen) return;
      this.initialBlockChosen = true;
      if (this.selectedNumber()) return;
      const position = Math.min(campaign.heartGoal, progress.completedHearts + 1);
      this.page.set(Math.ceil(position / campaign.blockSize));
    });
    // Al abrir un corazón por número, el explorador salta a su bloque.
    effect(() => {
      const item = this.heart()?.value;
      const campaign = this.detail()?.value;
      if (!item?.section || !item.position || !campaign) return;
      this.initialBlockChosen = true;
      this.section.set(item.section);
      this.page.set(Math.ceil(item.position / campaign.blockSize));
    });
  }

  protected selectBlock(section: Section, page: number) {
    this.section.set(section);
    this.changePage(page);
  }

  protected pickPosition(position: number) {
    const campaign = this.detail()?.value;
    if (!campaign) return;
    this.selectBlock('MAIN', Math.ceil(position / campaign.blockSize));
    this.document.getElementById('explorar')?.scrollIntoView({ block: 'start' });
  }

  protected find(event: Event, input: HTMLInputElement) {
    event.preventDefault();
    const raw = input.value.trim().replace(/^#/, '');
    if (!/^[0-9]+$/.test(raw) || Number(raw) <= 0) return;
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { corazon: Number(raw) },
      fragment: 'bloque',
    });
  }

  protected closeHeart() {
    this.router.navigate([], { relativeTo: this.route, queryParams: {}, fragment: 'explorar' });
  }

  protected changeSection(section: Section) {
    this.section.set(section);
    this.changePage(1);
  }

  protected changePage(page: number) {
    if (!Number.isInteger(page)) return;
    this.page.set(Math.max(1, Math.min(this.pageCount(), page)));
  }

  protected async share(copy: boolean) {
    try {
      const campaign = this.detail()?.value;
      if (!campaign) return;
      const result = copy
        ? await this.clipboard.copy(this.campaignUrl).then(() => 'copied')
        : await this.shareService.share({
            title: campaign.title,
            text: campaign.description,
            url: this.campaignUrl,
          });
      this.shareStatus.set(result === 'copied' ? 'Enlace copiado.' : 'Enlace compartido.');
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        this.shareStatus.set(
          'No pudimos compartir el enlace. Podés copiarlo desde la barra de direcciones.',
        );
      }
    }
  }

  private live<T>(request: () => Observable<T>) {
    return this.refresh$.pipe(
      switchMap(() =>
        timer(0, 60000).pipe(
          filter((tick) => tick === 0 || this.document.visibilityState === 'visible'),
          exhaustMap((tick) =>
            load(request()).pipe(filter((result) => tick === 0 || result.state !== 'loading')),
          ),
        ),
      ),
      scan(
        (previous: Result<T>, result: Result<T>): Result<T> =>
          result.state === 'error' && previous.value !== null
            ? { state: 'stale', value: previous.value }
            : result,
        { state: 'loading', value: null },
      ),
    );
  }
}
