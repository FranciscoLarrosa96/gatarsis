import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const override = process.argv.find((arg) => arg.startsWith('--browser-dir='));
const browserDir = override
  ? resolve(override.slice('--browser-dir='.length))
  : join(root, 'dist', 'rescatadosTandil', 'browser');
const indexPath = join(browserDir, 'index.html');
const notFoundPath = join(browserDir, '404.html');

if (!existsSync(indexPath)) {
  throw new Error(`No se encontro ${indexPath}. Ejecuta primero el build de produccion.`);
}

copyFileSync(indexPath, notFoundPath);
console.log(`GitHub Pages fallback creado: ${notFoundPath}`);

if (process.argv.includes('--campaign')) {
  const { JSDOM } = await import('jsdom');
  const { matchesCampaignCard, showCampaignSeo } = await import('../src/app/solidarity-campaigns/campaign-seo.ts');
  const index = readFileSync(indexPath, 'utf8');
  const dom = new JSDOM(index);
  const doc = dom.window.document;
  const sitemapPath = join(browserDir, 'sitemap.xml');
  const entry = '  <url><loc>https://gatarsis.com.ar/corazones</loc></url>\n';
  const sitemap = readFileSync(sitemapPath, 'utf8').replace(entry, '');
  let published = false;
  try {
    const response = await fetch('https://gatarsisback.onrender.com/api/v1/campaigns/corazones', {
      signal: AbortSignal.timeout(12000),
    });
    const campaign = response.ok ? await response.json() : null;
    published = matchesCampaignCard(campaign);
  } catch {
    console.warn('No se pudo verificar la publicación de Corazones.');
  }

  if (published) {
    showCampaignSeo(doc);
    writeFileSync(sitemapPath, sitemap.replace('</urlset>', entry + '</urlset>'));
  } else {
    console.warn('Corazones queda fuera del sitemap y con noindex.');
    writeFileSync(sitemapPath, sitemap);
  }
  const publicHtml = published ? dom.serialize() : null;
  const privateDom = new JSDOM(index);
  const head = privateDom.window.document.head;
  head.querySelector('meta[name="robots"]').content = 'noindex, nofollow';
  head.querySelector('link[rel="canonical"]')?.remove();
  const noindex = privateDom.serialize();
  for (const route of ['corazones', 'corazones/retorno', 'admin/campana', 'admin/login']) {
    const directory = join(browserDir, route);
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, 'index.html'), route === 'corazones' && publicHtml ? publicHtml : noindex);
  }
}
