import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { ADMIN_API_BASE_URL } from '../../core/admin-api.config';
import type { CampaignProgress } from '../../../solidarity-campaigns/campaign-api';

export type Origin = 'MANUAL' | 'ONLINE';
export type Moderation = 'PENDING' | 'APPROVED' | 'HIDDEN';
export type State = 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'CLOSED';
export type LifecycleAction = 'publish' | 'pause' | 'resume' | 'close';
export type Kind = 'CREDIT' | 'REFUND' | 'CHARGEBACK' | 'RESTORE' | 'REVIEW' | 'RECONCILIATION';
export type Adjustment = Extract<Kind, 'REFUND' | 'CHARGEBACK' | 'RESTORE'>;
export type Method = 'TRANSFER' | 'CASH' | 'EVENT' | 'OTHER';

export interface Campaign {
  id: string;
  title: string;
  currency: string;
  status: State;
  heartGoal: number;
  unitAmountInCents: number;
  checkoutAvailable?: boolean;
}

export interface Dashboard extends CampaignProgress {
  grossCreditedInCents: number;
  refundedInCents: number;
  chargebacksInCents: number;
  restoredInCents: number;
  verifiedFeesInCents: number | null;
  knownNetInCents: number | null;
  settledInCents: number | null;
  pendingSettlementKnownInCents: number | null;
  netGoalInCents: number;
  netGoalProgressPercent: number | null;
  pendingSettlementCount: number;
  pendingReconciliationCount: number;
  reviewCount: number;
}

export interface Recognition {
  anonymous: boolean;
  displayName?: string | null;
  publishName: boolean;
  publishMessage: boolean;
  message?: string | null;
}

export interface Donation {
  id: string;
  origin: Origin;
  method: Method | null;
  reference: string | null;
  amountInCents: number;
  balanceInCents: number;
  heartQuantity: number;
  currency: string;
  status: string;
  moderation: Moderation;
  creditedAt: string | null;
  createdAt: string;
  expiresAt: string | null;
  recognition: Recognition;
}

interface Heart {
  number: number;
  origin: 'DIRECT';
  active: boolean;
}

export interface DonationDetail extends Donation {
  heartCount: number;
  hearts: Heart[];
}

export interface Entry {
  id: string;
  donationId: string | null;
  relatedEntryId: string | null;
  actorId: string | null;
  kind: Kind;
  source: string;
  amountInCents: number;
  currency: string;
  reference: string | null;
  reason: string | null;
  effectiveAt: string;
  feesInCents: number | null;
  netInCents: number | null;
  settledInCents: number | null;
  fullySettled: boolean | null;
}

export interface HeartHistory extends Heart {
  createdEntryId: string;
  donationId: string | null;
  changes: { entryId: string; active: boolean; kind: Kind; effectiveAt: string }[];
}

export interface Page<T> {
  page: number;
  pageSize: number;
  totalCount: number;
  items: T[];
}

export interface ManualDonation {
  amountInCents: number;
  method: Method;
  reference?: string;
  occurredAt: string;
  recognition: Recognition;
}

export interface AdjustmentBody {
  kind: Adjustment;
  amountInCents: number;
  reference: string;
  reason: string;
  occurredAt: string;
  relatedEntryId?: string;
}

export interface ReconciliationBody {
  reference: string;
  feesInCents?: number;
  netInCents?: number;
  settledInCents?: number;
  fullySettled: boolean;
}

@Injectable()
export class AdminCampaignApi {
  private readonly http = inject(HttpClient);
  private readonly base = ADMIN_API_BASE_URL + '/campaigns';

  campaign() {
    return this.http.get<Campaign>(this.base + '/by-slug/corazones');
  }
  dashboard(id: string) {
    return this.http.get<Dashboard>(this.base + '/' + id + '/dashboard');
  }
  donations(id: string, page: number, filters: Record<string, string>) {
    return this.http.get<Page<Donation>>(this.base + '/' + id + '/donations', {
      params: { page, ...filters },
    });
  }
  donation(id: string, donationId: string) {
    return this.http.get<DonationDetail>(this.base + '/' + id + '/donations/' + donationId);
  }
  journal(id: string, page: number, filters: Record<string, string>) {
    return this.http.get<Page<Entry>>(this.base + '/' + id + '/financial-entries', {
      params: { page, ...filters },
    });
  }
  heart(id: string, number: number) {
    return this.http.get<HeartHistory>(this.base + '/' + id + '/hearts/' + number + '/history');
  }
  manual(id: string, body: ManualDonation, key: string) {
    return this.post<Donation>(id, '/donations/manual', body, key);
  }
  adjust(id: string, donationId: string, body: AdjustmentBody, key: string) {
    return this.post<Entry>(id, '/donations/' + donationId + '/adjust', body, key);
  }
  reconcile(id: string, entryId: string, body: ReconciliationBody, key: string) {
    return this.post<Entry>(id, '/financial-entries/' + entryId + '/reconcile', body, key);
  }
  moderate(id: string, donationId: string, status: 'APPROVED' | 'HIDDEN') {
    return this.post(id, '/donations/' + donationId + '/moderation', { status });
  }
  dedicate(id: string, donationId: string, message: string) {
    return this.post(id, '/donations/' + donationId + '/dedication', { message });
  }
  withdrawName(id: string, donationId: string) {
    return this.post(id, '/donations/' + donationId + '/recognition/withdraw-name', {});
  }
  transition(id: string, action: LifecycleAction) {
    return this.post<Campaign>(id, '/' + action, {});
  }
  private post<T>(id: string, suffix: string, body: object, key?: string) {
    return this.http.post<T>(this.base + '/' + id + suffix, body, {
      headers: key ? { 'Idempotency-Key': key } : {},
    });
  }
}
