#!/bin/bash
# Roda DENTRO do Debian (arm64), no build: debian/build.sh dá boot no
# debian.erofs oficial com o disco de dados (caso-data.ext4) e monta os
# arquivos gerados em /mnt/setup. Tudo instalado aqui fica na camada upper do
# overlay em /data/distros/debian/upper.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

setup=/mnt/setup
dir="$setup/var/tmp/mini-linux"
pkgs=$(sed 's/#.*//' "$dir/packages.txt" | xargs)

# O debian:trixie-slim descarta man pages em /etc/dpkg/dpkg.cfg.d/docker.
# Removemos apenas a exclusão de /usr/share/man para `man <cmd>` funcionar.
for f in /etc/dpkg/dpkg.cfg.d/*; do
	[ -f "$f" ] && sed -i '\|/usr/share/man|d' "$f"
done

# Instala os pacotes do minicurso e os apps Wayland/Xwayland.
# A imagem já tem os índices de snapshot/main prontos; atualizamos para garantir
# que os .deb atuais batam com os espelhos do Debian.
apt-get update
apt-get install -y --no-install-recommends $pkgs
# Restaura as man pages dos comandos que já vêm na imagem base.
apt-get install -y --reinstall --no-install-recommends \
	coreutils findutils grep sed tar gzip bash procps util-linux diffutils

# Limpa apenas o cache de .deb baixados (mantém os índices originais no lower).
apt-get clean
rm -rf /var/lib/apt/lists/*

# Copia os arquivos do minicurso e do jogo para o sistema de arquivos.
cp -a "$setup/mansao" /mansao
cp -a "$setup/opt/caso" /opt/caso
cp -a "$setup/root/." /root/
cp -a "$setup/usr/local/bin/." /usr/local/bin/
cp -a "$setup/etc/." /etc/
chmod 755 /usr/local/bin/missao /usr/local/bin/pista /usr/local/bin/investigar \
	/usr/local/bin/relembrar /usr/local/bin/acusar /usr/local/bin/x11-demo

# Prepara os usuários suspeitos e empacota os níveis cifrados do jogo.
mkdir -p /var/tmp/mini-linux
cp -a "$dir/caso" /var/tmp/mini-linux/caso
bash /var/tmp/mini-linux/caso/preparar.sh
rm -rf /var/tmp/mini-linux

# Diretório de sockets do X11 já criado com permissão 1777 para o Xwayland.
install -d -m 1777 /tmp/.X11-unix

echo "mini-linux: pacotes instalados: $pkgs"
