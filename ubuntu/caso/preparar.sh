#!/bin/bash
# Roda DENTRO do Ubuntu, no build (chamado por install-packages.sh, depois do
# apt, quando o zip já existe). Prepara o que ubuntu/caso/gerar.ts deixou em
# /var/tmp/mini-linux/caso:
#   - os suspeitos viram usuários do sistema (o nível 14 usa su augusto);
#   - o baú do sótão vira bau.zip com mala.tar.gz dentro (nível 15);
#   - cada nível NN vira /opt/caso/pacotes/NN.zip, cifrado com a resposta do
#     nível anterior: mesmo sendo root, não dá para pular etapas.
set -euo pipefail
src=/var/tmp/mini-linux/caso

for u in clotilde benedito helena augusto rufino; do
	id "$u" >/dev/null 2>&1 || useradd -m -s /bin/bash "$u"
done

cofre_dir=$src/niveis/12/opt/caso
senha_cofre=$(cat "$src/senha_cofre")
(cd "$cofre_dir" && zip -q -P "$senha_cofre" cofre.zip _cofre_conteudo.txt && rm -f _cofre_conteudo.txt)

sotao=$src/niveis/15/mansao/sotao
(cd "$sotao/_bau" && tar -czf ../mala.tar.gz mala)
(cd "$sotao" && zip -q bau.zip mala.tar.gz && rm -rf _bau mala.tar.gz)

mkdir -p /opt/caso/pacotes
for dir in "$src"/niveis/*/; do
	nn=$(basename "$dir")
	senha=$(sed -n "$((10#$nn - 1))p" "$src/senhas")
	(cd "$dir" && zip -q -r -P "$senha" "/opt/caso/pacotes/$nn.zip" .)
done
chmod 600 /opt/caso/pacotes/*.zip
echo "caso: $(ls /opt/caso/pacotes | wc -l) pacotes cifrados"
