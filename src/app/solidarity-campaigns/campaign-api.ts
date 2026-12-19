import { HttpClient } from '@angular/common/http';
import { Injectable, InjectionToken, inject } from '@angular/core';
import { timeout } from 'rxjs';

export interface CampaignEnvironment {
  slug: string;
  path: string;
  apiBase: string;
  checkoutEnabled: boolean;
  release?: boolean;
}

export const CAMPAIGN_ENVIRONMENT = new InjectionToken<CampaignEnvironment>('Campaign environment');

export function campaignSessionKey(slug: string): string {
  return 'gatarsis.campaign.' + slug;
}

export interface CampaignDetail {
  slug: string;
  title: string;
  description: string;
  story: string[];
  fundsPurpose: string;
  surplusPurpose: string;
  currency: string;
  unitAmountInCents: number;
  heartGoal: number;
  goalInCents: number;
  blockSize: number;
  status: 'ACTIVE' | 'PAUSED' | 'CLOSED';
  acceptingDonations: boolean;
  checkoutAvailable?: boolean;
  maxOnlineQuantity: number;
  heroImageUrl: string | null;
  heroImageAlt: string | null;
}

export type Section = 'MAIN' | 'EXTRA';

export interface CampaignProgress {
  grossRaisedInCents: number;
  goalInCents: number;
  completedHearts: number;
  remainingHearts: number;
  extraHearts: number;
  excessInCents: number;
  highestHeartNumber: number;
}

export interface CampaignHeart {
  number: number;
  status: 'CONFIRMED' | 'REVERSED';
  origin: 'DIRECT';
  section: Section | null;
  position: number | null;
  dedication: { displayName: string | null; message: string | null } | null;
}

export interface MuralPage {
  section: Section;
  page: number;
  pageSize: number;
  totalCount: number;
  hearts: CampaignHeart[];
}

export interface CampaignIntent {
  quantity: number;
  recognition: {
    anonymous: boolean;
    displayName?: string;
    publishName: boolean;
    message?: string;
    publishMessage: boolean;
  };
}

export interface DonationStatus {
  status: 'PENDING' | 'EXPIRED' | 'CONFIRMED' | 'PARTIALLY_REVERSED' | 'REVERSED';
  balanceInCents: number;
  amountInCents: number;
  currency: string;
  heartNumbers: number[];
  paymentState: string;
  requiresReview: boolean;
}

@Injectable()
export class CampaignApi {
  private readonly http = inject(HttpClient);
  private readonly env = inject(CAMPAIGN_ENVIRONMENT);
  private readonly campaign = this.env.apiBase + '/campaigns/' + encodeURIComponent(this.env.slug);

  detail() {
    return this.http.get<CampaignDetail>(this.campaign).pipe(timeout(10000));
  }

  progress() {
    return this.http.get<CampaignProgress>(this.campaign + '/progress').pipe(timeout(10000));
  }

  mural(section: Section, page: number) {
    return this.http
      .get<MuralPage>(this.campaign + '/hearts', { params: { section, page } })
      .pipe(timeout(10000));
  }

  heart(number: number) {
    return this.http.get<CampaignHeart>(this.campaign + '/hearts/' + number).pipe(timeout(10000));
  }

  intent(body: CampaignIntent, key: string) {
    return this.http
      .post<{ publicToken: string; amountInCents: number; currency: string }>(
        this.campaign + '/donations',
        body,
        { headers: { 'Idempotency-Key': key } },
      )
      .pipe(timeout(10000));
  }

  checkout(token: string) {
    return this.http
      .post<{ checkoutUrl: string | null }>(
        this.env.apiBase + '/campaign-payments/checkout',
        {},
        { headers: { Authorization: 'Bearer ' + token } },
      )
      .pipe(timeout(10000));
  }

  status(token: string) {
    return this.http
      .get<DonationStatus>(this.env.apiBase + '/campaign-payments/status', {
        headers: { Authorization: 'Bearer ' + token },
      })
      .pipe(timeout(10000));
  }
}
