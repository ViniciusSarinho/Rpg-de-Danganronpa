import { ATRIBUTOS, CAMINHO, CONDICOES, FRASES, GRAUS, ID, PERGUNTAS, PILARES, compat } from "./config.mjs";
import { aplicarPressao, avaliar, bonusDeLaco, efeitoNoJulgamento, escolherD20, limitar, pistasDoPilar, somarBonus, LIMITES } from "./regras.mjs";

const sinal = n => (n >= 0 ? `+${n}` : `${n}`);
const idsDeQuemNarra = () => game.users.filter(u => u.isGM).map(u => u.id);

/** Abre um diálogo com formulário e devolve os campos, ou null se a pessoa cancelar. */
export async function perguntar(titulo, modelo, dados, rotulo = "Rolar", icone = "fa-solid fa-dice-d20") {
  const content = await compat.renderTemplate(`${CAMINHO}/${modelo}.hbs`, dados);
  return foundry.applications.api.DialogV2.wait({
    window: { title: titulo }, classes: ["ultimo-sinal", "us-dialogo"], position: { width: 460 }, content, rejectClose: false,
    buttons: [
      { action: "ok", label: rotulo, icon: icone, default: true,
        callback: (_e, botao) => Object.fromEntries(new FormData(botao.form)) },
      { action: "cancelar", label: "Cancelar", icon: "fa-solid fa-xmark", callback: () => null }
    ]
  }).then(r => (r && typeof r === "object" ? r : null));
}

/**
 * Pede os detalhes e faz uma rolagem.
 * contexto.tipo: "livre", "julgamento" (pergunta, prova, acao) ou "plano" (pilar, item).
 */
export async function rolar(ator, atributo, { titulo, partesFixas = [], contexto = { tipo: "livre" }, sussurro = false } = {}) {
  const s = ator.system;
  const dados = await perguntar(titulo ?? `Rolar ${ATRIBUTOS[atributo].nome}`, "dialogo-rolagem", {
    atributos: Object.entries(ATRIBUTOS).map(([id, a]) => ({ id, nome: `${a.nome} ${sinal(s.atributoAtual(id))}`, sel: id === atributo })),
    talento: s.frases.talento,
    lacos: s.lacos.map((l, i) => ({ i, alvo: l.alvo, nivel: sinal(l.nivel) })).filter(l => l.alvo),
    partesFixas: partesFixas.map(p => ({ ...p, valor: sinal(p.valor) })),
    julgamento: contexto.tipo === "julgamento"
  });
  if (!dados) return null;
  const chave = dados.atributo;
  const partes = [{ rotulo: ATRIBUTOS[chave].nome, valor: s.atributos[chave] }];
  for (const [k, c] of Object.entries(CONDICOES)) {
    if (c.atributo === chave && s.condicoes[k]) partes.push({ rotulo: c.nome, valor: -2 });
  }
  if (dados.talento) partes.push({ rotulo: "Talento", valor: 3 });
  const laco = dados.laco !== undefined && dados.laco !== "" ? s.lacos[Number(dados.laco)] : null;
  const valorLaco = laco ? bonusDeLaco(laco.nivel, dados.direcao) : 0;
  if (valorLaco) partes.push({ rotulo: `Laço: ${laco.alvo}`, valor: valorLaco });
  partes.push(...partesFixas);
  const extra = limitar(dados.extra, -5, 5);
  if (extra) partes.push({ rotulo: "Circunstância", valor: extra });

  const modo = dados.modo ?? "normal";
  const roll = await new Roll(modo === "normal" ? "1d20" : "2d20").evaluate();
  const lances = roll.dice[0].results.map(r => r.result);
  const ficha = {
    ator: ator.uuid, nome: ator.name, img: ator.img, titulo: titulo ?? ATRIBUTOS[chave].nome, intencao: dados.intencao ?? "",
    lances, modo, partes, frasesUsadas: [], insistida: false, aplicada: false, contexto
  };
  const mensagem = {
    speaker: ChatMessage.getSpeaker({ actor: ator }), rolls: [roll], sound: CONFIG.sounds.dice,
    content: await montarCartao(ficha), flags: { [ID]: { rolagem: ficha } }
  };
  if (sussurro) mensagem.whisper = [...new Set([...idsDeQuemNarra(), game.user.id])];
  else ChatMessage.applyRollMode(mensagem, game.settings.get("core", "rollMode"));
  const criada = await ChatMessage.create(mensagem);
  if (chave && ficha.lances.includes(20) && resolver(ficha).d20 === 20 && ator.isOwner) await mudarFolego(ator, 1);
  return criada;
}

/** Recalcula o resultado a partir dos dados guardados no cartão. */
export function resolver(ficha) {
  const d20 = escolherD20(ficha.lances, ficha.modo);
  const bonus = somarBonus(ficha.partes);
  return { d20, bonus, ...avaliar(d20, bonus) };
}

async function montarCartao(ficha) {
  const r = resolver(ficha);
  const c = ficha.contexto;
  let efeito = "";
  if (c.tipo === "julgamento") {
    const e = efeitoNoJulgamento(r.grau);
    const pergunta = PERGUNTAS.find(p => p.id === c.pergunta)?.nome ?? "";
    efeito = `${pergunta} ${e.marcas ? `+${e.marcas} marca${e.marcas > 1 ? "s" : ""}` : "sem avanço"}${e.tumulto ? `, +${e.tumulto} Tumulto` : ""}`;
  }
  if (c.tipo === "plano") {
    const n = pistasDoPilar(r.grau);
    efeito = `${PILARES[c.pilar]}: deixa ${n} pista${n > 1 ? "s" : ""}`;
  }
  return compat.renderTemplate(`${CAMINHO}/cartao-rolagem.hbs`, {
    ...ficha, ...r, efeito, grauNome: GRAUS[r.grau].nome, grauDica: GRAUS[r.grau].dica, bonusTexto: sinal(r.bonus),
    partesTexto: ficha.partes.map(p => ({ rotulo: p.rotulo, valor: sinal(p.valor) })),
    doisDados: ficha.lances.length > 1, podeInsistir: !ficha.insistida && r.grau === "complicacao" && c.tipo !== "plano",
    plano: c.tipo === "plano", julgamento: c.tipo === "julgamento"
  });
}

export async function mudarFolego(ator, delta) {
  return ator.update({ "system.folego.value": limitar(ator.system.folego.value + delta, 0, LIMITES.folegoMax) });
}

export async function mudarPressao(ator, delta) {
  const r = aplicarPressao(ator.system.pressao.value, delta);
  await ator.update({ "system.pressao.value": r.pressao });
  if (r.colapso) {
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: ator }),
      content: await compat.renderTemplate(`${CAMINHO}/cartao-aviso.hbs`, {
        titulo: `${ator.name} entra em Colapso`,
        texto: "Quem interpreta escolhe como: explodir com alguém, fugir da cena, confessar algo ou se fechar em silêncio. A Pressão volta para 3."
      })
    });
  }
  return r;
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

/** Liga os botões do cartão. Funciona igual na v12 e na v13. */
export function ligarCartao(mensagem, html) {
  const ficha = mensagem.getFlag(ID, "rolagem");
  if (!ficha) return;
  const ator = fromUuidSync(ficha.ator);
  const dono = !!ator?.isOwner && (mensagem.isAuthor || game.user.isGM);
  for (const botao of html.querySelectorAll("[data-us]")) {
    const permitido = botao.dataset.us.startsWith("gm-") ? game.user.isGM && !ficha.aplicada : dono && !ficha.aplicada;
    if (!permitido) { botao.remove(); continue; }
    botao.addEventListener("click", async () => {
      botao.disabled = true;
      try { await ACOES[botao.dataset.us](mensagem, foundry.utils.deepClone(ficha), ator); }
      finally { botao.disabled = false; }
    });
  }
}

async function temFolego(ator) {
  if (ator.system.folego.value > 0) return true;
  ui.notifications.warn("Sem Fôlego. Aceite uma complicação ou jogue uma cena de laço para recuperar.");
  return false;
}

const ACOES = {
  /** 1 Fôlego: uma frase verdadeira do personagem entra na cena e soma +3. */
  async invocar(mensagem, ficha, ator) {
    if (!await temFolego(ator)) return;
    const opcoes = Object.entries(FRASES).map(([id, fr]) => ({ id, nome: fr.nome, texto: ator.system.frases[id] }))
      .filter(o => o.id !== "talento" && o.texto && !ficha.frasesUsadas.includes(o.id));
    if (!opcoes.length) return ui.notifications.warn("Não há outra frase para invocar nesta rolagem.");
    const r = await perguntar("Invocar uma frase", "dialogo-frase", { opcoes }, "Gastar 1 Fôlego", "fa-solid fa-wind");
    if (!r?.frase) return;
    ficha.frasesUsadas.push(r.frase);
    ficha.partes.push({ rotulo: FRASES[r.frase].nome, valor: 3 });
    await salvar(mensagem, ficha);
    await mudarFolego(ator, -1);
  },
  /** 1 Fôlego: rola de novo e fica com o novo resultado. */
  async rerrolar(mensagem, ficha, ator) {
    if (!await temFolego(ator)) return;
    const roll = await rerrolar(ficha);
    await salvar(mensagem, ficha, roll);
    await mudarFolego(ator, -1);
  },
  /** +1 Pressão: tenta de outro jeito. Se falhar de novo, o risco anunciado acontece. */
  async insistir(mensagem, ficha, ator) {
    ficha.insistida = true;
    const roll = await rerrolar(ficha);
    await salvar(mensagem, ficha, roll);
    await mudarPressao(ator, 1);
  },
  async "gm-julgamento"(mensagem, ficha) {
    ficha.aplicada = true;
    const { marcas, tumulto } = efeitoNoJulgamento(resolver(ficha).grau);
    await game.ultimoSinal.mesa.argumento(ficha.contexto, marcas, tumulto);
    await salvar(mensagem, ficha);
  },
  async "gm-pistas"(mensagem, ficha) {
    const plano = await fromUuid(ficha.contexto.item);
    if (!plano) return ui.notifications.warn("O Plano desta rolagem não existe mais.");
    ficha.aplicada = true;
    const n = pistasDoPilar(resolver(ficha).grau);
    await plano.update({ [`system.${ficha.contexto.pilar}.pistas`]: n });
    await criarPistas(ficha.contexto.pilar, n);
    await salvar(mensagem, ficha);
  }
};

/** Cria provas em branco na pasta do caso. A primeira de cada pilar é essencial. */
export async function criarPistas(pilar, quantas) {
  const nome = `Caso do capítulo ${game.ultimoSinal.mesa.estado.capitulo}`;
  const pasta = game.folders.find(p => p.type === "Item" && p.name === nome) ?? await Folder.create({ name: nome, type: "Item" });
  await Item.createDocuments(Array.from({ length: quantas }, (_, i) => ({
    name: `${PILARES[pilar]}: pista ${i + 1}`, type: "prova", folder: pasta.id, img: "icons/svg/eye.svg",
    system: { pilar, essencial: i === 0, forca: i === 0 ? 2 : 1 }
  })));
  ui.notifications.info(`${quantas} pista(s) criada(s) na pasta "${nome}". Escreva o que cada uma mostra.`);
}

/** Quem narra oferece uma complicação. Aceitar rende 1 Fôlego; recusar é de graça. */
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
      if (aceitou) await mudarFolego(ator, 1);
      await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: ator }), content: aceitou ? "Aceita a complicação e ganha 1 Fôlego." : "Recusa a complicação." });
    });
  }
}
