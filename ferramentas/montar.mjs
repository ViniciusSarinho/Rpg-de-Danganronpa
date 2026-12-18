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

const lista = (livro, arquivo) => livro.find(c => c.arquivo === arquivo).md.split("\n").map(l => l.match(/^(\d+)\. (.+\?.*)$/)).filter(Boolean).map(m => m[2]);
const minuscula = t => t[0].toLowerCase() + t.slice(1);

const conteudo = livro => ({
  dons: tabela(livro, "10-dons.md", "Dom", "Quando", "Efeito").map(([nome, gatilho, descricao, melhoria]) => ({ nome, gatilho, descricao, melhoria })),
  presentes: tabela(livro, "22-loja.md", "d20", "Presente", "Tipo").map(([, nome, tipo, uso]) => ({ nome, tipo, uso })),
  loja: tabela(livro, "22-loja.md", "Item", "Preço").map(([nome, preco, uso]) => ({ nome, preco: Number(preco), uso })),
  precos: tabela(livro, "12-rolar.md", "d6", "Procurar ou analisar").map(([, procurar, conversar, corpo]) => ({ procurar, conversar, corpo })),
  eventos: tabela(livro, "21-eventos.md", "d20", "Evento").map(([, nome, texto, desafio, premio]) => ({ nome, texto, desafio, premio })),
  surpresas: tabela(livro, "25-noite.md", "d12", "O que acontece").map(([, texto, serve, rende]) => `${texto}. ${serve}: ${minuscula(rende)}.`),
  aleatorias: tabela(livro, "34-montar-caso.md", "d12", "O que ficou").map(([, ficou, entrega]) => ({ ficou, entrega })),
  motivos: tabela(livro, "33-motivos.md", "d12", "Motivo").map(([, m, quem]) => `${m}. Dói mais em: ${minuscula(quem)}.`),
  monokuma: tabela(livro, "32-monokuma.md", "d12", "Ele...").map(l => `Monokuma ${minuscula(l[1])}.`),
  perguntas: lista(livro, "24-perguntas.md")
});

function montarSumario(livro) {
  const L = ["# Sumário", "", "> Todos os capítulos, na ordem em que você vai precisar deles.", "",
    "**Primeira vez?** Leia as quatro páginas de **Comece aqui** e depois a parte **Seu personagem**. Só isso já basta para jogar a primeira sessão.", "",
    "**O livro tem duas metades.** Tudo até o Depois do voto é de quem joga, e a Consulta também. O **Livro do narrador** é só de quem conduz.", ""];
  for (const [i, c] of livro.entries()) {
    if (c.parte) L.push(...(i ? [""] : []), `## ${c.parte}`, "", "| Capítulo | O que tem |", "| --- | --- |");
    L.push(`| [${c.titulo}](${c.arquivo}) | ${c.resumo} |`);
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
