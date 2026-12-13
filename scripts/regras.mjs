/**
 * Regras puras do jogo. Nada aqui depende do Foundry, para poder ser testado sozinho.
 */
export const LIMITES = Object.freeze({
  esperancaMax: 5, esperancaInicial: 3,
  desesperoMax: 10, desesperoTenso: 4, desesperoNoLimite: 7, desesperoPosColapso: 5,
  alivioPorCapitulo: 4, pisoMax: 3, lacoMax: 3, pontosMonokub: 5, pontosMonokubInicio: 2,
  vidaBase: 10, corpoMaisForte: 2, movimentoBase: 6, passivaBase: 10,
  esperancaPorRolagem: 2, cenasPorSessao: 2, complicacoesPorSessao: 2, cenasLivres: 2,
  tensaoMax: 6, tensaoInicial: 2, marcosParaAvanco: 3
});
export const DIFICULDADES = Object.freeze({ facil: 8, media: 12, dificil: 16, extrema: 20, ultimate: 24 });
export const BONUS_PERICIA = Object.freeze([0, 2, 4]);

export const limitar = (n, min, max) => Math.min(max, Math.max(min, Number(n) || 0));

/** Soma as partes do bônus. Não há teto nem piso. */
export const somarBonus = partes => partes.reduce((s, p) => s + (Number(p.valor) || 0), 0);

/** Vantagem e desvantagem não acumulam: uma cancela a outra. */
export function escolherD20(dados, modo = "normal") {
  if (modo === "vantagem") return Math.max(...dados);
  if (modo === "desvantagem") return Math.min(...dados);
  return dados[0];
}

/**
 * Compara com a dificuldade. Sem dificuldade (0), devolve só o total.
 * 5 acima: total. Igual ou acima: sucesso. Até 4 abaixo: parcial. Mais que isso: falha.
 */
export function avaliar(d20, bonus, dt) {
  const total = d20 + bonus;
  if (!dt) return { total, grau: null };
  if (d20 === 20) return { total, grau: "total" };
  if (d20 === 1) return { total, grau: "falha" };
  if (total >= dt + 5) return { total, grau: "total" };
  if (total >= dt) return { total, grau: "sucesso" };
  if (total >= dt - 4) return { total, grau: "parcial" };
  return { total, grau: "falha" };
}

/** Quanto o laço muda a rolagem. Agir por alguém soma o nível; agir contra subtrai. */
export function bonusDeLaco(nivel, direcao) {
  const n = limitar(nivel, -LIMITES.lacoMax, LIMITES.lacoMax);
  if (direcao === "por") return n;
  if (direcao === "contra") return n ? -n : 0;
  return 0;
}

/** Quanto de Desespero entra de fato. "barra" é o resultado de Compostura; "aguentar" gasta 1 de Esperança. */
export function ganhoDeDesespero(base, { barra = "nao", aguentar = false } = {}) {
  let n = Math.max(0, Number(base) || 0);
  if (n >= 2 && (barra === "sucesso" || barra === "total")) n = Math.floor(n / 2);
  else if (n >= 2 && barra === "parcial") n -= 1;
  if (aguentar) n -= 2;
  return Math.max(0, n);
}

/** Ao chegar a 10 vem o Colapso, e o Desespero volta para 5. */
export function aplicarDesespero(atual, ganho) {
  const novo = limitar(atual + ganho, 0, LIMITES.desesperoMax);
  if (ganho > 0 && novo === LIMITES.desesperoMax) return { desespero: LIMITES.desesperoPosColapso, colapso: true };
  return { desespero: novo, colapso: false };
}

/** O mínimo a que o Desespero pode descer: 0, 1, 2 e 3 do capítulo 4 em diante. */
export const pisoDoCapitulo = capitulo => limitar(capitulo - 1, 0, LIMITES.pisoMax);

/** Quanto alivia de verdade, com o limite de 4 por capítulo e o piso. */
export function aliviar({ atual, pedido, usado, capitulo }) {
  const folga = Math.max(0, atual - pisoDoCapitulo(capitulo));
  return Math.max(0, Math.min(pedido, LIMITES.alivioPorCapitulo - usado, folga));
}

export const faixaDeDesespero = n => n >= LIMITES.desesperoNoLimite ? "No limite" : n >= LIMITES.desesperoTenso ? "Tenso" : "Firme";

/** Ações de investigação de cada jogador. */
export const acoesPorJogador = n => (n <= 3 ? 6 : n === 4 ? 5 : n === 5 ? 4 : 3);

/** Dificuldade das pistas: a base muda conforme o culpado escondeu bem ou mal. */
export const PISTA_BASE = Object.freeze({ decisiva: 16, intermediaria: 12, aleatoria: 10, motivo: 12 });
export const ajusteDaPista = grau => ({ total: 4, sucesso: 2, parcial: 0, falha: -2 })[grau] ?? 0;

/**
 * Disputa coberta: ler alguém, interrogar e insistir num pedido. Quem se defende vence no empate.
 * Devolve "defesa", "leve" (1 a 4 de diferença) ou "forte" (5 ou mais).
 */
export function disputaCoberta(defende, ataca) {
  if (defende >= ataca) return "defesa";
  return ataca - defende >= 5 ? "forte" : "leve";
}

/** Vida máxima: 10 + o dobro da Resiliência, mais 3 por avanço de corpo. Nunca menos que 1. */
export const vidaMaxima = (resiliencia, corpo = 0) => Math.max(1, LIMITES.vidaBase + 2 * resiliencia + 3 * corpo);
export const estaFerido = (vida, maxima) => vida * 2 <= maxima;
/** Evitar o dano: total não sofre nada, sucesso sofre metade, o resto sofre tudo. */
export const danoSofrido = (dano, grau = null) => (grau === "total" ? 0 : grau === "sucesso" ? Math.floor(dano / 2) : dano);
export const CURA_SOCORRO = Object.freeze({ total: 6, sucesso: 4, parcial: 2, falha: 0 });

/** Um avanço por sobreviver e outro para quem cumpriu três marcos ou mais. */
export const avancosDoCapitulo = marcos => 1 + (marcos >= LIMITES.marcosParaAvanco ? 1 : 0);

/** O que a trilha de Tensão pede que o narrador abra agora. */
export function conselhoDaTensao(n) {
  if (n <= 1) return "Conforto demais. Abra um problema: evento, complicação ou duas pessoas que querem o oposto.";
  if (n <= 3) return "Bom para conversar. Siga o que os jogadores pedirem.";
  if (n === 4) return "Apertado. Abra uma cena em que alguém pode ceder, confessar ou apoiar.";
  if (n === 5) return "Quase demais. Dê um respiro curto: cozinha, piada, os Monokubs.";
  return "O auge. Deixe explodir uma vez e depois volte para 2.";
}

/** Reação a um presente, pelo tipo que a pessoa adora e detesta. */
export const reacaoAoPresente = (tipo, { adora, detesta }) => (tipo && tipo === adora ? "amou" : tipo && tipo === detesta ? "detestou" : "gostou");

/** Apura votos {eleitor: alvo}. Empate não condena ninguém. */
export function apurar(votos) {
  const contagem = {};
  for (const alvo of Object.values(votos)) if (alvo) contagem[alvo] = (contagem[alvo] ?? 0) + 1;
  const ordem = Object.entries(contagem).sort((a, b) => b[1] - a[1]);
  const empate = ordem.length > 1 && ordem[0][1] === ordem[1][1];
  return { contagem, ordem, empate, escolhido: ordem.length && !empate ? ordem[0][0] : null };
}

/**
 * Quem fala agora. Primeiro os cortes com prova, depois as mãos, depois a ordem da iniciativa.
 * Quem está fora do tema é pulado. Devolve a próxima fala e a fila que sobra.
 */
export function proximaFala({ ordem, vez, maos, fora }) {
  const fila = maos.filter(m => !fora.includes(m.id));
  const i = fila.findIndex(m => m.tipo === "corte");
  const pega = i >= 0 ? i : fila.length ? 0 : -1;
  if (pega >= 0) {
    const [m] = fila.splice(pega, 1);
    return { fala: { id: m.id, tipo: m.tipo, prova: m.prova ?? null, segundos: m.tipo === "corte" ? 60 : 30 }, maos: fila, vez };
  }
  for (let v = vez + 1; v < ordem.length; v++) {
    if (!fora.includes(ordem[v].id)) return { fala: { id: ordem[v].id, tipo: "vez", prova: null, segundos: 60 }, maos: fila, vez: v };
  }
  return { fala: null, maos: fila, vez: ordem.length };
}
