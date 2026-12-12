import { ALIVIOS, ATRIBUTOS, CAMINHO, COLAPSOS, CONDICOES, FRASES, GRAUS, ID, PENALIDADE_CONDICAO, PERICIAS, PILARES, TIPOS_DESESPERO, compat } from "./config.mjs";
import { LIMITES, ajusteDaPista, aliviar, aplicarDesespero, avaliar, bonusDeLaco, escolherD20, faixaDeDesespero, ganhoDeDesespero, limitar, pisoDoCapitulo, somarBonus } from "./regras.mjs";

export const sinal = n => (n >= 0 ? `+${n}` : `${n}`);
const idsDoNarrador = () => game.users.filter(u => u.isGM).map(u => u.id);
const sortear = lista => lista[Math.floor(Math.random() * lista.length)];
const mesa = () => game.danganronpa.mesa;

/** Abre um diálogo com formulário e devolve os campos, ou null se a pessoa cancelar. */
export async function perguntar(titulo, modelo, dados, rotulo = "Rolar", icone = "fa-solid fa-dice-d20") {
  const content = await compat.renderTemplate(`${CAMINHO}/${modelo}.hbs`, dados);
  return foundry.applications.api.DialogV2.wait({
    window: { title: titulo }, classes: ["danganronpa-rpg", "us-dialogo"], position: { width: 480 }, content, rejectClose: false,
    buttons: [
      { action: "ok", label: rotulo, icon: icone, default: true,
        callback: (_e, botao) => Object.fromEntries(new FormData(botao.form)) },
      { action: "cancelar", label: "Cancelar", icon: "fa-solid fa-xmark", callback: () => null }
    ]
  }).then(r => (r && typeof r === "object" ? r : null));
}

/** Escreve um aviso simples no chat. */
export async function avisar(titulo, texto, { ator = null, para = null } = {}) {
  const dados = { content: await compat.renderTemplate(`${CAMINHO}/cartao-aviso.hbs`, { titulo, texto }) };
  if (ator) dados.speaker = ChatMessage.getSpeaker({ actor: ator });
  if (para) dados.whisper = para;
  return ChatMessage.create(dados);
}

/** Quem está No limite perde 2, a menos que haja na cena alguém de quem goste. */
const noLimite = s => s.desespero.value >= LIMITES.desesperoNoLimite;

function partesBase(s, atributo, pericia) {
  const partes = [{ rotulo: ATRIBUTOS[atributo].nome, valor: s.atributos[atributo] }];
  if (pericia && s.bonusPericia(pericia)) partes.push({ rotulo: PERICIAS[pericia].nome, valor: s.bonusPericia(pericia) });
  for (const [k, c] of Object.entries(CONDICOES)) {
    if (c.atributo === atributo && s.condicoes[k]) partes.push({ rotulo: c.nome, valor: PENALIDADE_CONDICAO });
  }
  return partes;
}

/** Rolagem rápida, sem diálogo: usada em testes automáticos e disputas. */
export async function rolarSimples(ator, pericia, extra = 0) {
  const partes = partesBase(ator.system, PERICIAS[pericia].atributo, pericia);
  const roll = await new Roll("1d20").evaluate();
  return { roll, d20: roll.total, total: roll.total + somarBonus(partes) + (Number(extra) || 0) };
}

/**
 * Pede os detalhes e faz uma rolagem.
 * contexto.tipo: "livre", "pilar" (item, pilar), "gesto" (item) ou "cuidar".
 */
export async function rolar(ator, { atributo = null, pericia = "", dt = 12, titulo = null, contexto = { tipo: "livre" }, sussurro = false } = {}) {
  const s = ator.system;
  atributo ??= PERICIAS[pericia]?.atributo ?? "intuicao";
  const nomeInicial = pericia ? PERICIAS[pericia].nome : ATRIBUTOS[atributo].nome;
  const dados = await perguntar(titulo ?? `Rolar ${nomeInicial}`, "dialogo-rolagem", {
    atributos: Object.entries(ATRIBUTOS).map(([id, a]) => ({ id, nome: `${a.nome} ${sinal(s.atributoAtual(id))}`, sel: id === atributo })),
    grupos: Object.entries(ATRIBUTOS).map(([id, a]) => ({
      nome: a.nome, pericias: Object.entries(PERICIAS).filter(([, p]) => p.atributo === id)
        .map(([pid, p]) => ({ id: pid, nome: `${p.nome} ${sinal(s.bonusPericia(pid))}`, sel: pid === pericia }))
    })),
    dts: [["8", "Fácil: 8"], ["12", "Média: 12"], ["16", "Difícil: 16"], ["20", "Extrema: 20"], ["24", "Ultimate: 24"], ["0", "Disputa ou sem dificuldade"]]
      .map(([v, nome]) => ({ v, nome, sel: Number(v) === dt })),
    talento: s.frases.talento, noLimite: noLimite(s),
    lacos: s.lacos.map((l, i) => ({ i, alvo: l.alvo, nivel: sinal(l.nivel) })).filter(l => l.alvo)
  });
  if (!dados) return null;
  pericia = PERICIAS[dados.pericia] ? dados.pericia : "";
  atributo = dados.atributo;
  const partes = partesBase(s, atributo, pericia);
  if (dados.talento) partes.push({ rotulo: "Talento", valor: 3 });
  const laco = dados.laco !== undefined && dados.laco !== "" ? s.lacos[Number(dados.laco)] : null;
  const valorLaco = laco ? bonusDeLaco(laco.nivel, dados.direcao) : 0;
  if (valorLaco) partes.push({ rotulo: `Laço: ${laco.alvo}`, valor: valorLaco });
  if (noLimite(s) && !dados.companhia) partes.push({ rotulo: "No limite", valor: -2 });
  const extra = Math.trunc(Number(dados.extra) || 0);
  if (extra) partes.push({ rotulo: "Circunstância", valor: extra });

  const modo = dados.modo ?? "normal";
  const roll = await new Roll(modo === "normal" ? "1d20" : "2d20").evaluate();
  const ficha = {
    ator: ator.uuid, nome: ator.name, img: ator.img, pericia,
    titulo: titulo ?? (pericia ? `${PERICIAS[pericia].nome} (${ATRIBUTOS[atributo].nome})` : ATRIBUTOS[atributo].nome),
    intencao: dados.intencao ?? "", dt: Math.max(0, Number(dados.dtOutra) || Number(dados.dt) || 0),
    lances: roll.dice[0].results.map(r => r.result), modo, partes, frasesUsadas: [], insistida: false, aplicada: false, contexto
  };
  const mensagem = {
    speaker: ChatMessage.getSpeaker({ actor: ator }), rolls: [roll], sound: CONFIG.sounds.dice,
    content: await montarCartao(ficha), flags: { [ID]: { rolagem: ficha } }
  };
  if (sussurro) mensagem.whisper = [...new Set([...idsDoNarrador(), game.user.id])];
  else ChatMessage.applyRollMode(mensagem, game.settings.get("core", "rollMode"));
  const criada = await ChatMessage.create(mensagem);
  if (resolver(ficha).d20 === 20 && ator.isOwner) await mudarEsperanca(ator, 1);
  return criada;
}

/** Recalcula o resultado a partir dos dados guardados no cartão. */
export function resolver(ficha) {
  const d20 = escolherD20(ficha.lances, ficha.modo);
  const bonus = somarBonus(ficha.partes);
  return { d20, bonus, ...avaliar(d20, bonus, ficha.dt) };
}

async function montarCartao(ficha) {
  const r = resolver(ficha), c = ficha.contexto;
  let efeito = "";
  if (c.tipo === "pilar") efeito = `${PILARES[c.pilar]}: dificuldade da pista ${sinal(ajusteDaPista(r.grau))}`;
  if (c.tipo === "gesto") efeito = { total: "Deixa uma pista clara", sucesso: "Deixa uma pista que precisa de interpretação", parcial: "Deixa uma pista que pode ser lida de dois jeitos", falha: "Não deu tempo: não há pista da vítima" }[r.grau];
  if (c.tipo === "cuidar" && r.grau) efeito = `Alivia ${ALIVIOS.cuidar.graus[r.grau]} de Desespero`;
  if (ficha.pericia === "empatia" && c.tipo === "livre" && r.grau) efeito = `Como apoio, alivia ${ALIVIOS.apoio.graus[r.grau]} de Desespero`;
  return compat.renderTemplate(`${CAMINHO}/cartao-rolagem.hbs`, {
    ...ficha, ...r, efeito, grauId: r.grau ?? "livre", grauNome: r.grau ? GRAUS[r.grau].nome : "Compare com a outra pessoa", grauDica: r.grau ? GRAUS[r.grau].dica : "O maior total vence. No empate, vence quem se defende.",
    bonusTexto: sinal(r.bonus), partesTexto: ficha.partes.map(p => ({ rotulo: p.rotulo, valor: sinal(p.valor) })), doisDados: ficha.lances.length > 1,
    podeInsistir: !ficha.insistida && r.grau === "falha" && ["livre", "cuidar"].includes(c.tipo),
    aplicar: { pilar: "Aplicar ao Plano", gesto: "Aplicar ao Plano", cuidar: "Aplicar alívio" }[c.tipo] ?? "",
    apoio: ficha.pericia === "empatia" && c.tipo === "livre" && !!r.grau
  });
}

export const mudarEsperanca = (ator, delta) =>
  ator.update({ "system.esperanca.value": limitar(ator.system.esperanca.value + delta, 0, LIMITES.esperancaMax) });

/** Soma ou tira Desespero. Chegando a 10, sorteia o Colapso. */
export async function mudarDesespero(ator, delta) {
  const r = aplicarDesespero(ator.system.desespero.value, delta);
  await ator.update({ "system.desespero.value": r.desespero });
  if (r.colapso) {
    const c = sortear(COLAPSOS);
    if (c.id === "desmaio") await ator.update({ "system.condicoes.inconsciente": true });
    await avisar(`${ator.name} entra em Colapso: ${c.nome}`, `${c.texto} Escolha outra reação se fizer mais sentido. O Desespero volta para ${LIMITES.desesperoPosColapso}.`, { ator });
  }
  return r;
}

/** Diálogo completo de ganho: quanto, se segura a barra, se gasta Esperança e de que tipo é. */
export async function ganharDesespero(ator) {
  const s = ator.system;
  const d = await perguntar(`Desespero de ${ator.name}`, "dialogo-desespero", {
    temEsperanca: s.esperanca.value > 0,
    tipos: Object.entries(TIPOS_DESESPERO).map(([id, t]) => ({ id, nome: t.nome, atual: id === s.tipoDesespero }))
  }, "Ganhar Desespero", "fa-solid fa-heart-crack");
  if (!d) return;
  const base = limitar(d.base, 1, 3), linhas = [];
  let barra = "nao", rolls;
  if (d.barra && base >= 2) {
    const r = await rolarSimples(ator, "compostura");
    barra = avaliar(r.d20, r.total - r.d20, 12).grau;
    rolls = [r.roll];
    linhas.push(`Segurar a barra: ${r.total} contra DT 12, ${GRAUS[barra].nome.toLowerCase()}.`);
  }
  const aguentar = !!d.aguentar && s.esperanca.value > 0;
  if (aguentar) { await mudarEsperanca(ator, -1); linhas.push("Aguentou, gastando 1 de Esperança."); }
  const ganho = ganhoDeDesespero(base, { barra, aguentar });
  const novo = s.desespero.value + ganho;
  let tipo = d.tipo;
  if (tipo === "sortear") tipo = sortear(Object.keys(TIPOS_DESESPERO));
  if (tipo && ganho) await ator.update({ "system.tipoDesespero": tipo });
  const t = TIPOS_DESESPERO[ator.system.tipoDesespero];
  linhas.unshift(ganho ? `Ganha ${ganho} de Desespero e fica ${faixaDeDesespero(Math.min(novo, 10)).toLowerCase()}.` : "Não ganha Desespero.");
  if (ganho && t) linhas.push(`Tipo: ${t.nome}. Sinal: ${t.sinal.toLowerCase()}. O que ajuda: ${t.ajuda.toLowerCase()}.`);
  if (ganho >= 2 && s.condicoes.exausto) linhas.push("Está Exausto: role Vigor, DT 12, para não desmaiar.");
  const msg = { speaker: ChatMessage.getSpeaker({ actor: ator }), content: await compat.renderTemplate(`${CAMINHO}/cartao-aviso.hbs`, { titulo: ator.name, texto: linhas.join(" ") }) };
  if (rolls) Object.assign(msg, { rolls, sound: CONFIG.sounds.dice });
  await ChatMessage.create(msg);
  if (ganho) await mudarDesespero(ator, ganho);
}

/** Aplica uma forma de alívio, com os limites do capítulo. Devolve quanto aliviou, ou null se não podia. */
export async function aplicarAlivio(ator, forma, grau = null) {
  const s = ator.system, f = ALIVIOS[forma];
  if (s.alivio.formas.includes(forma)) { ui.notifications.warn(`${ator.name} já usou "${f.nome}" neste capítulo.`); return null; }
  const capitulo = mesa().estado.capitulo, pedido = f.graus ? f.graus[grau] ?? 0 : f.valor;
  if (pedido && s.desespero.value <= pisoDoCapitulo(capitulo)) { ui.notifications.warn(`O Desespero já está no mínimo do capítulo (${pisoDoCapitulo(capitulo)}).`); return null; }
  if (pedido && s.alivio.usado >= LIMITES.alivioPorCapitulo) { ui.notifications.warn("O limite de alívio deste capítulo já foi alcançado."); return null; }
  const n = aliviar({ atual: s.desespero.value, pedido, usado: s.alivio.usado, capitulo });
  await ator.update({ "system.desespero.value": s.desespero.value - n, "system.alivio": { usado: s.alivio.usado + n, formas: [...s.alivio.formas, forma] } });
  await avisar(ator.name, `${f.nome}: alivia ${n} de Desespero.${n < pedido ? " O limite do capítulo segurou o resto." : ""}`, { ator });
  return n;
}

export async function abrirAlivio(ator) {
  const s = ator.system;
  const formas = Object.entries(ALIVIOS).filter(([id]) => id !== "apoio").map(([id, f]) => ({ id, ...f, usada: s.alivio.formas.includes(id) }));
  const t = TIPOS_DESESPERO[s.tipoDesespero];
  const d = await perguntar(`Aliviar o Desespero de ${ator.name}`, "dialogo-alivio", {
    formas, resta: LIMITES.alivioPorCapitulo - s.alivio.usado, piso: pisoDoCapitulo(mesa().estado.capitulo), conforto: s.dossie.conforto, tipo: t
  }, "Aliviar", "fa-solid fa-heart");
  if (!d?.forma) return;
  if (d.forma === "cuidar") return rolar(ator, { pericia: "compostura", titulo: "Cuidar de si", contexto: { tipo: "cuidar" } });
  return aplicarAlivio(ator, d.forma);
}

async function salvar(mensagem, ficha, roll) {
  const dados = { content: await montarCartao(ficha), [`flags.${ID}.rolagem`]: ficha };
  if (roll) dados.rolls = [JSON.stringify(roll.toJSON())];
  return mensagem.update(dados);
}

async function rerrolar(ficha) {
  const roll = await new Roll(ficha.modo === "normal" ? "1d20" : "2d20").evaluate();
  ficha.lances = roll.dice[0].results.map(r => r.result);
  return roll;
}

/** Um colega ou um Monokub soma +2 no cartão de outra pessoa. Roda no computador do narrador. */
export async function somarAjuda(mensagem, ajudante, tipo) {
  const ficha = foundry.utils.deepClone(mensagem?.getFlag(ID, "rolagem"));
  if (!ficha || ficha.aplicada) return;
  const s = ajudante.system;
  if (tipo === "inspirar") {
    if (!s.vivo || s.esperanca.value < 1) return;
    await mudarEsperanca(ajudante, -1);
  } else {
    if (s.vivo || s.monokub.pontos < 1) return;
    await ajudante.update({ "system.monokub.pontos": s.monokub.pontos - 1 });
  }
  ficha.partes.push({ rotulo: `${tipo === "inspirar" ? "Inspiração" : "Empurrãozinho"}: ${ajudante.name}`, valor: 2 });
  await salvar(mensagem, ficha);
}

/** O personagem que a pessoa conectada usa para ajudar os outros. */
export const meuAluno = () => (game.user.character?.type === "aluno" ? game.user.character : null)
  ?? game.actors.find(a => a.type === "aluno" && a.isOwner && !game.user.isGM) ?? null;

/** Liga os botões do cartão. Funciona igual na v12 e na v13. */
export function ligarCartao(mensagem, html) {
  const ficha = mensagem.getFlag(ID, "rolagem");
  if (!ficha) return;
  const ator = fromUuidSync(ficha.ator), eu = meuAluno();
  const dono = !!ator?.isOwner && (mensagem.isAuthor || game.user.isGM);
  const colega = !!eu && eu.uuid !== ficha.ator;
  const podem = { inspirar: colega && eu.system.vivo, empurrao: colega && !eu.system.vivo, receber: colega && eu.system.vivo };
  for (const botao of html.querySelectorAll("[data-us]")) {
    const acao = botao.dataset.us;
    if (ficha.aplicada || !(podem[acao] ?? dono)) { botao.remove(); continue; }
    botao.addEventListener("click", async () => {
      botao.disabled = true;
      try { await ACOES[acao](mensagem, foundry.utils.deepClone(ficha), ator); }
      finally { botao.disabled = false; }
    });
  }
}

function temEsperanca(ator) {
  if (ator.system.esperanca.value > 0) return true;
  ui.notifications.warn("Sem Esperança. Aceite uma complicação ou faça um pedido importante a alguém.");
  return false;
}

const ACOES = {
  /** 1 de Esperança: uma frase do personagem entra na cena e soma +3. */
  async invocar(mensagem, ficha, ator) {
    if (!temEsperanca(ator)) return;
    const opcoes = Object.entries(FRASES).map(([id, fr]) => ({ id, nome: fr.nome, texto: ator.system.frases[id] }))
      .filter(o => o.id !== "talento" && o.texto && !ficha.frasesUsadas.includes(o.id));
    if (!opcoes.length) return ui.notifications.warn("Não há outra frase para invocar nesta rolagem.");
    const r = await perguntar("Invocar uma frase", "dialogo-frase", { opcoes }, "Gastar 1 de Esperança", "fa-solid fa-sun");
    if (!r?.frase) return;
    ficha.frasesUsadas.push(r.frase);
    ficha.partes.push({ rotulo: FRASES[r.frase].nome, valor: 3 });
    await salvar(mensagem, ficha);
    await mudarEsperanca(ator, -1);
  },
  async rerrolar(mensagem, ficha, ator) {
    if (!temEsperanca(ator)) return;
    const roll = await rerrolar(ficha);
    await salvar(mensagem, ficha, roll);
    await mudarEsperanca(ator, -1);
  },
  /** +1 de Desespero: tenta de outro jeito depois de uma falha. */
  async insistir(mensagem, ficha, ator) {
    ficha.insistida = true;
    const roll = await rerrolar(ficha);
    await salvar(mensagem, ficha, roll);
    await mudarDesespero(ator, 1);
  },
  inspirar(mensagem) {
    if (temEsperanca(meuAluno())) mesa().pedir("ajudar", { mensagem: mensagem.id, ator: meuAluno().id, tipo: "inspirar" });
  },
  empurrao(mensagem) {
    if (meuAluno().system.monokub.pontos < 1) return ui.notifications.warn("Sem Pontos de Travessura. Atrapalhe alguém antes.");
    mesa().pedir("ajudar", { mensagem: mensagem.id, ator: meuAluno().id, tipo: "empurrao" });
  },
  receber: (_m, ficha) => aplicarAlivio(meuAluno(), "apoio", resolver(ficha).grau),
  async aplicar(mensagem, ficha, ator) {
    const c = ficha.contexto, { grau } = resolver(ficha);
    if (c.tipo === "cuidar") { if (await aplicarAlivio(ator, "cuidar", grau) === null) return; }
    else {
      const plano = await fromUuid(c.item);
      if (!plano) return ui.notifications.warn("O Plano desta rolagem não existe mais.");
      if (c.tipo === "pilar") await plano.update({ [`system.${c.pilar}`]: { ajuste: ajusteDaPista(grau), rolado: true } });
      else await plano.update({ "system.gestoResultado": { total: "clara", sucesso: "interpretar", parcial: "ambigua", falha: "nao" }[grau] });
    }
    ficha.aplicada = true;
    await salvar(mensagem, ficha);
  }
};

/** O narrador oferece uma complicação. Aceitar rende 1 de Esperança; recusar é de graça. */
export async function oferecerComplicacao(ator) {
  const r = await perguntar(`Complicação para ${ator.name}`, "dialogo-texto",
    { rotulo: "O que dá errado por causa de quem essa pessoa é?", dica: "Mude a situação; não anule a ação. Recusar é de graça." }, "Oferecer", "fa-solid fa-hand-holding");
  if (!r?.texto) return;
  return ChatMessage.create({
    content: await compat.renderTemplate(`${CAMINHO}/cartao-oferta.hbs`, { nome: ator.name, texto: r.texto }),
    flags: { [ID]: { oferta: { ator: ator.uuid } } }
  });
}

export function ligarOferta(mensagem, html) {
  const oferta = mensagem.getFlag(ID, "oferta");
  if (!oferta) return;
  const ator = fromUuidSync(oferta.ator);
  for (const botao of html.querySelectorAll("[data-oferta]")) {
    if (!ator?.isOwner || ator.getFlag(ID, `ofertas.${mensagem.id}`)) { botao.remove(); continue; }
    botao.addEventListener("click", async () => {
      const aceitou = botao.dataset.oferta === "aceitar";
      html.querySelectorAll("[data-oferta]").forEach(b => b.remove());
      await ator.setFlag(ID, `ofertas.${mensagem.id}`, true);
      if (aceitou) await mudarEsperanca(ator, 1);
      await avisar(ator.name, aceitou ? "Aceita a complicação e ganha 1 de Esperança." : "Recusa a complicação.", { ator });
    });
  }
}
