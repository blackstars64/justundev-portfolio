#!/usr/bin/env bash
# Projet : Just'un Dev — portfolio
# Auteur et contributeur : Blackstars
# Description : porte locale (fiche PF-2). Rejoue sur la machine les checks de
#               .gitea/workflows/qualite.yml sur l'arbre d'une révision COMMITÉE
#               (HEAD par défaut, la révision poussée depuis le hook pre-push),
#               jamais sur l'arbre de travail.
#
# Règles tenues ici :
# - au premier rouge, sortie non nulle et nom du contrôle tombé ;
# - un outil absent est un échec dit tel quel, jamais un contrôle sauté ;
# - une seule exception, dite à l'écran : PORTE_SANS_NAVIGATEUR=1 (posé là où aucun
#   navigateur ne peut démarrer, comme le bac à sable du bot) laisse la fumée à la CI,
#   qui l'exige avant toute fusion. La ligne finale le répète ;
# - aucun secret de l'application : la base est un fichier jetable dans l'export.
set -euo pipefail

REV=HEAD
SEULEMENT=""
while [ $# -gt 0 ]; do
	case "$1" in
		--rev) REV="$2"; shift 2 ;;
		--seulement) SEULEMENT="$2"; shift 2 ;;
		-h|--help)
			echo "Usage : tools/porte.sh [--rev <révision>] [--seulement lint,typage,essais,build,fumee,publication,gitleaks]"
			exit 0 ;;
		*) echo "porte : option inconnue $1" >&2; exit 2 ;;
	esac
done

DEPOT=$(git rev-parse --show-toplevel)
SHA=$(git -C "$DEPOT" rev-parse --verify "$REV^{commit}")
EXPORT=$(mktemp -d -t porte-portfolio.XXXXXX)
trap 'rm -rf "$EXPORT"' EXIT

joue() { [ -z "$SEULEMENT" ] || [[ ",$SEULEMENT," == *",$1,"* ]]; }
tombe() { echo "❌ porte : contrôle « $1 » tombé (révision ${SHA:0:7})" >&2; exit 1; }
outil() { command -v "$1" >/dev/null || tombe "outils : $1 absent"; }

outil node; outil npm; outil git
git -C "$DEPOT" archive "$SHA" | tar -x -C "$EXPORT"
cd "$EXPORT"
mkdir -p .ci
export TURSO_DATABASE_URL="file:.ci/porte.db" RESEND_API_KEY="" TURSO_AUTH_TOKEN=""
# sharp prend ses binaires précompilés, comme en CI : une libvips installée sur la
# machine lui ferait tenter une compilation depuis les sources (node-gyp absent).
export SHARP_IGNORE_GLOBAL_LIBVIPS=1

echo "▶ porte : révision ${SHA:0:7}, export $EXPORT"
npm ci --no-audit --no-fund --loglevel=error >/dev/null || tombe "npm ci"
if joue lint; then npm run -s lint || tombe lint; fi
if joue typage; then npm run -s typecheck || tombe typage; fi
if joue essais; then npm run -s test || tombe essais; fi
if joue build || joue fumee; then npm run -s build >/dev/null || tombe build; fi
FUMEE_A_LA_CI=""
if joue fumee && [ "${PORTE_SANS_NAVIGATEUR:-}" = "1" ]; then
	FUMEE_A_LA_CI=1
	echo "⏭️ porte : fumée laissée à la CI (PORTE_SANS_NAVIGATEUR=1 : aucun navigateur ne démarre ici)"
elif joue fumee; then
	# Le Chromium de la machine, s'il existe : rien à télécharger.
	if [ -z "${PLAYWRIGHT_CHROMIUM:-}" ] && command -v chromium >/dev/null; then
		export PLAYWRIGHT_CHROMIUM=$(command -v chromium)
	fi
	npm run -s fumee || tombe fumee
fi
if joue publication; then
	# La base de la règle des projets figés : dev/autonome, comme les PR du bot.
	base=""
	if git -C "$DEPOT" rev-parse -q --verify origin/dev/autonome >/dev/null; then base=origin/dev/autonome; fi
	PUBLICATION_BASE="$base" PUBLICATION_TETE="$SHA" GIT_DIR="$DEPOT/.git" node tools/publication.mjs "$EXPORT" || tombe publication
fi
if joue gitleaks; then
	# Le binaire officiel, à la version et à la somme écrites dans le workflow de la
	# révision testée, mis en cache une fois (comme la porte de blacky, BK-17).
	outil curl; outil sha256sum; outil tar
	version=$(sed -n 's/^ *GITLEAKS_VERSION: *"\([0-9.]*\)".*/\1/p' .gitea/workflows/qualite.yml)
	somme=$(sed -n 's/^ *GITLEAKS_SHA256: *"\([0-9a-f]*\)".*/\1/p' .gitea/workflows/qualite.yml)
	[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ && "$somme" =~ ^[0-9a-f]{64}$ ]] || tombe "gitleaks : version ou somme illisible dans qualite.yml"
	cache="${XDG_CACHE_HOME:-$HOME/.cache}/justundev-portfolio/gitleaks-$version"
	archive="gitleaks_${version}_linux_x64.tar.gz"
	if [ ! -x "$cache/gitleaks" ]; then
		mkdir -p "$cache"
		curl -fsSLo "$cache/$archive" "https://github.com/gitleaks/gitleaks/releases/download/v${version}/$archive" || tombe "gitleaks : téléchargement"
		echo "$somme  $cache/$archive" | sha256sum -c --quiet - || { rm -f "$cache/$archive"; tombe "gitleaks : somme SHA-256"; }
		tar -xzf "$cache/$archive" -C "$cache" gitleaks || tombe "gitleaks : archive"
	fi
	"$cache/gitleaks" git --no-banner --redact --log-opts="$SHA" "$DEPOT" 2>/dev/null || tombe gitleaks
fi
if [ -n "$FUMEE_A_LA_CI" ]; then
	echo "✅ porte : verte, sans la fumée, laissée à la CI (révision ${SHA:0:7})"
else
	echo "✅ porte : verte (révision ${SHA:0:7})"
fi
