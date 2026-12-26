// =============================================================================
// tests/outils/images.test.mjs — npm run images : réduire, nettoyer, refuser
// =============================================================================
// Auteur et contributeur : Blackstars

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import sharp from 'sharp';
import { traiter } from '../../tools/images.mjs';
import { metadonnees } from '../../tools/metadonnees.mjs';
import { EXIF_AVEC_GPS, RACINE, XMP, dossierTemporaire, porteGps, uni } from './aides.mjs';

let tmp;
let apports;
let sortie;

beforeEach(() => {
  tmp = dossierTemporaire();
  apports = join(tmp.chemin, 'apports');
  sortie = join(tmp.chemin, 'sortie');
  mkdirSync(join(apports, 'mon-projet'), { recursive: true });
});
afterEach(() => tmp.nettoyer());

const lancer = (...args) => spawnSync(process.execPath, [join(RACINE, 'tools/images.mjs'), ...args], {
  encoding: 'utf8',
});

test('une photo de 2400 px avec EXIF et position GPS sort en WebP de 1600 px sans aucune métadonnée', async () => {
  const source = join(apports, 'mon-projet', 'Accueil.JPG');
  await uni(2400, 1600).withExif(EXIF_AVEC_GPS).withXmp(XMP).jpeg().toFile(source);

  // Témoin : l'entrée porte bien la position GPS, sinon l'essai ne prouve rien.
  const entree = await sharp(source).metadata();
  assert.ok(porteGps(entree.exif), 'la photo d\'entrée devrait porter une position GPS');
  assert.ok(entree.xmp, 'la photo d\'entrée devrait porter du XMP');
  assert.deepEqual(metadonnees(readFileSync(source), 'jpg'), ['EXIF', 'XMP']);

  const resultat = await traiter({ apports, sortie });
  assert.equal(resultat.refusees.length, 0);
  assert.equal(resultat.ecrites.length, 1);

  const destination = join(sortie, 'mon-projet', 'Accueil.webp');
  assert.equal(resultat.ecrites[0].destination, destination);
  const sortieMeta = await sharp(destination).metadata();
  assert.equal(sortieMeta.format, 'webp');
  assert.equal(sortieMeta.width, 1600);
  assert.equal(sortieMeta.height, 1067);
  assert.equal(sortieMeta.exif, undefined);
  assert.equal(sortieMeta.xmp, undefined);
  assert.equal(sortieMeta.iptc, undefined);
  assert.deepEqual(metadonnees(readFileSync(destination), 'webp'), []);
});

test('une image de 800 px de large est refusée, la sortie le dit, rien n\'est écrit', async () => {
  const source = join(apports, 'mon-projet', 'petite.png');
  await uni(800, 600).png().toFile(source);

  const r = lancer('--apports', apports, '--sortie', sortie);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /petite\.png/);
  assert.ok(r.stderr.includes(source), 'la sortie devrait donner le chemin de l\'image refusée');
  assert.match(r.stderr, /800 px de large : moins de 1200 px de large ; aucun agrandissement/);
  assert.match(r.stdout, /0 écrite\(s\), 1 refusée\(s\)/);
  assert.equal(existsSync(sortie), false, 'aucun fichier ne devrait être écrit');
});

test('les autres images sont traitées malgré un refus', async () => {
  await uni(800, 600).png().toFile(join(apports, 'mon-projet', 'a-petite.png'));
  await uni(1500, 1000).png().toFile(join(apports, 'mon-projet', 'b-grande.png'));

  const r = lancer('--apports', apports, '--sortie', sortie);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /1 écrite\(s\), 1 refusée\(s\)/);
  assert.ok(existsSync(join(sortie, 'mon-projet', 'b-grande.webp')));
  assert.equal(existsSync(join(sortie, 'mon-projet', 'a-petite.webp')), false);
});

test('une image de 1300 px n\'est pas agrandie', async () => {
  await uni(1300, 900).jpeg().toFile(join(apports, 'mon-projet', 'moyenne.jpeg'));

  const resultat = await traiter({ apports, sortie });
  assert.equal(resultat.ecrites.length, 1);
  const meta = await sharp(join(sortie, 'mon-projet', 'moyenne.webp')).metadata();
  assert.equal(meta.width, 1300);
  assert.equal(meta.height, 900);
});

test('l\'orientation EXIF est appliquée avant de juger la largeur', async () => {
  // Stockée 1000 × 1400, orientation 6 (90°) : vue, elle fait 1400 de large.
  await uni(1000, 1400).withMetadata({ orientation: 6 }).jpeg().toFile(join(apports, 'mon-projet', 'tournee.jpg'));
  // Stockée 1400 × 1000, orientation 6 : vue, elle ne fait que 1000 de large.
  await uni(1400, 1000).withMetadata({ orientation: 6 }).jpeg().toFile(join(apports, 'mon-projet', 'etroite.jpg'));

  const resultat = await traiter({ apports, sortie });
  assert.deepEqual(resultat.refusees.map((r) => r.source), [join(apports, 'mon-projet', 'etroite.jpg')]);
  assert.match(resultat.refusees[0].raison, /^1000 px de large/);
  const meta = await sharp(join(sortie, 'mon-projet', 'tournee.webp')).metadata();
  assert.equal(meta.width, 1400);
  assert.equal(meta.height, 1000);
  assert.equal(meta.orientation, undefined);
});

test('un dossier qui n\'est pas un slug est refusé, un fichier qui n\'est pas une image est ignoré', async () => {
  mkdirSync(join(apports, 'Mon_Projet'));
  await uni(1600, 900).png().toFile(join(apports, 'Mon_Projet', 'image.png'));
  writeFileSync(join(apports, 'mon-projet', 'notes.txt'), 'pas une image');

  const r = lancer('--apports', apports, '--sortie', sortie);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Mon_Projet : refusée, nom de dossier qui n'est pas un slug/);
  assert.match(r.stdout, /notes\.txt : ignoré, pas une image/);
  assert.equal(existsSync(sortie), false);
});

test('un dossier d\'apports absent sort en 1 avec un message clair', () => {
  const r = lancer('--apports', join(tmp.chemin, 'absent'), '--sortie', sortie);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /dossier d'apports absent/);
});

test('un dossier d\'apports vide sort en 0 et le dit', () => {
  const vide = join(tmp.chemin, 'vide');
  mkdirSync(vide);
  const r = lancer('--apports', vide, '--sortie', sortie);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /dossier d'apports vide/);
  assert.match(r.stdout, /0 écrite\(s\), 0 refusée\(s\)/);
});
