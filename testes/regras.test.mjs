import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as r from "../scripts/regras.mjs";

test("graus: 5 acima é total, até 4 abaixo é parcial", () => {
  const grau = (d, b, dt) => r.avaliar(d, b, dt).grau;
  assert.equal(grau(12, 5, 12), "total");
  assert.equal(grau(7, 5, 12), "sucesso");
  assert.equal(grau(6, 5, 12), "parcial");
  assert.equal(grau(3, 5, 12), "parcial");
  assert.equal(grau(2, 5, 12), "falha");
  assert.equal(grau(20, -9, 24), "total");
  assert.equal(grau(1, 30, 8), "falha");
  assert.equal(grau(10, 3, 0), null);
});

test("bônus não tem teto nem piso", () => {
  assert.equal(r.somarBonus([{ valor: 5 }, { valor: 4 }, { valor: 3 }, { valor: 3 }]), 15);
  assert.equal(r.somarBonus([{ valor: -5 }, { valor: -2 }]), -7);
});

test("laço soma por alguém e subtrai contra", () => {
  assert.equal(r.bonusDeLaco(2, "por"), 2);
  assert.equal(r.bonusDeLaco(2, "contra"), -2);
  assert.equal(r.bonusDeLaco(-3, "contra"), 3);
  assert.equal(r.bonusDeLaco(0, "contra"), 0);
});

test("ganho de Desespero: segurar a barra e aguentar", () => {
  assert.equal(r.ganhoDeDesespero(3, { barra: "sucesso" }), 1);
  assert.equal(r.ganhoDeDesespero(3, { barra: "parcial" }), 2);
  assert.equal(r.ganhoDeDesespero(1, { barra: "sucesso" }), 1);
  assert.equal(r.ganhoDeDesespero(3, { aguentar: true }), 1);
  assert.equal(r.ganhoDeDesespero(2, { barra: "falha", aguentar: true }), 0);
});

test("Colapso em 10 volta para 5", () => {
  assert.deepEqual(r.aplicarDesespero(8, 3), { desespero: 5, colapso: true });
  assert.deepEqual(r.aplicarDesespero(6, 3), { desespero: 9, colapso: false });
  assert.deepEqual(r.aplicarDesespero(1, -3), { desespero: 0, colapso: false });
});

test("alívio respeita 4 por capítulo e o piso; exemplo da Íris no livro", () => {
  assert.equal(r.aliviar({ atual: 8, pedido: 2, usado: 0, capitulo: 2 }), 2);
  assert.equal(r.aliviar({ atual: 6, pedido: 1, usado: 2, capitulo: 2 }), 1);
  assert.equal(r.aliviar({ atual: 5, pedido: 2, usado: 3, capitulo: 2 }), 1);
  assert.equal(r.aliviar({ atual: 3, pedido: 3, usado: 0, capitulo: 3 }), 1);
  assert.equal(r.aliviar({ atual: 1, pedido: 3, usado: 0, capitulo: 9 }), 0);
});

test("ações: o total da mesa fica entre 18 e 20, de 3 a 6 jogadores", () => {
  for (const n of [3, 4, 5, 6]) assert.ok(r.acoesPorJogador(n) * n >= 18 && r.acoesPorJogador(n) * n <= 20, String(n));
});

test("álibi: empate é de quem conta; 5 de diferença encurrala", () => {
  assert.equal(r.disputaDeAlibi(14, 14), "acredita");
  assert.equal(r.disputaDeAlibi(14, 17), "decide");
  assert.equal(r.disputaDeAlibi(10, 15), "encurralado");
});

test("votos: empate não condena", () => {
  assert.equal(r.apurar({ a: "x", b: "x", c: "y" }).escolhido, "x");
  assert.equal(r.apurar({ a: "x", b: "y" }).escolhido, null);
  assert.equal(r.apurar({ a: "x", b: "y" }).empate, true);
  assert.equal(r.apurar({}).escolhido, null);
});

test("fala: corte antes da mão, mão antes da ordem, e quem está fora é pulado", () => {
  const ordem = [{ id: "a" }, { id: "b" }, { id: "c" }];
  let e = r.proximaFala({ ordem, vez: 0, maos: [{ id: "c", tipo: "mao" }, { id: "b", tipo: "corte", prova: "luva" }], fora: [] });
  assert.equal(e.fala.id, "b");
  assert.equal(e.fala.segundos, 60);
  e = r.proximaFala({ ordem, vez: e.vez, maos: e.maos, fora: [] });
  assert.deepEqual([e.fala.id, e.fala.segundos, e.vez], ["c", 30, 0]);
  e = r.proximaFala({ ordem, vez: e.vez, maos: e.maos, fora: ["b"] });
  assert.deepEqual([e.fala.id, e.vez], ["c", 2]);
  e = r.proximaFala({ ordem, vez: 2, maos: [{ id: "b", tipo: "mao" }], fora: ["b"] });
  assert.equal(e.fala, null);
});

test("o conteúdo tirado do livro está completo", () => {
  const c = JSON.parse(readFileSync(new URL("../conteudo.json", import.meta.url), "utf8"));
  assert.equal(c.dons.length, 24);
  assert.equal(c.presentes.length, 20);
  assert.equal(c.aleatorias.length, 12);
  assert.ok(c.dons.every(d => d.nome && d.gatilho && d.descricao && d.melhoria));
});
