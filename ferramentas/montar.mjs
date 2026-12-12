/**
 * Transforma livro/*.md em livro.json, que o sistema importa para os Diários.
 * Uso: node ferramentas/montar.mjs
 * Cada "# Título" vira uma página. Depois de "<!-- narrador -->", as páginas são só de quem narra.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const raiz = new URL("../", import.meta.url);
const esc = t => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const linha = t => esc(t).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\*(.+?)\*/g, "<em>$1</em>");

export function paraHtml(md) {
  const L = md.split("\n"), saida = [];
  let i = 0;
  while (i < L.length) {
    const t = L[i];
    if (!t.trim()) { i++; continue; }
    const h = t.match(/^(#{2,4}) (.+)/);
    if (h) { saida.push(`<h${h[1].length}>${linha(h[2])}</h${h[1].length}>`); i++; continue; }
    if (t.startsWith("|")) {
      const linhas = [];
      while (L[i]?.startsWith("|")) linhas.push(L[i++].slice(1, -1).split("|").map(c => linha(c.trim())));
      const [cab, , ...corpo] = linhas;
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
    saida.push(`<p>${linha(t)}</p>`); i++;
  }
  return saida.join("\n");
}

const paginas = [];
for (const arquivo of readdirSync(new URL("livro/", raiz)).filter(a => a.endsWith(".md")).sort()) {
  let texto = readFileSync(new URL(`livro/${arquivo}`, raiz), "utf8").replace(/\r/g, "");
  const narrador = texto.startsWith("<!-- narrador -->");
  for (const parte of texto.split(/^# /m).slice(1)) {
    const fim = parte.indexOf("\n");
    paginas.push({ titulo: parte.slice(0, fim).trim(), narrador, html: paraHtml(parte.slice(fim + 1)) });
  }
}
writeFileSync(new URL("livro.json", raiz), JSON.stringify(paginas, null, 1));
console.log(`${paginas.length} páginas`);
