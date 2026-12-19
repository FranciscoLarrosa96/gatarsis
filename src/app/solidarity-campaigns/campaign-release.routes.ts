import { Routes } from '@angular/router';
import { PUBLIC_API_BASE_URL } from '../shop/core/commerce.models';
import { CAMPAIGN_ENVIRONMENT, CampaignApi, CampaignEnvironment } from './campaign-api';

export const campaignReviewEntry: CampaignEnvironment = {
  slug: 'corazones',
  path: '/corazones',
  apiBase: PUBLIC_API_BASE_URL,
  checkoutEnabled: true,
  release: true,
};

export const campaignPreviewRoutes: Routes = [{
  path: campaignReviewEntry.slug,
  providers: [CampaignApi, { provide: CAMPAIGN_ENVIRONMENT, useValue: campaignReviewEntry }],
  children: [
    {
      path: '',
      pathMatch: 'full',
      loadComponent: () => import('./campaign-page.component').then((m) => m.CampaignPageComponent),
    },
    {
      path: 'retorno',
      loadComponent: () => import('./campaign-return.component').then((m) => m.CampaignReturnComponent),
    },
  ],
}];
