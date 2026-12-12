/**
 * Transforma livro/*.md em livro.json (que o sistema importa para os Diários), refaz o sumário e tira do
 * próprio livro os dons, presentes e sorteios que o sistema usa (conteudo.json).
 * Uso: node ferramentas/montar.mjs
 *
 * Cada arquivo é um capítulo. No topo dele podem vir:
 *   <!-- narrador -->        a página fica escondida dos jogadores
 *   <!-- parte: Nome -->     abre uma parte nova no sumário
 * A primeira citação ("> ...") é o resumo do capítulo.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const raiz = new URL("../", import.meta.url);
const SUMARIO = "00-sumario.md";
const esc = t => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// Ligações entre capítulos viram {{arquivo.md|texto}}; a importação troca pelo endereço da página criada.
const linha = t => esc(t)
  .replace(/\[([^\]]+)\]\((\d\d-[\w-]+\.md)\)/g, "{{$2|$1}}")
  .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>')
  .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\*(.+?)\*/g, "<em>$1</em>");

export function paraHtml(md) {
  const L = md.split("\n"), saida = [];
  let i = 0;
  while (i < L.length) {
    const t = L[i];
    if (!t.trim()) { i++; continue; }
    const h = t.match(/^(#{2,4}) (.+)/);
    if (h) { saida.push(`<h${h[1].length}>${linha(h[2])}</h${h[1].length}>`); i++; continue; }
    if (t.startsWith("> ")) { saida.push(`<blockquote><p>${linha(t.slice(2))}</p></blockquote>`); i++; continue; }
    if (t.startsWith("|")) {
      const linhas = [];
      while (L[i]?.startsWith("|")) linhas.push(L[i++].trim().slice(1, -1).split("|").map(c => linha(c.trim())));
      const [cab, , ...corpo] = linhas;
      for (const r of corpo) if (r.length !== cab.length) throw new Error(`Tabela com colunas a mais ou a menos: ${r.join(" | ")}`);
      saida.push(`<table><thead><tr>${cab.map(c => `<th>${c}</th>`).join("")}</tr></thead><tbody>${corpo.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
      continue;
    }
    const marca = /^- /.test(t) ? /^- / : /^\d+\. /.test(t) ? /^\d+\. / : null;
    if (marca) {
      const itens = [], numerada = !t.startsWith("-"), inicio = numerada ? parseInt(t, 10) : 1;
      while (L[i] && marca.test(L[i])) itens.push(`<li>${linha(L[i++].replace(marca, ""))}</li>`);
      saida.push(numerada ? `<ol${inicio > 1 ? ` start="${inicio}"` : ""}>${itens.join("")}</ol>` : `<ul>${itens.join("")}</ul>`);
      continue;
    }
    // Linhas seguidas são o mesmo parágrafo, com quebra.
    const par = [];
    while (L[i]?.trim() && !/^(#|\||- |\d+\. |> )/.test(L[i])) par.push(linha(L[i++]));
    saida.push(`<p>${par.join("<br>")}</p>`);
  }
  return saida.join("\n");
}

export function lerLivro() {
  return readdirSync(new URL("livro/", raiz)).filter(a => a.endsWith(".md") && a !== SUMARIO).sort().map(arquivo => {
    const md = readFileSync(new URL(`livro/${arquivo}`, raiz), "utf8").replace(/\r/g, "");
    const corpo = md.replace(/^(<!--.*?-->\n)+/, "");
    return {
      arquivo, narrador: /^<!-- narrador -->/m.test(md), parte: md.match(/^<!-- parte: (.+?) -->/m)?.[1] ?? null,
      titulo: corpo.match(/^# (.+)/)[1].trim(), resumo: corpo.match(/^> (.+)/m)?.[1] ?? "",
      secoes: [...corpo.matchAll(/^## (.+)/gm)].map(m => m[1].trim()), md: corpo.replace(/^# .+\n/, "").trim()
    };
  });
}

/** Linhas de todas as tabelas de um capítulo cujo cabeçalho começa com os nomes dados. */
function tabela(livro, arquivo, ...cabecalho) {
  const md = livro.find(c => c.arquivo === arquivo).md, limpa = t => t.trim().replace(/\*\*/g, ""), saida = [];
  for (const bloco of md.split(/\n\n+/).filter(b => b.startsWith("|"))) {
    const [cab, , ...linhas] = bloco.split("\n").map(l => l.trim().slice(1, -1).split("|").map(limpa));
    if (cabecalho.every((c, i) => cab[i] === c)) saida.push(...linhas);
  }
  if (!saida.length) throw new Error(`Não achei a tabela ${cabecalho.join(", ")} em ${arquivo}`);
  return saida;
}

const lista = (livro, arquivo, secao) => livro.find(c => c.arquivo === arquivo).md.split(`## ${secao}`)[1].split("\n## ")[0]
  .split("\n").filter(l => /^\d+\. /.test(l)).map(l => l.replace(/^\d+\. /, ""));

const conteudo = livro => ({
  dons: tabela(livro, "06-dons.md", "Dom", "Quando", "Efeito").map(([nome, gatilho, descricao, melhoria]) => ({ nome, gatilho, descricao, melhoria })),
  presentes: tabela(livro, "12-evolucao.md", "d20", "Presente").map(l => l[1]),
  aleatorias: tabela(livro, "17-assassinato.md", "d12", "O que ficou").map(([, ficou, entrega]) => ({ ficou, entrega })),
  motivos: tabela(livro, "24-motivos.md", "d12", "Motivo").map(([, m, quem]) => `${m}. Dói mais em: ${quem[0].toLowerCase()}${quem.slice(1)}.`),
  monokuma: tabela(livro, "23-monokuma.md", "d12", "Ele...").map(l => `Monokuma ${l[1][0].toLowerCase()}${l[1].slice(1)}.`),
  conversa: lista(livro, "15-cotidiano.md", "Perguntas para puxar conversa")
});

function montarSumario(livro) {
  const L = ["# Sumário", "", "> Todos os capítulos, em ordem. Clique no nome para abrir.", "",
    "**Primeira vez?** Leia [Aprenda em dez minutos](02-dez-minutos.md) e depois a parte **Seu personagem**.", ""];
  for (const c of livro) {
    if (c.parte) L.push(`## ${c.parte}`, "");
    L.push(`**[${c.titulo}](${c.arquivo})**`, c.resumo, "");
    if (c.secoes.length) L.push(`*Nesta página:* ${c.secoes.join(" · ")}`, "");
  }
  return L.join("\n").trimEnd() + "\n";
}

if (process.argv[1]?.endsWith("montar.mjs")) {
  const livro = lerLivro(), nomes = new Set(livro.map(c => c.arquivo));
  for (const c of livro) for (const [, alvo] of c.md.matchAll(/\]\((\d\d-[\w-]+\.md)\)/g)) {
    if (!nomes.has(alvo)) throw new Error(`${c.arquivo} aponta para ${alvo}, que não existe.`);
  }
  const sumario = montarSumario(livro);
  writeFileSync(new URL(`livro/${SUMARIO}`, raiz), sumario);
  const paginas = [{ arquivo: SUMARIO, titulo: "Sumário", narrador: false, html: paraHtml(sumario.replace(/^# .+\n/, "")) },
    ...livro.map(c => ({ arquivo: c.arquivo, titulo: c.titulo, narrador: c.narrador, html: paraHtml(c.md) }))];
  writeFileSync(new URL("livro.json", raiz), JSON.stringify(paginas, null, 1) + "\n");
  const c = conteudo(livro);
  writeFileSync(new URL("conteudo.json", raiz), JSON.stringify(c, null, 1) + "\n");
  console.log(`${paginas.length} páginas;`, Object.entries(c).map(([k, v]) => `${v.length} ${k}`).join(", "));
}
