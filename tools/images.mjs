#!/usr/bin/env node
// =============================================================================
// tools/images.mjs — les photos des projets, prêtes pour le site public
// =============================================================================
// Auteur et contributeur : Blackstars
//
// Lit .apports/<slug>/ (les originaux, jamais commités) et écrit, pour chaque
// image, public/projets/<slug>/<nom>.webp :
//   - l'orientation EXIF est appliquée d'abord : la photo ne sort pas couchée,
//     et la largeur jugée est celle d'après l'orientation ;
//   - moins de 1200 px de large : refusée, rien n'est écrit (jamais d'agrandissement) ;
//   - sinon réduite à 1600 px de large au plus, en WebP, sans aucune métadonnée
//     (ni EXIF, ni position GPS, ni XMP, ni IPTC, ni date) ;
//   - un autre fichier qu'une image est ignoré, et dit.
// Sortie 1 s'il y a au moins un refus (toutes les autres images sont traitées),
// ou si le dossier d'apports est absent ; 0 sinon.
//
// Usage : npm run images [-- --apports <dossier> --sortie <dossier>]
//         (défauts : .apports et public/projets, à la racine du dépôt)

import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, isAbsolute, join, parse, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import sharp from 'sharp';

export const LARGEUR_MIN = 1200;
export const LARGEUR_MAX = 1600;

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const IMAGE = /\.(jpe?g|png|webp|avif|tiff?|heic|heif|gif)$/i;

/** Le chemin tel qu'on le montre : relatif au dossier courant s'il y est, sinon absolu. */
function montrer(chemin) {
  const rel = relative(process.cwd(), chemin);
  return rel && !rel.startsWith('..') && !isAbsolute(rel) ? rel : chemin;
}

/** Traite une image ; rend l'image écrite, ou lève une erreur dont le message dit pourquoi elle est refusée. */
async function convertir(source, destination) {
  const meta = await sharp(source).metadata();
  const largeur = meta.autoOrient?.width ?? meta.width;
  if (largeur < LARGEUR_MIN) {
    throw new Error(`${largeur} px de large : moins de ${LARGEUR_MIN} px de large ; aucun agrandissement`);
  }
  mkdirSync(dirname(destination), { recursive: true });
  // Sans keepMetadata / withMetadata, sharp n'écrit aucune métadonnée (ni profil) et
  // convertit en sRGB.
  const info = await sharp(source)
    .autoOrient()
    .resize({ width: LARGEUR_MAX, withoutEnlargement: true })
    .webp()
    .toFile(destination);
  return { largeur: info.width, hauteur: info.height };
}

/**
 * Traite tout le dossier d'apports.
 * Rend { ecrites, refusees, ignorees } :
 *   ecrites  : [{ source, destination, largeur, hauteur }]
 *   refusees : [{ source, raison }]
 *   ignorees : [{ source, raison }]
 * Lève une erreur si le dossier d'apports est absent.
 */
export async function traiter({ apports = join(RACINE, '.apports'), sortie = join(RACINE, 'public/projets') } = {}) {
  apports = resolve(apports);
  sortie = resolve(sortie);
  if (!existsSync(apports)) throw new Error(`dossier d'apports absent : ${montrer(apports)}`);

  const resultat = { ecrites: [], refusees: [], ignorees: [] };
  const entrees = readdirSync(apports, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const dossier of entrees) {
    const cheminDossier = join(apports, dossier.name);
    if (!dossier.isDirectory()) {
      resultat.ignorees.push({ source: cheminDossier, raison: 'hors d\'un dossier de projet' });
      continue;
    }
    if (!SLUG.test(dossier.name)) {
      resultat.refusees.push({
        source: cheminDossier,
        raison: 'nom de dossier qui n\'est pas un slug (minuscules, chiffres, tirets)',
      });
      continue;
    }
    const destinations = new Map();
    const fichiers = readdirSync(cheminDossier, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const fichier of fichiers) {
      const source = join(cheminDossier, fichier.name);
      if (!fichier.isFile() || !IMAGE.test(fichier.name)) {
        resultat.ignorees.push({ source, raison: fichier.isFile() ? 'pas une image' : 'pas un fichier' });
        continue;
      }
      const destination = join(sortie, dossier.name, `${parse(fichier.name).name}.webp`);
      if (destinations.has(destination)) {
        resultat.refusees.push({ source, raison: `même nom de sortie que ${montrer(destinations.get(destination))}` });
        continue;
      }
      destinations.set(destination, source);
      try {
        resultat.ecrites.push({ source, destination, ...(await convertir(source, destination)) });
      } catch (erreur) {
        resultat.refusees.push({ source, raison: erreur.message });
      }
    }
  }
  return resultat;
}

/** Les lignes de compte rendu d'un traitement. */
export function rapport({ ecrites, refusees, ignorees }) {
  return [
    ...ecrites.map((e) => `✓ ${montrer(e.source)} → ${montrer(e.destination)} (${e.largeur} × ${e.hauteur})`),
    ...ignorees.map((i) => `· ${montrer(i.source)} : ignoré, ${i.raison}`),
    ...refusees.map((r) => `✗ ${montrer(r.source)} : refusée, ${r.raison}`),
    `images : ${ecrites.length} écrite(s), ${refusees.length} refusée(s)`,
  ];
}

async function principal() {
  let options;
  try {
    ({ values: options } = parseArgs({ options: { apports: { type: 'string' }, sortie: { type: 'string' } } }));
  } catch (erreur) {
    console.error(`images : ${erreur.message}`);
    console.error('Usage : npm run images [-- --apports <dossier> --sortie <dossier>]');
    process.exit(2);
  }
  let resultat;
  try {
    resultat = await traiter(options);
  } catch (erreur) {
    console.error(`✗ images : ${erreur.message}`);
    process.exit(1);
  }
  if (resultat.ecrites.length + resultat.refusees.length + resultat.ignorees.length === 0) {
    console.log('· images : dossier d\'apports vide, rien à faire');
  }
  for (const ligne of rapport(resultat)) {
    (ligne.startsWith('✗') ? console.error : console.log)(ligne);
  }
  process.exit(resultat.refusees.length ? 1 : 0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await principal();
}
