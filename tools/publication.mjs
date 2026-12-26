#!/usr/bin/env node
// =============================================================================
// tools/publication.mjs — ce qui sort sur le site public (fiches PF-11 et PF-2)
// =============================================================================
// Auteur et contributeur : Blackstars
//
// Quatre règles, les trois premières lues dans config/publication.json :
//   1. liste fermée : chaque projet de src/data/projets.ts est publiable ou figé,
//      sinon rouge (un projet hors liste n'entre que si l'owner l'ajoute) ;
//      un projet publiable dont le code n'est pas visible n'a pas de lienRepo ;
//   2. termes interdits : aucun terme nominatif (secret PUBLICATION_INTERDITS, ou
//      ~/.config/justundev-portfolio/publication-interdits.txt) ni adresse interne
//      dans le contenu ni dans les noms de fichier de `analyse` ;
//   3. projets figés : quand le changement vient du bot, leurs entrées dans
//      projets.ts et leurs images (public/projets/<slug>*) ne bougent pas ;
//   4. images sans métadonnée : aucune image sous public/, quel qu'en soit l'auteur,
//      ne porte encore d'EXIF, de position GPS, de XMP, d'IPTC, de commentaire ni de
//      date (tools/metadonnees.mjs, JavaScript pur : la CI ne fait pas `npm ci`) ;
//      un format non vérifiable ou un fichier illisible est rouge.
//
// Une liste de termes absente est ROUGE, jamais un contrôle sauté. Un terme trouvé
// n'est jamais recopié dans la sortie : seuls le fichier, la ligne et le numéro du
// terme sont dits (la sortie de la CI est lisible par d'autres).
//
// Environnement :
//   PUBLICATION_INTERDITS          la liste, un terme par ligne (CI)
//   PUBLICATION_INTERDITS_FICHIER  un autre chemin de liste (tests)
//   PUBLICATION_BASE               la révision de base (ex. origin/dev/autonome) ;
//                                  absente : la règle 3 est dite non jouée
//   PUBLICATION_AUTEUR             qui propose le changement (CI : l'auteur de la PR) ;
//                                  absent : les committers de BASE..TÊTE
//   PUBLICATION_TETE               la révision jugée (défaut HEAD ; la porte passe la
//                                  révision poussée)

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { extname, join, relative, resolve } from 'node:path';
import { estImage, metadonnees } from './metadonnees.mjs';

const RACINE = resolve(process.argv[2] ?? '.');
const fautes = [];
const notes = [];

function git(...args) {
  return execFileSync('git', ['-C', RACINE, ...args], { encoding: 'utf8' });
}

const config = JSON.parse(readFileSync(join(RACINE, 'config/publication.json'), 'utf8'));
const publiables = config.publiables ?? {};
const figes = new Set(config.figes ?? []);

// ── 1. La liste fermée ──────────────────────────────────────────────────────

/** Découpe projets.ts en blocs, un par projet : du `slug:` au suivant. */
function blocs(source) {
  const re = /slug:\s*'([^']+)'/g;
  const trouves = [...source.matchAll(re)].filter((m) => m[1] !== undefined);
  const fin = source.indexOf('\n];');
  return trouves.map((m, i) => ({
    slug: m[1],
    texte: source.slice(m.index, i + 1 < trouves.length ? trouves[i + 1].index : fin),
  }));
}

const PROJETS = 'src/data/projets.ts';
const tete = blocs(readFileSync(join(RACINE, PROJETS), 'utf8'));
for (const { slug, texte } of tete) {
  if (!(slug in publiables) && !figes.has(slug)) {
    fautes.push(`${PROJETS} : le projet « ${slug} » n'est ni publiable ni figé (config/publication.json)`);
  }
  if (publiables[slug]?.code_visible === false && /lienRepo:\s*'/.test(texte)) {
    fautes.push(`${PROJETS} : « ${slug} » ne montre pas son code, il ne peut pas avoir de lienRepo`);
  }
}

// ── 2. Les termes interdits ─────────────────────────────────────────────────

function lireInterdits() {
  if (process.env.PUBLICATION_INTERDITS !== undefined) return process.env.PUBLICATION_INTERDITS;
  const chemin = process.env.PUBLICATION_INTERDITS_FICHIER
    ?? join(homedir(), '.config/justundev-portfolio/publication-interdits.txt');
  return existsSync(chemin) ? readFileSync(chemin, 'utf8') : undefined;
}

const brut = lireInterdits();
const termes = (brut ?? '').split('\n').map((t) => t.trim()).filter((t) => t && !t.startsWith('#'));
if (termes.length === 0) {
  fautes.push('liste des termes interdits absente ou vide : secret PUBLICATION_INTERDITS, ou '
    + '~/.config/justundev-portfolio/publication-interdits.txt (fiche PF-11)');
}

const echapper = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const regles = [
  ...termes.map((t, i) => ({ nom: `terme interdit n° ${i + 1}`, re: new RegExp(echapper(t), 'i') })),
  ...(config.motifs_interdits ?? []).map((m) => ({ nom: m.nom, re: new RegExp(m.motif) })),
];

const TEXTE = /\.(tsx?|jsx?|mjs|cjs|json|md|mdx|scss|css|svg|txt|html|xml|ya?ml)$/i;

function parcourir(dossier) {
  const chemin = join(RACINE, dossier);
  if (!existsSync(chemin)) return [];
  if (statSync(chemin).isFile()) return [chemin];
  return readdirSync(chemin, { withFileTypes: true }).flatMap((e) =>
    parcourir(join(dossier, e.name)));
}

for (const fichier of (config.analyse ?? []).flatMap(parcourir)) {
  const rel = relative(RACINE, fichier);
  for (const r of regles) {
    if (r.re.test(rel)) fautes.push(`${rel} : ${r.nom}, dans le nom du fichier`);
  }
  if (!TEXTE.test(fichier)) continue;
  readFileSync(fichier, 'utf8').split('\n').forEach((ligne, i) => {
    for (const r of regles) {
      if (r.re.test(ligne)) fautes.push(`${rel}:${i + 1} : ${r.nom}`);
    }
  });
}

// ── 3. Les projets figés ────────────────────────────────────────────────────

const base = process.env.PUBLICATION_BASE;
const tet = process.env.PUBLICATION_TETE || 'HEAD';
if (!base) {
  notes.push('règle des projets figés non jouée : PUBLICATION_BASE absente');
} else {
  const auteurs = process.env.PUBLICATION_AUTEUR
    ? [process.env.PUBLICATION_AUTEUR]
    : git('log', '--format=%cn', `${base}..${tet}`).split('\n').filter(Boolean);
  if (!auteurs.includes(config.bot)) {
    notes.push(`règle des projets figés : changement de ${[...new Set(auteurs)].join(', ') || 'personne'}, pas du bot`);
  } else {
    const avant = new Map(blocs(git('show', `${base}:${PROJETS}`)).map((b) => [b.slug, b.texte]));
    const apres = new Map(tete.map((b) => [b.slug, b.texte]));
    for (const slug of figes) {
      if (avant.get(slug) !== apres.get(slug)) {
        fautes.push(`${PROJETS} : le bot a modifié le projet figé « ${slug} »`);
      }
    }
    const changes = git('diff', '--name-only', `${base}...${tet}`, '--', 'public/projets').split('\n').filter(Boolean);
    for (const f of changes) {
      const nom = f.slice('public/projets/'.length);
      for (const slug of figes) {
        if (nom.startsWith(slug)) fautes.push(`${f} : image du projet figé « ${slug} », modifiée par le bot`);
      }
    }
  }
}

// ── 4. Les images sans métadonnée ───────────────────────────────────────────

const images = parcourir('public').filter((f) => estImage(f));
for (const fichier of images) {
  const rel = relative(RACINE, fichier);
  try {
    const blocs = metadonnees(readFileSync(fichier), extname(fichier));
    if (blocs.length) fautes.push(`${rel} : métadonnées encore présentes (${blocs.join(', ')})`);
  } catch (erreur) {
    fautes.push(`${rel} : ${erreur.message}`);
  }
}

for (const n of notes) console.log(`· ${n}`);
if (fautes.length) {
  for (const f of fautes) console.error(`✗ ${f}`);
  console.error(`publication : ${fautes.length} faute(s)`);
  process.exit(1);
}
console.log(`✓ publication : ${tete.length} projets dans la liste, ${termes.length} termes interdits cherchés, `
  + `${images.length} images sans métadonnée`);
