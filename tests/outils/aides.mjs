// =============================================================================
// tests/outils/aides.mjs — ce que partagent les essais des outils
// =============================================================================
// Auteur et contributeur : Blackstars
//
// Les images d'essai sont fabriquées ici par sharp, dans un dossier temporaire :
// aucune image n'est commitée, aucune photo réelle n'est utilisée.

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

export const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

/** Une position GPS fictive (le témoin des essais) et quelques champs EXIF. */
export const EXIF_AVEC_GPS = {
  IFD0: { Copyright: 'essai', DateTime: '2026:01:02 03:04:05', Make: 'Appareil fictif' },
  IFD3: {
    GPSLatitudeRef: 'N',
    GPSLatitude: '45/1 30/1 1234/100',
    GPSLongitudeRef: 'E',
    GPSLongitude: '4/1 50/1 4321/100',
  },
};

export const XMP = '<?xml version="1.0"?><x:xmpmeta xmlns:x="adobe:ns:meta/">'
  + '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">'
  + '<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">'
  + '<dc:creator><rdf:Seq><rdf:li>Auteur fictif</rdf:li></rdf:Seq></dc:creator>'
  + '</rdf:Description></rdf:RDF></x:xmpmeta>';

/** Un dossier temporaire, et de quoi le supprimer. */
export function dossierTemporaire() {
  const chemin = mkdtempSync(join(tmpdir(), 'essais-outils-'));
  return { chemin, nettoyer: () => rmSync(chemin, { recursive: true, force: true }) };
}

/** Une image unie de la taille donnée (un objet sharp, à compléter puis écrire). */
export function uni(largeur, hauteur) {
  return sharp({ create: { width: largeur, height: hauteur, channels: 3, background: '#3a6ea5' } });
}

/**
 * Vrai si le bloc EXIF brut (tel que le rend metadata() de sharp) porte une
 * position GPS : un pointeur vers l'IFD GPS (balise 0x8825) dans l'IFD0, et dans
 * cet IFD une latitude (balise 2) et une longitude (balise 4).
 */
export function porteGps(exif) {
  if (!exif) return false;
  const tiff = exif.toString('latin1', 0, 6) === 'Exif\0\0' ? exif.subarray(6) : exif;
  const le = tiff.toString('latin1', 0, 2) === 'II';
  const u16 = (o) => (le ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o));
  const u32 = (o) => (le ? tiff.readUInt32LE(o) : tiff.readUInt32BE(o));
  const balises = (ifd) => Array.from({ length: u16(ifd) }, (_, i) => ifd + 2 + 12 * i);
  const pointeur = balises(u32(4)).find((e) => u16(e) === 0x8825);
  if (pointeur === undefined) return false;
  const gps = balises(u32(pointeur + 8)).map(u16);
  return gps.includes(2) && gps.includes(4);
}
