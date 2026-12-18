import test from "node:test";
import assert from "node:assert/strict";
import { modoDaMesa, narradorAlcanca, ordensPara, porNaCena, volumeDoPar, volumePorDistancia } from "../scripts/quem-ouve.mjs";

const usuarios = [{ id: "n", gm: true }, { id: "lia" }, { id: "davi" }, { id: "iris" }, { id: "caio" }];
const para = (id, x = {}) => ordensPara(usuarios.find(u => u.id === id), { usuarios, ...x });

test("o modo segue a fase e o Palco, e uma escolha do narrador manda mais", () => {
  assert.equal(modoDaMesa({ fase: "cotidiano" }), "distancia");
  assert.equal(modoDaMesa({ fase: "cotidiano", palco: true }), "todos");
  assert.equal(modoDaMesa({ fase: "julgamento" }), "todos");
  for (const fase of ["noite", "planejamento", "assassinato"]) assert.equal(modoDaMesa({ fase, palco: true }), "silencio");
  assert.equal(modoDaMesa({ modo: "todos", fase: "noite" }), "todos");
  assert.equal(modoDaMesa({ modo: "inventado", fase: "noite" }), "silencio");
});

test("a voz chega inteira de perto e some no alcance", () => {
  assert.equal(volumePorDistancia(0), 1);
  assert.equal(volumePorDistancia(2), 1);
  assert.equal(volumePorDistancia(6), 0.5);
  assert.equal(volumePorDistancia(10), 0);
  assert.equal(volumePorDistancia(50), 0);
  assert.equal(volumePorDistancia(2.5, 1), 0.5, "alcance curto demais não divide por zero");
});

test("parede, outro mapa e falta de token", () => {
  const v = medida => volumeDoPar("comum", { modo: "distancia", medida });
  assert.equal(v({ mesma: true, metros: 1 }), 1);
  assert.equal(v({ mesma: true, parede: true, metros: 1 }), 0);
  assert.equal(v({ mesma: false }), 0);
  assert.equal(v(null), 1);
  assert.equal(volumeDoPar("comum", { modo: "silencio" }), 0);
  assert.equal(volumeDoPar(true, { modo: "silencio" }), 1);
  assert.equal(volumeDoPar(false, { modo: "todos" }), 0);
  assert.equal(volumeDoPar(undefined, { modo: "todos" }), 0, "sem ordem, ninguém ouve");
});

test("a cena particular isola os dois lados", () => {
  const cenas = porNaCena(porNaCena([], "lia", "A"), "davi", "A");
  assert.deepEqual(para("lia", { cenas }).pares.davi, { fala: true, ouve: true });
  assert.deepEqual(para("lia", { cenas }).pares.iris, { fala: false, ouve: false });
  assert.deepEqual(para("iris", { cenas }).pares.lia, { fala: false, ouve: false });
  assert.deepEqual(para("iris", { cenas }).pares.caio, { fala: "comum", ouve: "comum" });
  assert.equal(para("lia", { cenas }).cena, "A");
  assert.equal(para("iris", { cenas }).cena, null);
});

test("em silêncio, quem está fora não descobre quem está em cena", () => {
  const cenas = [{ id: "A", gente: ["lia", "davi"] }];
  const com = para("iris", { cenas, silencio: true }), sem = para("iris", { cenas: [], silencio: true });
  assert.deepEqual(com, sem);
  assert.ok(!JSON.stringify(com).includes("false"));
});

test("os dois lados de cada par concordam", () => {
  const cenas = [{ id: "A", gente: ["lia", "davi"] }, { id: "B", gente: ["caio"] }];
  for (const narra of [{}, { n: { fala: "A", ouve: "todos" } }, { n: { fala: "u:iris", ouve: "B" } }, { n: { fala: "ninguem" } }]) {
    for (const a of usuarios) for (const b of usuarios) if (a !== b) {
      assert.equal(para(a.id, { cenas, narra }).pares[b.id].fala, para(b.id, { cenas, narra }).pares[a.id].ouve, `${a.id} para ${b.id}`);
    }
  }
});

test("o narrador escolhe com quem fala e quem ouve", () => {
  const cenas = [{ id: "A", gente: ["lia"] }];
  assert.ok(narradorAlcanca("todos", "iris", cenas) && narradorAlcanca(undefined, "iris", cenas));
  assert.ok(narradorAlcanca("A", "lia", cenas) && !narradorAlcanca("A", "iris", cenas));
  assert.ok(narradorAlcanca("u:iris", "iris", cenas) && !narradorAlcanca("u:iris", "lia", cenas));
  assert.ok(!narradorAlcanca("ninguem", "lia", cenas));
  const n = { narra: { n: { fala: "A", ouve: "todos" } }, cenas };
  assert.deepEqual(para("iris", n).pares.n, { fala: true, ouve: false });
  assert.deepEqual(para("n", n).pares.iris, { fala: false, ouve: true });
});

test("ninguém fica em duas cenas, e a cena vazia some", () => {
  let c = porNaCena(porNaCena([], "lia", "B"), "davi", "A");
  assert.deepEqual(c.map(x => x.id), ["A", "B"]);
  c = porNaCena(c, "lia", "A");
  assert.deepEqual(c, [{ id: "A", gente: ["davi", "lia"] }]);
  assert.deepEqual(porNaCena(porNaCena(c, "lia", ""), "davi", "Z"), []);
});
