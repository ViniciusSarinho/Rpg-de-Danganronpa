import { AJUDAS, ATRIBUTOS, CAMINHO, CONDICOES, DOSSIE, FRASES, GESTOS, ID, MONOKUBS, NIVEIS_PERICIA, PERICIAS, PILARES, PROTEGE, TIPOS_DESESPERO, TIPOS_PISTA, TRAVESSURAS, compat } from "./config.mjs";
import { conteudo, criarPistasDoCaso, dificuldadesDoPlano, sortearPersonagem } from "./conteudo.mjs";
import { abrirAlivio, avisar, ganharDesespero, mudarEsperanca, oferecerComplicacao, perguntar, rolar, sinal } from "./rolagem.mjs";
import { LIMITES, faixaDeDesespero, limitar, pisoDoCapitulo } from "./regras.mjs";

const { HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const { ActorSheetV2, ItemSheetV2 } = foundry.applications.sheets;

const pontos = (valor, max) => Array.from({ length: max }, (_, i) => ({ n: i + 1, cheio: i < valor }));
const opcoes = (mapa, atual) => Object.entries(mapa).map(([id, v]) => ({ id, nome: v.nome ?? v, sel: id === atual }));
const NIVEIS_LACO = { 3: "Elo", 2: "Amizade", 1: "Simpatia", 0: "Conhecidos", "-1": "Incômodo", "-2": "Rivalidade", "-3": "Ódio" };

/** Comportamento comum às fichas: troca de imagem, pontos clicáveis e listas no formulário. */
const Base = classe => class extends HandlebarsApplicationMixin(classe) {
  static DEFAULT_OPTIONS = {
    classes: ["danganronpa-rpg"], window: { resizable: true },
    form: { submitOnChange: true, closeOnSubmit: false },
    actions: {
      trocarImagem() {
        if (!this.isEditable) return;
        new compat.FilePicker({ type: "image", current: this.document.img, callback: img => this.document.update({ img }) }).browse();
      },
      ponto(_e, alvo) {
        if (!this.isEditable) return;
        const { campo, n } = alvo.dataset;
        const atual = foundry.utils.getProperty(this.document, campo);
        return this.document.update({ [campo]: atual === Number(n) ? Number(n) - 1 : Number(n) });
      }
    }
  };

  /** Na v13 o título traria o tipo; aqui basta o nome. */
  get title() { return this.document.name; }

  async _prepareContext(options) {
    const base = await super._prepareContext(options);
    return { ...base, doc: this.document, s: this.document.system, editavel: this.isEditable, narra: game.user.isGM };
  }

  /** Campos "system.lacos.0.nivel" chegam como objeto; o modelo espera uma lista. */
  _processFormData(event, form, formData) {
    const dados = super._processFormData(event, form, formData);
    if (dados.system?.lacos && !Array.isArray(dados.system.lacos)) dados.system.lacos = Object.values(dados.system.lacos);
    return dados;
  }

  _onRender(context, options) {
    super._onRender(context, options);
    if (!this.isEditable) this.element.querySelectorAll("input, textarea, select").forEach(e => { e.disabled = true; });
    if (this.document.documentName !== "Actor" || compat.v13) return;
    // A v12 ainda não tem arrastar e soltar nas fichas V2.
    for (const li of this.element.querySelectorAll(".draggable[data-item-id]")) {
      li.draggable = true;
      li.addEventListener("dragstart", ev => ev.dataTransfer.setData("text/plain", JSON.stringify(this.document.items.get(li.dataset.itemId)?.toDragData() ?? {})));
    }
    if (this.element.dataset.usSoltar) return;
    this.element.dataset.usSoltar = "1";
    this.element.addEventListener("drop", async ev => {
      if (!this.isEditable) return;
      let dados; try { dados = JSON.parse(ev.dataTransfer.getData("text/plain")); } catch { return; }
      if (dados?.type !== "Item") return;
      const item = await Item.implementation.fromDropData(dados);
      if (item && item.parent !== this.document) await Item.create(item.toObject(), { parent: this.document });
    });
  }
};

const itemDe = (ficha, alvo) => ficha.document.items.get(alvo.closest("[data-item-id]")?.dataset.itemId);
const acoesDeItem = {
  async criarItem(_e, alvo) {
    const type = alvo.dataset.tipo;
    const nomes = { prova: "Nova pista", objeto: "Novo objeto", dom: "Novo dom", plano: "Plano" };
    const [item] = await this.document.createEmbeddedDocuments("Item", [{ name: nomes[type], type }]);
    item.sheet.render(true);
  },
  abrirItem(_e, alvo) { itemDe(this, alvo)?.sheet.render(true); },
  async apagarItem(_e, alvo) {
    const item = itemDe(this, alvo);
    if (item && await DialogV2.confirm({ window: { title: "Apagar" }, content: "<p>Apagar este item da ficha?</p>", rejectClose: false })) await item.delete();
  }
};

export class FichaAluno extends Base(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["us-aluno"], position: { width: 780, height: 800 },
    actions: {
      ...acoesDeItem,
      rolar(_e, alvo) { return this.document.isOwner && rolar(this.document, { atributo: alvo.dataset.atributo }); },
      rolarPericia(_e, alvo) { return this.document.isOwner && rolar(this.document, { pericia: alvo.dataset.pericia }); },
      condicao(_e, alvo) {
        if (!this.isEditable) return;
        const c = `system.condicoes.${alvo.dataset.condicao}`;
        return this.document.update({ [c]: !foundry.utils.getProperty(this.document, c) });
      },
      desespero() { return this.isEditable && ganharDesespero(this.document); },
      aliviar() { return this.isEditable && abrirAlivio(this.document); },
      /** Cenas entre personagens rendem no máximo 2 de Esperança por sessão. */
      async cena() {
        if (!this.isEditable) return;
        const s = this.document.system;
        if (s.cenas >= 2) return ui.notifications.warn("Esta pessoa já ganhou 2 de Esperança com cenas nesta sessão.");
        const r = await perguntar("Como terminou a cena?", "dialogo-cena", {}, "Ganhar 1 de Esperança", "fa-solid fa-sun");
        if (!r?.resultado) return;
        await this.document.update({ "system.cenas": s.cenas + 1 });
        await mudarEsperanca(this.document, 1);
        await avisar(this.document.name, `${r.resultado === "nao" ? "Pediu algo importante e ouviu um não" : "Cedeu algo que custava"}: ganha 1 de Esperança. Cada um decide se o laço sobe, desce ou fica igual.`, { ator: this.document });
      },
      novoLaco() {
        const lacos = this.document.system.toObject().lacos;
        return this.document.update({ "system.lacos": [...lacos, { alvo: "", nivel: 0, frase: "", passado: "" }] });
      },
      apagarLaco(_e, alvo) {
        const lacos = this.document.system.toObject().lacos;
        lacos.splice(Number(alvo.dataset.i), 1);
        return this.document.update({ "system.lacos": lacos });
      },
      async sortear() {
        if (!this.isEditable) return;
        const novo = sortearPersonagem(), atual = this.document.system.frases;
        const muda = Object.fromEntries(Object.entries(novo).filter(([k]) => !atual[k]).map(([k, v]) => [`system.frases.${k}`, v]));
        if (!Object.keys(muda).length) return ui.notifications.info("As quatro frases já estão preenchidas. Apague uma para sortear outra.");
        return this.document.update(muda);
      },
      complicar() { return oferecerComplicacao(this.document); },
      usarDom(_e, alvo) {
        const item = itemDe(this, alvo);
        return this.isEditable && item?.update({ "system.usado": !item.system.usado });
      },
      async monomono() {
        if (!this.isEditable) return;
        if (this.document.system.moedas < 1) return ui.notifications.warn("Sem Monocoins. Procure os Monokumas escondidos.");
        const roll = await new Roll("1d20").evaluate(), nome = conteudo.presentes[roll.total - 1];
        await this.document.update({ "system.moedas": this.document.system.moedas - 1 });
        await this.document.createEmbeddedDocuments("Item", [{ name: nome, type: "objeto", system: { uso: "Presente da Máquina MonoMono" } }]);
        await avisar("Máquina MonoMono", `${this.document.name} tirou ${roll.total}: ${nome}.`, { ator: this.document });
      },
      async cortar(_e, alvo) {
        const prova = itemDe(this, alvo);
        if (prova) return game.danganronpa.cortarCom(this.document, prova);
      },
      /** Atrapalhar rende 1 ponto; ajudar custa. */
      async monokub(_e, alvo) {
        if (!this.isEditable) return;
        const { tipo, id } = alvo.dataset, a = this.document, m = a.system.monokub, proprio = MONOKUBS[m.qual];
        const acao = id === "exisal" ? { nome: "Exisal", texto: "Chama um robô gigante. Ele move, bloqueia ou abre algo impossível. Uma vez por campanha.", custo: LIMITES.pontosMonokub }
          : id === "proprio" ? proprio?.[tipo] : (tipo === "ajuda" ? AJUDAS : TRAVESSURAS)[id];
        if (!acao) return;
        if (tipo === "ajuda" && m.pontos < acao.custo) return ui.notifications.warn(`Faltam pontos: ${acao.nome} custa ${acao.custo}. Atrapalhe alguém antes.`);
        const muda = { "system.monokub.pontos": limitar(m.pontos + (tipo === "ajuda" ? -acao.custo : 1), 0, LIMITES.pontosMonokub) };
        if (id === "lembranca") muda["system.monokub.lembrancas"] = limitar(m.lembrancas + 1, 0, 3);
        await a.update(muda);
        await avisar(`${proprio?.nome ?? a.name}: ${acao.nome}`, `${acao.texto} ${tipo === "ajuda" ? `Gasta ${acao.custo}.` : "Ganha 1 ponto."}`, { ator: a });
      }
    }
  };
  static PARTS = { ficha: { template: `${CAMINHO}/aluno.hbs`, scrollable: [".us-corpo"] } };
  tabGroups = { principal: "pericias" };

  async _prepareContext(options) {
    const c = await super._prepareContext(options);
    const { system: s, items } = this.document;
    const abas = { pericias: "Perícias", pessoa: "Quem é", dossie: "Dossiê", lacos: "Laços", provas: "Balas e itens", diario: "Diário", ...(s.vivo ? {} : { monokub: "Monokub" }) };
    if (!abas[this.tabGroups.principal]) this.tabGroups.principal = "pericias";
    const aba = this.tabGroups.principal;
    const doTipo = t => items.filter(i => i.type === t).sort((a, b) => a.sort - b.sort);
    const kub = MONOKUBS[s.monokub.qual], piso = pisoDoCapitulo(game.danganronpa.mesa.estado.capitulo);
    const lista = (mapa, tipo) => Object.entries(mapa).map(([id, x]) => ({ id, tipo, ...x }));
    return {
      ...c,
      // Quem só tem permissão limitada vê o que a turma veria: rosto, talento e fachada.
      completo: game.user.isGM || this.document.testUserPermission(game.user, "OBSERVER"),
      abas: Object.entries(abas).map(([id, nome]) => ({ id, nome, ativa: id === aba ? "active" : "" })),
      ativa: Object.fromEntries(Object.keys(abas).map(id => [id, id === aba ? "active" : ""])),
      atributos: Object.entries(ATRIBUTOS).map(([id, a]) => ({
        id, ...a, base: s.atributos[id], atual: sinal(s.atributoAtual(id)), pesa: s.atributoAtual(id) !== s.atributos[id],
        pericias: Object.entries(PERICIAS).filter(([, p]) => p.atributo === id).map(([pid, p]) => ({
          id: pid, nome: p.nome, dica: p.dica, total: sinal(s.totalPericia(pid)), nivel: NIVEIS_PERICIA[s.pericias[pid]], treinada: s.pericias[pid] > 0, pontos: pontos(s.pericias[pid], 2)
        }))
      })),
      frases: Object.entries(FRASES).map(([id, fr]) => ({ id, ...fr, valor: s.frases[id] })),
      dossie: Object.entries(DOSSIE).map(([id, nome]) => ({ id, nome, valor: s.dossie[id] })),
      condicoes: Object.entries(CONDICOES).map(([id, x]) => ({ id, nome: x.nome, dica: x.atributo ? `-2 em ${ATRIBUTOS[x.atributo].nome}` : "Não age nem percebe", ligada: s.condicoes[id] })),
      esperanca: pontos(s.esperanca.value, LIMITES.esperancaMax), desespero: pontos(s.desespero.value, LIMITES.desesperoMax),
      faixa: faixaDeDesespero(s.desespero.value), tipos: opcoes(TIPOS_DESESPERO, s.tipoDesespero), tipo: TIPOS_DESESPERO[s.tipoDesespero],
      alivio: `${s.alivio.usado} de ${LIMITES.alivioPorCapitulo} de alívio usado neste capítulo. Mínimo: ${piso}.`,
      lacos: s.lacos.map(l => ({ ...l, niveis: [3, 2, 1, 0, -1, -2, -3].map(n => ({ n, nome: `${sinal(n)} ${NIVEIS_LACO[n]}`, sel: n === l.nivel })) })),
      provas: doTipo("prova").map(i => ({ item: i, usada: i.system.estado === "apresentada" })),
      objetos: doTipo("objeto"), dons: doTipo("dom"), planos: doTipo("plano"),
      kubs: opcoes(MONOKUBS, s.monokub.qual), kub, pontosKub: pontos(s.monokub.pontos, LIMITES.pontosMonokub), lembrancas: pontos(s.monokub.lembrancas, 3),
      travessuras: s.vivo ? [] : [...(kub ? [{ id: "proprio", tipo: "travessura", ...kub.travessura }] : []), ...lista(TRAVESSURAS, "travessura")],
      ajudas: s.vivo ? [] : [...(kub ? [{ id: "proprio", tipo: "ajuda", ...kub.ajuda }] : []), ...lista(AJUDAS, "ajuda").filter(a => a.id !== "empurrao"), { id: "exisal", tipo: "ajuda", nome: "Exisal", texto: "Um robô gigante move, bloqueia ou abre algo impossível. Uma vez por campanha.", custo: 5 }]
    };
  }
}

export class FichaLocal extends Base(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["us-local"], position: { width: 680, height: 780 },
    actions: {
      ...acoesDeItem,
      /** Copia a pista para quem encontrou, sem levar junto o que só o narrador lê. */
      async entregar(_e, alvo) {
        if (!game.user.isGM) return;
        const prova = itemDe(this, alvo);
        const pessoas = game.actors.filter(a => a.type === "aluno" && a.system.vivo).map(a => ({ id: a.id, nome: a.name }));
        if (!pessoas.length) return ui.notifications.warn("Crie um aluno antes de entregar pistas.");
        const r = await perguntar(`Entregar ${prova.name}`, "dialogo-entrega", { pessoas, temIncompleta: !!prova.system.incompleta }, "Entregar", "fa-solid fa-hand-holding");
        if (r) await entregarProva(prova, game.actors.get(r.pessoa), r.como !== "incompleta");
      }
    }
  };
  static PARTS = { ficha: { template: `${CAMINHO}/local.hbs`, scrollable: [".us-corpo"] } };

  async _prepareContext(options) {
    const c = await super._prepareContext(options);
    const itens = this.document.items;
    return {
      ...c,
      acessos: opcoes({ aberto: "Sempre aberto", noturno: "Fecha no horário noturno", trancado: "Trancado", oculto: "Oculto" }, c.s.acesso),
      sentidos: [["visao", "O que se vê"], ["som", "O que se ouve"], ["cheiro", "Que cheiro tem"], ["tato", "Como é ao toque"], ["paladar", "Que gosto fica na boca"]]
        .map(([id, nome]) => ({ id, nome, valor: c.s[id] })),
      provas: c.narra ? itens.filter(i => i.type === "prova").map(i => ({ item: i, tipo: TIPOS_PISTA[i.system.tipo], achada: i.system.estado !== "oculta" })) : [],
      objetos: itens.filter(i => i.type === "objeto")
    };
  }
}

/** Entrega ou completa uma pista. O tipo, a dificuldade e a verdade ficam só com o narrador. */
export async function entregarProva(prova, ator, completa = true) {
  const s = prova.system;
  const descricao = completa ? s.descricao : s.incompleta || "Parece importante, mas falta entender alguma coisa.";
  const antiga = ator.items.find(i => i.type === "prova" && i.system.origem === prova.uuid);
  if (antiga) await antiga.update({ "system.descricao": descricao, "system.completa": completa });
  else {
    await Item.create({ name: prova.name, type: "prova", img: prova.img,
      system: { descricao, completa, onde: prova.parent?.name ?? "", estado: "encontrada", quem: ator.name, origem: prova.uuid, dificuldade: 0 } }, { parent: ator });
  }
  await prova.update({ "system.estado": "encontrada", "system.quem": `${ator.name}${completa ? "" : " (incompleta)"}` });
  const para = game.users.filter(u => u.isGM || ator.testUserPermission(u, "OWNER")).map(u => u.id);
  await avisar(`${ator.name} ${antiga ? "entendeu" : "encontrou"}: ${prova.name}`, `${descricao}${completa ? "" : " (Incompleta: alguém precisa analisar.)"}`, { para });
}

export class FichaItem extends Base(ItemSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["us-item"], position: { width: 580, height: "auto" },
    actions: {
      rolarPilar(_e, alvo) {
        const ator = this.document.actor, pilar = alvo.dataset.pilar;
        if (!ator) return ui.notifications.warn("O Plano precisa estar na ficha do culpado.");
        return rolar(ator, { pericia: this.document.system[pilar].pericia, titulo: `Esconder: ${PILARES[pilar]}`, sussurro: true, contexto: { tipo: "pilar", pilar, item: this.document.uuid } });
      },
      async sortearAleatoria() {
        if (!this.isEditable) return;
        return this.document.update({ "system.aleatoria": (await new Roll("1d12").evaluate()).total });
      },
      /** O jogador da vítima diz o gesto e rola com a própria ficha. */
      async rolarGesto() {
        const pessoas = game.actors.filter(a => a.type === "aluno" && a !== this.document.actor && a.isOwner).map(a => ({ id: a.id, nome: a.name }));
        if (!pessoas.length) return ui.notifications.warn("Só o narrador, ou o dono da ficha da vítima, pode rolar o último gesto.");
        const r = await perguntar("Último gesto da vítima", "dialogo-vitima", { pessoas }, "Continuar", "fa-solid fa-hand");
        if (r) return rolar(game.actors.get(r.pessoa), { pericia: "maoLeve", titulo: "Último gesto", sussurro: true, contexto: { tipo: "gesto", item: this.document.uuid } });
      },
      criarPistas() { return game.user.isGM && criarPistasDoCaso(this.document); }
    }
  };
  static PARTS = { ficha: { template: `${CAMINHO}/item.hbs`, scrollable: [""] } };

  async _prepareContext(options) {
    const c = await super._prepareContext(options);
    const t = this.document.type, s = c.s;
    const ctx = { ...c, ehProva: t === "prova", ehObjeto: t === "objeto", ehDom: t === "dom", ehPlano: t === "plano" };
    if (t === "prova") Object.assign(ctx, {
      tipos: opcoes(TIPOS_PISTA, s.tipo), estados: opcoes({ oculta: "Oculta", encontrada: "Encontrada", apresentada: "Apresentada" }, s.estado)
    });
    if (t === "plano") Object.assign(ctx, {
      passos: Object.keys(PROTEGE).reverse().map(p => ({
        id: p, nome: PILARES[p], ...s[p], pericias: opcoes(PERICIAS, s[p].pericia), protege: TIPOS_PISTA[PROTEGE[p]], ajusteTexto: s[p].rolado ? sinal(s[p].ajuste) : "ainda não rolado",
        dica: { meio: "Como, e com o quê?", oportunidade: "Quando, onde, e por que a vítima estaria ali?", acobertamento: "O que vai parecer que aconteceu?" }[p],
        disputa: { meio: "Golpe", oportunidade: "Aproximação", acobertamento: "Desfecho" }[p]
      })),
      decisivas: opcoes(PILARES, s.pilarDecisiva), gestos: opcoes(GESTOS, s.gestoResultado), sorte: conteudo.aleatorias[s.aleatoria - 1], pistas: dificuldadesDoPlano(s)
    });
    return ctx;
  }
}

export function registrarFichas() {
  const reg = (doc, ficha, types, label) => compat.SheetConfig.registerSheet(doc, ID, ficha, { types, makeDefault: true, label });
  reg(Actor, FichaAluno, ["aluno"], "Ficha de aluno");
  reg(Actor, FichaLocal, ["local"], "Ficha de local");
  reg(Item, FichaItem, ["prova", "objeto", "dom", "plano"], "Ficha de item");
}
