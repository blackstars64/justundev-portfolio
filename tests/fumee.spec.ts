// =============================================================================
// tests/fumee.spec.ts — chaque page publique s'ouvre, sans erreur (fiche PF-2)
// =============================================================================
// Pour chaque route : réponse < 400, aucune erreur de console, aucune exception
// non attrapée, et aucune ressource du site (image, script, style, API) en échec.
// Les pages projet sont prises dans src/data/projets.ts : une fiche ajoutée est
// testée sans toucher à ce fichier.

import { test, expect, type Page } from '@playwright/test';
import { projets } from '../src/data/projets';

const ROUTES = [
  '/',
  '/projets',
  ...projets.map((p) => `/projets/${p.slug}`),
  '/stack',
  '/dataviz',
  '/contact',
  '/calendrier',
];

function surveiller(page: Page, origine: string) {
  const fautes: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') fautes.push(`console : ${m.text()}`);
  });
  page.on('pageerror', (e) => fautes.push(`exception : ${e.message}`));
  page.on('requestfailed', (r) => {
    if (r.url().startsWith(origine)) fautes.push(`requête échouée : ${r.url()} (${r.failure()?.errorText})`);
  });
  page.on('response', (r) => {
    if (r.url().startsWith(origine) && r.status() >= 400) fautes.push(`HTTP ${r.status()} : ${r.url()}`);
  });
  return fautes;
}

for (const route of ROUTES) {
  test(`fumée ${route}`, async ({ page, baseURL }) => {
    const fautes = surveiller(page, baseURL!);
    const reponse = await page.goto(route, { waitUntil: 'networkidle' });
    expect(reponse, `aucune réponse pour ${route}`).not.toBeNull();
    expect(reponse!.status(), `statut de ${route}`).toBeLessThan(400);
    await expect(page.locator('body')).not.toBeEmpty();
    expect(fautes, `fautes relevées sur ${route}`).toEqual([]);
  });
}

// ── Gabarit étude de cas ────────────────────────────────────────────────────
// Les projets qui l'utilisent sont tirés des données. Leurs blocs sortent dans
// l'ordre voulu, le bloc des visuels seulement s'il y a des visuels, chaque image
// a un texte alternatif, et l'appel à l'action mène au calendrier et au contact.

const ETUDES = projets.filter((p) => p.etudeDeCas);

test('au moins un projet utilise le gabarit étude de cas', () => {
  expect(ETUDES.length, 'aucun projet avec etudeDeCas : les tests du gabarit seraient vides').toBeGreaterThan(0);
});

for (const projet of ETUDES) {
  test(`étude de cas /projets/${projet.slug} : blocs, visuels et appel à l'action`, async ({ page }) => {
    const visuels = projet.etudeDeCas!.visuels ?? [];
    await page.goto(`/projets/${projet.slug}`);

    const blocs = await page.locator('[data-bloc]').evaluateAll((els) =>
      els.map((e) => e.getAttribute('data-bloc')));
    expect(blocs, `blocs de /projets/${projet.slug}`).toEqual([
      'probleme',
      'solution',
      'resultat',
      ...(visuels.length > 0 ? ['visuels'] : []),
      'stack',
      'action',
    ]);

    const alts = await page.locator('[data-bloc="visuels"] img').evaluateAll((els) =>
      els.map((e) => e.getAttribute('alt') ?? ''));
    expect(alts, 'une image par visuel').toHaveLength(visuels.length);
    for (const alt of alts) expect(alt.trim(), 'texte alternatif vide').not.toBe('');

    const action = page.locator('[data-bloc="action"]');
    await expect(action.locator('a[href="/calendrier"]')).toHaveCount(1);
    await expect(action.locator('a[href="/contact"]')).toHaveCount(1);
  });
}

for (const route of ['/robots.txt', '/sitemap.xml', '/opengraph-image']) {
  test(`fumée ${route}`, async ({ request }) => {
    const r = await request.get(route);
    expect(r.status(), `statut de ${route}`).toBeLessThan(400);
  });
}
