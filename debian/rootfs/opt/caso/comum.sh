# Funções dos comandos do jogo (missao, pista, investigar, relembrar, acusar).
CASO=/opt/caso
ESTADO=/root/.caso
TOTAL=15 # níveis de investigação; o 16 é a acusação

B=$'\e[1m' D=$'\e[2m' G=$'\e[32m' R=$'\e[31m' Y=$'\e[33m' N=$'\e[0m'

if [ "$(id -u)" != 0 ]; then
	echo "Você está como $(whoami). Digite exit para voltar a ser o detetive."
	exit 1
fi
mkdir -p "$ESTADO"

nivel() { cat "$ESTADO/nivel" 2>/dev/null || echo 1; }
nn() { printf %02d "$1"; }
# Respostas sem diferença de maiúsculas, acentos ou espaços nas pontas.
normaliza() {
	printf '%s' "$*" | tr '[:upper:]' '[:lower:]' | sed '
		y/ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇáàâãäéèêëíìîïóòôõöúùûüç/aaaaaeeeeiiiiooooouuuucaaaaaeeeeiiiiooooouuuuc/
		s/^[[:space:]]*//
		s/[[:space:]]*$//
	'
}
hash() { printf %s "$1" | sha256sum | cut -c1-64; }
resposta() { sed -n "${1}p" "$CASO/respostas"; }
titulo() { printf '\n%s━━ %s ━━%s\n\n' "$B" "$1" "$N"; }
titulo_nivel() { cat "$CASO/titulos/$(nn "$1").txt" 2>/dev/null || echo "Missão $1"; }
