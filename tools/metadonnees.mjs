// =============================================================================
// tools/metadonnees.mjs — les métadonnées qu'une image publiée porte encore
// =============================================================================
// Auteur et contributeur : Blackstars
//
// Lecteur en JavaScript pur, sans aucune dépendance : le contrôle de publication
// tourne en CI sans `npm ci`. Il lit la structure du fichier (chunks, segments,
// blocs) et rend la liste des blocs de métadonnées trouvés ; une liste vide veut
// dire « aucune ». Ce qui est permis : le profil de couleur (iCCP, APP2 ICC, ICCP)
// et l'en-tête JFIF.
//
// Un format que le lecteur ne sait pas lire, un fichier tronqué ou illisible lèvent
// une erreur : jamais un passage silencieux.

/** Les extensions que le lecteur sait vérifier. */
export const VERIFIABLES = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'];

/** Les autres extensions d'image : présentes sous public/, elles font une faute. */
export const NON_VERIFIABLES = ['avif', 'heic', 'heif', 'tif', 'tiff', 'bmp', 'ico', 'jxl', 'apng', 'jp2'];

const IMAGE = new RegExp(`\\.(${[...VERIFIABLES, ...NON_VERIFIABLES].join('|')})$`, 'i');

/** Vrai si le chemin désigne une image (vérifiable ou non). */
export function estImage(chemin) {
  return IMAGE.test(chemin);
}

class Illisible extends Error {}

/** Vérifie que `n` octets sont lisibles à partir de `debut`. */
function borne(buffer, debut, n) {
  if (debut < 0 || n < 0 || debut + n > buffer.length) {
    throw new Illisible('fichier tronqué ou illisible');
  }
}

const ascii = (buffer, debut, n) => {
  borne(buffer, debut, n);
  return buffer.toString('latin1', debut, debut + n);
};

// ── PNG : signature, puis des chunks longueur / type / données / CRC ────────

const SIGNATURE_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CHUNKS_PNG = { eXIf: 'EXIF', tEXt: 'tEXt', iTXt: 'iTXt', zTXt: 'zTXt', tIME: 'tIME' };

function png(buffer) {
  borne(buffer, 0, 8);
  if (!buffer.subarray(0, 8).equals(SIGNATURE_PNG)) throw new Illisible('signature PNG absente');
  const blocs = [];
  let pos = 8;
  for (;;) {
    borne(buffer, pos, 8);
    const longueur = buffer.readUInt32BE(pos);
    const type = ascii(buffer, pos + 4, 4);
    borne(buffer, pos + 8, longueur + 4);
    if (type === 'IEND') return blocs;
    if (type in CHUNKS_PNG) {
      const motCle = buffer.toString('latin1', pos + 8, pos + 8 + Math.min(longueur, 80)).split('\0')[0];
      // Le XMP vit dans un chunk de texte (tEXt chez libvips, iTXt ailleurs) sous ce mot-clé.
      blocs.push(motCle === 'XML:com.adobe.xmp' && type !== 'tIME' ? 'XMP' : CHUNKS_PNG[type]);
    }
    pos += 12 + longueur;
  }
}

// ── JPEG : des segments FF xx jusqu'au début des données (SOS) ──────────────

function jpeg(buffer) {
  borne(buffer, 0, 2);
  if (buffer[0] !== 0xff || buffer[1] !== 0xd8) throw new Illisible('signature JPEG absente');
  const blocs = [];
  let pos = 2;
  for (;;) {
    borne(buffer, pos, 2);
    if (buffer[pos] !== 0xff) throw new Illisible('segment JPEG illisible');
    const marqueur = buffer[pos + 1];
    if (marqueur === 0xff) { pos += 1; continue; } // octet de remplissage
    if (marqueur === 0x01 || (marqueur >= 0xd0 && marqueur <= 0xd7)) { pos += 2; continue; }
    if (marqueur === 0xd9) throw new Illisible('fin de JPEG avant les données de l\'image');
    borne(buffer, pos + 2, 2);
    const longueur = buffer.readUInt16BE(pos + 2);
    if (longueur < 2) throw new Illisible('segment JPEG illisible');
    borne(buffer, pos + 2, longueur);
    if (marqueur === 0xda) {
      // Début des données : la fin de l'image (FF D9) doit suivre, sinon il manque la fin.
      if (buffer.lastIndexOf(Buffer.from([0xff, 0xd9])) < pos + 2 + longueur) {
        throw new Illisible('fichier tronqué ou illisible');
      }
      return blocs;
    }
    const debut = buffer.toString('latin1', pos + 4, pos + 4 + Math.min(longueur - 2, 40));
    if (marqueur === 0xe1) {
      blocs.push(debut.startsWith('Exif\0') ? 'EXIF' : debut.startsWith('http://ns.adobe.com/') ? 'XMP' : 'APP1');
    } else if (marqueur === 0xed) {
      blocs.push('IPTC');
    } else if (marqueur === 0xfe) {
      blocs.push('commentaire');
    }
    pos += 2 + longueur;
  }
}

// ── WebP : un conteneur RIFF de chunks ──────────────────────────────────────

function webp(buffer) {
  if (ascii(buffer, 0, 4) !== 'RIFF' || ascii(buffer, 8, 4) !== 'WEBP') throw new Illisible('en-tête WebP absent');
  const fin = 8 + buffer.readUInt32LE(4);
  borne(buffer, 0, fin);
  const blocs = [];
  let pos = 12;
  while (pos < fin) {
    const type = ascii(buffer, pos, 4);
    borne(buffer, pos + 4, 4);
    const longueur = buffer.readUInt32LE(pos + 4);
    borne(buffer, pos + 8, longueur);
    if (type === 'EXIF') blocs.push('EXIF');
    if (type === 'XMP ') blocs.push('XMP');
    pos += 8 + longueur + (longueur % 2);
  }
  if (pos > fin) throw new Illisible('fichier tronqué ou illisible');
  return blocs;
}

// ── GIF : en-tête, palettes, puis blocs d'extension et d'image ──────────────

/** Saute une suite de sous-blocs (taille, données) terminée par un octet nul. */
function sousBlocs(buffer, pos) {
  for (;;) {
    borne(buffer, pos, 1);
    const taille = buffer[pos];
    if (taille === 0) return pos + 1;
    borne(buffer, pos + 1, taille);
    pos += 1 + taille;
  }
}

function gif(buffer) {
  const version = ascii(buffer, 0, 6);
  if (version !== 'GIF87a' && version !== 'GIF89a') throw new Illisible('signature GIF absente');
  borne(buffer, 6, 7);
  const palette = (octet) => (octet & 0x80 ? 3 * 2 ** ((octet & 0x07) + 1) : 0);
  let pos = 13 + palette(buffer[10]);
  const blocs = [];
  for (;;) {
    borne(buffer, pos, 1);
    const type = buffer[pos];
    if (type === 0x3b) return blocs; // fin du fichier
    if (type === 0x21) {
      borne(buffer, pos + 1, 1);
      const etiquette = buffer[pos + 1];
      if (etiquette === 0xfe) blocs.push('commentaire');
      if (etiquette === 0xff) {
        borne(buffer, pos + 2, 1);
        if (ascii(buffer, pos + 3, Math.min(buffer[pos + 2], 11)) === 'XMP DataXMP') blocs.push('XMP');
      }
      pos = sousBlocs(buffer, pos + 2);
    } else if (type === 0x2c) {
      borne(buffer, pos, 10);
      pos = sousBlocs(buffer, pos + 10 + palette(buffer[pos + 9]) + 1);
    } else {
      throw new Illisible('bloc GIF illisible');
    }
  }
}

// ── SVG : du texte ──────────────────────────────────────────────────────────

function svg(buffer) {
  const texte = buffer.toString('utf8');
  if (!/<svg[\s>]/i.test(texte)) throw new Illisible('élément <svg> absent');
  const blocs = [];
  if (/<metadata[\s>/]/i.test(texte)) blocs.push('metadata');
  if (/rdf:RDF/.test(texte)) blocs.push('RDF');
  return blocs;
}

const LECTEURS = { png, jpg: jpeg, jpeg, webp, gif, svg };

/**
 * Les blocs de métadonnées que porte l'image (ex. ['EXIF', 'XMP']), sans doublon ;
 * une liste vide si elle n'en porte aucun.
 * Lève une erreur si le format n'est pas vérifiable ou si le fichier est illisible.
 */
export function metadonnees(buffer, extension) {
  const lecteur = LECTEURS[extension.replace(/^\./, '').toLowerCase()];
  if (!lecteur) throw new Error('format d\'image non vérifiable par le contrôle');
  return [...new Set(lecteur(buffer))];
}
