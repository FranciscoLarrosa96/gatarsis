import type { Routes } from '@angular/router';

export const ADMIN_CAMPAIGN_ROUTES: Routes = [
  {
    path: 'campana',
    loadComponent: () => import('./admin-campaign.component').then((m) => m.AdminCampaignComponent),
  },
];
