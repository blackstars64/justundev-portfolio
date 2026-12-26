// =============================================================================
// tests/outils/publication.test.mjs — la règle 4 : aucune image publiée avec métadonnées
// =============================================================================
// Auteur et contributeur : Blackstars
//
// Un mini-dépôt dans un dossier temporaire : la configuration et la liste des
// projets du vrai dépôt, et une image sous public/projets/.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { traiter } from '../../tools/images.mjs';
import { EXIF_AVEC_GPS, RACINE, dossierTemporaire, uni } from './aides.mjs';

let tmp;
let arbre;

beforeEach(() => {
  tmp = dossierTemporaire();
  arbre = join(tmp.chemin, 'depot');
  for (const fichier of ['config/publication.json', 'src/data/projets.ts']) {
    mkdirSync(join(arbre, fichier, '..'), { recursive: true });
    copyFileSync(join(RACINE, fichier), join(arbre, fichier));
  }
  mkdirSync(join(arbre, 'public/projets'), { recursive: true });
});
afterEach(() => tmp.nettoyer());

function publication() {
  const env = { ...process.env, PUBLICATION_INTERDITS: 'terme-bidon-xyz' };
  delete env.PUBLICATION_BASE;
  return spawnSync(process.execPath, [join(RACINE, 'tools/publication.mjs'), arbre], { encoding: 'utf8', env });
}

test('une image publiée qui porte encore son EXIF est rouge ; nettoyée, elle passe', async () => {
  const sale = join(arbre, 'public/projets/essai.jpg');
  await uni(2400, 1600).withExif(EXIF_AVEC_GPS).jpeg().toFile(sale);

  const rouge = publication();
  assert.equal(rouge.status, 1, rouge.stdout + rouge.stderr);
  assert.match(rouge.stderr, /✗ public\/projets\/essai\.jpg : métadonnées encore présentes \(EXIF\)/);

  // La même image passée par npm run images, à sa place.
  const apports = join(tmp.chemin, 'apports');
  mkdirSync(join(apports, 'essai'), { recursive: true });
  copyFileSync(sale, join(apports, 'essai', 'essai.jpg'));
  rmSync(sale);
  const resultat = await traiter({ apports, sortie: join(arbre, 'public/projets') });
  assert.equal(resultat.ecrites.length, 1);

  const vert = publication();
  assert.equal(vert.status, 0, vert.stdout + vert.stderr);
  assert.match(vert.stdout, /✓ publication : .*1 images sans métadonnée/);
});

test('une image publiée dans un format non vérifiable est rouge', async () => {
  await uni(64, 48).avif().toFile(join(arbre, 'public/projets/essai.avif'));

  const r = publication();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /✗ public\/projets\/essai\.avif : format d'image non vérifiable par le contrôle/);
});
