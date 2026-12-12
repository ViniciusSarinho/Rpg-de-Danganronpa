import { CAMINHO, ESTADO_INICIAL, FASES, ID, compat } from "./config.mjs";
import { apurar, limitar, LIMITES } from "./regras.mjs";
import { gerarAmbiente, importarConteudo, sortearDe, SORTEIOS } from "./conteudo.mjs";
import { perguntar } from "./rolagem.mjs";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const CANAL = `system.${ID}`;

/** Estado compartilhado da mesa. Só quem narra grava; os jogadores pedem pelo socket. */
export const mesa = {
  get estado() { return foundry.utils.mergeObject(ESTADO_INICIAL(), game.settings.get(ID, "mesa") ?? {}, { inplace: false }); },

  registrar() {
    game.settings.register(ID, "mesa", { scope: "world", config: false, type: Object, default: ESTADO_INICIAL(), onChange: () => painel?.rendered && painel.render() });
  },
  escutar() {
    game.socket.on(CANAL, (pedido, remetente) => {
      if (game.users.activeGM !== game.user) return;
      this.atender(pedido.acao, pedido.dados, remetente ?? pedido.usuario);
    });
  },
  /** Os pedidos entram numa fila: dois votos ao mesmo tempo não podem apagar um ao outro. */
  fila: Promise.resolve(),
  mudar(fn) {
    const passo = this.fila.then(async () => {
      const e = this.estado;
      if (fn(e) === false) return;
      await game.settings.set(ID, "mesa", e);
    });
    this.fila = passo.catch(erro => console.error("Último Sinal |", erro));
    return passo;
  },
  pedir(acao, dados) {
    if (game.user.isGM) return this.atender(acao, dados, game.user.id);
    if (!game.users.activeGM) return ui.notifications.warn("Quem narra precisa estar conectado.");
    game.socket.emit(CANAL, { acao, dados, usuario: game.user.id });
  },
  async atender(acao, dados, usuario) {
    const u = game.users.get(usuario);
    if (!u) return;
    if (acao === "tese") return this.mudar(e => { e.tese = { texto: String(dados.texto).slice(0, 300), por: String(dados.por).slice(0, 80) }; });
    if (acao === "apresentar") {
      return this.mudar(e => { e.provas.push({ nome: String(dados.nome), img: String(dados.img), descricao: String(dados.descricao), por: String(dados.por) }); });
    }
    if (acao === "votar") {
      const eleitor = game.actors.get(dados.eleitor), alvo = game.actors.get(dados.alvo);
      if (!eleitor || !alvo || !eleitor.system.vivo || !eleitor.testUserPermission(u, "OWNER")) return;
      return this.mudar(e => { if (e.votacao !== "aberta") return false; e.votos[eleitor.id] = alvo.id; });
    }
  },
  argumento(contexto, marcas, tumulto) {
    return this.mudar(e => {
      const p = e.perguntas.find(x => x.id === contexto.pergunta);
      if (p) p.marcas = limitar(p.marcas + marcas, 0, LIMITES.marcasPorPergunta);
      const t = e.relogios.find(r => r.id === "tumulto");
      if (t) t.valor = limitar(t.valor + tumulto, 0, t.max);
    });
  }
};

const elenco = () => game.actors.filter(a => a.type === "participante");

export class PainelMisterio extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "us-painel", classes: ["ultimo-sinal", "us-painel"], tag: "div",
    window: { title: "Painel do Mistério", icon: "fa-solid fa-bell", resizable: true }, position: { width: 620, height: 700 },
    actions: {
      fase(_e, alvo) { return game.user.isGM && mudarFase(alvo.dataset.fase); },
      relogio(_e, alvo) {
        if (!game.user.isGM) return;
        const { id, n } = alvo.dataset;
        return mesa.mudar(e => { const r = e.relogios.find(x => x.id === id); r.valor = r.valor === Number(n) ? Number(n) - 1 : Number(n); });
      },
      async novoRelogio() {
        const r = await perguntar("Novo relógio", "dialogo-relogio", {}, "Criar", "fa-solid fa-plus");
        if (r?.nome) await mesa.mudar(e => { e.relogios.push({ id: foundry.utils.randomID(), nome: r.nome, valor: 0, max: limitar(r.max, 2, 12) }); });
      },
      apagarRelogio(_e, alvo) { return mesa.mudar(e => { e.relogios = e.relogios.filter(r => r.id !== alvo.dataset.id); }); },
      marca(_e, alvo) {
        if (!game.user.isGM) return;
        return mesa.mudar(e => { const p = e.perguntas.find(x => x.id === alvo.dataset.id); const n = Number(alvo.dataset.n); p.marcas = p.marcas === n ? n - 1 : n; });
      },
      async responder(_e, alvo) {
        const r = await perguntar("Confirmar a verdade", "dialogo-texto", { rotulo: "O que a turma acertou?", dica: "Pergunta fechada é fato: escreva só o que é verdade." }, "Confirmar", "fa-solid fa-check");
        if (r?.texto) await mesa.mudar(e => { e.perguntas.find(x => x.id === alvo.dataset.id).resposta = r.texto; });
      },
      async tese() {
        const por = game.user.character?.name ?? game.user.name;
        const r = await perguntar("Declarar uma tese", "dialogo-texto", { rotulo: "O que você afirma que aconteceu?", dica: "Uma frase. A turma apoia ou derruba com provas." }, "Declarar", "fa-solid fa-bullhorn");
        if (r?.texto) mesa.pedir("tese", { texto: r.texto, por });
      },
      votacao(_e, alvo) {
        if (!game.user.isGM) return;
        const para = alvo.dataset.para;
        return mesa.mudar(e => { e.votacao = para; if (para === "aberta") e.votos = {}; });
      },
      async limparCaso() {
        if (!await DialogV2.confirm({ window: { title: "Novo caso" }, content: "<p>Zerar perguntas, provas na mesa, votos, Investigação e Tumulto?</p>", rejectClose: false })) return;
        await mesa.mudar(e => {
          const novo = ESTADO_INICIAL();
          Object.assign(e, { perguntas: novo.perguntas, tese: null, provas: [], votacao: "fechada", votos: {} });
          for (const r of e.relogios) if (["investigacao", "tumulto"].includes(r.id)) r.valor = 0;
        });
      },
      async proximoCapitulo() {
        if (!await DialogV2.confirm({ window: { title: "Próximo capítulo" }, content: "<p>Avançar o capítulo? Todos voltam a ter pelo menos 3 de Fôlego e os dons são renovados.</p>", rejectClose: false })) return;
        await mesa.mudar(e => { e.capitulo += 1; e.fase = "cotidiano"; });
        for (const a of elenco()) {
          if (a.system.vivo && a.system.folego.value < LIMITES.folegoInicial) await a.update({ "system.folego.value": LIMITES.folegoInicial });
          const usados = a.items.filter(i => i.type === "dom" && i.system.usado).map(i => ({ _id: i.id, "system.usado": false }));
          if (usados.length) await a.updateEmbeddedDocuments("Item", usados);
        }
      },
      async sortear(_e, alvo) {
        const tipo = alvo.dataset.tipo;
        await ChatMessage.create({ whisper: [game.user.id], content: await compat.renderTemplate(`${CAMINHO}/cartao-aviso.hbs`, { titulo: SORTEIOS[tipo].nome, texto: sortearDe(tipo) }) });
      },
      async ambiente() {
        const a = await Actor.create(gerarAmbiente());
        a.sheet.render(true);
      },
      importar() { return importarConteudo(); }
    }
  };
  static PARTS = { painel: { template: `${CAMINHO}/painel.hbs`, scrollable: [""] } };

  async _prepareContext() {
    const e = mesa.estado, narra = game.user.isGM;
    const pontos = (v, m) => Array.from({ length: m }, (_, i) => ({ n: i + 1, cheio: i < v }));
    const vivos = elenco().filter(a => a.system.vivo);
    const r = apurar(e.votos), nome = id => game.actors.get(id)?.name ?? "?";
    return {
      narra, e, faseAtual: FASES[e.fase],
      fases: Object.entries(FASES).map(([id, f]) => ({ id, nome: f.nome, ativa: id === e.fase })),
      relogios: e.relogios.map(x => ({ ...x, pontos: pontos(x.valor, x.max), cheio: x.valor >= x.max, extra: !["investigacao", "tumulto", "misterio"].includes(x.id) })),
      perguntas: e.perguntas.map(p => ({ ...p, pontos: pontos(p.marcas, LIMITES.marcasPorPergunta), fechada: p.marcas >= LIMITES.marcasPorPergunta })),
      aberta: e.votacao === "aberta", revelada: e.votacao === "revelada", votaram: Object.keys(e.votos).length, eleitores: vivos.length,
      urnas: e.votacao === "aberta" ? vivos.filter(a => a.isOwner).map(a => ({
        id: a.id, nome: a.name, votou: !!e.votos[a.id], alvos: vivos.map(x => ({ id: x.id, nome: x.name, sel: e.votos[a.id] === x.id }))
      })) : [],
      resultado: r.ordem.map(([id, n]) => ({ nome: nome(id), n })), escolhido: r.escolhido ? nome(r.escolhido) : null,
      sorteios: Object.entries(SORTEIOS).map(([id, s]) => ({ id, nome: s.nome }))
    };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    for (const s of this.element.querySelectorAll("select[data-eleitor]")) {
      s.addEventListener("change", () => s.value && mesa.pedir("votar", { eleitor: s.dataset.eleitor, alvo: s.value }));
    }
  }
}

async function mudarFase(fase) {
  if (mesa.estado.fase === fase) return;
  await mesa.mudar(e => { e.fase = fase; });
  await ChatMessage.create({ content: await compat.renderTemplate(`${CAMINHO}/cartao-aviso.hbs`, { titulo: `Capítulo ${mesa.estado.capitulo}: ${FASES[fase].nome}`, texto: FASES[fase].dica }) });
}

let painel = null;
export function abrirPainel() {
  painel ??= new PainelMisterio();
  return painel.render(true);
}
