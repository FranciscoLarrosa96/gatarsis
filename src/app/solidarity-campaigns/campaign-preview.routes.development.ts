import { Routes } from '@angular/router';
import { CAMPAIGN_ENVIRONMENT, CampaignApi, CampaignEnvironment } from './campaign-api';

const scenarios = [
  'corazones',
  'corazones-vacia',
  'corazones-excedentes',
  'corazones-historico',
  'corazones-pausada',
  'corazones-cerrada',
];
export const campaignReviewEntry: CampaignEnvironment | null = {
  slug: 'corazones',
  path: '/corazones',
  apiBase: '/api/v1',
  checkoutEnabled: false,
};

export const campaignPreviewRoutes: Routes = scenarios.map((slug) => ({
  path: slug,
  providers: [
    CampaignApi,
    {
      provide: CAMPAIGN_ENVIRONMENT,
      useValue: { slug, path: '/' + slug, apiBase: '/api/v1', checkoutEnabled: false },
    },
  ],
  children: [
    {
      path: '',
      pathMatch: 'full',
      loadComponent: () => import('./campaign-page.component').then((m) => m.CampaignPageComponent),
    },
    {
      path: 'retorno',
      loadComponent: () =>
        import('./campaign-return.component').then((m) => m.CampaignReturnComponent),
    },
  ],
}));
