// =============================================================================
// tests/outils/metadonnees.test.mjs — le lecteur de la règle 4 de publication
// =============================================================================
// Auteur et contributeur : Blackstars

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import sharp from 'sharp';
import { metadonnees } from '../../tools/metadonnees.mjs';
import { EXIF_AVEC_GPS, XMP, uni } from './aides.mjs';

const petite = () => uni(64, 48);

describe('PNG', () => {
  test('sans métadonnée : aucun bloc', async () => {
    assert.deepEqual(metadonnees(await petite().png().toBuffer(), 'png'), []);
  });
  test('avec EXIF et XMP : les deux blocs', async () => {
    const buffer = await petite().withExif(EXIF_AVEC_GPS).withXmp(XMP).png().toBuffer();
    assert.deepEqual(metadonnees(buffer, '.PNG').sort(), ['EXIF', 'XMP']);
  });
  test('avec seulement un profil de couleur : aucun bloc', async () => {
    const buffer = await petite().withIccProfile('srgb').png().toBuffer();
    assert.equal((await sharp(buffer).metadata()).hasProfile, true, 'témoin : le profil devrait être là');
    assert.deepEqual(metadonnees(buffer, 'png'), []);
  });
  test('tronqué : une faute', async () => {
    const buffer = await petite().png().toBuffer();
    assert.throws(() => metadonnees(buffer.subarray(0, buffer.length - 20), 'png'), /tronqué/);
  });
});

describe('JPEG', () => {
  test('sans métadonnée : aucun bloc', async () => {
    assert.deepEqual(metadonnees(await petite().jpeg().toBuffer(), 'jpg'), []);
  });
  test('avec EXIF et XMP : les deux blocs', async () => {
    const buffer = await petite().withExif(EXIF_AVEC_GPS).withXmp(XMP).jpeg().toBuffer();
    assert.deepEqual(metadonnees(buffer, 'jpeg'), ['EXIF', 'XMP']);
  });
  test('avec seulement un profil de couleur : aucun bloc', async () => {
    const buffer = await petite().withIccProfile('srgb').jpeg().toBuffer();
    assert.equal((await sharp(buffer).metadata()).hasProfile, true, 'témoin : le profil devrait être là');
    assert.deepEqual(metadonnees(buffer, 'jpg'), []);
  });
  test('tronqué : une faute', async () => {
    const buffer = await petite().jpeg().toBuffer();
    assert.throws(() => metadonnees(buffer.subarray(0, buffer.length - 10), 'jpg'), /tronqué/);
    assert.throws(() => metadonnees(buffer.subarray(0, 30), 'jpg'), /tronqué/);
  });
});

describe('WebP', () => {
  test('sans métadonnée : aucun bloc', async () => {
    assert.deepEqual(metadonnees(await petite().webp().toBuffer(), 'webp'), []);
  });
  test('EXIF gardé d\'un JPEG (keepExif) : le bloc EXIF', async () => {
    const jpeg = await petite().withExif(EXIF_AVEC_GPS).jpeg().toBuffer();
    const buffer = await sharp(jpeg).keepExif().webp().toBuffer();
    assert.deepEqual(metadonnees(buffer, 'webp'), ['EXIF']);
  });
  test('avec EXIF et XMP : les deux blocs', async () => {
    const buffer = await petite().withExif(EXIF_AVEC_GPS).withXmp(XMP).webp().toBuffer();
    assert.deepEqual(metadonnees(buffer, 'webp').sort(), ['EXIF', 'XMP']);
  });
  test('avec seulement un profil de couleur : aucun bloc', async () => {
    const buffer = await petite().withIccProfile('srgb').webp().toBuffer();
    assert.equal((await sharp(buffer).metadata()).hasProfile, true, 'témoin : le profil devrait être là');
    assert.deepEqual(metadonnees(buffer, 'webp'), []);
  });
  test('tronqué : une faute', async () => {
    const buffer = await petite().webp().toBuffer();
    assert.throws(() => metadonnees(buffer.subarray(0, buffer.length - 10), 'webp'), /tronqué/);
  });
});

describe('GIF', () => {
  test('sans métadonnée : aucun bloc', async () => {
    assert.deepEqual(metadonnees(await petite().gif().toBuffer(), 'gif'), []);
  });
  test('avec une extension commentaire : le bloc commentaire', async () => {
    const buffer = await petite().gif().toBuffer();
    // Une extension commentaire (21 FE), glissée juste avant la fin (3B).
    const commentaire = Buffer.concat([Buffer.from([0x21, 0xfe, 5]), Buffer.from('salut'), Buffer.from([0])]);
    const avec = Buffer.concat([buffer.subarray(0, -1), commentaire, buffer.subarray(-1)]);
    assert.deepEqual(metadonnees(avec, 'gif'), ['commentaire']);
  });
  test('tronqué : une faute', async () => {
    const buffer = await petite().gif().toBuffer();
    assert.throws(() => metadonnees(buffer.subarray(0, buffer.length - 5), 'gif'), /tronqué/);
  });
});

describe('SVG', () => {
  test('sans métadonnée : aucun bloc', () => {
    assert.deepEqual(metadonnees(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>'), 'svg'), []);
  });
  test('avec un élément metadata et du RDF : les deux blocs', () => {
    const texte = '<svg xmlns="http://www.w3.org/2000/svg"><metadata><rdf:RDF></rdf:RDF></metadata></svg>';
    assert.deepEqual(metadonnees(Buffer.from(texte), 'svg'), ['metadata', 'RDF']);
  });
});

test('une extension non vérifiable est une faute', async () => {
  const buffer = await petite().avif().toBuffer();
  assert.throws(() => metadonnees(buffer, 'avif'), /format d'image non vérifiable par le contrôle/);
  assert.throws(() => metadonnees(Buffer.alloc(10), 'tiff'), /non vérifiable/);
});

test('un fichier qui n\'est pas ce que dit son extension est une faute', () => {
  assert.throws(() => metadonnees(Buffer.from('pas une image du tout'), 'png'), /signature PNG absente/);
  assert.throws(() => metadonnees(Buffer.alloc(0), 'jpg'), /tronqué/);
});
