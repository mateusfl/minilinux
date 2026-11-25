#!/usr/bin/env bash
# Gera os discos do mini-linux para o unkernel 0.2.0 (Debian 13 arm64 + Wayland):
#   - vendor/debian.erofs      imagem oficial read-only do release do unkernel
#   - vendor/caso-data.ext4    disco kwdata com overlay dos pacotes + Mansão Valença
#
# Precisa de: curl, e2fsprogs (mke2fs, e2fsck) e Bun.
#
#   bun run build:disk         (DATA_SIZE=2G por padrão, esparso)

set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
out="$root/vendor"
dl="$root/vendor/downloads"
size="${DATA_SIZE:-2G}"
mkdir -p "$out" "$dl"

# Release do unkernel compatível com a versão travada em package.json.
UNKERNEL_TAG="v0.2.0-261125-cec0a49"
DEBIAN_EROFS_NAME="debian-${UNKERNEL_TAG}.erofs"
DEBIAN_EROFS_URL="https://github.com/pithings/unkernel/releases/download/${UNKERNEL_TAG}/debian.erofs"
DEBIAN_EROFS_SHA256="fc16bf81ce9104e0df2ce9e3f3b7ed59b29c0ee01f59a5e2d4a0230145057e5c"

fetch_verified() {
	local url="$1" file="$2" sum="$3"
	if [ -f "$file" ] && echo "$sum  $file" | sha256sum -c --status; then return 0; fi
	echo "baixando: $url"
	curl -fL --retry 3 -o "$file.part" "$url"
	echo "$sum  $file.part" | sha256sum -c --status || { echo "sha256 inválido: $url" >&2; rm -f "$file.part"; exit 1; }
	mv "$file.part" "$file"
}

export PATH="$PATH:/usr/sbin:/sbin"
for t in mke2fs e2fsck; do
	command -v "$t" >/dev/null || { echo "precisa de $t (pacote e2fsprogs)" >&2; exit 1; }
done

# --- 1. Imagem base oficial do Debian 13 (arm64, read-only erofs) -----------
erofs_dl="$dl/$DEBIAN_EROFS_NAME"
fetch_verified "$DEBIAN_EROFS_URL" "$erofs_dl" "$DEBIAN_EROFS_SHA256"
cp -f "$erofs_dl" "$out/debian.erofs"
echo "distro: $out/debian.erofs ($(du -h "$out/debian.erofs" | cut -f1))"

# --- 2. Stage dos arquivos do minicurso e do Caso da Mansão Valença ---------
state="$out/build"
setup="$state/setup"
rm -rf "$setup"
mkdir -p "$setup/var/tmp/mini-linux" "$setup/root" "$setup/etc" "$setup/usr/local/bin"

cp -a "$root/debian/rootfs/." "$setup/"
cp "$root/debian/packages.txt" "$root/debian/install-packages.sh" "$setup/var/tmp/mini-linux/"

# Gera o cenário e os níveis do jogo (determinístico).
bun "$root/debian/caso/gerar.ts" "$setup"
cp "$root/debian/caso/preparar.sh" "$setup/var/tmp/mini-linux/caso/"

# --- 3. Disco de dados (kwdata) populado dentro do próprio Debian -----------
img="$out/caso-data.ext4"
rm -f "$img.tmp"
truncate -s "$size" "$img.tmp"
mke2fs -q -F -t ext4 -b 4096 -m 1 -L kwdata \
	-E lazy_itable_init=0,lazy_journal_init=0 \
	"$img.tmp"

echo "pacotes: instalando debian/packages.txt e preparando o caso no guest (~1-2 min)..."
cli="$root/node_modules/unkernel/dist"
bun "$cli/cli.mjs" \
	--kernel "$cli/unkernel.wasm" \
	--distro "$out/debian.erofs" \
	--data "$img.tmp" \
	--user root \
	--mount "$setup:/mnt/setup:ro" \
	--mem 1024 \
	--timeout 1800 \
	--input '{4}bash /mnt/setup/var/tmp/mini-linux/install-packages.sh && sync && poweroff || reboot\n' \
	> "$state/packages.log" 2>&1 || {
	tail -50 "$state/packages.log" >&2
	echo "pacotes: falhou (log completo em $state/packages.log)" >&2
	exit 1
}

grep -a "mini-linux: pacotes instalados" "$state/packages.log" | tail -1
e2fsck -fy "$img.tmp" >/dev/null 2>&1 || [ $? -eq 1 ] || { e2fsck -fn "$img.tmp"; exit 1; }
e2fsck -fn "$img.tmp" >/dev/null 2>&1 || { e2fsck -fn "$img.tmp"; exit 1; }
mv "$img.tmp" "$img"
echo "data disk: $img ($size, $(du -h "$img" | cut -f1) alocados)"
