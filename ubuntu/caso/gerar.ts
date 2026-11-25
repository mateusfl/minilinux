// O Caso da Mansão Valença: gera o cenário e os níveis do jogo dentro da
// árvore do disco (chamado por ubuntu/build.sh com o diretório de stage).
//
//   /mansao/...                      o cenário, sem pistas (visível desde o início)
//   /root/bilhete-do-inspetor.txt    o nível 1
//   /opt/caso/respostas              sha256 de cada resposta (linhas 1-15) e do culpado (16)
//   /opt/caso/missoes|pistas|titulos/01.txt  a missão, dicas e título do nível 1
//   /var/tmp/mini-linux/caso/        o que o guest empacota (ubuntu/caso/preparar.sh):
//     niveis/NN/   o material que o nível NN revela, cifrado com a resposta do nível NN-1
//     senhas       as respostas em texto (apagadas depois do empacotamento)
//
// Tudo é determinístico (PRNG com semente fixa): o mesmo build gera o mesmo disco.
import { createHash } from "node:crypto";
import { chmod, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";

const stage = process.argv[2];
if (!stage) throw new Error("uso: bun gerar.ts <stage>");
const work = join(stage, "var/tmp/mini-linux/caso");

// --- respostas ----------------------------------------------------------------
// A resposta do nível N abre o pacote do nível N+1.
const RESPOSTAS = [
  "lamparina", // 1  bilhete do inspetor (ls, cat)
  "corvo", // 2  arquivo oculto na biblioteca (cd, ls -a)
  "tempestade", // 3  carta com espaços no nome (aspas, Tab)
  "pronto", // 4  pasta de provas (mkdir, cp, mv, rm, nano — verificado por 04.sh)
  "relicario", // 5  a única gaveta com texto (file, *)
  "ampulheta", // 6  o diário escondido (find, head)
  "187", // 7  a página que fala de veneno (grep)
  "23:40", // 8  a última ocorrência (tail)
  "helena", // 9  quem jantou uma única vez (sort | uniq -u)
  "augusto", // 10 quem mais entrou na biblioteca (grep | cut | sort | uniq -c)
  "brasa", // 11 a carta queimada (base64 -d)
  "candelabro", // 12 o cofre (chmod +x, ./)
  "300", // 13 o que mudou no testamento (diff)
  "digitalina", // 14 o armário do médico (su, whoami)
  "mendes", // 15 o frasco no baú (cp, unzip, tar)
];
const CULPADO = "augusto";
const SUSPEITOS = ["clotilde", "benedito", "helena", "augusto", "rufino"];

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

// --- utilidades -----------------------------------------------------------------
let seed = 0x5eed1e55;
function rand() {
  // mulberry32
  seed = (seed + 0x6d2b79f5) | 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)]!;
const shuffle = <T>(xs: T[]) => {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [xs[i], xs[j]] = [xs[j]!, xs[i]!];
  }
  return xs;
};
const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
const texto = (s: string) => (s.endsWith("\n") ? s : `${s}\n`);
/** Empacota o texto em gzip+base64 para evitar spoiler acidental com `cat` nos scripts executáveis. */
const empacotaTexto = (s: string) => gzipSync(Buffer.from(texto(s))).toString("base64");

async function escreve(path: string, conteudo: string | Uint8Array, modo = 0o644) {
  await mkdir(dirname(path), { recursive: true });
  await Bun.write(path, typeof conteudo === "string" ? texto(conteudo) : conteudo);
  await chmod(path, modo);
}
/** Arquivo do cenário (sempre visível). */
const cena = (path: string, c: string | Uint8Array, modo?: number) => escreve(join(stage, path), c, modo);
/** Arquivo revelado no nível n. */
const nivel = (n: number, path: string, c: string | Uint8Array, modo?: number) =>
  n === 1 ? cena(path, c, modo) : escreve(join(work, "niveis", String(n).padStart(2, "0"), path), c, modo);

// --- missões e pistas -------------------------------------------------------------
// Curtas: o texto aponta o lugar e o conceito; a prática fica com o comando.
const MISSOES: { titulo: string; missao: string; pistas: string[] }[] = [
  {
    titulo: "O bilhete do inspetor",
    missao: `O inspetor deixou um bilhete na sua pasta pessoal (onde você está agora).
Veja o que há nela e leia o bilhete.

Resposta: o código escrito no bilhete.`,
    pistas: ["ls lista o que há na pasta onde você está.", "cat <arquivo> mostra o conteúdo: cat bilhete-do-inspetor.txt"],
  },
  {
    titulo: "Atrás da estante",
    missao: `A mansão inteira fica em /mansao. Comece pela biblioteca, onde o corpo foi
encontrado. Um livro está fora do lugar... talvez haja algo atrás da estante
que um ls comum não mostra.

Resposta: o código escondido.`,
    pistas: ["cd /mansao/biblioteca entra na biblioteca.", "Arquivos que começam com ponto ficam ocultos. ls -a mostra todos."],
  },
  {
    titulo: "A carta do Barão",
    missao: `A carta do Barão está no escritório (/mansao/escritorio). O nome do arquivo tem
espaços, e o terminal entende cada palavra como um arquivo diferente.

Resposta: o código no fim da carta.`,
    pistas: ["Digite o começo do nome e aperte Tab: o terminal completa para você.", 'Ou use aspas: cat "carta do barao.txt"'],
  },
  {
    titulo: "A pasta de provas",
    missao: `Antes de revistar a escrivaninha, o inspetor pediu para você organizar as
primeiras provas na sua pasta pessoal (~):

  1. Crie a pasta ~/provas (mkdir)
  2. Copie a carta do Barão para ~/provas sem tirá-la do escritório (cp)
  3. Mova ~/bilhete-do-inspetor.txt para ~/provas (mv)
  4. Apague o arquivo ~/rascunho-descartado.txt que o inspetor deixou lá (rm)
  5. Abra seu caderno com nano ~/caderno.txt, escreva sua primeira anotação
     e salve (Ctrl+O, Enter, Ctrl+X)

Quando terminar — ou para conferir o que ainda falta — rode apenas: investigar`,
    pistas: [
      'mkdir ~/provas cria a pasta. cp "/mansao/escritorio/carta do barao.txt" ~/provas/ faz uma cópia sem tirar a original.',
      "mv ~/bilhete-do-inspetor.txt ~/provas/ move o bilhete; rm ~/rascunho-descartado.txt apaga o rascunho; nano ~/caderno.txt abre o editor.",
    ],
  },
  {
    titulo: "A única gaveta com texto",
    missao: `A escrivaninha (/mansao/escritorio/escrivaninha) tem 40 gavetas. Quase todas
só guardam papel picado; uma tem uma anotação legível. Em vez de abrir uma por
uma, o comando file diz o que cada arquivo contém.

Resposta: o código da anotação.`,
    pistas: ["file gaveta-01 diz o tipo de um arquivo. O * representa todos: file *", "A gaveta certa aparece como text (texto); as outras, como data."],
  },
  {
    titulo: "O diário escondido",
    missao: `O Barão escondeu o diário em algum lugar da mansão. Vasculhar cômodo por
cômodo levaria horas, mas o find procura por você. O arquivo tem "diario" no
nome — cuidado para não pegar o diário de outra pessoa.

Resposta: o código na primeira linha do diário do Barão.`,
    pistas: ["find /mansao -name 'diario*' procura em todas as pastas dentro de /mansao.", "Achou o caminho? head -1 <caminho> mostra só a primeira linha."],
  },
  {
    titulo: "A página sobre veneno",
    missao: `O diário tem 300 páginas, e em uma delas o Barão fala de veneno. Não precisa
ler tudo: o grep mostra só as linhas que têm a palavra procurada.

Resposta: o número da página.`,
    pistas: ["grep veneno <caminho do diário>", 'Cada linha começa com "Página N:". A resposta é só o número.'],
  },
  {
    titulo: "A última ocorrência",
    missao: `Na cozinha (/mansao/cozinha), o livro de ocorrências anota tudo o que acontece
na casa: são mais de mil linhas. A última conta o que aconteceu pouco antes da
morte do Barão.

Resposta: o horário da última anotação (por exemplo, 21:15).`,
    pistas: ["tail mostra o fim de um arquivo; tail -1 mostra só a última linha.", "tail -1 /mansao/cozinha/livro-de-ocorrencias.txt"],
  },
  {
    titulo: "Quem jantou uma única vez",
    missao: `Na sala de jantar (/mansao/sala-de-jantar), a lista de quem jantou com o Barão
neste mês tem um nome por linha. Todos jantaram várias vezes, menos uma pessoa,
que apareceu uma única vez: justo na noite do crime.

Resposta: o nome dessa pessoa.`,
    pistas: [
      "sort ordena as linhas e junta os nomes iguais. O | manda a saída de um comando para o próximo.",
      "sort convidados-do-mes.txt | uniq -u mostra só as linhas que não se repetem.",
    ],
  },
  {
    titulo: "Quem mais entrou na biblioteca",
    missao: `Na portaria (/mansao/portaria), o registro da noite anota cada entrada em um
cômodo, no formato horário,cômodo,pessoa. Quem entrou mais vezes na biblioteca?

Resposta: o nome.`,
    pistas: [
      "Comece com grep biblioteca registro-da-noite.txt (repare nos horários!). Depois pegue só a 3ª coluna com cut -d',' -f3.",
      "grep biblioteca registro-da-noite.txt | cut -d',' -f3 | sort | uniq -c | sort -n  (o último é o que mais aparece)",
    ],
  },
  {
    titulo: "A carta queimada",
    missao: `Na lareira da sala de estar (/mansao/sala-de-estar/lareira), uma carta que
alguém tentou queimar. O que restou parece embaralhado: letras, números e um =
no final. É base64, um jeito de codificar texto.

Resposta: o código da carta.`,
    pistas: ["base64 -d <arquivo> decodifica.", "base64 -d /mansao/sala-de-estar/lareira/carta-queimada.txt"],
  },
  {
    titulo: "O cofre do Barão",
    missao: `No escritório (/mansao/escritorio) há um cofre: o arquivo cofre é o programa
que o abre. Mas há dois obstáculos: primeiro, a fechadura está emperrada porque
o arquivo não tem permissão de execução. Depois, o cofre pede uma combinação
longa, cujas partes o Barão espalhou por diferentes cômodos da mansão.

Destrave o arquivo, rode o cofre para ler as pistas gravadas na porta e explore
a casa anotando cada parte no seu caderno (nano ~/caderno.txt).

Resposta: o código que aparece quando o cofre abre.`,
    pistas: [
      "Primeiro dê permissão de execução e rode o cofre: cd /mansao/escritorio, depois chmod +x cofre e ./cofre.",
      "Explore os cômodos com cd, ls e cat, anotando cada parte em nano ~/caderno.txt. No jardim, lembre que arquivos ocultos começam com ponto (ls -a).",
      "Os 5 lugares: escritorio/quadro.txt, sala-de-estar/trofeus/, biblioteca/poesias-escolhidas.txt, jardim/chafariz/ (use ls -a) e quartos/barao/relogio-de-bolso.txt.",
    ],
  },
  {
    titulo: "Os dois testamentos",
    missao: `Os dois testamentos do cofre estão em /mansao/escritorio/testamentos. São
quase iguais, mas o novo, que o Barão assinaria amanhã, muda o destino de um
dinheiro. O diff mostra só as linhas que mudaram.

Resposta: o valor (só o número) que alguém perderia com o testamento novo.`,
    pistas: ["diff arquivo1 arquivo2: linhas com < só existem no primeiro, com > só no segundo.", "diff testamento-antigo.txt testamento-novo.txt"],
  },
  {
    titulo: "O armário do médico",
    missao: `No quarto do médico há um armário trancado (/mansao/quartos/medico/armario).
Ele só abre para o próprio Dr. Augusto, o usuário augusto. Você é root, o
administrador, e pode assumir a identidade de qualquer usuário.

Resposta: o nome do remédio que está faltando no inventário.`,
    pistas: [
      "whoami diz quem você é. su augusto faz você virar o augusto; exit volta a ser root.",
      "su augusto -c /mansao/quartos/medico/armario abre o armário como augusto de uma vez.",
    ],
  },
  {
    titulo: "O baú do sótão",
    missao: `No sótão (/mansao/sotao) há um baú. Dentro do baú, uma mala; dentro da mala,
algo que alguém quis muito esconder.

Resposta: o sobrenome do médico escrito na etiqueta.`,
    pistas: ["O baú é um .zip (unzip bau.zip) e a mala é um .tar.gz (tar -xzf mala.tar.gz).", "Faça na sua pasta: cp /mansao/sotao/bau.zip ~ && cd ~ && unzip bau.zip"],
  },
  {
    titulo: "A acusação",
    missao: `Você tem todas as pistas. Quem tinha o meio, a oportunidade e o motivo?
Releia seu caderno (nano ~/caderno.txt) ou digite relembrar para rever o que
descobriu. Quando tiver certeza:

  acusar <nome>`,
    pistas: [
      "Os suspeitos: clotilde, benedito, helena, augusto, rufino.",
      "Pense: qual veneno estava no frasco, de quem era, quem esteve na biblioteca depois do chá e quem perderia dinheiro amanhã?",
    ],
  },
];

for (const [i, m] of MISSOES.entries()) {
  const n = i + 1;
  const nn = String(n).padStart(2, "0");
  await nivel(n, `opt/caso/titulos/${nn}.txt`, m.titulo);
  await nivel(n, `opt/caso/missoes/${nn}.txt`, m.missao);
  await nivel(n, `opt/caso/pistas/${nn}.txt`, m.pistas.join("\n"));
}

// O que cada acusação responde, num arquivo nomeado pelo hash do nome: listar
// a pasta não revela o culpado.
const ACUSACOES: Record<string, string> = {
  clotilde: `Dona Clotilde circulou a casa inteira naquela noite, como sempre faz.
Mas quase não entrou na biblioteca, e não tinha nada a ganhar com a morte do Barão.`,
  benedito: `O veneno de rato do galpão (/mansao/jardim/galpao) continua lacrado.
E o frasco do sótão não era de veneno de rato.`,
  helena: `Helena é a herdeira nos dois testamentos: a mudança do Barão não tirava
nada dela. Jantar uma única vez não é crime.`,
  rufino: `Rufino levou o chá às 23:40, é verdade. Mas não foi a última pessoa a entrar
na biblioteca, e o frasco do sótão não saiu da cozinha.`,
  augusto: `O inspetor sorri. "Excelente, detetive."

O Dr. Augusto sabia que o Barão assinaria um testamento novo pela manhã,
cortando os 300 contos que lhe deixara. Naquela noite, entrou seis vezes na
biblioteca "para examinar o coração do Barão". Às 23:47, logo depois do chá de
Rufino, despejou no bule a digitalina que faltava em seu armário. Depois,
escondeu o frasco vazio no sótão, dentro da mala do baú.

Caso encerrado. Parabéns!

Quer continuar? Há casos extras em /mansao/epilogo/desafios-extras.txt`,
};
for (const [nome, txt] of Object.entries(ACUSACOES)) await nivel(16, `opt/caso/acusacao/${sha(nome)}.txt`, txt);
await nivel(
  16,
  "mansao/epilogo/desafios-extras.txt",
  `Casos extras (sem código para entregar: o desafio é o comando)
===============================================================

1. Quantos arquivos existem na mansão inteira?
   (find com -type f, e wc -l para contar linhas)

2. No registro da portaria, quantas vezes cada pessoa entrou em cada cômodo?
   (awk -F',' '{print $3, $2}' ... | sort | uniq -c)

3. No diário, o Barão escrevia "Dr. A.". Crie uma cópia do diário em ~/ com
   o nome completo, "Dr. Augusto", no lugar.
   (sed 's/Dr\\. A\\./Dr. Augusto/g' diario > ~/diario-completo.txt)

4. Quem mais aparece no livro de ocorrências da cozinha?
   (pense em grep -o, sort, uniq -c, sort -n)

5. Escreva o script ~/relatorio.sh, que mostre a data de hoje e o seu caderno
   de anotações. Dê permissão de execução e rode com ./relatorio.sh
   (comece com #!/bin/bash; date e cat podem ajudar)`,
);

// --- respostas (hash) -----------------------------------------------------------------
await cena("opt/caso/respostas", [...RESPOSTAS, CULPADO].map(sha).join("\n"));
await escreve(join(work, "senhas"), RESPOSTAS.join("\n"));

// --- cenário ------------------------------------------------------------------------
const LIVROS = [
  "atlas-do-mundo",
  "tratado-de-botanica",
  "memorias-de-viagem",
  "cronicas-da-familia-valenca",
  "manual-de-xadrez",
  "historia-natural",
  "enciclopedia-volume-1",
  "enciclopedia-volume-2",
  "enciclopedia-volume-3",
  "receitas-da-vovo",
  "o-livro-dos-relogios",
];
for (const l of LIVROS) await cena(`mansao/biblioteca/${l}.txt`, `Um volume empoeirado: "${l.replaceAll("-", " ")}". Nada de estranho nele.`);
// Pista 3 do cofre: acróstico (primeira letra de cada verso -> SEGREDO).
await cena(
  "mansao/biblioteca/poesias-escolhidas.txt",
  `Poesias Escolhidas — volume de capa azul, gasto nas bordas.
Uma fita de seda vermelha marca uma página dobrada, com um poema
anotado à mão pelo Barão:

  Sob o teto desta casa antiga,
  Em cada sala mora uma lembrança,
  Guardei o que o tempo não apaga,
  Retratos silenciosos na parede,
  Ecos de passos pelo corredor,
  Duas vidas presas num instante,
  Onde só a chave certa entra.`,
);
await cena("mansao/biblioteca/poltrona.txt", "A poltrona onde o Barão foi encontrado. Ao lado, uma xícara de chá pela metade.");
// Pista 1 do cofre: nome ao lado do Barão + ano na moldura -> cecilia1894.
await cena(
  "mansao/escritorio/quadro.txt",
  `Um grande retrato a óleo domina a parede do escritório. Nele, o Barão Otávio
aparece jovem, de terno escuro, ao lado da falecida esposa, Cecília, segurando
um ramalhete de lírios diante da mansão.

Na parte de baixo da moldura dourada, uma pequena placa de latão diz:
  "Nosso primeiro retrato — 1894"`,
);
await cena("mansao/cozinha/diario-de-receitas.txt", "Diário de receitas do Rufino\n\nSegunda: sopa de legumes.\nTerça: frango assado.\nQuarta: bolo de laranja.");
await cena("mansao/cozinha/bule.txt", "O bule de porcelana do Barão. Lavado às pressas: ainda está úmido.");
await cena("mansao/jardim/galpao/veneno-de-rato.txt", "Uma lata de veneno de rato. Lacrada e cheia: não foi aberta.");
await cena("mansao/jardim/roseiras.txt", "As roseiras do Benedito, castigadas pela tempestade.");
// Pista 4 do cofre: arquivo oculto sob a estátua do chafariz -> orvalho.
await cena(
  "mansao/jardim/chafariz/estatua.txt",
  `Um chafariz de pedra tomado pelo musgo, no centro do jardim.
No topo, uma coruja de bronze encara as janelas da mansão.
Na base da estátua há uma fenda estreita — parece haver algo oculto ali.`,
);
await cena(
  "mansao/jardim/chafariz/.sob-a-estatua",
  `Escondida na fenda sob a coruja de bronze, uma pequena chapa de cobre
parafusada na pedra com uma única palavra gravada:

  ORVALHO`,
);
await cena("mansao/quartos/helena/mala-de-viagem.txt", "A mala de Helena, ainda meio feita. Ela chegou à mansão ontem.");
await cena("mansao/quartos/clotilde/molho-de-chaves.txt", "O molho de chaves da governanta. Abre quase todas as portas da casa.");
await cena("mansao/quartos/rufino/avental.txt", "O avental do cozinheiro, com manchas de molho.");
await cena("mansao/quartos/benedito/botas.txt", "Botas cheias de lama do jardim.");
await cena("mansao/quartos/barao/cama.txt", "A cama do Barão, arrumada. Ele não chegou a se deitar.");
// Pista 5 do cofre: os 4 dígitos da hora em que o relógio parou -> 0418.
await cena(
  "mansao/quartos/barao/relogio-de-bolso.txt",
  `Um relógio de bolso de ouro sobre o criado-mudo, com a tampa entreaberta.
Os ponteiros estão parados exatamente em 04:18 — a hora em que Cecília partiu.
No interior da tampa, gravado em letras miúdas: "Nunca mais dei corda."`,
);
await cena("mansao/quartos/barao/guarda-roupa/terno-de-gala.txt", "Um terno de gala, passado e pronto para uma ocasião especial.");
await cena("mansao/quartos/medico/maleta.txt", "A maleta do Dr. Augusto: estetoscópio, termômetro, receituário.");
await cena("mansao/sala-de-jantar/mesa.txt", "A mesa ainda posta para seis pessoas. Uma cadeira foi afastada às pressas.");
await cena("mansao/sala-de-estar/lareira/cinzas.txt", "Cinzas ainda mornas. Alguém queimou papéis aqui ontem à noite.");
await cena("mansao/sala-de-estar/piano.txt", "Um piano de cauda, coberto por uma manta.");
// Pista 2 do cofre: palavra gravada na base do único troféu de ouro -> gambito.
await cena(
  "mansao/sala-de-estar/trofeus/regata-1901.txt",
  `Troféu de bronze — 3º lugar na Regata do Porto (1901).
A placa na base está meio apagada pela maresia.`,
);
await cena(
  "mansao/sala-de-estar/trofeus/esgrima-1905.txt",
  `Medalha de prata — 2º lugar no Torneio Municipal de Esgrima (1905).
Guardada num estojo de veludo verde.`,
);
await cena(
  "mansao/sala-de-estar/trofeus/xadrez-1908.txt",
  `Taça de ouro — 1º lugar no Torneio Estadual de Xadrez (1908).
É o único troféu dourado da estante; o Barão tinha enorme orgulho dele.

Na base de madeira escura, uma única palavra gravada a cinzel:
  GAMBITO`,
);
await cena(
  "mansao/sala-de-estar/trofeus/hipismo-1911.txt",
  `Troféu de prata — 2º lugar na Prova de Saltos (1911).
Pequena estatueta de um cavalo em galope.`,
);
await cena("mansao/portaria/guarda-chuvas.txt", "Cinco guarda-chuvas molhados: todos os moradores saíram na chuva ontem.");
await cena("mansao/sotao/teias.txt", "Teias de aranha por toda parte. Mas há marcas recentes de passos na poeira.");

// --- nível 1: o bilhete -------------------------------------------------------------
const BILHETE = `Detetive,

O Barão Otávio Valença foi encontrado sem vida na biblioteca, ontem, pouco
antes da meia-noite. O médico-legista suspeita de envenenamento. A tempestade
derrubou a ponte: ninguém saiu da mansão desde então. O culpado ainda está aqui.

Suspeitos:
  Dona Clotilde ... governanta
  Seu Benedito .... jardineiro
  Helena .......... sobrinha e herdeira
  Dr. Augusto ..... médico da família
  Rufino .......... cozinheiro

Como trabalhar:
  missao               mostra o que investigar agora
  pista                uma dica, se travar (peça de novo para outra)
  investigar <código>  entrega o que você descobriu
  relembrar            mostra as pistas já descobertas (ou: relembrar <n>)
  acusar <nome>        quando tiver certeza de quem foi

Anote o que descobrir:  nano ~/caderno.txt  (Ctrl+O Enter salva, Ctrl+X sai)

Código desta pista: lamparina

— Inspetor Lobato`;
await nivel(1, "root/bilhete-do-inspetor.txt", BILHETE);

// --- nível 2: atrás da estante (oculto) ---------------------------------------------
await nivel(2, "mansao/biblioteca/.atras-da-estante", `Atrás dos livros, um papel dobrado, com a letra do Barão:

  "Deixei uma carta no escritório. — O.V."

Código: corvo`);

// --- nível 3: a carta com espaços ---------------------------------------------------
const CARTA_BARAO = `Se você está lendo isto, minhas suspeitas estavam certas: alguém nesta casa
me quer morto.

Deixei uma anotação na escrivaninha, escondida no meio de papéis inúteis.

Código: tempestade`;
await nivel(3, "mansao/escritorio/carta do barao.txt", CARTA_BARAO);

// --- nível 4: a pasta de provas (mkdir, cp, mv, rm, nano) ---------------------------
await nivel(
  4,
  "root/rascunho-descartado.txt",
  `Rascunho antigo do Inspetor Lobato — caso da semana passada.
Nada a ver com a Mansão Valença. Pode apagar com rm.`,
);
const bilheteHash = sha(texto(BILHETE));
const cartaHash = sha(texto(CARTA_BARAO));
await nivel(
  4,
  "opt/caso/verificar/04.sh",
  `#!/bin/bash
shopt -s nullglob
G=$'\\e[32m' R=$'\\e[31m' N=$'\\e[0m'
ok=1

tem_hash() {
	local alvo="$1"
	for f in /root/provas/*; do
		[ -f "$f" ] || continue
		[ "$(sha256sum "$f" | cut -c1-64)" = "$alvo" ] && return 0
	done
	return 1
}

if [ -d /root/provas ]; then
	printf '%s✔%s Pasta ~/provas criada\\n' "$G" "$N"
else
	printf '%s✘%s Crie a pasta ~/provas (mkdir ~/provas)\\n' "$R" "$N"
	ok=0
fi

carta_orig="/mansao/escritorio/carta do barao.txt"
if [ ! -f "$carta_orig" ]; then
	printf '%s✘%s A carta original sumiu do escritório! Devolva com mv e faça uma cópia com cp.\\n' "$R" "$N"
	ok=0
elif [ -d /root/provas ] && tem_hash "${cartaHash}"; then
	printf '%s✔%s Carta do Barão copiada para ~/provas (original preservada)\\n' "$G" "$N"
else
	printf '%s✘%s Copie "/mansao/escritorio/carta do barao.txt" para ~/provas (use cp)\\n' "$R" "$N"
	ok=0
fi

if [ -e /root/bilhete-do-inspetor.txt ]; then
	printf '%s✘%s O bilhete ainda está solto em ~ (mova com mv ~/bilhete-do-inspetor.txt ~/provas/)\\n' "$R" "$N"
	ok=0
elif [ -d /root/provas ] && tem_hash "${bilheteHash}"; then
	printf '%s✔%s Bilhete do inspetor movido para ~/provas\\n' "$G" "$N"
else
	printf '%s✘%s O bilhete do inspetor não está em ~/provas/\\n' "$R" "$N"
	ok=0
fi

if [ ! -e /root/rascunho-descartado.txt ] && [ ! -e /root/provas/rascunho-descartado.txt ]; then
	printf '%s✔%s Rascunho descartado apagado\\n' "$G" "$N"
else
	printf '%s✘%s Apague ~/rascunho-descartado.txt (rm ~/rascunho-descartado.txt)\\n' "$R" "$N"
	ok=0
fi

if [ -f /root/caderno.txt ] && grep -q '[^[:space:]]' /root/caderno.txt; then
	printf '%s✔%s Caderno ~/caderno.txt criado com sua anotação\\n' "$G" "$N"
else
	printf '%s✘%s Anote algo em ~/caderno.txt com nano ~/caderno.txt (Ctrl+O Enter salva, Ctrl+X sai)\\n' "$R" "$N"
	ok=0
fi

[ "$ok" = 1 ]
`,
  0o755,
);

// --- nível 5: as gavetas (file) -----------------------------------------------------
const GAVETA_CERTA = 27;
for (let g = 1; g <= 40; g++) {
  const nome = `mansao/escritorio/escrivaninha/gaveta-${String(g).padStart(2, "0")}`;
  if (g === GAVETA_CERTA) {
    await nivel(5, nome, `Uma anotação com a letra do Barão:

  "Meu diário não fica na biblioteca. Está comigo, no bolso de um casaco."

Código: relicario`);
  } else {
    const picado = new Uint8Array(200 + Math.floor(rand() * 600));
    for (let i = 0; i < picado.length; i++) picado[i] = Math.floor(rand() * 256);
    await nivel(5, nome, picado);
  }
}

// --- nível 6 e 7: o diário (find, grep) -------------------------------------------------
const ROTINA = [
  "Choveu o dia inteiro. Fiquei lendo na biblioteca.",
  "Helena escreveu dizendo que virá visitar em breve.",
  "Joguei xadrez sozinho. Perdi para mim mesmo.",
  "Clotilde reclamou das goteiras do sótão.",
  "Benedito podou as roseiras. Ficaram tortas, como sempre.",
  "Rufino fez bolo de laranja. Comi demais.",
  "O Dr. A. veio me examinar. Diz que meu coração anda fraco.",
  "Recebi cartas do Moreira, meu advogado.",
  "Dei corda em todos os relógios da casa.",
  "Passei a tarde organizando as fotografias antigas.",
  "A ponte do rio precisa de reparos. Ninguém me escuta.",
  "Dormi mal. Os trovões não deram trégua.",
  "O Dr. A. insistiu em vir à noite. Achei exagero.",
  "Tomei chá na varanda, vendo o jardim.",
  "Escrevi ao Moreira pedindo uma revisão das contas.",
];
const paginas = ["Código da pista: ampulheta", ""];
for (let p = 1; p <= 300; p++) {
  paginas.push(
    p === 187
      ? `Página ${p}: Benedito espalhou veneno de rato no galpão de novo. Mandei guardar a lata bem fechada.`
      : p === 241
        ? `Página ${p}: Descobri coisas que não me agradam sobre quem cuida da minha saúde. Vou mudar o testamento.`
        : `Página ${p}: ${pick(ROTINA)}`,
  );
}
await nivel(6, "mansao/quartos/barao/guarda-roupa/casaco-de-la/bolso-interno/diario-do-barao.txt", paginas.join("\n"));

// --- nível 8: o livro de ocorrências (tail) -------------------------------------------------
const OCORRENCIAS = [
  "Clotilde trocou as toalhas dos quartos.",
  "Benedito trouxe lenha para a lareira.",
  "Rufino recebeu a entrega do armazém.",
  "Clotilde encerou o assoalho do corredor.",
  "Benedito consertou a cerca do jardim.",
  "Rufino preparou o almoço.",
  "Clotilde arejou a sala de estar.",
  "O Barão pediu café no escritório.",
  "Rufino serviu o jantar.",
  "Clotilde apagou as luzes do térreo.",
];
const livro: string[] = [];
let minuto = 6 * 60;
let dia = 1;
for (;;) {
  minuto += 5 + Math.floor(rand() * 11);
  if (minuto > 22 * 60) {
    dia++;
    minuto = 6 * 60 + Math.floor(rand() * 30);
  }
  if (dia > 13) break;
  livro.push(`${String(dia).padStart(2, "0")}/11 ${hhmm(minuto)} — ${pick(OCORRENCIAS)}`);
}
livro.push("14/11 23:40 — Rufino levou o chá do Barão à biblioteca.");
await nivel(8, "mansao/cozinha/livro-de-ocorrencias.txt", livro.join("\n"));

// --- nível 9: convidados (sort | uniq -u) -----------------------------------------------------
const convidados: string[] = [];
for (const [nome, vezes] of [
  ["augusto", 7],
  ["moreira", 5],
  ["anselmo", 4],
  ["ines", 6],
  ["lucio", 3],
  ["helena", 1],
] as const)
  for (let i = 0; i < vezes; i++) convidados.push(nome);
await nivel(9, "mansao/sala-de-jantar/convidados-do-mes.txt", shuffle(convidados).join("\n"));

// --- nível 10: o registro da portaria (cut | sort | uniq -c) ----------------------------------
const OUTROS_COMODOS = ["cozinha", "sala-de-jantar", "sala-de-estar", "escritorio", "corredor", "jardim", "quartos"];
const registro: [number, string, string][] = [];
const peso: [string, number][] = [
  ["clotilde", 70],
  ["rufino", 45],
  ["benedito", 30],
  ["helena", 25],
  ["augusto", 20],
];
for (const [pessoa, vezes] of peso)
  for (let i = 0; i < vezes; i++) registro.push([19 * 60 + Math.floor(rand() * 290), pick(OUTROS_COMODOS), pessoa]);
// A biblioteca: o médico entra mais que todos, e por último.
for (const [hora, pessoa] of [
  ["19:12", "clotilde"],
  ["19:40", "augusto"],
  ["20:05", "helena"],
  ["20:31", "augusto"],
  ["21:02", "benedito"],
  ["21:18", "augusto"],
  ["21:55", "clotilde"],
  ["22:20", "augusto"],
  ["22:43", "helena"],
  ["23:05", "rufino"],
  ["23:14", "augusto"],
  ["23:22", "clotilde"],
  ["23:40", "rufino"],
  ["23:47", "augusto"],
] as const) {
  const [h, m] = hora.split(":").map(Number) as [number, number];
  registro.push([h * 60 + m, "biblioteca", pessoa]);
}
registro.sort((a, b) => a[0] - b[0]);
await nivel(10, "mansao/portaria/registro-da-noite.txt", registro.map(([t, c, p]) => `${hhmm(t)},${c},${p}`).join("\n"));

// --- nível 11: a carta queimada (base64) ---------------------------------------------------------
const carta = `Moreira,

Venha amanhã cedo e traga o testamento novo para eu assinar. Descobri que
alguém em quem confiei minha saúde anda me enganando, e não quero deixar um
centavo para essa pessoa.

— O. V.

Código: brasa
`;
await nivel(11, "mansao/sala-de-estar/lareira/carta-queimada.txt", Buffer.from(carta).toString("base64").replace(/.{76}/g, "$&\n"));

// --- nível 12: o cofre (chmod +x + quebra-cabeça pela mansão) ---------------------------------
// Cada parte fica num cômodo diferente da mansão. O texto revelado quando abre
// vai cifrado em /opt/caso/cofre.zip (preparar.sh) com a combinação completa,
// e o script valida cada cilindro por sha256 — ler o script com cat não dá spoiler.
const SENHA_COFRE_PARTES = ["cecilia1894", "gambito", "segredo", "orvalho", "0418"] as const;
const senhaCofreCompleta = SENHA_COFRE_PARTES.join("");
const hashesCofre = SENHA_COFRE_PARTES.map(sha);
const hashCofreCompleto = sha(senhaCofreCompleta);

await escreve(join(work, "senha_cofre"), senhaCofreCompleta);
await nivel(
  12,
  "opt/caso/_cofre_conteudo.txt",
  `Clac! Todos os cilindros se alinham e a porta pesada do cofre se abre.

Lá dentro, dois envelopes: o testamento antigo e o testamento novo, que o
Barão assinaria amanhã. Entregue o código ao inspetor para examiná-los.

Código: candelabro`,
);
await nivel(
  12,
  "mansao/escritorio/cofre",
  `#!/bin/bash
# Mecanismo interno do cofre — dê permissão de execução (chmod +x cofre) e rode ./cofre
set -u

B=$'\\e[1m' D=$'\\e[2m' G=$'\\e[32m' R=$'\\e[31m' Y=$'\\e[33m' N=$'\\e[0m'

ROTULOS=(
	"Retrato no escritório"
	"Troféu da sala de estar"
	"Poema da biblioteca"
	"Chafariz do jardim"
	"Relógio do quarto"
)
HASHES=(
	"${hashesCofre[0]}"
	"${hashesCofre[1]}"
	"${hashesCofre[2]}"
	"${hashesCofre[3]}"
	"${hashesCofre[4]}"
)
HASH_COMPLETO="${hashCofreCompleto}"

limpa() {
	printf '%s' "$1" | tr '[:upper:]' '[:lower:]' | sed '
		y/ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇáàâãäéèêëíìîïóòôõöúùûüç/aaaaaeeeeiiiiooooouuuucaaaaaeeeeiiiiooooouuuuc/
	' | tr -d '[:space:]:'
}

sha() {
	printf '%s' "$1" | sha256sum | cut -c1-64
}

mostrar_placa() {
	printf '\\n%s╭────────────────────────────────────────────────────────────────────╮%s\\n' "$B" "$N"
	printf '%s│                       COFRE DO BARÃO VALENÇA                       │%s\\n' "$B" "$N"
	printf '%s╰────────────────────────────────────────────────────────────────────╯%s\\n\\n' "$B" "$N"
	cat <<'PLACA'
Na porta de aço, cinco cilindros giratórios e uma placa de latão gravada:

  "Para não esquecer o segredo que guardo aqui,
   espalhei minha combinação pelos cantos da casa:

   1. O retrato no escritório
      O nome de quem está ao meu lado, seguido do ano na moldura.

   2. A sala de estar
      Entre os troféus, a palavra gravada na base do único de ouro.

   3. A biblioteca
      No livro de poesias, a primeira letra de cada verso do poema marcado.

   4. O chafariz do jardim
      Oculta sob a estátua, a palavra gravada na chapa de cobre.

   5. O quarto do Barão
      Os quatro dígitos da hora em que meu relógio de bolso parou."

PLACA
	printf '%sDica: anote cada parte em nano ~/caderno.txt conforme explora a mansão.%s\\n' "$D" "$N"
	printf '%sVocê também pode testar direto com: ./cofre parte1-parte2-parte3-parte4-parte5%s\\n\\n' "$D" "$N"
}

abrir_cofre() {
	local chave="$1"
	printf '\\n'
	unzip -p -P "$chave" /opt/caso/cofre.zip _cofre_conteudo.txt
}

if [ $# -eq 0 ]; then
	mostrar_placa
	printf '%sCombinação (5 partes separadas por -, ou Enter para sair): %s' "$B" "$N"
	IFS= read -r entrada || exit 0
	if [ -z "\${entrada//[[:space:]]/}" ]; then
		printf '%sO cofre continua fechado. Volte quando reunir as partes no seu caderno.%s\\n' "$D" "$N"
		exit 0
	fi
else
	entrada="$*"
fi

# Aceita também se o jogador colar tudo junto sem hífens.
sem_sep=$(limpa "\${entrada//-/}")
if [ "$(sha "$sem_sep")" = "$HASH_COMPLETO" ]; then
	printf '\\n%sGirando os cilindros do cofre...%s\\n' "$B" "$N"
	for i in 0 1 2 3 4; do
		r="\${ROTULOS[$i]}"
		pad=$((28 - \${#r}))
		[ "$pad" -lt 2 ] && pad=2
		pontos=$(printf '%*s' "$pad" '' | tr ' ' '.')
		printf '  [%d] %s %s%s%s %s✔ clac!%s\\n' "$((i + 1))" "$r" "$D" "$pontos" "$N" "$G" "$N"
	done
	abrir_cofre "$sem_sep"
	exit 0
fi

partes=()
if [[ "$entrada" == *-* ]]; then
	IFS='-' read -r -a partes <<< "$entrada"
else
	read -r -a partes <<< "$entrada"
fi

printf '\\n%sGirando os cilindros do cofre...%s\\n' "$B" "$N"
ok=1
chave=""
for i in 0 1 2 3 4; do
	r="\${ROTULOS[$i]}"
	pad=$((28 - \${#r}))
	[ "$pad" -lt 2 ] && pad=2
	pontos=$(printf '%*s' "$pad" '' | tr ' ' '.')
	p=$(limpa "\${partes[$i]:-}")
	if [ -n "$p" ] && [ "$(sha "$p")" = "\${HASHES[$i]}" ]; then
		printf '  [%d] %s %s%s%s %s✔ clac!%s\\n' "$((i + 1))" "$r" "$D" "$pontos" "$N" "$G" "$N"
		chave+="$p"
	else
		printf '  [%d] %s %s%s%s %s✘ emperrado%s\\n' "$((i + 1))" "$r" "$D" "$pontos" "$N" "$R" "$N"
		ok=0
	fi
done

if [ "$ok" = 1 ]; then
	abrir_cofre "$chave"
	exit 0
fi

printf '\\n%sO cofre não abriu. Confira as travas emperradas e tente novamente.%s\\n' "$Y" "$N"
if [ "\${#partes[@]}" -ne 5 ]; then
	printf '%sFormato esperado: 5 partes separadas por hífen (-). Ex.: parte1-parte2-parte3-parte4-parte5%s\\n' "$D" "$N"
fi
exit 1`,
  0o644, // sem permissão de execução: primeiro obstáculo do desafio
);

// --- nível 13: os testamentos (diff) ----------------------------------------------------------------
const testamento = (novo: boolean) => `TESTAMENTO DE OTÁVIO VALENÇA

Eu, Otávio Valença, em pleno juízo, deixo:

À minha sobrinha Helena Valença, a mansão e as terras da família.
À Dona Clotilde, governanta fiel, 50 contos de réis.
Ao Seu Benedito, jardineiro, a casa do jardim, onde já mora.
Ao Rufino, cozinheiro, 20 contos de réis.
${novo ? "Ao Dr. Augusto Mendes, nada." : "Ao Dr. Augusto Mendes, pelos cuidados com minha saúde, 300 contos de réis."}
À biblioteca da cidade, todos os meus livros.

Testemunha: Moreira, advogado.
`;
await nivel(13, "mansao/escritorio/testamentos/testamento-antigo.txt", testamento(false));
await nivel(13, "mansao/escritorio/testamentos/testamento-novo.txt", testamento(true));

// --- nível 14: o armário do médico (su) ------------------------------------------------------------
const textoArmario = empacotaTexto(`O armário se abre. Dentro, o inventário do Dr. Augusto:

  Ataduras ........................ 12 rolos
  Iodo ............................ 2 vidros
  Morfina ......................... 1 ampola
  Digitalina (frasco de 10 ml) .... FALTANDO
  Estetoscópio reserva ............ 1`);
await nivel(
  14,
  "mansao/quartos/medico/armario",
  `#!/bin/bash
if [ "$(whoami)" != augusto ]; then
	echo "O armário está trancado. Só abre para o Dr. Augusto (usuário augusto)."
	echo "Você é: $(whoami)"
	exit 1
fi
# Mecanismo interno do armário — execute como usuário augusto
base64 -d <<<'${textoArmario}' | gzip -dc`,
  0o755,
);

// --- nível 15: o baú do sótão (unzip, tar) ------------------------------------------------------------
// preparar.sh transforma _bau/ em bau.zip (com mala.tar.gz dentro).
await nivel(15, "mansao/sotao/_bau/mala/frasco.txt", `Um frasco vazio, escondido entre roupas velhas. A etiqueta diz:

  DIGITALINA — 10 ml
  Consultório Dr. Augusto Mendes
  Uso cardíaco. Em dose alta, fatal.`);

console.log(`caso: ${RESPOSTAS.length} níveis e a acusação gerados (suspeitos: ${SUSPEITOS.join(", ")})`);
