import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, finalize, map, Observable, of, startWith, switchMap } from 'rxjs';
import { formatArsFromCents } from '../../core/admin-formatters';
import {
  Adjustment,
  AdminCampaignApi,
  Campaign,
  Donation,
  Entry,
  HeartHistory,
  Kind,
  LifecycleAction,
  Method,
} from './admin-campaign.api';

type Tab = 'summary' | 'donations' | 'moderation' | 'journal';
type Dialog =
  | { type: 'manual' }
  | { type: 'dedication'; donation: Donation }
  | { type: 'adjust'; donation: Donation }
  | { type: 'reconcile'; entry: Entry }
  | { type: 'action'; title: string; description: string; run: () => Observable<unknown> };
type Load<T> = { value: T | null; status: 'loading' | 'ok' | 'error' };
type ListQuery = { page: number; filters: Record<string, string> };

function load<T>(request: Observable<T>): Observable<Load<T>> {
  return request.pipe(
    map((value): Load<T> => ({ value, status: 'ok' })),
    startWith({ value: null, status: 'loading' } as Load<T>),
    catchError(() => of<Load<T>>({ value: null, status: 'error' })),
  );
}

export function exactCents(text: string, signed = false): number | undefined {
  const match = /^(-?)(\d+)(?:[,.](\d{1,2}))?$/.exec(text.trim());
  if (!match || (!signed && match[1])) return undefined;
  const cents = Number(match[2]) * 100 + Number((match[3] ?? '').padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents > 2_147_483_647) return undefined;
  return match[1] ? -cents : cents;
}

const actions: Record<LifecycleAction, [string, string]> = {
  publish: [
    'Publicar campaña',
    'La campaña pasará a estar activa. La visibilidad del mural y los cobros dependen de la configuración del servidor.',
  ],
  pause: [
    'Pausar campaña',
    'La pausa impide nuevas intenciones online. Los pagos ya admitidos siguen sujetos a conciliación.',
  ],
  resume: [
    'Reanudar campaña',
    'La campaña vuelve a estar activa. Los cobros dependen de la configuración del servidor.',
  ],
  close: [
    'Cerrar campaña',
    'El cierre es definitivo. Se conserva el historial y pueden conciliarse pagos ya admitidos.',
  ],
};

@Component({
  imports: [DatePipe, RouterLink],
  providers: [AdminCampaignApi],
  templateUrl: './admin-campaign.component.html',
  styleUrls: ['../admin-pages.css', './admin-campaign.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminCampaignComponent {
  private readonly api = inject(AdminCampaignApi);
  private readonly destroy = inject(DestroyRef);
  private readonly reload = signal(0);
  private readonly selectedId = signal<string | null>(null);
  private readonly historyNumber = signal<number | null>(null);
  private readonly donationQuery = signal<ListQuery>({ page: 1, filters: {} });
  private readonly journalQuery = signal<ListQuery>({ page: 1, filters: {} });
  private readonly keys = new Map<string, { fingerprint: string; key: string }>();
  protected readonly tab = signal<Tab>('summary');
  protected readonly busy = signal(false);
  protected readonly notice = signal('');
  protected readonly dialogError = signal('');
  protected readonly dialog = signal<Dialog | null>(null);
  protected readonly manualSummary = signal<{
    amount: string;
    method: string;
    name: string;
    message: string;
  } | null>(null);
  protected readonly methods: Record<Method, string> = {
    TRANSFER: 'Transferencia',
    CASH: 'Efectivo',
    EVENT: 'Jornada',
    OTHER: 'Otro',
  };
  protected readonly kinds: Record<Kind, string> = {
    CREDIT: 'Acreditación',
    REFUND: 'Devolución',
    CHARGEBACK: 'Contracargo',
    RESTORE: 'Restitución',
    REVIEW: 'En revisión',
    RECONCILIATION: 'Conciliación',
  };
  protected readonly labels: Record<string, string> = {
    DRAFT: 'Borrador',
    ACTIVE: 'Activa',
    PAUSED: 'Pausada',
    CLOSED: 'Cerrada',
    PENDING: 'Pendiente',
    EXPIRED: 'Vencida',
    CONFIRMED: 'Confirmada',
    PARTIALLY_REVERSED: 'Reversión parcial',
    REVERSED: 'Revertida',
    APPROVED: 'Aprobada',
    HIDDEN: 'Oculta',
    ONLINE: 'Online',
    MANUAL: 'Externo',
  };
  protected readonly tabs: { id: Tab; label: string }[] = [
    { id: 'summary', label: 'Resumen' },
    { id: 'donations', label: 'Aportes' },
    { id: 'moderation', label: 'Moderación' },
    { id: 'journal', label: 'Conciliación e historial' },
  ];
  protected readonly today = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 16);
  protected readonly campaign = toSignal(
    toObservable(this.reload).pipe(switchMap(() => load(this.api.campaign()))),
  );
  protected readonly dashboard = this.read((c) => this.api.dashboard(c.id));
  protected readonly donations = this.read((c) => {
    const tab = this.tab();
    const query = this.donationQuery();
    return tab === 'donations' || tab === 'moderation'
      ? this.api.donations(c.id, query.page, query.filters)
      : null;
  });
  protected readonly journal = this.read((c) => {
    const query = this.journalQuery();
    return this.tab() === 'journal' ? this.api.journal(c.id, query.page, query.filters) : null;
  });
  protected readonly detail = this.read((c) => {
    const id = this.selectedId();
    return id ? this.api.donation(c.id, id) : null;
  });
  protected readonly history = this.read((c) => {
    const number = this.historyNumber();
    return number ? this.api.heart(c.id, number) : null;
  });

  private read<T>(request: (campaign: Campaign) => Observable<T> | null) {
    const source = computed(() => {
      const campaign = this.campaign()?.value;
      return campaign ? request(campaign) : null;
    });
    return toSignal(
      toObservable(source).pipe(switchMap((value) => (value ? load(value) : of(null)))),
    );
  }

  protected money(value: number | null | undefined) {
    return value == null ? 'Sin verificar' : formatArsFromCents(value);
  }

  protected refresh() {
    this.reload.update((n) => n + 1);
  }

  protected changeTab(tab: Tab) {
    this.selectedId.set(null);
    this.historyNumber.set(null);
    this.donationQuery.set({
      page: 1,
      filters: tab === 'moderation' ? { moderation: 'PENDING' } : {},
    });
    this.journalQuery.set({ page: 1, filters: {} });
    this.tab.set(tab);
  }

  protected filter(event: SubmitEvent, kind: 'donations' | 'journal') {
    event.preventDefault();
    const fields = Object.fromEntries(
      new FormData(event.currentTarget as HTMLFormElement).entries(),
    );
    const filters: Record<string, string> = {};
    for (const [key, value] of Object.entries(fields)) {
      if (typeof value !== 'string' || !value.trim()) continue;
      filters[key] =
        key === 'from' || key === 'to' ? dateFilter(value, key === 'to') : value.trim();
    }
    if (kind === 'donations' && this.tab() === 'moderation') filters['moderation'] ||= 'PENDING';
    (kind === 'donations' ? this.donationQuery : this.journalQuery).set({ page: 1, filters });
  }

  protected changePage(kind: 'donations' | 'journal', page: number) {
    (kind === 'donations' ? this.donationQuery : this.journalQuery).update((q) => ({ ...q, page }));
  }

  protected seeDonation(id: string | null) {
    this.selectedId.set(id);
  }

  protected seeJournal(id: string) {
    this.changeTab('journal');
    this.journalQuery.set({ page: 1, filters: { donationId: id } });
    this.selectedId.set(id);
  }

  protected seeHeart(event: SubmitEvent) {
    event.preventDefault();
    const number = Number(new FormData(event.currentTarget as HTMLFormElement).get('number'));
    if (Number.isSafeInteger(number) && number > 0) this.historyNumber.set(number);
  }

  protected showHistory(number: number) {
    this.changeTab('journal');
    this.historyNumber.set(number);
  }

  protected open(element: HTMLDialogElement, dialog: Dialog) {
    if (this.busy()) return;
    this.dialogError.set('');
    this.dialog.set(dialog);
    this.manualSummary.set(null);
    if (!element.open) element.showModal();
    requestAnimationFrame(() => element.querySelector<HTMLElement>('h2')?.focus());
  }

  protected transition(element: HTMLDialogElement, campaign: Campaign, action: LifecycleAction) {
    this.open(element, {
      type: 'action',
      title: actions[action][0],
      description: actions[action][1],
      run: () => this.api.transition(campaign.id, action),
    });
  }

  protected moderate(
    element: HTMLDialogElement,
    campaign: Campaign,
    donation: Donation,
    status: 'APPROVED' | 'HIDDEN',
  ) {
    this.open(element, {
      type: 'action',
      title: status === 'APPROVED' ? 'Aprobar dedicatoria' : 'Ocultar dedicatoria',
      description:
        status === 'APPROVED'
          ? 'La dedicatoria autorizada será visible en corazones vigentes.'
          : 'Se retirará el texto del mural. El aporte conserva su estado financiero.',
      run: () => this.api.moderate(campaign.id, donation.id, status),
    });
  }

  protected withdrawName(element: HTMLDialogElement, campaign: Campaign, donation: Donation) {
    this.open(element, {
      type: 'action',
      title: 'Retirar nombre público',
      description:
        'Se retira el nombre de la actividad y del mural. Se conserva la dedicatoria y el registro financiero.',
      run: () => this.api.withdrawName(campaign.id, donation.id),
    });
  }

  protected submit(event: SubmitEvent, element: HTMLDialogElement) {
    event.preventDefault();
    const dialog = this.dialog();
    const campaign = this.campaign()?.value;
    if (!dialog || !campaign || this.busy()) return;
    if (dialog.type === 'action') {
      this.execute(element, dialog.run(), 'Cambio registrado.');
      return;
    }
    const data = new FormData(event.currentTarget as HTMLFormElement);
    const field = (name: string) => String(data.get(name) ?? '').trim();
    const checked = (name: string) => data.has(name);
    if (dialog.type === 'dedication') {
      const message = field('message');
      if (!message) {
        this.dialogError.set('Escribí la dedicatoria.');
        return;
      }
      this.execute(
        element,
        this.api.dedicate(campaign.id, dialog.donation.id, message),
        'Dedicatoria guardada. Ya se ve en los corazones vigentes del mural.',
      );
      return;
    }
    if (dialog.type !== 'manual' && !checked('verified')) {
      this.dialogError.set('Confirmá la evidencia de la operación.');
      return;
    }
    const reference = field('reference');
    if (dialog.type === 'reconcile') {
      const values = ['feesInCents', 'netInCents', 'settledInCents'].map((name) => ({
        name,
        original: field(name),
        value: exactCents(field(name), true),
      }));
      if (
        !reference ||
        !values.some((v) => v.value !== undefined) ||
        values.some((v) => v.original && v.value === undefined) ||
        (checked('fullySettled') && values[2].value === undefined)
      ) {
        this.dialogError.set(
          'Ingresá una referencia y al menos un importe válido. Para liquidación total, ingresá el importe liquidado.',
        );
        return;
      }
      const body = {
        reference,
        fullySettled: checked('fullySettled'),
        ...Object.fromEntries(
          values.filter((v) => v.value !== undefined).map((v) => [v.name, v.value]),
        ),
      };
      const scope = 'reconcile:' + dialog.entry.id;
      this.execute(
        element,
        this.api.reconcile(campaign.id, dialog.entry.id, body, this.key(scope, body)),
        'Evidencia de conciliación registrada.',
        scope,
      );
      return;
    }
    const amountInCents = exactCents(field('amount'));
    const occurredAt = field('occurredAt') + ':00-03:00';
    if (!amountInCents || !Number.isFinite(Date.parse(occurredAt))) {
      this.dialogError.set(
        'Ingresá un importe positivo con hasta dos decimales y una fecha válida.',
      );
      return;
    }
    if (dialog.type === 'adjust') {
      const body = {
        kind: field('kind') as Adjustment,
        amountInCents,
        reference,
        occurredAt,
        reason: field('reason'),
        relatedEntryId: field('relatedEntryId') || undefined,
      };
      if (!reference || !body.reason || (body.kind === 'RESTORE' && !body.relatedEntryId)) {
        this.dialogError.set(
          'Ingresá el motivo y la referencia. Vinculá el asiento de pérdida para una restitución.',
        );
        return;
      }
      const scope = 'adjust:' + dialog.donation.id;
      this.execute(
        element,
        this.api.adjust(campaign.id, dialog.donation.id, body, this.key(scope, body)),
        'Ajuste externo registrado en el diario.',
        scope,
      );
      return;
    }
    const method = field('method') as Method;
    if (!Object.hasOwn(this.methods, method) || (method === 'TRANSFER' && !reference)) {
      this.dialogError.set(
        'Elegí el medio e ingresá la referencia de la transferencia, si corresponde.',
      );
      return;
    }
    const displayName = field('displayName');
    const message = field('message');
    if (!this.manualSummary()) {
      this.manualSummary.set({
        amount: this.money(amountInCents),
        method: this.methods[method],
        name: displayName,
        message,
      });
      requestAnimationFrame(() => element.querySelector<HTMLElement>('#manual-summary')?.focus());
      return;
    }
    const body = {
      amountInCents,
      method,
      occurredAt,
      reference: reference || undefined,
      recognition: {
        anonymous: !displayName,
        displayName: displayName || undefined,
        publishName: !!displayName,
        message: message || undefined,
        publishMessage: !!message,
      },
    };
    this.execute(
      element,
      this.api.manual(campaign.id, body, this.key('manual', body)),
      'Aporte registrado. Consultá el detalle para ver corazones y remanentes.',
      'manual',
      true,
    );
  }

  private key(scope: string, body: object) {
    const fingerprint = JSON.stringify(body);
    const existing = this.keys.get(scope);
    if (existing?.fingerprint === fingerprint) return existing.key;
    const key = crypto.randomUUID();
    this.keys.set(scope, { key, fingerprint });
    return key;
  }

  private execute(
    element: HTMLDialogElement,
    request: Observable<unknown>,
    message: string,
    scope?: string,
    selectDonation = false,
  ) {
    this.busy.set(true);
    this.dialogError.set('');
    request
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: (result) => {
          if (scope) this.keys.delete(scope);
          element.close();
          this.dialog.set(null);
          if (selectDonation) {
            this.changeTab('donations');
            this.selectedId.set((result as Donation).id);
          }
          this.notice.set(message);
          this.refresh();
        },
        error: (error: unknown) => {
          const body = error instanceof HttpErrorResponse ? error.error : null;
          this.dialogError.set(
            typeof body?.message === 'string'
              ? body.message
              : 'No pudimos confirmar la operación. Podés reintentar con los mismos datos.',
          );
        },
      });
  }
}

function dateFilter(day: string, nextDay: boolean) {
  const utc = Date.parse(day + 'T00:00:00-03:00');
  return new Date(utc + (nextDay ? 86400000 : 0)).toISOString();
}
