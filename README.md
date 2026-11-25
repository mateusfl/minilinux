# mini-linux

Um **Debian 13 (Trixie arm64)** de verdade rodando no navegador, com suporte a
apps gráficos via **Wayland** e **Xwayland**, feito para a parte prática de um
minicurso de Linux. O kernel Linux 7.x compilado para WebAssembly vem do
[unkernel](https://github.com/pithings/unkernel) (`0.2.0`), o compositor Wayland
vem do [wland](https://github.com/pithings/wland), e o app é Bun + TypeScript +
React.

```sh
bun install
bun run build:disk   # baixa vendor/debian.erofs e gera vendor/caso-data.ext4 (~1-2 min)
bun dev              # http://localhost:3000
```

Precisa de um browser com JSPI (Chrome/Edge 137+, Firefox 153+, Safari 27+).
Tudo roda na aba de cada pessoa: o servidor só entrega arquivos estáticos.

## Peças

- `debian/build.sh`: baixa o `debian.erofs` oficial do release do `unkernel`
  (SHA-256 fixado) e cria o disco de dados `vendor/caso-data.ext4` (label
  `kwdata`). No build, dá boot na imagem com a CLI do unkernel (com rede),
  instala os pacotes extras de `debian/packages.txt` e empacota o jogo dentro
  do overlay. No navegador o sistema continua sem rede.
- `debian/packages.txt`: ferramentas de terminal (`nano`, `file`, `man-db`,
  `manpages`, `zip`, `bc`...), apps Wayland nativos (`foot`, `galculator`,
  `l3afpad`, sem gerenciador de arquivos) e uma demo de X11 via Xwayland
  (`xwayland`, `twm`, `xterm`, `x11-apps`).
- `debian/rootfs/` e `debian/caso/`: **O Caso da Mansão Valença** e o script
  `x11-demo` para demonstrar X11/Xorg dentro do Wayland.
- `server.ts`: `Bun.serve` servindo `index.html`, `/unkernel.wasm`,
  `/wland.wasm`, `/debian.erofs` e `/caso-data.ext4` (com Range requests e ETag).
- `src/disk.ts`: disco de dados `/caso-data.ext4` com persistência Copy-on-Write
  no IndexedDB (uma aba por vez salva; novo build invalida overlays antigos).
- `src/wm.ts`, `src/WindowFrame.tsx` e `src/wayland.ts`: janela de fundo preto
  minimalista com o terminal aberto por padrão e janelas Wayland reais
  compostas sob demanda pelo `wland` (via `vsock` porta 1023 e `/dev/kwshm`).
- `src/App.tsx`, `src/cheatsheet.ts` e `src/Cheatsheet.tsx`: barra inferior
  enxuta com alternador de janelas, menu **Apps** (apps Linux nativos), painel
  **Comandos** (cola com busca) e menu **Reiniciar**.

## Deploy (Docker / Dokploy)

```sh
docker build -t mini-linux .
docker run -p 3000:3000 mini-linux
```

O `Dockerfile` gera os discos num estágio de build, copia `vendor/debian.erofs`
direto (já compactado) e leva `vendor/caso-data.ext4` compactado com `tar -S`
para a imagem final, extraindo na subida preservando o `mtime` (mantendo o ETag
entre redeploys sem mudança no disco).

## O Caso da Mansão Valença

A prática do minicurso é um mistério em 15 níveis, inspirado no formato do
[Bandit](https://overthewire.org/wargames/bandit/) (OverTheWire): a resposta de
cada nível libera o próximo, e cada nível pede um comando novo. A mansão fica
em `/mansao`: pastas são cômodos e gavetas, arquivos são cartas e diários.

No terminal: `missao` (o que fazer), `pista` (dicas progressivas),
`investigar <resposta>`, `relembrar` (revê pistas e missões anteriores) e, no
fim, `acusar <nome>`.

| # | Pista | Comando |
|---|---|---|
| 1 | o bilhete do inspetor | `ls`, `cat` |
| 2 | atrás da estante da biblioteca | `cd`, `ls -a` |
| 3 | a carta com espaços no nome | aspas, Tab |
| 4 | a pasta de provas | `mkdir`, `cp`, `mv`, `rm`, `nano` |
| 5 | a única gaveta com texto | `file`, `*` |
| 6 | o diário escondido | `find`, `head` |
| 7 | a página sobre veneno | `grep` |
| 8 | a última ocorrência | `tail` |
| 9 | quem jantou uma única vez | `sort \| uniq -u` |
| 10 | quem mais entrou na biblioteca | `grep \| cut \| sort \| uniq -c` |
| 11 | a carta queimada | `base64 -d` |
| 12 | o cofre do Barão | `chmod +x`, `./`, `cd`, `ls`, `cat`, `nano` |
| 13 | os dois testamentos | `diff` |
| 14 | o armário do médico | `su`, `whoami` |
| 15 | o baú do sótão | `cp`, `unzip`, `tar` |

Para demonstrar Wayland vs Xorg ao vivo: abra um app Wayland nativo
(`galculator`, `l3afpad` ou `foot`) e a sessão X11 (`x11-demo`) pelo menu
**Apps** na barra inferior ou direto pelo terminal.
