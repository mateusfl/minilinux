# mini-linux: o app (Bun) e os discos do Debian 13 + Mansão Valença.
#
#   docker build -t mini-linux .
#   docker run -p 3000:3000 mini-linux
#
# O build precisa de rede: baixa o debian.erofs do release do unkernel e roda
# o apt dentro dele (debian/build.sh, ~1-2 min).

# --- discos (Debian erofs + overlay do minicurso) ---------------------------
FROM oven/bun:1.4.4 AS disk
RUN apt-get update \
 && apt-get install -y --no-install-recommends curl ca-certificates e2fsprogs \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY debian ./debian
RUN bun run build:disk \
 && tar -C vendor -cSzf vendor/caso-data.ext4.tar.gz caso-data.ext4

# --- app --------------------------------------------------------------------
FROM oven/bun:1.4.4-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production
COPY tsconfig.json server.ts index.html ./
COPY src ./src
COPY --from=disk /app/vendor/debian.erofs ./vendor/
COPY --from=disk /app/vendor/caso-data.ext4.tar.gz ./vendor/
EXPOSE 3000
# Extrai o disco de dados (esparso) na subida preservando mtime para manter
# o ETag entre containers da mesma imagem.
CMD ["sh", "-c", "[ -f vendor/caso-data.ext4 ] || tar -xSzf vendor/caso-data.ext4.tar.gz -C vendor; exec bun server.ts"]
