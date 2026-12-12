/**
 * Regras puras do Último Sinal. Nada aqui depende do Foundry, para poder ser testado sozinho.
 */
export const LIMITES = Object.freeze({
  custo: 10, pleno: 17, bonusMax: 8, bonusMin: -5,
  folegoMax: 5, folegoInicial: 3, pressaoMax: 6, pressaoPosColapso: 3, lacoMax: 3, marcasPorPergunta: 3
});

export const limitar = (n, min, max) => Math.min(max, Math.max(min, Number(n) || 0));

/** Soma as partes do bônus e aplica o teto e o piso. */
export function somarBonus(partes) {
  const bruto = partes.reduce((s, p) => s + (Number(p.valor) || 0), 0);
  return limitar(bruto, LIMITES.bonusMin, LIMITES.bonusMax);
}

/** Vantagem e desvantagem não acumulam: uma cancela a outra. */
export function escolherD20(dados, modo = "normal") {
  if (modo === "vantagem") return Math.max(...dados);
  if (modo === "desvantagem") return Math.min(...dados);
  return dados[0];
}

/** Grau do resultado: "pleno", "custo" ou "complicacao". Um 20 natural é sempre pleno. */
export function avaliar(d20, bonus) {
  const total = d20 + bonus;
  if (d20 === 20 || total >= LIMITES.pleno) return { total, grau: "pleno" };
  if (d20 !== 1 && total >= LIMITES.custo) return { total, grau: "custo" };
  return { total, grau: "complicacao" };
}

/** Quanto o Laço muda a rolagem. Ajudar soma o nível; prejudicar subtrai. */
export function bonusDeLaco(nivel, direcao) {
  const n = limitar(nivel, -LIMITES.lacoMax, LIMITES.lacoMax);
  if (direcao === "ajudar") return n;
  if (direcao === "prejudicar") return n ? -n : 0;
  return 0;
}

/** Pressão que sobe ao máximo vira Colapso e volta ao meio da trilha. */
export function aplicarPressao(atual, delta) {
  const novo = limitar(atual + delta, 0, LIMITES.pressaoMax);
  if (delta > 0 && novo === LIMITES.pressaoMax) return { pressao: LIMITES.pressaoPosColapso, colapso: true };
  return { pressao: novo, colapso: false };
}

/** Pistas deixadas por um pilar do Plano. Nunca zero: todo crime precisa ter solução. */
export const pistasDoPilar = grau => ({ pleno: 1, custo: 2, complicacao: 3 })[grau];

/** Efeito de um argumento no Julgamento. */
export const efeitoNoJulgamento = grau => ({
  pleno: { marcas: 2, tumulto: 0 }, custo: { marcas: 1, tumulto: 1 }, complicacao: { marcas: 0, tumulto: 1 }
})[grau];

/** Apura votos {eleitor: alvo}. Empate não condena ninguém. */
export function apurar(votos) {
  const contagem = {};
  for (const alvo of Object.values(votos)) if (alvo) contagem[alvo] = (contagem[alvo] ?? 0) + 1;
  const ordem = Object.entries(contagem).sort((a, b) => b[1] - a[1]);
  const empate = ordem.length > 1 && ordem[0][1] === ordem[1][1];
  return { contagem, ordem, empate, escolhido: ordem.length && !empate ? ordem[0][0] : null };
}
