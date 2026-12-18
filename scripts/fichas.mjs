import {
  AJUDAS, ATRIBUTOS, CAIXAS_DA_NOITE, CAMINHO, COMANDOS, CONDICOES, DESOBEDECER, DOSSIE, ESTADOS_DESEJO, FRASES, GESTOS, HORARIOS, ID, LEMBRANCAS, MARCOS, MONOKUBS, MONOKUB_PROPRIO,
  NIVEIS_PERICIA, PERICIAS, PILARES, PROTEGE, RACHADURAS, TIPOS_DESESPERO, TIPOS_PISTA, TIPOS_PRESENTE, TIPOS_SEGREDO, TRAVESSURAS, compat
} from "./config.mjs";
import { conteudo, criarPistasDoCaso, dadosDoPresente, dificuldadesDoPlano, sortearPersonagem } from "./conteudo.mjs";
import { abrirAlivio, avisar, ganharDesespero, mudarEsperanca, oferecerComplicacao, perderVida, perguntar, podeDeGraca, recuperarVida, rolar, sinal } from "./rolagem.mjs";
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
    const r = dados.system?.visual?.retratos;
    if (r && !Array.isArray(r)) dados.system.visual.retratos = Object.values(r);
    return dados;
  }

  _onRender(context, options) {
    super._onRender(context, options);
    if (!this.isEditable) this.element.querySelectorAll("input, textarea, select").forEach(e => { e.disabled = true; });
    // O Cartão da Noite não muda depois de enviado.
    if (context.travado) this.element.querySelectorAll("[name^='system.noite.']").forEach(e => { e.disabled = true; });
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

/** O filhote da ficha: um dos cinco prontos ou o que a pessoa criou. */
function filhote(m) {
  if (m.qual !== MONOKUB_PROPRIO) return MONOKUBS[m.qual] ?? null;
  return {
    nome: m.nome || "Seu filhote", cor: m.cor, jeito: m.mania || "Escreva a mania", defeito: m.defeito || "escreva o defeito",
    travessura: { nome: "Travessura única", texto: m.travessura || "Escreva abaixo" }, ajuda: { nome: "Ajuda única", texto: m.ajuda || "Escreva abaixo", custo: m.custo },
    comando: { nome: "Único", texto: m.comando || "Escreva abaixo" }
  };
}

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
      perderVida() { return this.isEditable && perderVida(this.document); },
      recuperarVida() { return this.isEditable && recuperarVida(this.document); },
      marco(_e, alvo) {
        if (!this.isEditable) return;
        const c = `system.marcos.${alvo.dataset.id}`;
        return this.document.update({ [c]: !foundry.utils.getProperty(this.document, c) });
      },
      /** Depois de enviado, só o narrador reabre. */
      async enviarNoite() {
        if (!this.isEditable) return;
        const n = this.document.system.noite;
        if (n.enviado) return game.user.isGM ? this.document.update({ "system.noite.enviado": false }) : undefined;
        if (!n.caixa || Object.keys(HORARIOS).some(h => !n[h].onde)) return ui.notifications.warn("Diga onde você está nos três horários e marque uma caixa. Pode ser “quarto, dormindo”.");
        await this.document.update({ "system.noite.enviado": true });
        ui.notifications.info("Cartão da Noite enviado. Só o narrador lê.");
      },
      async comprar() {
        if (!this.isEditable) return;
        const a = this.document, moedas = a.system.moedas;
        const r = await perguntar("Loja da escola", "dialogo-loja", { moedas, itens: conteudo.loja.map((l, i) => ({ i, ...l, caro: l.preco > moedas })) }, "Comprar", "fa-solid fa-coins");
        const item = r?.item === undefined ? null : conteudo.loja[Number(r.item)];
        if (!item) return;
        if (item.preco > a.system.moedas) return ui.notifications.warn("Faltam Monocoins.");
        await a.update({ "system.moedas": a.system.moedas - item.preco });
        await a.createEmbeddedDocuments("Item", [{ name: item.nome, type: "objeto", system: { uso: item.uso, descricao: "Comprado na loja. Existe um recibo." } }]);
        return game.danganronpa.mesa.pedir("recibo", { ator: a.id, item: item.nome });
      },
      async darItem(_e, alvo) {
        const item = itemDe(this, alvo), a = this.document;
        if (!this.isEditable || !item) return;
        const pessoas = game.actors.filter(x => x.type === "aluno" && x.system.vivo && x !== a).map(x => ({ id: x.id, nome: x.name }));
        if (!pessoas.length) return ui.notifications.warn("Não há para quem dar.");
        const r = await perguntar(`Dar ${item.name}`, "dialogo-vitima", { pessoas, rotulo: "Para quem?" }, "Dar", "fa-solid fa-gift");
        if (r?.pessoa) return game.danganronpa.mesa.pedir("dar", { ator: a.id, item: item.id, alvo: r.pessoa });
      },
      desespero() { return this.isEditable && ganharDesespero(this.document); },
      aliviar() { return this.isEditable && abrirAlivio(this.document); },
      /** Cenas entre personagens rendem no máximo 2 de Esperança por sessão. */
      async cena() {
        if (!this.isEditable) return;
        const s = this.document.system;
        if (s.cenas >= LIMITES.cenasPorSessao) return ui.notifications.warn("Esta pessoa já ganhou 2 de Esperança com cenas nesta sessão.");
        const r = await perguntar("Como terminou a cena?", "dialogo-cena", {}, "Ganhar 1 de Esperança", "fa-solid fa-sun");
        if (!r?.resultado) return;
        await this.document.update({ "system.cenas": s.cenas + 1 });
        await mudarEsperanca(this.document, 1);
        await avisar(this.document.name, `${r.resultado === "nao" ? "Pediu algo importante e ouviu um não" : "Cedeu algo que custava"}: ganha 1 de Esperança. Cada um decide se o laço sobe, desce ou fica igual.`, { ator: this.document });
      },
      /** Retratos do Palco: um por expressão. */
      novoRetrato() {
        const retratos = this.document.system.toObject().visual.retratos;
        const nome = retratos.length ? "" : "normal";
        return this.document.update({ "system.visual.retratos": [...retratos, { nome, img: retratos.length ? "" : this.document.img }] });
      },
      apagarRetrato(_e, alvo) {
        const retratos = this.document.system.toObject().visual.retratos;
        retratos.splice(Number(alvo.dataset.i), 1);
        return this.document.update({ "system.visual.retratos": retratos });
      },
      escolherRetrato(_e, alvo) {
        if (!this.isEditable) return;
        const i = Number(alvo.dataset.i), retratos = this.document.system.toObject().visual.retratos;
        new compat.FilePicker({ type: "image", current: retratos[i]?.img, callback: img => { retratos[i].img = img; this.document.update({ "system.visual.retratos": retratos }); } }).browse();
      },
      novoLaco() {
        const lacos = this.document.system.toObject().lacos;
        return this.document.update({ "system.lacos": [...lacos, {}] });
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
        const roll = await new Roll("1d20").evaluate(), presente = conteudo.presentes[roll.total - 1];
        await this.document.update({ "system.moedas": this.document.system.moedas - 1 });
        await this.document.createEmbeddedDocuments("Item", [dadosDoPresente(presente)]);
        await avisar("Máquina MonoMono", `${this.document.name} tirou ${roll.total}: ${presente.nome} (${presente.tipo}).`, { ator: this.document });
      },
      async cortar(_e, alvo) {
        const prova = itemDe(this, alvo);
        if (prova) return game.danganronpa.cortarCom(this.document, prova);
      },
      /** Atrapalhar rende 1 ponto; ajudar custa. */
      async monokub(_e, alvo) {
        if (!this.isEditable) return;
        const { tipo, id } = alvo.dataset, a = this.document, m = a.system.monokub, proprio = filhote(m);
        if (id === "exisal") {
          if (game.danganronpa.mesa.estado.exisal) return ui.notifications.warn("Um Exisal já apareceu neste capítulo.");
          if (m.pontos < LIMITES.pontosMonokub) return ui.notifications.warn(`O Exisal custa ${LIMITES.pontosMonokub} pontos.`);
          return game.danganronpa.mesa.pedir("exisal", { ator: a.id });
        }
        if (id === "desobedecer") {
          const sim = await DialogV2.confirm({ window: { title: "Desobedecer" }, content: `<p>${DESOBEDECER}</p><p>É a segunda despedida do seu personagem. Continuar?</p>`, rejectClose: false });
          return sim ? avisar(`${proprio?.nome ?? a.name} desobedece`, DESOBEDECER, { ator: a }) : undefined;
        }
        const umaPorCapitulo = ["lembranca", "heranca"].includes(id);
        if (umaPorCapitulo && m.usos.includes(id)) return ui.notifications.warn("Só uma vez por capítulo.");
        const deGraca = id === "cochicho" && podeDeGraca(m, id);
        const acao = id === "heranca" ? { nome: "Herança", texto: `${m.heranca}.`, custo: 1 }
          : id === "proprio" ? proprio?.[tipo] : (tipo === "ajuda" ? AJUDAS : TRAVESSURAS)[id];
        if (!acao) return;
        const custo = deGraca ? 0 : acao.custo;
        if (tipo === "ajuda" && m.pontos < custo) return ui.notifications.warn(`Faltam pontos: ${acao.nome} custa ${custo}. Atrapalhe alguém antes.`);
        const muda = { "system.monokub.pontos": limitar(m.pontos + (tipo === "ajuda" ? -custo : 1), 0, LIMITES.pontosMonokub) };
        if (id === "lembranca") muda["system.monokub.lembrancas"] = limitar(m.lembrancas + 1, 0, 3);
        if (deGraca || umaPorCapitulo) muda["system.monokub.usos"] = [...m.usos, id];
        await a.update(muda);
        await avisar(`${proprio?.nome ?? a.name}: ${acao.nome}`, `${acao.texto} ${tipo === "ajuda" ? (custo ? `Gasta ${custo}.` : "De graça, pela Lembrança da Voz.") : "Ganha 1 ponto."}`, { ator: a });
      }
    }
  };
  static PARTS = { ficha: { template: `${CAMINHO}/aluno.hbs`, scrollable: [".us-corpo"] } };
  tabGroups = { principal: "resumo" };

  async _prepareContext(options) {
    const c = await super._prepareContext(options);
    const { system: s, items } = this.document;
    const abas = { resumo: "Resumo", pericias: "Perícias", lacos: "Laços", segredo: "Segredo", dossie: "Dossiê", itens: "Itens", capitulo: "Capítulo", diario: "Diário", visual: "Visual", ...(s.vivo ? {} : { monokub: "Monokub" }) };
    if (!abas[this.tabGroups.principal]) this.tabGroups.principal = "resumo";
    const aba = this.tabGroups.principal;
    const doTipo = t => items.filter(i => i.type === t).sort((a, b) => a.sort - b.sort);
    const m = s.monokub, kub = filhote(m), piso = pisoDoCapitulo(game.danganronpa.mesa.estado.capitulo);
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
      vidaPct: Math.round(100 * s.vida.value / s.vida.max),
      adora: opcoes(TIPOS_PRESENTE, s.gosto.adora), detesta: opcoes(TIPOS_PRESENTE, s.gosto.detesta),
      tiposSegredo: opcoes(TIPOS_SEGREDO, s.segredo.tipo), dicaSegredo: TIPOS_SEGREDO[s.segredo.tipo].dica,
      rachaduras: RACHADURAS.map((r, i) => ({ ...r, campo: `rachadura${i + 1}`, valor: s.segredo[`rachadura${i + 1}`] })),
      marcos: Object.entries(MARCOS).map(([id, x]) => ({ id, ...x, feito: s.marcos[id] })), feitos: Object.values(s.marcos).filter(Boolean).length,
      livres: pontos(s.livres, LIMITES.cenasLivres), limiteCenas: LIMITES.cenasPorSessao, limiteComplicacoes: LIMITES.complicacoesPorSessao,
      horarios: Object.entries(HORARIOS).map(([id, nome]) => ({ id, nome, ...s.noite[id] })),
      caixas: Object.entries(CAIXAS_DA_NOITE).map(([id, x]) => ({ id, ...x, sel: id === s.noite.caixa })), travado: s.noite.enviado && !game.user.isGM,
      condicoes: Object.entries(CONDICOES).map(([id, x]) => ({
        id, nome: x.nome, ligada: s.condicoes[id], fixa: id === "ferido",
        dica: id === "ferido" ? "-2 em Resiliência. Vem sozinho com metade da Vida ou menos" : x.atributo ? `-2 em ${ATRIBUTOS[x.atributo].nome}` : "Não age nem percebe. Ao acordar, fica Exausto"
      })),
      esperanca: pontos(s.esperanca.value, LIMITES.esperancaMax), desespero: pontos(s.desespero.value, LIMITES.desesperoMax),
      faixa: faixaDeDesespero(s.desespero.value), tipos: opcoes(TIPOS_DESESPERO, s.tipoDesespero), tipo: TIPOS_DESESPERO[s.tipoDesespero],
      alivio: `${s.alivio.usado} de ${LIMITES.alivioPorCapitulo} de alívio usado neste capítulo. Mínimo: ${piso}.`,
      lacos: s.lacos.map(l => ({ ...l, estados: opcoes(ESTADOS_DESEJO, l.estado), niveis: [3, 2, 1, 0, -1, -2, -3].map(n => ({ n, nome: `${sinal(n)} ${NIVEIS_LACO[n]}`, sel: n === l.nivel })) })),
      provas: doTipo("prova").map(i => ({ item: i, usada: i.system.estado === "apresentada" })),
      retratos: s.visual.retratos.map((r, i) => ({ ...r, i })),
      objetos: doTipo("objeto").map(i => ({ id: i.id, name: i.name, img: i.img, uso: i.system.uso, de: i.system.de, tipo: TIPOS_PRESENTE[i.system.tipo] })), dons: doTipo("dom"), planos: doTipo("plano"),
      kubs: opcoes({ ...MONOKUBS, [MONOKUB_PROPRIO]: "Criar o meu" }, m.qual), criando: m.qual === MONOKUB_PROPRIO,
      liberadas: LEMBRANCAS.map((l, i) => ({ ...l, tem: m.lembrancas > i })), temRosto: m.lembrancas >= 2, temNome: m.lembrancas >= 3,
      pessoasKub: s.vivo ? [] : game.actors.filter(a => a.type === "aluno" && a.system.vivo).map(a => ({ id: a.id, nome: a.name, sel: a.id === m.pessoa })),
      comandos: [...Object.values(COMANDOS), ...(kub ? [kub.comando] : [])], kub, pontosKub: pontos(s.monokub.pontos, LIMITES.pontosMonokub), lembrancas: pontos(s.monokub.lembrancas, 3),
      travessuras: s.vivo ? [] : [...(kub ? [{ id: "proprio", tipo: "travessura", ...kub.travessura }] : []), ...lista(TRAVESSURAS, "travessura")],
      ajudas: s.vivo ? [] : [
        ...(kub ? [{ id: "proprio", tipo: "ajuda", ...kub.ajuda }] : []),
        ...(m.qual === MONOKUB_PROPRIO && m.heranca ? [{ id: "heranca", tipo: "ajuda", nome: "Herança", texto: `${m.heranca}. Uma vez por capítulo`, custo: 1 }] : []),
        ...lista(AJUDAS, "ajuda").filter(a => a.id !== "empurrao").map(a => (a.id === "cochicho" && podeDeGraca(m, "cochicho") ? { ...a, custo: "de graça" } : a))
      ]
    };
  }
}

export class FichaLocal extends Base(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["us-local"], position: { width: 680, height: 780 },
    actions: {
      ...acoesDeItem,
      /** Copia a pista para quem encontrou, sem levar junto o que só o narrador lê. */
      levarAoPalco() { return game.danganronpa.palco.levar(this.document); },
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
    if (t === "objeto") ctx.presentes = opcoes(TIPOS_PRESENTE, s.tipo);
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
