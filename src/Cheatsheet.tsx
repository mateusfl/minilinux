import { useMemo, useState } from "react";
import { COLA, type Item } from "./cheatsheet.ts";

/** Sem acentos e minúsculo, para a busca achar "funcao" em "função". */
const simplifica = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

const textoDoItem = (i: Item) => simplifica([i.nome, i.resumo, ...i.exemplos.flatMap((e) => [e.cmd, e.faz])].join(" "));

/**
 * Cada palavra da busca precisa aparecer no item. Um verbo no infinitivo
 * também acha a forma conjugada: "contar" acha "conta", "extrair" acha "extrai".
 */
function combina(texto: string, busca: string) {
  return busca.split(/\s+/).every((w) => texto.includes(w) || (w.length > 4 && /[aei]r$/.test(w) && texto.includes(w.slice(0, -1))));
}

/** O painel "Comandos": uma cola de consulta, ao lado do terminal. */
export function Cheatsheet({ onClose }: { onClose: () => void }) {
  const [busca, setBusca] = useState("");

  const secoes = useMemo(() => {
    const q = simplifica(busca.trim());
    if (!q) return COLA;
    return COLA.map((s) => ({ ...s, itens: s.itens.filter((i) => combina(textoDoItem(i), q)) })).filter((s) => s.itens.length);
  }, [busca]);

  return (
    <aside className="cola" aria-label="Comandos">
      <header className="cola-topo">
        <b>Comandos</b>
        <button type="button" className="cola-fechar" title="Fechar" aria-label="Fechar o painel" onClick={onClose}>
          ×
        </button>
      </header>
      <input
        className="cola-busca"
        type="search"
        placeholder="Buscar (ex.: pasta, contar, oculto)"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") (busca ? setBusca("") : onClose());
        }}
      />
      <div className="cola-lista">
        {secoes.map((s) => (
          <section key={s.titulo}>
            <h2>{s.titulo}</h2>
            {s.itens.map((i) => (
              <article key={i.nome} className="cola-item">
                <h3>{i.nome}</h3>
                <p>{i.resumo}</p>
                <dl>
                  {i.exemplos.map((e) => (
                    <div key={e.cmd}>
                      <dt>
                        <code>{e.cmd}</code>
                      </dt>
                      <dd>{e.faz}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            ))}
          </section>
        ))}
        {!secoes.length && <p className="cola-vazio">Nada encontrado para "{busca}".</p>}
      </div>
    </aside>
  );
}
