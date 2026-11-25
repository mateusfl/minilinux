# Boas-vindas do mini-linux apenas no console principal (/dev/hvc0),
# evitando poluir comandos executados em segundo plano ou terminais auxiliares.
if [ -t 0 ] && [ -t 1 ] && [ "$(tty 2>/dev/null)" = "/dev/hvc0" ] && [ -z "${_MINI_LINUX_WELCOME:-}" ]; then
	export _MINI_LINUX_WELCOME=1
	. /etc/os-release 2>/dev/null || true
	printf '\033[H\033[2J\033[3J'
	printf '\033[1mBem-vindo ao mini-linux!\033[0m\n'
	echo "Você está usando o ${PRETTY_NAME:-Debian} ($(uname -m)), rodando direto no seu navegador."
	printf 'Um crime aconteceu na Mansão Valença. Digite \033[1mmissao\033[0m para começar.\n\n'
fi
