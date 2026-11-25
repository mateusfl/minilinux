# mini-linux

Um Ubuntu 24.04 LTS de verdade rodando no navegador, para a parte prática de
um minicurso de Linux. O kernel Linux 7.x compilado para WebAssembly vem do
[unkernel](https://github.com/pithings/unkernel); o app é Bun + TypeScript +
React.

```sh
bun install
bun run build:disk   # gera vendor/ubuntu.ext4 (~1 min; precisa de curl, e2fsprogs e python3)
bun dev              # http://localhost:3000
```

Precisa de um browser com JSPI (Chrome/Edge 137+, Firefox 153+, Safari 27+).
Tudo roda na aba de cada pessoa: o servidor só entrega arquivos estáticos.

## Peças

- `ubuntu/build.sh`: baixa o Ubuntu Base 24.04.5 riscv64 (SHA-256 fixado) e
  gera `vendor/ubuntu.ext4`, com um init mínimo que abre um `bash` de root no
  console. Adaptado do `kernel/guest/ubuntu-disk.sh` do unkernel.
- `ubuntu/packages.txt`: pacotes extras (nano, less, man...). O build dá boot
  no próprio disco com a CLI do unkernel, com rede, e roda o `apt` do Ubuntu
  lá dentro (`ubuntu/install-packages.sh`); só o repositório `main`. No
  navegador o sistema continua sem rede.
- `ubuntu/rootfs/`: copiado por cima do sistema no build (os comandos do jogo
  em `/usr/local/bin` e `/opt/caso/comum.sh`).
- `ubuntu/caso/`: **O Caso da Mansão Valença**, o jogo do minicurso (abaixo).
- `server.ts`: `Bun.serve` com o `index.html`, o kernel (`/unkernel.wasm`,
  direto de `node_modules/unkernel`) e o disco (`/ubuntu.ext4`, com Range
  requests: o navegador baixa só os blocos que o sistema lê).
- `src/disk.ts`: o disco com persistência, como no unkernel.dev: as escritas
  do guest vão para um overlay no IndexedDB, aplicado sobre a imagem na
  próxima carga. Só uma aba por vez salva (as outras rodam em memória). Uma
  imagem nova (outro `build:disk`) descarta os overlays salvos, porque não
  serviriam para ela.
- `src/linux.ts`: cria o terminal (`@wterm/dom`) e dá boot no kernel com o
  disco do Ubuntu como `/`, sem rede. "Reiniciar" grava o disco e recarrega;
  "Reiniciar limpando o disco" apaga o overlay antes.
- `src/App.tsx`: o terminal ocupando a tela e a barra inferior.
- `src/cheatsheet.ts` e `src/Cheatsheet.tsx`: o painel "Comandos" (botão na
  barra), uma cola com conceitos e exemplos genéricos de cada comando, com busca.
  Lembra que uma opção existe sem dar as respostas do jogo.

## Deploy (Docker / Dokploy)

```sh
docker build -t mini-linux .    # ~1,5 min; precisa de rede (baixa o Ubuntu e roda o apt)
docker run -p 3000:3000 mini-linux
```

O `Dockerfile` gera o disco num estágio de build e o leva compactado
(`tar -S`, ~70 MB) para a imagem final, que o extrai na subida do container
(o `COPY` expandiria o arquivo esparso para 1 GB). O `tar` preserva o mtime,
então o ETag do disco é o mesmo em cada container: redeploys sem mudança no
disco não apagam o que os alunos salvaram; um build com disco novo apaga.

No Dokploy: aplicação com build por `Dockerfile`, porta 3000. O build roda a
CLI do unkernel com `--mem 1024`, então precisa de ~1 GB de RAM livre.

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

- `ubuntu/caso/gerar.ts` gera o cenário e os níveis (determinístico) no build.
- `ubuntu/caso/preparar.sh` roda no guest: cria os suspeitos como usuários,
  monta o baú e cifra o material de cada nível num `.zip` com a resposta do
  nível anterior. Mesmo sendo root, não dá para pular etapas; as respostas
  ficam só como sha256 em `/opt/caso/respostas`.
- O progresso fica em `/root/.caso` e persiste no navegador; "Reiniciar
  limpando o disco" recomeça o caso.
