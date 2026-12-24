// Compartido por Angular y el generador del HTML de publicación.
const url = 'https://gatarsis.com.ar/corazones';
const title = '850 corazones, un deseo | Gatarsis';
const description =
  'Cada corazón suma $1.000 para reducir nuestra deuda veterinaria. Ayudanos a seguir salvando vidas en Tandil.';
const image = 'https://gatarsis.com.ar/images/ui/corazones-850.jpg';
const alt = 'Fénix y Matilda, dos gatos rescatados por Gatarsis. 850 corazones, un deseo.';

const tags = {
  description,
  robots: 'index, follow',
  'og:url': url,
  'og:title': title,
  'og:description': description,
  'og:image': image,
  'og:image:secure_url': image,
  'og:image:type': 'image/jpeg',
  'og:image:width': '1200',
  'og:image:height': '630',
  'og:image:alt': alt,
  'twitter:card': 'summary_large_image',
  'twitter:title': title,
  'twitter:description': description,
  'twitter:image': image,
  'twitter:image:alt': alt,
};

export function matchesCampaignCard(campaign: {
  slug: string;
  status: string;
  heartGoal: number;
  unitAmountInCents: number;
  currency: string;
}) {
  return (
    campaign?.slug === 'corazones' &&
    ['ACTIVE', 'PAUSED', 'CLOSED'].includes(campaign.status) &&
    campaign.heartGoal === 850 &&
    campaign.unitAmountInCents === 100000 &&
    campaign.currency === 'ARS'
  );
}

// Al entrar directamente, el HTML ya incluye la tarjeta. Guardamos los valores
// originales una sola vez para restaurarlos al salir por el router.
export function showCampaignSeo(doc: Document) {
  function set(selector: string, attribute: string, value: string) {
    const node = doc.head.querySelector(selector);
    if (!node) return;
    if (!node.hasAttribute('data-before-campaign')) {
      const original = attribute ? node.getAttribute(attribute) : node.textContent;
      node.setAttribute('data-before-campaign', original ?? '');
    }
    if (attribute) node.setAttribute(attribute, value);
    else node.textContent = value;
  }

  set('title', '', title);
  if (!doc.head.querySelector('link[rel="canonical"]')) {
    const canonical = doc.createElement('link');
    canonical.rel = 'canonical';
    canonical.id = 'campaign-canonical';
    doc.head.append(canonical);
  }
  set('link[rel="canonical"]', 'href', url);
  for (const [key, value] of Object.entries(tags)) {
    const attr = key.startsWith('og:') ? 'property' : 'name';
    set(`meta[${attr}="${key}"]`, 'content', value);
  }

  if (!doc.getElementById('campaign-schema')) {
    const schema = doc.createElement('script');
    schema.type = 'application/ld+json';
    schema.id = 'campaign-schema';
    schema.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      url,
      name: title,
      description,
      image,
      inLanguage: 'es-AR',
      isPartOf: { '@type': 'WebSite', name: 'Gatarsis', url: 'https://gatarsis.com.ar/' },
    });
    doc.head.append(schema);
  }
}

export function restoreCampaignSeo(doc: Document) {
  for (const node of doc.head.querySelectorAll('[data-before-campaign]')) {
    const previous = node.getAttribute('data-before-campaign')!;
    if (node.matches('title')) node.textContent = previous;
    else node.setAttribute(node.matches('link') ? 'href' : 'content', previous);
    node.removeAttribute('data-before-campaign');
  }
  doc.getElementById('campaign-schema')?.remove();
  doc.getElementById('campaign-canonical')?.remove();
}
