# Just'un Dev — portfolio

## Présentation

**Just'un Dev**, c'est le portfolio d'un développeur web freelance : les projets
réalisés, la stack utilisée, quelques visualisations de données, un formulaire de
contact et un calendrier pour demander un rendez-vous.

Le site est en ligne : **[www.justundev.fr](https://www.justundev.fr)**

Ce dépôt contient son code source. La suite s'adresse aux développeurs.

## Stack et lancement en local

- [Next.js](https://nextjs.org) 16 (App Router), React 19, TypeScript
- SCSS (Sass, CSS modules)
- D3 pour les graphiques
- Base libSQL / Turso (`@libsql/client`) : les tables sont créées au premier accès
- Envoi des mails avec Resend
- Node.js 24 (version utilisée par l'intégration continue)

```bash
npm ci
cp .env.example .env.local
mkdir -p data
```

Dans `.env.local`, mettre au minimum `TURSO_DATABASE_URL=file:data/local.db` :
une base locale en fichier, sans jeton, créée au premier lancement (le dossier
`data/` est ignoré par git). Puis :

```bash
npm run dev
```

et ouvrir dans le navigateur l'adresse affichée dans le terminal (port 3000).

Pour servir le build de production : `npm run build` puis `npm run start`.

Si la machine a sa propre libvips installée, `npm ci` tente de compiler sharp
(la préparation des images) et échoue : lancer plutôt
`SHARP_IGNORE_GLOBAL_LIBVIPS=1 npm ci`, qui prend ses binaires précompilés.

## Variables d'environnement et scripts de qualité

Les noms attendus sont listés dans [`.env.example`](.env.example), sans valeur.
Les vraies valeurs vont dans `.env.local`, qui n'est jamais commité.

| Variable | Rôle |
|---|---|
| `TURSO_DATABASE_URL` | adresse de la base libSQL / Turso (`file:...` en local) |
| `TURSO_AUTH_TOKEN` | jeton Turso, inutile pour une base en fichier |
| `RESEND_API_KEY` | clé Resend pour l'envoi des mails |
| `CONTACT_TO_EMAIL` | adresse qui reçoit les messages du site |
| `ADMIN_SECRET` | secret serveur |

Sans `RESEND_API_KEY` ni `CONTACT_TO_EMAIL`, le site s'affiche, mais le formulaire
de contact ne peut pas envoyer de mail.

Scripts :

| Commande | Ce qu'elle fait |
|---|---|
| `npm run lint` | ESLint |
| `npm run typecheck` | vérification des types TypeScript (`tsc --noEmit`) |
| `npm run build` | build de production |
| `npm run fumee` | test de fumée Playwright : chaque page publique s'ouvre sans erreur |
| `npm run publication` | contrôle de ce qui est publié sur le site |
| `npm run images` | prépare les photos des projets : lit `.apports/<slug>/` (jamais commité), applique l'orientation, réduit à 1600 px de large au plus et écrit `public/projets/<slug>/<nom>.webp` sans aucune métadonnée (ni EXIF, ni position GPS) ; une image de moins de 1200 px de large est refusée, jamais agrandie |
| `npm test` | essais des outils (`tools/`), avec le lanceur intégré de Node |

Le test de fumée sert le build de production avec une base jetable et sans aucun
secret. Il demande un build et le dossier `.ci/` :

```bash
mkdir -p .ci && npm run build && npm run fumee
```

Il utilise le Chromium de Playwright (`npx playwright install chromium`), ou celui
de la machine si `PLAYWRIGHT_CHROMIUM` en donne le chemin
(ex. `PLAYWRIGHT_CHROMIUM=/usr/bin/chromium npm run fumee`).

Le contrôle de publication vérifie que chaque projet affiché figure dans la liste
fermée de `config/publication.json`, et qu'aucun terme interdit ni aucune adresse
interne n'apparaît dans le contenu publié. La liste des termes interdits n'est pas
dans le dépôt : sans elle, le contrôle est rouge, volontairement.

Les mêmes contrôles tournent en intégration continue
(`.gitea/workflows/qualite.yml`, avec en plus une recherche de secrets par
gitleaks). `tools/porte.sh` les rejoue en local sur la dernière révision commitée ;
pour qu'ils jouent avant chaque push :

```bash
git config core.hooksPath .githooks
```

## Mises à jour des dépendances

Renovate propose les mises à jour des dépendances (npm, actions des workflows) en
PR vers `dev/autonome`, une fois par jour. Aucune n'est fusionnée automatiquement :
chaque PR passe les checks exigés et se relit. Next (`next` et `eslint-config-next`)
et React ont chacun leur PR, et une montée majeure arrive seule dans la sienne.
La configuration est `renovate.json`, lue sur `main`.

`tools/renovate.sh` joue l'image officielle de Renovate, à une version figée, dans
un conteneur jetable (Docker). Le jeton et l'auteur des commits viennent d'un
fichier hors du dépôt, en mode 600 (modèle : `infrastructure/systemd/renovate.env.example`) :

```bash
install -d -m 700 ~/.config/justundev
install -m 600 infrastructure/systemd/renovate.env.example ~/.config/justundev/renovate.env
# puis remplir le fichier
```

Le timer systemd utilisateur fait une passe par jour, dans un worktree à lui remis
sur `origin/main` avant chaque passe :

```bash
git worktree add --detach ~/Dev/Gitea/justundev-portfolio-renovate origin/main
cp infrastructure/systemd/justundev-renovate.{service,timer} ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now justundev-renovate.timer
```

À la main, sans rien pousser ni ouvrir : `tools/renovate.sh --essai`, avec les
variables du fichier d'environnement chargées.

## Structure du dépôt

```
src/
  app/                pages (App Router)
    page.tsx          accueil
    projets/          liste des projets et page de chaque projet ([slug])
    stack/            la stack
    dataviz/          visualisations de données
    contact/          formulaire de contact
    calendrier/       demande de rendez-vous
    api/              routes serveur (contact, calendrier)
  components/         composants React
  data/projets.ts     les projets affichés
  lib/                base de données, mails, utilitaires serveur
  styles/             styles globaux, variables et mixins SCSS
public/               images et fichiers statiques
tests/                test de fumée Playwright ; outils/ : essais des outils
tools/                contrôle de publication, préparation des images, contrôles locaux, Renovate
config/               liste des projets publiables
.gitea/workflows/     intégration continue
infrastructure/       modèles systemd du timer de Renovate
renovate.json         configuration de Renovate
```

---

Tous droits réservés.

— Blackstars
