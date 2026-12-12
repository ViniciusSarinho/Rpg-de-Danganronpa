import test from "node:test";
import assert from "node:assert/strict";
import * as R from "../scripts/regras.mjs";

test("faixas do d20", () => {
  assert.equal(R.avaliar(9, 0).grau, "complicacao");
  assert.equal(R.avaliar(10, 0).grau, "custo");
  assert.equal(R.avaliar(16, 0).grau, "custo");
  assert.equal(R.avaliar(17, 0).grau, "pleno");
  assert.equal(R.avaliar(20, -5).grau, "pleno");
  assert.equal(R.avaliar(1, 8).grau, "complicacao");
});
test("bônus respeita teto e piso", () => {
  assert.equal(R.somarBonus([{ valor: 4 }, { valor: 3 }, { valor: 3 }]), 8);
  assert.equal(R.somarBonus([{ valor: -4 }, { valor: -3 }]), -5);
});
test("laço soma ao ajudar e subtrai ao prejudicar", () => {
  assert.equal(R.bonusDeLaco(2, "ajudar"), 2);
  assert.equal(R.bonusDeLaco(2, "prejudicar"), -2);
  assert.equal(R.bonusDeLaco(-3, "prejudicar"), 3);
});
test("Colapso volta a Pressão para 3", () => {
  assert.deepEqual(R.aplicarPressao(5, 1), { pressao: 3, colapso: true });
  assert.deepEqual(R.aplicarPressao(2, 1), { pressao: 3, colapso: false });
});
test("todo pilar deixa ao menos uma pista", () => {
  for (const g of ["pleno", "custo", "complicacao"]) assert.ok(R.pistasDoPilar(g) >= 1);
});
test("empate não acusa ninguém", () => {
  assert.equal(R.apurar({ a: "x", b: "y" }).escolhido, null);
  assert.equal(R.apurar({ a: "x", b: "x", c: "y" }).escolhido, "x");
  assert.equal(R.apurar({}).escolhido, null);
});
