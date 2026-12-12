import { ATRIBUTOS, CAMINHO, CONDICOES, FRASES, ID, PERGUNTAS, PILARES, compat } from "./config.mjs";
import { sortearPersonagem } from "./conteudo.mjs";
import { criarPistas, mudarPressao, oferecerComplicacao, perguntar, rolar } from "./rolagem.mjs";
import { LIMITES } from "./regras.mjs";

const { HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const { ActorSheetV2, ItemSheetV2 } = foundry.applications.sheets;

const pontos = (valor, max) => Array.from({ length: max }, (_, i) => ({ n: i + 1, cheio: i < valor }));
const opcoes = (mapa, atual) => Object.entries(mapa).map(([id, v]) => ({ id, nome: v.nome ?? v, sel: id === atual }));

/** Comportamento comum às fichas: troca de imagem, pontos clicáveis e listas no formulário. */
const Base = classe => class extends HandlebarsApplicationMixin(classe) {
  static DEFAULT_OPTIONS = {
    classes: ["ultimo-sinal"], window: { resizable: true },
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

const acoesDeItem = {
  async criarItem(_e, alvo) {
    const type = alvo.dataset.tipo;
    const nomes = { prova: "Nova prova", objeto: "Novo objeto", dom: "Novo dom", plano: "Plano" };
    const [item] = await this.document.createEmbeddedDocuments("Item", [{ name: nomes[type], type }]);
    item.sheet.render(true);
  },
  abrirItem(_e, alvo) { this.document.items.get(alvo.closest("[data-item-id]").dataset.itemId)?.sheet.render(true); },
  async apagarItem(_e, alvo) {
    const item = this.document.items.get(alvo.closest("[data-item-id]").dataset.itemId);
    if (item && await DialogV2.confirm({ window: { title: "Apagar" }, content: `<p>Apagar este item da ficha?</p>`, rejectClose: false })) await item.delete();
  }
};

export class FichaParticipante extends Base(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["us-participante"], position: { width: 720, height: 760 },
    actions: {
      ...acoesDeItem,
      rolar(_e, alvo) { return rolar(this.document, alvo.dataset.atributo); },
      condicao(_e, alvo) {
        if (!this.isEditable) return;
        const c = `system.condicoes.${alvo.dataset.condicao}`;
        return this.document.update({ [c]: !foundry.utils.getProperty(this.document, c) });
      },
      pressaoMais() { return this.isEditable && mudarPressao(this.document, 1); },
      pressaoMenos() { return this.isEditable && mudarPressao(this.document, -1); },
      novoLaco() {
        const lacos = this.document.system.toObject().lacos;
        return this.document.update({ "system.lacos": [...lacos, { alvo: "", nivel: 0, frase: "" }] });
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
        const item = this.document.items.get(alvo.closest("[data-item-id]").dataset.itemId);
        return item?.update({ "system.usado": !item.system.usado });
      },
      async argumentar(_e, alvo) {
        const prova = this.document.items.get(alvo.closest("[data-item-id]")?.dataset.itemId);
        const r = await perguntar(prova ? `Usar ${prova.name}` : "Argumentar sem prova", "dialogo-argumento", {
          perguntas: PERGUNTAS.map(p => ({ ...p, sel: p.pilar === prova?.system.pilar })), prova
        }, "Falar");
        if (!r) return;
        const titulo = { objecao: "Objeção", apoio: "Apoio", apelo: "Apelo", leitura: "Leitura" }[r.acao];
        const atributo = { objecao: "razao", apoio: "razao", apelo: "coracao", leitura: "faro" }[r.acao];
        const feito = await rolar(this.document, atributo, {
          titulo, partesFixas: prova ? [{ rotulo: prova.name, valor: prova.system.forca }] : [],
          contexto: { tipo: "julgamento", pergunta: r.pergunta, prova: prova?.uuid ?? null }
        });
        if (feito && prova) {
          await prova.update({ "system.estado": "apresentada" });
          game.ultimoSinal.mesa.pedir("apresentar", { nome: prova.name, img: prova.img, descricao: prova.system.descricao, por: this.document.name });
        }
      }
    }
  };
  static PARTS = { ficha: { template: `${CAMINHO}/participante.hbs`, scrollable: [".us-corpo"] } };
  tabGroups = { principal: "pessoa" };

  async _prepareContext(options) {
    const c = await super._prepareContext(options);
    const { system: s, items } = this.document;
    const aba = this.tabGroups.principal;
    const abas = { pessoa: "Pessoa", lacos: "Laços", provas: "Provas e objetos", diario: "Diário" };
    const doTipo = t => items.filter(i => i.type === t).sort((a, b) => a.sort - b.sort);
    return {
      ...c,
      // Quem só tem permissão limitada vê o que a turma veria: rosto, talento e fachada.
      completo: game.user.isGM || this.document.testUserPermission(game.user, "OBSERVER"),
      abas: Object.entries(abas).map(([id, nome]) => ({ id, nome, ativa: id === aba ? "active" : "" })),
      ativa: Object.fromEntries(Object.keys(abas).map(id => [id, id === aba ? "active" : ""])),
      atributos: Object.entries(ATRIBUTOS).map(([id, a]) => ({ id, ...a, base: s.atributos[id], atual: s.atributoAtual(id), pesa: s.atributoAtual(id) !== s.atributos[id] })),
      frases: Object.entries(FRASES).map(([id, fr]) => ({ id, ...fr, valor: s.frases[id] })),
      condicoes: Object.entries(CONDICOES).map(([id, x]) => ({ id, nome: x.nome, dica: `-2 em ${ATRIBUTOS[x.atributo].nome}`, ligada: s.condicoes[id] })),
      folego: pontos(s.folego.value, LIMITES.folegoMax), pressao: pontos(s.pressao.value, LIMITES.pressaoMax),
      nomeFolego: s.vivo ? "Fôlego" : "Ecos",
      provas: doTipo("prova").map(i => ({ item: i, pilar: PILARES[i.system.pilar], usada: i.system.estado === "apresentada" })),
      objetos: doTipo("objeto"), dons: doTipo("dom"), planos: doTipo("plano")
    };
  }
}

export class FichaLocal extends Base(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["us-local"], position: { width: 640, height: 720 },
    actions: {
      ...acoesDeItem,
      /** Copia a prova para quem encontrou, sem levar junto a verdade que só quem narra lê. */
      async entregar(_e, alvo) {
        if (!game.user.isGM) return;
        const prova = this.document.items.get(alvo.closest("[data-item-id]").dataset.itemId);
        const pessoas = game.actors.filter(a => a.type === "participante").map(a => ({ id: a.id, nome: a.name }));
        if (!pessoas.length) return ui.notifications.warn("Crie um participante antes de entregar provas.");
        const r = await perguntar(`Entregar ${prova.name}`, "dialogo-entrega", { pessoas }, "Entregar", "fa-solid fa-hand-holding");
        if (r) await entregarProva(prova, game.actors.get(r.pessoa));
      }
    }
  };
  static PARTS = { ficha: { template: `${CAMINHO}/local.hbs`, scrollable: [".us-corpo"] } };

  async _prepareContext(options) {
    const c = await super._prepareContext(options);
    const itens = this.document.items;
    return {
      ...c,
      acessos: opcoes({ aberto: "Aberto", restrito: "Restrito", oculto: "Oculto" }, c.s.acesso),
      provas: c.narra ? itens.filter(i => i.type === "prova").map(i => ({ item: i, pilar: PILARES[i.system.pilar], achada: i.system.estado !== "oculta" })) : [],
      objetos: itens.filter(i => i.type === "objeto")
    };
  }
}

export async function entregarProva(prova, ator) {
  const copia = prova.toObject();
  delete copia._id;
  foundry.utils.mergeObject(copia.system, { verdade: "", estado: "encontrada", quem: ator.name, origem: prova.uuid, essencial: false });
  await Item.create(copia, { parent: ator });
  await prova.update({ "system.estado": "encontrada", "system.quem": ator.name });
  const donos = game.users.filter(u => u.isGM || ator.testUserPermission(u, "OWNER")).map(u => u.id);
  await ChatMessage.create({
    whisper: donos,
    content: await compat.renderTemplate(`${CAMINHO}/cartao-aviso.hbs`, { titulo: `${ator.name} encontrou: ${prova.name}`, texto: prova.system.descricao })
  });
}

export class FichaItem extends Base(ItemSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["us-item"], position: { width: 520, height: "auto" },
    actions: {
      async rolarPilar(_e, alvo) {
        const ator = this.document.actor;
        if (!ator) return ui.notifications.warn("O Plano precisa estar na ficha de quem vai agir.");
        const pilar = alvo.dataset.pilar;
        return rolar(ator, this.document.system[pilar].atributo, {
          titulo: `Plano: ${PILARES[pilar]}`, sussurro: true, contexto: { tipo: "plano", pilar, item: this.document.uuid }
        });
      },
      /** O motivo e o último gesto da vítima sempre deixam uma pista cada. */
      pistasFixas() { return game.user.isGM && criarPistas("motivo", 1).then(() => criarPistas("geral", 1)); }
    }
  };
  static PARTS = { ficha: { template: `${CAMINHO}/item.hbs`, scrollable: [""] } };

  async _prepareContext(options) {
    const c = await super._prepareContext(options);
    const t = this.document.type;
    return {
      ...c, tipo: t, ehProva: t === "prova", ehObjeto: t === "objeto", ehDom: t === "dom", ehPlano: t === "plano",
      pilares: t === "prova" ? opcoes(PILARES, c.s.pilar) : [],
      forcas: t === "prova" ? [1, 2, 3].map(n => ({ n, nome: ["Indício", "Sólida", "Decisiva"][n - 1], sel: n === c.s.forca })) : [],
      perigos: t === "objeto" ? [0, 1, 2, 3].map(n => ({ n, sel: n === c.s.perigo })) : [],
      estados: t === "prova" ? opcoes({ oculta: "Oculta", encontrada: "Encontrada", apresentada: "Apresentada" }, c.s.estado) : [],
      passos: t === "plano" ? ["meio", "oportunidade", "acobertamento"].map(p => ({
        id: p, nome: PILARES[p], ...c.s[p], atributos: opcoes(ATRIBUTOS, c.s[p].atributo),
        dica: { meio: "Como acontece, e com o quê?", oportunidade: "Quando, onde, e por que a vítima estará lá?", acobertamento: "O que vai parecer que aconteceu?" }[p]
      })) : []
    };
  }
}

export function registrarFichas() {
  const reg = (doc, ficha, types, label) => compat.SheetConfig.registerSheet(doc, ID, ficha, { types, makeDefault: true, label });
  reg(Actor, FichaParticipante, ["participante"], "Ficha de participante");
  reg(Actor, FichaLocal, ["local"], "Ficha de local");
  reg(Item, FichaItem, ["prova", "objeto", "dom", "plano"], "Ficha de item");
}
