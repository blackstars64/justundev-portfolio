// =============================================================================
// tests/outils/renovate.test.mjs — le lanceur de Renovate et sa configuration
// =============================================================================
// Auteur et contributeur : Blackstars
//
// tools/renovate.sh est joué avec un faux docker (JUSTUNDEV_DOCKER) qui écrit ses
// arguments et la valeur de RENOVATE_TOKEN reçue dans un fichier : aucun réseau,
// aucun conteneur. Les jetons d'essai sont fictifs.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RACINE } from './aides.mjs';

const SCRIPT = join(RACINE, 'tools/renovate.sh');
const JETON = 'jeton-fictif-forge-0123456789';
const JETON_GITHUB = 'jeton-fictif-github-9876543210';
const AUTEUR = 'Blackstars <auteur@exemple.invalid>';

/** Un faux docker : écrit ses arguments (un par ligne) et l'environnement reçu. */
function fauxDocker(dossier, code = 0) {
  const chemin = join(dossier, 'docker');
  writeFileSync(
    chemin,
    `#!/usr/bin/env bash
printf '%s\\n' "$@" > "${dossier}/args"
printf 'RENOVATE_TOKEN=%s\\nRENOVATE_GITHUB_COM_TOKEN=%s\\n' "\${RENOVATE_TOKEN:-}" "\${RENOVATE_GITHUB_COM_TOKEN:-}" > "${dossier}/env"
exit ${code}
`,
  );
  chmodSync(chemin, 0o755);
  return chemin;
}

function jouer({ args = [], env = {}, code = 0, docker } = {}) {
  const dossier = mkdtempSync(join(tmpdir(), 'renovate-essai-'));
  try {
    const base = { PATH: process.env.PATH, JUSTUNDEV_DOCKER: docker ?? fauxDocker(dossier, code) };
    const r = spawnSync('bash', [SCRIPT, ...args], { env: { ...base, ...env }, encoding: 'utf8' });
    const lire = (f) => (existsSync(join(dossier, f)) ? readFileSync(join(dossier, f), 'utf8') : null);
    return { code: r.status, sortie: r.stdout + r.stderr, args: lire('args'), env: lire('env') };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

const COMPLET = { JUSTUNDEV_RENOVATE_TOKEN: JETON, JUSTUNDEV_RENOVATE_AUTEUR: AUTEUR };

test('sans jeton : sort en 2, docker n\'est pas lancé', () => {
  const r = jouer({ env: { JUSTUNDEV_RENOVATE_AUTEUR: AUTEUR } });
  assert.equal(r.code, 2);
  assert.equal(r.args, null);
  assert.match(r.sortie, /JUSTUNDEV_RENOVATE_TOKEN absent/);
});

test('sans auteur : sort en 2, docker n\'est pas lancé', () => {
  const r = jouer({ env: { JUSTUNDEV_RENOVATE_TOKEN: JETON } });
  assert.equal(r.code, 2);
  assert.equal(r.args, null);
});

test('un auteur qui n\'est pas Blackstars est refusé', () => {
  for (const auteur of ['renovate[bot] <bot@exemple.invalid>', 'Blackstars', 'brain-blackstars <b@exemple.invalid>']) {
    const r = jouer({ env: { ...COMPLET, JUSTUNDEV_RENOVATE_AUTEUR: auteur } });
    assert.equal(r.code, 2, auteur);
    assert.equal(r.args, null, auteur);
  }
});

test('un argument inconnu : sort en 2', () => {
  const r = jouer({ args: ['--vite'], env: COMPLET });
  assert.equal(r.code, 2);
  assert.equal(r.args, null);
});

test('docker absent : sort en 2', () => {
  const r = jouer({ env: COMPLET, docker: '/nulle/part/docker' });
  assert.equal(r.code, 2);
  assert.match(r.sortie, /outil absent/);
});

test('une passe normale : image figée, ce dépôt seul, aucun dry-run', () => {
  const r = jouer({ env: COMPLET });
  assert.equal(r.code, 0, r.sortie);
  const args = r.args.trim().split('\n');
  assert.deepEqual(args.slice(0, 2), ['run', '--rm']);
  assert.equal(args.at(-1), 'ghcr.io/renovatebot/renovate:45.44.5');
  assert.ok(args.includes('RENOVATE_REPOSITORIES=Blackstars64/justundev-portfolio'));
  assert.ok(args.includes('RENOVATE_PLATFORM=gitea'));
  assert.ok(args.includes('RENOVATE_REQUIRE_CONFIG=required'));
  assert.ok(args.includes(`RENOVATE_GIT_AUTHOR=${AUTEUR}`));
  assert.ok(!args.some((a) => a.startsWith('RENOVATE_DRY_RUN')));
});

test('le jeton passe par son nom, jamais par les arguments ni la sortie', () => {
  const r = jouer({ env: { ...COMPLET, JUSTUNDEV_RENOVATE_GITHUB_TOKEN: JETON_GITHUB } });
  assert.equal(r.code, 0, r.sortie);
  for (const secret of [JETON, JETON_GITHUB]) {
    assert.ok(!r.args.includes(secret), 'jeton dans les arguments de docker');
    assert.ok(!r.sortie.includes(secret), 'jeton dans la sortie');
  }
  const args = r.args.trim().split('\n');
  assert.ok(args.includes('RENOVATE_TOKEN'));
  assert.ok(args.includes('RENOVATE_GITHUB_COM_TOKEN'));
  assert.match(r.env, new RegExp(`^RENOVATE_TOKEN=${JETON}$`, 'm'));
  assert.match(r.env, new RegExp(`^RENOVATE_GITHUB_COM_TOKEN=${JETON_GITHUB}$`, 'm'));
});

test('sans jeton github.com : il n\'est pas transmis', () => {
  const r = jouer({ env: COMPLET });
  assert.ok(!r.args.split('\n').includes('RENOVATE_GITHUB_COM_TOKEN'));
});

test('--essai : dry-run complet', () => {
  const r = jouer({ args: ['--essai'], env: COMPLET });
  assert.equal(r.code, 0, r.sortie);
  assert.ok(r.args.split('\n').includes('RENOVATE_DRY_RUN=full'));
  assert.match(r.sortie, /rien ne sera poussé/);
});

test('un échec de docker se plaint et rend son code', () => {
  const r = jouer({ env: COMPLET, code: 3 });
  assert.equal(r.code, 3);
  assert.match(r.sortie, /échec \(code 3\)/);
});

// ── renovate.json ────────────────────────────────────────────────────────────

const config = JSON.parse(readFileSync(join(RACINE, 'renovate.json'), 'utf8'));

test('renovate.json : les PR visent dev/autonome seulement', () => {
  assert.deepEqual(config.baseBranchPatterns, ['dev/autonome']);
});

test('renovate.json : aucune fusion automatique, où que ce soit', () => {
  assert.equal(config.automerge, false);
  assert.equal(config.platformAutomerge, false);
  assert.equal(config.vulnerabilityAlerts.automerge, false);
  for (const regle of config.packageRules) assert.notEqual(regle.automerge, true, regle.description);
  const derniere = config.packageRules.at(-1);
  assert.deepEqual(derniere.matchPackageNames, ['*']);
  assert.equal(derniere.automerge, false);
  assert.equal(derniere.platformAutomerge, false);
});

test('renovate.json : Next et React ont chacun leur PR, majeures à part', () => {
  const groupe = (nom) => config.packageRules.find((r) => r.groupName === nom);
  const next = groupe('Next');
  assert.ok(next.matchPackageNames.includes('next'));
  assert.ok(next.matchPackageNames.includes('eslint-config-next'));
  assert.equal(next.separateMajorMinor, true);
  const react = groupe('React');
  assert.ok(react.matchPackageNames.includes('react'));
  assert.ok(react.matchPackageNames.includes('react-dom'));
  assert.ok(!react.matchPackageNames.includes('next'));
});

test('renovate.json : les workflows de .gitea/ sont lus', () => {
  const motif = config['github-actions'].managerFilePatterns[0];
  const re = new RegExp(motif.slice(1, -1));
  assert.ok(re.test('.gitea/workflows/qualite.yml'));
});

test('renovate.json : les noms de branche n\'ont pas de « / » (la forge refuse %2F)', () => {
  assert.equal(config.branchPrefix, 'renovate-');
  assert.ok(!config.branchPrefix.includes('/'));
  assert.ok(!('additionalBranchPrefix' in config), 'un préfixe additionnel pourrait réintroduire un « / »');
});

test('renovate.json : le lockfile est dédupliqué après chaque mise à jour npm', () => {
  assert.ok(config.postUpdateOptions.includes('npmDedupe'));
});
