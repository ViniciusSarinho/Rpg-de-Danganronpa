/**
 * O Palco: a mesa vista como uma light novel. Um fundo, os retratos de quem está em cena, uma caixa de fala
 * com o nome de quem fala e, na exploração, pontos da imagem que se pode examinar.
 *
 * Quem está no palco, o fundo e os pontos ficam num ajuste do mundo que só o narrador grava.
 * As falas são mensagens do chat: assim todos veem a mesma coisa, o histórico fica no chat
 * e qualquer jogador pode falar pelo próprio personagem sem pedir nada ao narrador.
 */
import { CAMINHO, ID, compat } from "./config.mjs";
import { avisar, meuAluno, perguntar } from "./rolagem.mjs";
import { entregarProva } from "./fichas.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const CHAVE = "palco";

/** Onde cada retrato fica, em porcentagem da largura. */
export const LUGARES = { foraEsq: { nome: "Canto esquerdo", x: 11 }, esquerda: { nome: "Esquerda", x: 28 }, centro: { nome: "Centro", x: 50 }, direita: { nome: "Direita", x: 72 }, foraDir: { nome: "Canto direito", x: 89 } };
export const EFEITOS = { "": "Fala normal", pensamento: "Pensamento", grito: "Grito", tremer: "Tremer a tela", impacto: "Impacto" };
const TIPOS_PONTO = { olhar: "Só olhar: mostra o texto", moeda: "Monokuma escondido: 1 Monocoin para quem achar primeiro", pista: "Pista: mostra o texto e avisa o narrador" };
const INICIAL = () => ({ aberto: false, fundo: "", lugar: "", local: "", modo: "conversa", elenco: [], pontos: [], roteiro: [], passo: 0, mostrarPontos: true });

const esc = t => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const semTags = html => { const t = document.createElement("template"); t.innerHTML = String(html ?? ""); return t.content.textContent.trim(); };
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
const alunos = () => game.actors.filter(a => a.type === "aluno");
const narradores = () => game.users.filter(u => u.isGM).map(u => u.id);
const animar = () => game.settings.get(ID, "palcoAnimacoes");

/** Retrato da expressão pedida, ou o primeiro, ou a imagem da ficha. */
export function retratoDe(ator, expressao = "") {
  const lista = ator?.system?.visual?.retratos?.filter(r => r.img) ?? [];
  const achado = expressao && lista.find(r => r.nome.toLowerCase() === expressao.toLowerCase());
  return (achado ?? lista[0])?.img || ator?.img || "icons/svg/mystery-man.svg";
}
const expressoesDe = ator => (ator?.system?.visual?.retratos ?? []).filter(r => r.img && r.nome).map(r => r.nome);

/** Uma linha de roteiro: "Nome (expressão): fala", "Nome: fala" ou só texto, que vira narração. */
export function lerRoteiro(texto) {
  return String(texto ?? "").split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => {
    const m = l.match(/^([^:()]{1,40}?)\s*(?:\(([^)]{1,30})\))?\s*:\s*(.+)$/);
    if (!m) return { nome: "", expressao: "", texto: l.replace(/^>\s*/, "") };
    let fala = m[3], efeito = "";
    if (/^\(.*\)$/.test(fala)) efeito = "pensamento";
    else if (/!{2,}$/.test(fala) || (fala === fala.toUpperCase() && /[A-ZÀ-Ý]{3}/.test(fala))) efeito = "grito";
    return { nome: m[1].trim(), expressao: (m[2] ?? "").trim(), texto: fala, efeito };
  });
}

/** O que os jogadores podem saber de um ponto: onde fica, o nome e se já foi achado. O texto e a pista ficam no Local. */
const publico = pontos => pontos.map(({ id, nome, x, y, w, h, achado }) => ({ id, nome, x, y, w, h, achado }));

export const palco = {
  get estado() { return foundry.utils.mergeObject(INICIAL(), game.settings.get(ID, CHAVE) ?? {}, { inplace: false }); },
  app: null,
  fila: Promise.resolve(),

  registrar() {
    game.settings.register(ID, CHAVE, { scope: "world", config: false, type: Object, default: INICIAL(), onChange: v => this.aoMudar(v) });
    game.settings.register(ID, "palcoAnimacoes", {
      name: "Animações do Palco", hint: "Retratos que entram, texto que aparece letra por letra e a tela que treme. Desligue se o movimento incomodar.",
      scope: "client", config: true, type: Boolean, default: !globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches, onChange: () => this.app?.rendered && this.app.render()
    });
    game.settings.register(ID, "palcoVelocidade", {
      name: "Velocidade do texto no Palco", hint: "Letras por segundo quando a fala aparece aos poucos.",
      scope: "client", config: true, type: Number, default: 45, range: { min: 15, max: 120, step: 5 }
    });
    game.settings.register(ID, "palcoChat", {
      name: "Falas do chat no Palco", hint: "Mensagens em personagem no chat aparecem também na caixa de fala do Palco.",
      scope: "world", config: true, type: Boolean, default: true
    });
  },

  /** Só o narrador grava. Os pedidos entram numa fila para não apagar um ao outro. */
  mudar(fn) {
    if (!game.user.isGM) return Promise.resolve();
    const passo = this.fila.then(async () => {
      const e = this.estado;
      if (await fn(e) === false) return;
      await game.settings.set(ID, CHAVE, e);
    });
    this.fila = passo.catch(erro => console.error("Danganronpa RPG | Palco", erro));
    return passo;
  },

  aoMudar(novo) {
    const antes = this.aberto;
    this.aberto = !!novo?.aberto;
    if (this.aberto !== antes && game.ready) game.danganronpa.voz.mudou();
    if (this.aberto && !antes && !game.user.isGM) return this.abrir();
    if (!this.aberto && antes && !game.user.isGM) return this.app?.close();
    if (this.app?.rendered) this.app.render({ parts: ["cena", "controles"] });
  },

  abrir() {
    this.app ??= new Palco();
    return this.app.render(true);
  },

  pronto() {
    this.aberto = this.estado.aberto;
    if (this.aberto && !game.user.isGM) this.abrir();
  },

  /** Uma fala vira mensagem do chat. Sem personagem, é narração. */
  async falar({ ator = null, nome = "", texto, expressao = "", efeito = "" }) {
    texto = String(texto ?? "").trim().slice(0, 1200);
    if (!texto) return;
    const estilos = CONST.CHAT_MESSAGE_STYLES ?? {};
    const narracao = !ator && !nome;
    const speaker = ator ? ChatMessage.getSpeaker({ actor: ator }) : { alias: nome || "Narração" };
    if (ator && nome && nome !== ator.name) speaker.alias = nome;
    return ChatMessage.create({
      content: esc(texto), speaker, style: narracao ? estilos.OTHER : estilos.IC,
      flags: { [ID]: { palco: { expressao, efeito, narracao } } }
    });
  },

  /** Todos os clientes: mostra a fala na caixa. O narrador também põe em cena quem falou e troca a expressão. */
  async aoCriarMensagem(msg) {
    const dados = msg.getFlag(ID, "palco");
    const ator = msg.speaker?.actor ? game.actors.get(msg.speaker.actor) : null;
    const emPersonagem = msg.style === CONST.CHAT_MESSAGE_STYLES?.IC && ator?.type === "aluno" && game.settings.get(ID, "palcoChat");
    if (!dados && !emPersonagem) return;
    if (msg.whisper?.length && !msg.whisper.includes(game.user.id)) return;
    const fala = {
      id: msg.id, ator: ator?.id ?? null, nome: dados?.narracao ? "" : (msg.speaker?.alias || ator?.name || ""),
      cor: ator?.system?.visual?.cor ?? "#c4115f", texto: semTags(msg.content), efeito: dados?.efeito ?? "", expressao: dados?.expressao ?? ""
    };
    this.app?.rendered && this.app.mostrarFala(fala);
    if (!game.user.isGM || game.users.activeGM !== game.user || !this.estado.aberto || !ator || ator.type !== "aluno") return;
    await this.mudar(e => {
      const lugar = e.elenco.find(p => p.id === ator.id);
      if (lugar) { if (!fala.expressao || lugar.expressao === fala.expressao) return false; lugar.expressao = fala.expressao; return; }
      const livre = ["centro", "esquerda", "direita", "foraEsq", "foraDir"].find(l => !e.elenco.some(p => p.lugar === l));
      if (!livre) return false;
      e.elenco.push({ id: ator.id, lugar: livre, expressao: fala.expressao });
    });
  },

  /** Leva um Local ao Palco: a imagem vira o fundo e os pontos dele ficam clicáveis. */
  async levar(local) {
    if (!game.user.isGM || local?.type !== "local") return;
    const fundo = local.img && !local.img.startsWith("icons/svg") ? local.img : "";
    await this.mudar(e => {
      Object.assign(e, { aberto: true, local: local.id, lugar: local.name, pontos: publico(local.system.pontos), modo: local.system.pontos.length ? "exploracao" : "conversa" });
      if (fundo) e.fundo = fundo;
    });
    // Outro lugar é outra cena: quem já foi lido pode ser lido de novo.
    await game.danganronpa.mesa.mudar(e => { e.lidos = []; });
    if (!fundo) ui.notifications.info("O Local não tem imagem própria. Troque a imagem na ficha dele, ou escolha um fundo no Palco.");
    return this.abrir();
  },

  /** Os pontos do Local mudaram: a cópia pública acompanha. */
  async sincronizarPontos(local) {
    if (this.estado.local !== local?.id) return;
    await this.mudar(e => { e.pontos = publico(local.system.pontos); });
  },

  /** O narrador resolve o clique de um jogador num ponto. */
  async clicou(ator, id) {
    const e = this.estado, local = game.actors.get(e.local);
    if (e.modo !== "exploracao" || !local) return;
    const pontos = local.system.toObject().pontos, p = pontos.find(x => x.id === id);
    if (!p) return;
    const quem = ator?.name ?? "O narrador";
    const marcar = async () => {
      Object.assign(p, { achado: true, quem: ator?.name ?? "" });
      await local.update({ "system.pontos": pontos });
      await this.sincronizarPontos(game.actors.get(local.id));
    };
    if (p.tipo === "moeda") {
      if (p.achado) return this.falar({ texto: `${quem} procura em ${p.nome}, mas alguém já levou o que havia ali.` });
      if (ator) await ator.update({ "system.moedas": ator.system.moedas + 1 });
      await marcar();
      return this.falar({ texto: `${quem} acha um Monokuma escondido em ${p.nome}! ${ator ? "+1 Monocoin." : ""}`.trim(), efeito: "impacto" });
    }
    await this.falar({ texto: `${quem} examina ${p.nome}. ${p.texto}`.trim() });
    if (p.tipo !== "pista" || !ator) return;
    const prova = p.prova && local.items.get(p.prova);
    if (prova && p.direto && !p.achado) { await entregarProva(prova, ator, true); return marcar(); }
    const dica = prova ? `A pista ${prova.name} (DT ${prova.system.dificuldade}) está aqui. Peça a rolagem e entregue pela ficha do Local.` : "Este ponto não tem uma pista ligada. Conte o que a pessoa acha.";
    return avisar(`${quem} examinou: ${p.nome}`, dica, { para: narradores() });
  }
};

export class Palco extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "us-palco", classes: ["danganronpa-rpg", "us-palco"], tag: "div",
    window: { title: "Palco", icon: "fa-solid fa-masks-theater", resizable: true },
    position: { width: 980, height: 720 },
    actions: {
      voz() { return game.danganronpa.voz.abrir(); },
      caixa() { return this.cliqueNaCaixa(); },
      ponto(_e, alvo) { return this.cliqueNoPonto(alvo.dataset.id); },
      telaCheia() { return this.alternarTelaCheia(); },
      historico() { return this.mostrarHistorico(); },
      falar(_e, alvo) { return this.enviarFala(alvo.closest("form, .us-palco-falar")); },
      // Só o narrador.
      abrirTodos() { return palco.mudar(e => { e.aberto = !e.aberto; }); },
      fundo() {
        new compat.FilePicker({ type: "image", current: palco.estado.fundo, callback: img => palco.mudar(e => { e.fundo = img; }) }).browse();
      },
      modo(_e, alvo) { return palco.mudar(e => { e.modo = alvo.dataset.modo; }); },
      mostrarPontos() { return palco.mudar(e => { e.mostrarPontos = !e.mostrarPontos; }); },
      editarPontos() { this.editando = !this.editando; return this.render({ parts: ["cena", "controles"] }); },
      async entrar(_e, alvo) {
        const sel = alvo.closest(".us-palco-elenco")?.querySelector("select[name='novo']");
        const ator = game.actors.get(sel?.value);
        if (!ator) return;
        return palco.mudar(e => {
          if (e.elenco.some(p => p.id === ator.id)) return false;
          const livre = Object.keys(LUGARES).find(l => !e.elenco.some(p => p.lugar === l)) ?? "centro";
          e.elenco.push({ id: ator.id, lugar: livre, expressao: "" });
        });
      },
      sair(_e, alvo) { return palco.mudar(e => { e.elenco = e.elenco.filter(p => p.id !== alvo.dataset.id); }); },
      esvaziar() { return palco.mudar(e => { e.elenco = []; }); },
      async roteiro() {
        const atual = palco.estado.roteiro.map(l => (l.nome ? `${l.nome}${l.expressao ? ` (${l.expressao})` : ""}: ${l.texto}` : l.texto)).join("\n");
        const r = await perguntar("Roteiro do Palco", "dialogo-roteiro", { atual }, "Guardar", "fa-solid fa-scroll");
        if (r) return palco.mudar(e => { e.roteiro = lerRoteiro(r.texto); e.passo = 0; });
      },
      avancar() { return this.avancarRoteiro(); },
      voltar() { return palco.mudar(e => { e.passo = Math.max(0, e.passo - 1); }); }
    }
  };
  static PARTS = {
    cena: { template: `${CAMINHO}/palco-cena.hbs` },
    controles: { template: `${CAMINHO}/palco-controles.hbs`, scrollable: [""] }
  };

  fala = null;
  vistos = new Set();
  editando = false;

  async _preparePartContext(parte, contexto) {
    const c = await super._preparePartContext(parte, contexto);
    const e = palco.estado, narra = game.user.isGM;
    if (parte === "cena") {
      const elenco = e.elenco.map(p => {
        const ator = game.actors.get(p.id);
        if (!ator) return null;
        const lugar = LUGARES[p.lugar] ?? LUGARES.centro;
        return { id: p.id, nome: ator.name, img: retratoDe(ator, p.expressao), x: lugar.x, altura: ator.system.visual?.altura ?? 100,
          novo: !this.vistos.has(p.id), lado: lugar.x < 50 ? "esq" : lugar.x > 50 ? "dir" : "meio", falando: this.fala?.ator === p.id };
      }).filter(Boolean);
      this.vistos = new Set(elenco.map(p => p.id));
      const explorar = e.modo === "exploracao";
      return Object.assign(c, {
        e, narra, elenco, explorar, editando: narra && this.editando, animado: animar(),
        pontos: explorar || (narra && this.editando) ? e.pontos.map(p => ({ ...p, visivel: e.mostrarPontos || (narra && this.editando) })) : [],
        fala: this.fala, vazio: !e.fundo && !elenco.length
      });
    }
    // Controles: quem fala e, para o narrador, o que está em cena.
    const meus = narra ? alunos() : alunos().filter(a => a.isOwner && a.system.vivo);
    const falantes = meus.map(a => ({ id: a.id, nome: a.name, expressoes: JSON.stringify(expressoesDe(a)) }));
    const linha = e.roteiro[e.passo];
    return Object.assign(c, {
      e, narra, falantes, efeitos: Object.entries(EFEITOS).map(([id, nome]) => ({ id, nome })),
      lugares: Object.entries(LUGARES).map(([id, l]) => ({ id, nome: l.nome })),
      elenco: e.elenco.map(p => {
        const ator = game.actors.get(p.id);
        return ator && { id: p.id, nome: ator.name, lugares: Object.entries(LUGARES).map(([id, l]) => ({ id, nome: l.nome, sel: id === p.lugar })),
          expressoes: expressoesDe(ator).map(n => ({ nome: n, sel: n === p.expressao })) };
      }).filter(Boolean),
      fora: alunos().filter(a => !e.elenco.some(p => p.id === a.id)).map(a => ({ id: a.id, nome: a.name })),
      editando: this.editando, local: game.actors.get(e.local)?.name ?? "",
      roteiro: { total: e.roteiro.length, passo: Math.min(e.passo, e.roteiro.length), proxima: linha ? (linha.nome ? `${linha.nome}: ${linha.texto}` : linha.texto) : "" },
      eu: meuAluno()?.id ?? ""
    });
  }

  _onRender(contexto, opcoes) {
    super._onRender(contexto, opcoes);
    const raiz = this.element;
    raiz.classList.toggle("us-sem-animacao", !animar());
    // O narrador muda lugar e expressão direto nos seletores.
    if (game.user.isGM) {
      for (const s of raiz.querySelectorAll("select[data-elenco]")) s.addEventListener("change", () => palco.mudar(e => {
        const p = e.elenco.find(x => x.id === s.dataset.id);
        if (p) p[s.dataset.elenco] = s.value;
      }));
      const lugar = raiz.querySelector("input[name='lugar']");
      lugar?.addEventListener("change", () => palco.mudar(e => { e.lugar = lugar.value.slice(0, 60); }));
      this.ligarEdicao();
    }
    // A lista de expressões acompanha quem vai falar.
    const quem = raiz.querySelector("select[name='quem']"), expr = raiz.querySelector("select[name='expressao']");
    const encher = () => {
      if (!quem || !expr) return;
      const nomes = JSON.parse(quem.selectedOptions[0]?.dataset.expressoes || "[]");
      expr.innerHTML = `<option value="">Expressão de agora</option>${nomes.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join("")}`;
      expr.disabled = !nomes.length;
    };
    quem?.addEventListener("change", encher);
    encher();
    const campo = raiz.querySelector("textarea[name='texto']");
    campo?.addEventListener("keydown", ev => {
      if (ev.key === "Enter" && !ev.shiftKey) { ev.preventDefault(); this.enviarFala(campo.closest(".us-palco-falar")); }
    });
    // A caixa mostra a última fala, sem digitar de novo depois de um redesenho.
    if (this.fala && opcoes.parts?.includes("cena")) this.escrever(this.fala, false);
  }

  /** Caixa de fala: completa o texto; com o texto completo, o narrador avança o roteiro. */
  cliqueNaCaixa() {
    if (this.digitando) return this.escrever(this.fala, false);
    if (game.user.isGM && palco.estado.roteiro.length > palco.estado.passo) return this.avancarRoteiro();
  }

  async avancarRoteiro() {
    const e = palco.estado, linha = e.roteiro[e.passo];
    if (!linha) return ui.notifications.info("O roteiro acabou. Escreva outro ou fale pelo campo abaixo.");
    await palco.mudar(x => { x.passo = e.passo + 1; });
    const ator = linha.nome ? game.actors.getName(linha.nome) : null;
    return palco.falar({ ator, nome: ator ? "" : linha.nome, texto: linha.texto, expressao: linha.expressao, efeito: linha.efeito });
  }

  async enviarFala(caixa) {
    if (!caixa) return;
    const campo = caixa.querySelector("textarea[name='texto']"), texto = campo?.value.trim();
    if (!texto) return;
    const id = caixa.querySelector("select[name='quem']")?.value, ator = id ? game.actors.get(id) : null;
    if (!game.user.isGM && !ator?.isOwner) return ui.notifications.warn("Você só fala pelo seu personagem.");
    campo.value = "";
    return palco.falar({ ator, texto, expressao: caixa.querySelector("select[name='expressao']")?.value ?? "", efeito: caixa.querySelector("select[name='efeito']")?.value ?? "" });
  }

  cliqueNoPonto(id) {
    if (this.editando) return this.editarPonto(id);
    if (game.user.isGM) return palco.clicou(null, id);
    const eu = meuAluno();
    if (!eu?.system.vivo) return ui.notifications.warn("Só um aluno vivo pode examinar o lugar.");
    return game.danganronpa.mesa.pedir("ponto", { ator: eu.id, ponto: id });
  }

  /** Mostra uma fala nova: nome, cor, retrato que pula e texto que aparece aos poucos. */
  mostrarFala(fala) {
    this.fala = fala;
    const cena = this.element?.querySelector(".us-palco-cena");
    if (!cena) return;
    for (const r of cena.querySelectorAll(".us-retrato-palco")) {
      const fala_ = r.dataset.id === fala.ator;
      r.classList.toggle("falando", fala_);
      if (fala_ && animar()) { r.classList.remove("pula"); void r.offsetWidth; r.classList.add("pula"); }
    }
    if (fala.ator && fala.expressao) {
      const img = cena.querySelector(`.us-retrato-palco[data-id="${fala.ator}"] img`);
      if (img) img.src = retratoDe(game.actors.get(fala.ator), fala.expressao);
    }
    if (animar() && ["tremer", "grito", "impacto"].includes(fala.efeito)) {
      const classe = fala.efeito === "impacto" ? "impacto" : "treme";
      cena.classList.remove(classe); void cena.offsetWidth; cena.classList.add(classe);
    }
    this.escrever(fala, animar());
  }

  escrever(fala, aosPoucos) {
    clearInterval(this.relogio);
    const caixa = this.element?.querySelector(".us-palco-caixa");
    if (!caixa || !fala) return;
    caixa.hidden = false;
    caixa.className = `us-palco-caixa ${fala.efeito ? `efeito-${fala.efeito}` : ""} ${fala.nome ? "" : "narracao"}`;
    const placa = caixa.querySelector(".us-palco-nome"), alvo = caixa.querySelector(".us-palco-texto");
    placa.textContent = fala.nome;
    placa.hidden = !fala.nome;
    placa.style.setProperty("--us-cor", fala.cor);
    const texto = fala.efeito === "pensamento" && !/^\(.*\)$/.test(fala.texto) ? `(${fala.texto})` : fala.texto;
    if (!aosPoucos) { alvo.textContent = texto; this.digitando = false; caixa.classList.add("pronta"); return; }
    let i = 0;
    const passo = Math.max(1, Math.round(game.settings.get(ID, "palcoVelocidade") / 30));
    this.digitando = true;
    alvo.textContent = "";
    this.relogio = setInterval(() => {
      i += passo;
      alvo.textContent = texto.slice(0, i);
      if (i >= texto.length) { clearInterval(this.relogio); this.digitando = false; caixa.classList.add("pronta"); }
    }, 1000 / 30);
  }

  async mostrarHistorico() {
    const linhas = game.messages.contents.filter(m => m.getFlag(ID, "palco") || (m.style === CONST.CHAT_MESSAGE_STYLES?.IC && game.actors.get(m.speaker?.actor)?.type === "aluno"))
      .filter(m => m.visible).slice(-60).map(m => ({ nome: m.getFlag(ID, "palco")?.narracao ? "" : m.speaker?.alias ?? "", texto: semTags(m.content) }));
    const content = `<ol class="us-historico">${linhas.map(l => `<li>${l.nome ? `<strong>${esc(l.nome)}</strong> ` : ""}<span class="${l.nome ? "" : "narracao"}">${esc(l.texto)}</span></li>`).join("") || "<li>Nenhuma fala ainda.</li>"}</ol>`;
    return foundry.applications.api.DialogV2.prompt({ window: { title: "Histórico do Palco" }, classes: ["danganronpa-rpg", "us-dialogo"], position: { width: 560 }, content, ok: { label: "Fechar" }, rejectClose: false });
  }

  alternarTelaCheia() {
    if (this.antes) { this.setPosition(this.antes); this.antes = null; return; }
    this.antes = { ...this.position };
    this.setPosition({ left: 0, top: 0, width: window.innerWidth, height: window.innerHeight });
  }

  /** No modo de edição, o narrador arrasta um retângulo sobre o fundo para criar um ponto. */
  ligarEdicao() {
    const cena = this.element.querySelector(".us-palco-cena");
    if (!cena || !this.editando) return;
    let inicio = null, caixa = null;
    const pos = ev => { const r = cena.getBoundingClientRect(); return { x: limitar((ev.clientX - r.left) / r.width * 100, 0, 100), y: limitar((ev.clientY - r.top) / r.height * 100, 0, 100) }; };
    cena.addEventListener("pointerdown", ev => {
      if (ev.target.closest(".us-ponto-palco, .us-palco-caixa")) return;
      inicio = pos(ev);
      caixa = document.createElement("div");
      caixa.className = "us-ponto-palco novo";
      cena.append(caixa);
      cena.setPointerCapture(ev.pointerId);
    });
    cena.addEventListener("pointermove", ev => {
      if (!inicio) return;
      const p = pos(ev);
      Object.assign(caixa.style, { left: `${Math.min(p.x, inicio.x)}%`, top: `${Math.min(p.y, inicio.y)}%`, width: `${Math.abs(p.x - inicio.x)}%`, height: `${Math.abs(p.y - inicio.y)}%` });
    });
    cena.addEventListener("pointerup", ev => {
      if (!inicio) return;
      const p = pos(ev), area = { x: Math.min(p.x, inicio.x), y: Math.min(p.y, inicio.y), w: Math.abs(p.x - inicio.x), h: Math.abs(p.y - inicio.y) };
      inicio = null;
      caixa?.remove();
      if (area.w < 2 || area.h < 2) return;
      this.editarPonto(null, area);
    });
  }

  async editarPonto(id, area = null) {
    const local = game.actors.get(palco.estado.local);
    if (!local) return ui.notifications.warn("Leve um Local ao Palco primeiro, pelo botão “Levar ao Palco” na ficha do Local. Os pontos ficam guardados nele.");
    const pontos = local.system.toObject().pontos, atual = id ? pontos.find(p => p.id === id) : { id: foundry.utils.randomID(), nome: "", tipo: "olhar", texto: "", prova: "", direto: false, ...area };
    if (!atual) return;
    const provas = local.items.filter(i => i.type === "prova").map(i => ({ id: i.id, nome: i.name, sel: i.id === atual.prova }));
    const r = await perguntar(id ? `Ponto: ${atual.nome}` : "Novo ponto", "dialogo-ponto", {
      p: atual, provas, novo: !id, tipos: Object.entries(TIPOS_PONTO).map(([t, nome]) => ({ id: t, nome, sel: t === atual.tipo }))
    }, "Guardar", "fa-solid fa-location-dot");
    if (!r) return;
    const lista = pontos.filter(p => p.id !== atual.id);
    if (!r.apagar) lista.push({ ...atual, nome: String(r.nome || "Ponto").slice(0, 60), tipo: r.tipo, texto: String(r.texto ?? "").slice(0, 1000), prova: r.prova ?? "", direto: !!r.direto, achado: r.esconder ? false : !!atual.achado });
    await local.update({ "system.pontos": lista });
    return palco.sincronizarPontos(game.actors.get(local.id));
  }

  _onClose(opcoes) { clearInterval(this.relogio); super._onClose(opcoes); }
}
