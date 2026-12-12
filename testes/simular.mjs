/**
 * Mostra as chances do jogo, para ajustar os números sem adivinhar.
 * Uso: node testes/simular.mjs
 */
import { DIFICULDADES, acoesPorJogador, ajusteDaPista, avaliar } from "../scripts/regras.mjs";

const pct = n => `${Math.round(n * 100)}%`.padStart(5);
const d20 = () => 1 + Math.floor(Math.random() * 20);

console.log("Chance de cada resultado, por bônus e dificuldade (falha / parcial / sucesso / total)");
for (const [nome, dt] of Object.entries(DIFICULDADES)) {
  for (const bonus of [0, 3, 5, 7, 10]) {
    const c = { falha: 0, parcial: 0, sucesso: 0, total: 0 };
    for (let d = 1; d <= 20; d++) c[avaliar(d, bonus, dt).grau]++;
    console.log(`${nome.padEnd(9)} DT ${String(dt).padEnd(2)} +${String(bonus).padEnd(2)} ${Object.values(c).map(n => pct(n / 20)).join(" ")}`);
  }
}

/**
 * Investigação inteira, com 8 lugares e as três pistas essenciais em lugares diferentes.
 * Um terço das ações vai para álibis. Quem procura descarta os lugares vazios; num lugar certo, só metade
 * das descrições olha para o ponto certo. Pista parcial precisa de outra ação de análise (DT 12).
 * Culpado e turma têm +5. Falha deixa a próxima tentativa 4 mais fácil.
 */
function caso(jogadores) {
  let acoes = jogadores * acoesPorJogador(jogadores);
  acoes -= Math.round(acoes / 3);
  const lugares = Array.from({ length: 8 }, (_, i) => ([16, 12, 10][i] ? { dt: [16, 12, 10][i] + ajusteDaPista(avaliar(d20(), 5, 12).grau), achada: 0 } : null));
  let abertos = [...lugares.keys()];
  while (acoes-- > 0) {
    const meia = lugares.find(p => p?.achada === 1);
    if (meia && Math.random() < 0.7) { if (["total", "sucesso"].includes(avaliar(d20(), 5, 12).grau)) meia.achada = 2; continue; }
    if (!abertos.length) continue;
    const i = abertos[Math.floor(Math.random() * abertos.length)], p = lugares[i];
    if (!p) { abertos = abertos.filter(x => x !== i); continue; }
    if (Math.random() < 0.5) continue;
    const { grau } = avaliar(d20(), 5, p.dt);
    if (grau === "falha") p.dt -= 4;
    else { p.achada = grau === "parcial" ? 1 : 2; abertos = abertos.filter(x => x !== i); }
  }
  return lugares.filter(p => p?.achada).length;
}
console.log("\nPistas essenciais achadas, completas ou incompletas");
for (const n of [3, 4, 5, 6, 8]) {
  const N = 20000, conta = [0, 0, 0, 0];
  for (let i = 0; i < N; i++) conta[caso(n)]++;
  console.log(`${n} jogadores, ${acoesPorJogador(n)} ações cada: as três ${pct(conta[3] / N)}, pelo menos duas ${pct((conta[2] + conta[3]) / N)}`);
}
