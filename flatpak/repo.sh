#!/bin/sh
# Signs a .flatpak file and makes the folder where Flatpak and Discover look for new versions. Then the file is
# made again, so it knows that address and the key. GitHub does this, see .github/workflows. Run with:
#   FLATPAK_KEY="$(cat secret-key.asc)" flatpak/repo.sh silisium-3d.flatpak folder
set -eu
url=${FLATPAK_URL:-https://ggv7373.github.io/Silisium_3D/flatpak}
file=$1
repo=$2
[ -n "${FLATPAK_KEY:-}" ] || { echo "The secret FLATPAK_KEY is missing, see docs/developers.md"; exit 1; }
GNUPGHOME=$(mktemp -d)
export GNUPGHOME
trap 'rm -rf "$GNUPGHOME"' EXIT
printf '%s\n' "$FLATPAK_KEY" | gpg --batch --quiet --import
key=$(gpg --list-secret-keys --with-colons | awk -F: '/^fpr/ { print $10; exit }')
gpg --export "$key" > "$GNUPGHOME/public.gpg"
ostree init --mode=archive-z2 --repo="$repo"
flatpak build-import-bundle --gpg-sign="$key" --gpg-homedir="$GNUPGHOME" "$repo" "$file"
flatpak build-update-repo --title="Silisium 3D" --gpg-sign="$key" --gpg-homedir="$GNUPGHOME" "$repo"
flatpak build-bundle --repo-url="$url" --gpg-keys="$GNUPGHOME/public.gpg" \
  --runtime-repo=https://dl.flathub.org/repo/flathub.flatpakrepo "$repo" "$file" io.github.ggv7373.silisium3d stable
