// O conteúdo do painel "Comandos": uma cola de consulta rápida.
//
// Exemplos genéricos (arquivo.txt, pasta, palavra), nunca as respostas do
// jogo: o painel lembra que uma opção existe; descobrir onde usá-la é com o
// aluno.

export interface Exemplo {
  cmd: string;
  /** O que o exemplo faz, curto. */
  faz: string;
}

export interface Item {
  /** Nome do comando ou do conceito. */
  nome: string;
  /** Uma linha: para que serve. */
  resumo: string;
  exemplos: Exemplo[];
}

export interface Secao {
  titulo: string;
  itens: Item[];
}

export const COLA: Secao[] = [
  {
    titulo: "Primeiros passos",
    itens: [
      {
        nome: "caminhos",
        resumo: "Onde fica cada coisa. Começando com / é a partir da raiz; sem /, a partir de onde você está.",
        exemplos: [
          { cmd: "/pasta/subpasta", faz: "caminho absoluto: funciona de qualquer lugar" },
          { cmd: "subpasta", faz: "caminho relativo: dentro da pasta atual" },
          { cmd: "..", faz: "a pasta de cima (anterior)" },
          { cmd: "~", faz: "sua pasta pessoal" },
        ],
      },
      {
        nome: "curingas",
        resumo: "Um padrão que vale para vários nomes de uma vez.",
        exemplos: [
          { cmd: "*", faz: "todos os arquivos da pasta" },
          { cmd: "*.txt", faz: "todos os que terminam em .txt" },
          { cmd: "foto-?", faz: "foto- seguido de um caractere qualquer" },
        ],
      },
      {
        nome: "nomes com espaço",
        resumo: "O terminal separa palavras por espaço: use aspas ou deixe o Tab completar.",
        exemplos: [
          { cmd: 'cat "meu arquivo.txt"', faz: "aspas juntam o nome" },
          { cmd: "cat meu\\ arquivo.txt", faz: "ou uma barra antes do espaço" },
        ],
      },
      {
        nome: "atalhos",
        resumo: "Para digitar menos.",
        exemplos: [
          { cmd: "Tab", faz: "completa nomes de comandos, pastas e arquivos" },
          { cmd: "↑ ↓", faz: "navegam pelos comandos já usados" },
          { cmd: "Ctrl+C", faz: "cancela o comando que está rodando" },
          { cmd: "clear", faz: "limpa a tela" },
        ],
      },
      {
        nome: "ajuda",
        resumo: "Todo comando tem manual.",
        exemplos: [
          { cmd: "man comando", faz: "o manual completo (q sai)" },
          { cmd: "comando --help", faz: "um resumo das opções" },
        ],
      },
    ],
  },
  {
    titulo: "Navegar",
    itens: [
      {
        nome: "pwd",
        resumo: "Mostra em que pasta você está.",
        exemplos: [{ cmd: "pwd", faz: "o caminho completo da pasta atual" }],
      },
      {
        nome: "ls",
        resumo: "Lista o que há numa pasta.",
        exemplos: [
          { cmd: "ls", faz: "a pasta atual" },
          { cmd: "ls pasta", faz: "outra pasta" },
          { cmd: "ls -a", faz: "inclui os ocultos (nomes que começam com .)" },
          { cmd: "ls -l", faz: "detalhes: permissões, dono, tamanho, data" },
        ],
      },
      {
        nome: "cd",
        resumo: "Entra em uma pasta.",
        exemplos: [
          { cmd: "cd pasta", faz: "entra numa pasta dentro da atual" },
          { cmd: "cd /pasta/subpasta", faz: "vai direto por um caminho absoluto" },
          { cmd: "cd ..", faz: "volta uma pasta" },
          { cmd: "cd", faz: "volta para a sua pasta pessoal" },
        ],
      },
    ],
  },
  {
    titulo: "Ler arquivos",
    itens: [
      {
        nome: "cat",
        resumo: "Mostra o conteúdo inteiro de um arquivo.",
        exemplos: [
          { cmd: "cat arquivo.txt", faz: "mostra o arquivo" },
          { cmd: "cat a.txt b.txt", faz: "mostra um depois do outro" },
        ],
      },
      {
        nome: "less",
        resumo: "Lê arquivos grandes página por página.",
        exemplos: [{ cmd: "less arquivo.txt", faz: "setas e espaço navegam, / busca, q sai" }],
      },
      {
        nome: "head / tail",
        resumo: "O começo ou o fim de um arquivo.",
        exemplos: [
          { cmd: "head arquivo.txt", faz: "as 10 primeiras linhas" },
          { cmd: "head -3 arquivo.txt", faz: "as 3 primeiras" },
          { cmd: "tail arquivo.txt", faz: "as 10 últimas linhas" },
          { cmd: "tail -5 arquivo.txt", faz: "as 5 últimas" },
        ],
      },
      {
        nome: "wc",
        resumo: "Conta linhas, palavras e letras.",
        exemplos: [{ cmd: "wc -l arquivo.txt", faz: "quantas linhas" }],
      },
      {
        nome: "file",
        resumo: "Diz o que um arquivo contém (texto, imagem, dados...).",
        exemplos: [
          { cmd: "file arquivo", faz: "o tipo de um arquivo" },
          { cmd: "file *", faz: "o tipo de todos os arquivos da pasta" },
        ],
      },
    ],
  },
  {
    titulo: "Criar, editar e organizar",
    itens: [
      {
        nome: "mkdir",
        resumo: "Cria pastas.",
        exemplos: [
          { cmd: "mkdir pasta", faz: "cria uma pasta" },
          { cmd: "mkdir -p a/b/c", faz: "cria pastas dentro de pastas de uma vez" },
        ],
      },
      {
        nome: "cp",
        resumo: "Copia arquivos ou pastas (a original continua no lugar).",
        exemplos: [
          { cmd: "cp arquivo.txt copia.txt", faz: "cria uma cópia com outro nome" },
          { cmd: "cp arquivo.txt pasta/", faz: "copia para dentro de uma pasta" },
          { cmd: "cp -r pasta copia", faz: "copia uma pasta inteira" },
        ],
      },
      {
        nome: "mv",
        resumo: "Move ou renomeia arquivos e pastas.",
        exemplos: [
          { cmd: "mv arquivo.txt pasta/", faz: "move para dentro da pasta" },
          { cmd: "mv antigo.txt novo.txt", faz: "renomeia na mesma pasta" },
        ],
      },
      {
        nome: "rm",
        resumo: "Apaga arquivos e pastas (não vai para a lixeira).",
        exemplos: [
          { cmd: "rm arquivo.txt", faz: "apaga um arquivo" },
          { cmd: "rm -r pasta", faz: "apaga uma pasta e tudo dentro dela" },
        ],
      },
      {
        nome: "nano",
        resumo: "Editor de texto simples no próprio terminal.",
        exemplos: [
          { cmd: "nano arquivo.txt", faz: "abre (ou cria) o arquivo para editar" },
          { cmd: "Ctrl+O, Enter", faz: "salva o arquivo no nano" },
          { cmd: "Ctrl+X", faz: "sai do nano" },
        ],
      },
      {
        nome: "touch",
        resumo: "Cria um arquivo vazio (ou atualiza a data dele).",
        exemplos: [{ cmd: "touch notas.txt", faz: "cria notas.txt vazio" }],
      },
    ],
  },
  {
    titulo: "Procurar",
    itens: [
      {
        nome: "find",
        resumo: "Procura arquivos e pastas pelo nome, tipo ou tamanho.",
        exemplos: [
          { cmd: "find pasta -name 'nome.txt'", faz: "pelo nome exato, em todas as subpastas" },
          { cmd: "find pasta -name 'parte*'", faz: "nomes que começam com parte" },
          { cmd: "find pasta -type d", faz: "só pastas (-type f: só arquivos)" },
        ],
      },
      {
        nome: "grep",
        resumo: "Mostra as linhas que contêm uma palavra.",
        exemplos: [
          { cmd: "grep palavra arquivo.txt", faz: "linhas com a palavra" },
          { cmd: "grep -i palavra arquivo.txt", faz: "sem diferenciar maiúsculas" },
          { cmd: "grep -n palavra arquivo.txt", faz: "com o número da linha" },
          { cmd: "grep -r palavra pasta", faz: "em todos os arquivos da pasta" },
          { cmd: "grep -c palavra arquivo.txt", faz: "só conta as linhas" },
        ],
      },
    ],
  },
  {
    titulo: "Combinar comandos",
    itens: [
      {
        nome: "| (pipe)",
        resumo: "Manda a saída de um comando para o próximo.",
        exemplos: [
          { cmd: "comando1 | comando2", faz: "o 2 trabalha sobre o que o 1 mostrou" },
          { cmd: "ls -l | less", faz: "uma listagem longa, página por página" },
        ],
      },
      {
        nome: "&&",
        resumo: "Roda o segundo comando só se o primeiro der certo.",
        exemplos: [{ cmd: "mkdir pasta && cd pasta", faz: "cria a pasta e já entra nela" }],
      },
      {
        nome: "> e >>",
        resumo: "Salvam a saída em um arquivo.",
        exemplos: [
          { cmd: "comando > arquivo.txt", faz: "cria ou substitui o arquivo" },
          { cmd: 'echo "texto" >> arquivo.txt', faz: "acrescenta no fim" },
        ],
      },
      {
        nome: "sort",
        resumo: "Ordena linhas.",
        exemplos: [
          { cmd: "sort arquivo.txt", faz: "em ordem alfabética" },
          { cmd: "sort -n arquivo.txt", faz: "em ordem numérica" },
          { cmd: "sort -r arquivo.txt", faz: "ao contrário" },
        ],
      },
      {
        nome: "uniq",
        resumo: "Trata linhas repetidas seguidas (por isso, use depois do sort).",
        exemplos: [
          { cmd: "sort arquivo.txt | uniq", faz: "tira as repetições" },
          { cmd: "sort arquivo.txt | uniq -c", faz: "conta quantas vezes cada linha aparece" },
          { cmd: "sort arquivo.txt | uniq -u", faz: "só as linhas que aparecem uma vez" },
        ],
      },
      {
        nome: "cut",
        resumo: "Recorta colunas de linhas com separador.",
        exemplos: [
          { cmd: "cut -d',' -f2 arquivo.csv", faz: "a 2ª coluna, separada por vírgula" },
          { cmd: "cut -d':' -f1,3 arquivo", faz: "a 1ª e a 3ª, separadas por :" },
        ],
      },
      {
        nome: "diff",
        resumo: "Mostra o que muda entre dois arquivos.",
        exemplos: [{ cmd: "diff antigo.txt novo.txt", faz: "< só no primeiro, > só no segundo" }],
      },
      {
        nome: "base64",
        resumo: "Codifica e decodifica texto em base64.",
        exemplos: [
          { cmd: "base64 arquivo.txt", faz: "codifica" },
          { cmd: "base64 -d arquivo.txt", faz: "decodifica" },
        ],
      },
    ],
  },
  {
    titulo: "Permissões e usuários",
    itens: [
      {
        nome: "ls -l",
        resumo: "As letras do começo dizem quem pode o quê.",
        exemplos: [
          { cmd: "-rwxr-xr--", faz: "r ler, w escrever, x executar: dono, grupo, outros" },
          { cmd: "drwxr-xr-x", faz: "o d no começo indica uma pasta" },
        ],
      },
      {
        nome: "chmod",
        resumo: "Muda as permissões de um arquivo.",
        exemplos: [
          { cmd: "chmod +x programa", faz: "permite executar" },
          { cmd: "chmod -w arquivo", faz: "impede escrever" },
          { cmd: "./programa", faz: "executa um programa da pasta atual" },
        ],
      },
      {
        nome: "whoami / su",
        resumo: "Quem você é, e como virar outro usuário.",
        exemplos: [
          { cmd: "whoami", faz: "seu usuário atual" },
          { cmd: "su usuario", faz: "vira outro usuário (exit volta)" },
          { cmd: "su usuario -c 'comando'", faz: "roda um comando como outro usuário" },
        ],
      },
    ],
  },
  {
    titulo: "Compactar",
    itens: [
      {
        nome: "zip / unzip",
        resumo: "Arquivos .zip.",
        exemplos: [
          { cmd: "unzip arquivo.zip", faz: "extrai na pasta atual" },
          { cmd: "zip -r pacote.zip pasta", faz: "compacta uma pasta" },
        ],
      },
      {
        nome: "tar",
        resumo: "Arquivos .tar e .tar.gz.",
        exemplos: [
          { cmd: "tar -xzf arquivo.tar.gz", faz: "extrai (x de eXtrair)" },
          { cmd: "tar -czf pacote.tar.gz pasta", faz: "compacta (c de Criar)" },
          { cmd: "tar -tzf arquivo.tar.gz", faz: "lista o conteúdo sem extrair" },
        ],
      },
    ],
  },
  {
    titulo: "O caso",
    itens: [
      {
        nome: "comandos do jogo",
        resumo: "Para investigar o mistério da mansão.",
        exemplos: [
          { cmd: "missao", faz: "o que investigar agora" },
          { cmd: "pista", faz: "uma dica (peça de novo para outra)" },
          { cmd: "investigar resposta", faz: "entrega o que você descobriu" },
          { cmd: "relembrar", faz: "lista as pistas já descobertas (ou: relembrar 6)" },
          { cmd: "acusar nome", faz: "no fim, quando tiver certeza" },
        ],
      },
    ],
  },
];
