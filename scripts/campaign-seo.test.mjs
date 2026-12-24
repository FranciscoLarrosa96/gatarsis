import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { restoreCampaignSeo, showCampaignSeo } from '../src/app/solidarity-campaigns/campaign-seo.ts';

const campaign = { slug: 'corazones', status: 'ACTIVE', heartGoal: 850, unitAmountInCents: 100000, currency: 'ARS' };
const url = 'https://gatarsis.com.ar/corazones';

for (const state of ['public', 'draft', 'offline']) {
  test('HTML de Corazones: ' + state, async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'gatarsis-seo-'));
    const read = (file) => readFileSync(join(dir, file), 'utf8');
    const page = (route) => new JSDOM(read(route + '/index.html')).window.document;
    copyFileSync('src/index.html', join(dir, 'index.html'));
    copyFileSync('public/sitemap.xml', join(dir, 'sitemap.xml'));
    const argv = process.argv;
    process.argv = [...argv, '--campaign', '--browser-dir=' + dir];
    t.after(() => {
      process.argv = argv;
      rmSync(dir, { recursive: true, force: true });
    });
    t.mock.method(globalThis, 'fetch', async () => {
      if (state === 'offline') throw new Error('offline');
      return Response.json(state === 'public' ? campaign : { ...campaign, status: 'DRAFT' });
    });
    await import('./create-gh-pages-404.mjs?' + state);
    assert.equal(read('index.html'), readFileSync('src/index.html', 'utf8'));
    const published = state === 'public';
    const sitemap = read('sitemap.xml');
    assert.equal(sitemap.split(url).length - 1, published ? 1 : 0);
    assert.ok(!sitemap.includes('/retorno'));
    const excluded = ['corazones/retorno', 'admin/login', 'admin/campana'];
    if (!published) excluded.push('corazones');
    for (const route of excluded) {
      const doc = page(route);
      assert.equal(doc.querySelector('[name="robots"]').content, 'noindex, nofollow');
      assert.equal(doc.querySelector('[rel="canonical"], #campaign-schema'), null);
      assert.ok(!doc.head.innerHTML.includes('corazones-850.jpg'));
    }
    if (!published) {
      const recovered = page('corazones');
      showCampaignSeo(recovered);
      assert.equal(recovered.querySelector('[rel="canonical"]').href, url);
      restoreCampaignSeo(recovered);
      assert.equal(recovered.querySelector('[rel="canonical"]'), null);
      return;
    }
    const doc = page('corazones');
    assert.equal(doc.title, '850 corazones, un deseo | Gatarsis');
    assert.equal(doc.querySelector('[name="robots"]').content, 'index, follow');
    assert.equal(doc.querySelector('[rel="canonical"]').href, url);
    assert.equal(doc.querySelector('[property="og:url"]').content, url);
    assert.equal(JSON.parse(doc.querySelector('#campaign-schema').textContent).url, url);
    for (const prefix of ['og', 'twitter']) {
      const attr = prefix === 'og' ? 'property' : 'name';
      const tag = (key) => doc.querySelector(`[${attr}="${prefix}:${key}"]`).content;
      assert.equal(tag('title'), doc.title);
      assert.match(tag('description'), /\$1\.000/);
      assert.equal(tag('image'), 'https://gatarsis.com.ar/images/ui/corazones-850.jpg');
    }
    showCampaignSeo(doc);
    assert.equal(doc.querySelectorAll('#campaign-schema').length, 1);
    restoreCampaignSeo(doc);
    assert.equal(doc.head.innerHTML, new JSDOM(read('index.html')).window.document.head.innerHTML);
  });
}
