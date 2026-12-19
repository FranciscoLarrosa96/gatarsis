import { DestroyRef, inject } from '@angular/core';
import { Meta } from '@angular/platform-browser';

export function preventCampaignIndexing() {
  const meta = inject(Meta);
  const old = meta.getTag('name="robots"')?.content;
  const tag = meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
  inject(DestroyRef).onDestroy(() => {
    if (!tag) return;
    if (old === undefined) meta.removeTagElement(tag);
    else tag.content = old;
  });
}

export function campaignMoney(cents: number, currency: string) {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
  }).format(cents / 100);
}
