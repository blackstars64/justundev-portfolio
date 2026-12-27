#!/usr/bin/env bash
# =============================================================================
# tools/renovate.sh — Renovate sur le dépôt du portfolio
# =============================================================================
# Auteur et contributeur : Blackstars
#
# Joue l'image officielle de Renovate, à une version figée, dans un conteneur
# jetable (docker run --rm), sur Blackstars64/justundev-portfolio (forge Gitea
# git.tetardtek.com). Renovate lit renovate.json à la racine du dépôt, sur main
# (exigé : requireConfig=required, pas de PR d'accueil : onboarding=false), et
# propose les mises à jour en PR vers dev/autonome, jamais fusionnées seules.
# Lancé chaque jour par le timer systemd utilisateur
# (infrastructure/systemd/justundev-renovate.timer), ou à la main.
#
# Le jeton et l'auteur viennent de l'environnement seulement (fichier hors du
# dépôt, en mode 600, lu par EnvironmentFile= dans le service systemd) :
#   JUSTUNDEV_RENOVATE_TOKEN         jeton de la forge (obligatoire) ;
#   JUSTUNDEV_RENOVATE_AUTEUR        auteur des commits, « Blackstars <adresse> »
#                                    (obligatoire : l'auteur est Blackstars, jamais
#                                    un bot ; aucune adresse n'est écrite ici) ;
#   JUSTUNDEV_RENOVATE_GITHUB_TOKEN  jeton github.com en lecture seule (facultatif) :
#                                    sans lui, versions des actions et notes de
#                                    version sont lues sans authentification.
# Les jetons ne passent jamais par les arguments de docker (visibles de tous dans
# la liste des processus) : ils sont exportés dans l'environnement de ce processus
# et transmis au conteneur par leur NOM (-e RENOVATE_TOKEN). Jamais affichés.
#
# Sortie : celle de docker (donc de Renovate) ; 2 sur erreur d'usage, variable
# obligatoire absente ou vide, docker absent.
# Variable (essais) : JUSTUNDEV_DOCKER — commande docker à jouer (défaut : docker).
# =============================================================================

set -euo pipefail

# Version figée : celle dont le schéma a servi à écrire renovate.json. À valider
# avec la même version, depuis la racine du dépôt :
#   npx --yes --package renovate@<version> renovate-config-validator --strict
# La changer est une décision tracée dans une PR.
RENOVATE_VERSION="45.44.5"
IMAGE="ghcr.io/renovatebot/renovate:${RENOVATE_VERSION}"
FORGE_API="https://git.tetardtek.com/api/v1/"
DEPOT="Blackstars64/justundev-portfolio"

usage() {
	cat <<'FIN'
Usage : tools/renovate.sh [--essai]
  --essai   Renovate tourne en dry-run complet (RENOVATE_DRY_RUN=full) : il lit le
            dépôt et dit ce qu'il proposerait ; rien n'est poussé, aucune PR ni
            ticket n'est ouvert.
  -h, --help  cette aide.

Variables d'environnement :
  JUSTUNDEV_RENOVATE_TOKEN         jeton de la forge (obligatoire)
  JUSTUNDEV_RENOVATE_AUTEUR        auteur des commits, « Blackstars <adresse> » (obligatoire)
  JUSTUNDEV_RENOVATE_GITHUB_TOKEN  jeton github.com en lecture seule (facultatif)

Les PR visent dev/autonome seulement et ne sont jamais fusionnées automatiquement
(renovate.json). Sortie : celle de Renovate ; 2 sur erreur d'usage, variable
absente, docker absent.
FIN
}

ESSAI=0
while (($# > 0)); do
	case "$1" in
	--essai)
		ESSAI=1
		shift
		;;
	-h | --help)
		usage
		exit 0
		;;
	*)
		echo "renovate : argument inconnu : $1" >&2
		usage >&2
		exit 2
		;;
	esac
done

if [[ -z "${JUSTUNDEV_RENOVATE_TOKEN:-}" ]]; then
	echo "renovate : JUSTUNDEV_RENOVATE_TOKEN absent ou vide — jeton de la forge, à poser dans le fichier d'environnement (hors du dépôt, mode 600) ; Renovate n'est pas lancé" >&2
	exit 2
fi
if [[ -z "${JUSTUNDEV_RENOVATE_AUTEUR:-}" ]]; then
	echo "renovate : JUSTUNDEV_RENOVATE_AUTEUR absent ou vide — auteur des commits, forme « Blackstars <adresse> » ; Renovate n'est pas lancé" >&2
	exit 2
fi
motif_auteur='^Blackstars <[^<>[:space:]]+@[^<>[:space:]]+>$'
if [[ ! "$JUSTUNDEV_RENOVATE_AUTEUR" =~ $motif_auteur ]]; then
	echo "renovate : JUSTUNDEV_RENOVATE_AUTEUR doit avoir la forme « Blackstars <adresse> » (l'auteur est Blackstars, jamais un bot) ; Renovate n'est pas lancé" >&2
	exit 2
fi

DOCKER="${JUSTUNDEV_DOCKER:-docker}"
command -v "$DOCKER" >/dev/null 2>&1 || {
	echo "renovate : outil absent : $DOCKER" >&2
	exit 2
}

# Jetons : exportés sous le nom attendu par Renovate, transmis par nom seulement.
export RENOVATE_TOKEN="$JUSTUNDEV_RENOVATE_TOKEN"
NOMS_SECRETS=(-e RENOVATE_TOKEN)
if [[ -n "${JUSTUNDEV_RENOVATE_GITHUB_TOKEN:-}" ]]; then
	export RENOVATE_GITHUB_COM_TOKEN="$JUSTUNDEV_RENOVATE_GITHUB_TOKEN"
	NOMS_SECRETS+=(-e RENOVATE_GITHUB_COM_TOKEN)
fi
unset JUSTUNDEV_RENOVATE_TOKEN JUSTUNDEV_RENOVATE_GITHUB_TOKEN

REGLAGES=(
	-e RENOVATE_PLATFORM=gitea
	# Clone par l'adresse de l'API (https) : l'adresse de clone que donne la forge
	# est en http, redirigée vers https, et git y perd ses identifiants.
	-e RENOVATE_GIT_URL=endpoint
	-e "RENOVATE_ENDPOINT=$FORGE_API"
	-e "RENOVATE_REPOSITORIES=$DEPOT"
	-e RENOVATE_ONBOARDING=false
	-e RENOVATE_REQUIRE_CONFIG=required
	-e "RENOVATE_GIT_AUTHOR=$JUSTUNDEV_RENOVATE_AUTEUR"
	-e LOG_LEVEL=info
)
if ((ESSAI == 1)); then
	REGLAGES+=(-e RENOVATE_DRY_RUN=full)
	echo "renovate : essai (dry-run complet) — rien ne sera poussé ni ouvert"
fi

echo "renovate : $IMAGE sur $DEPOT ($FORGE_API)"
rc=0
"$DOCKER" run --rm "${NOMS_SECRETS[@]}" "${REGLAGES[@]}" "$IMAGE" || rc=$?
if ((rc != 0)); then
	echo "renovate : échec (code $rc)" >&2
fi
exit "$rc"
