import { CAIXAS_DA_NOITE, CAMINHO, CONDICOES, ESTADO_INICIAL, FASES, HORARIOS, ID, MARCOS, PERICIAS, REACOES, compat } from "./config.mjs";
import { LIMITES, acoesPorJogador, apurar, avancosDoCapitulo, conselhoDaTensao, disputaCoberta, limitar, proximaFala, reacaoAoPresente } from "./regras.mjs";
import { SORTEIOS, gerarAmbiente, importarConteudo, sortearDe } from "./conteudo.mjs";
import { avisar, meuAluno, mudarDesespero, mudarEsperanca, perguntar, rolarCoberta, rolarSimples, somarAjuda } from "./rolagem.mjs";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const CANAL = `system.${ID}`;
const ELENCO = "elenco", ESCONDIDO = "Escondido";
const confirmar = (title, texto) => DialogV2.confirm({ window: { title }, content: `<p>${texto}</p>`, rejectClose: false });
const agora = () => game.time?.serverTime ?? Date.now();

const alunos = () => game.actors.filter(a => a.type === "aluno");
const vivos = () => alunos().filter(a => a.system.vivo);
const deJogador = a => game.users.some(u => !u.isGM && a.testUserPermission(u, "OWNER"));
const nomeDe = id => (id === ELENCO ? "Elenco do narrador" : game.actors.get(id)?.name ?? "?");
const narradores = () => game.users.filter(u => u.isGM).map(u => u.id);
/** Quem lê o que é só de um personagem: os donos dele e o narrador. */
const donosDe = (...atores) => [...new Set([...narradores(), ...game.users.filter(u => atores.some(a => a.testUserPermission(u, "OWNER"))).map(u => u.id)])];
const texto = (t, max = 300) => String(t ?? "").trim().slice(0, max);

/** Estado compartilhado da mesa. Só o narrador grava; os jogadores pedem pelo socket. */
export const mesa = {
  get estado() { return foundry.utils.mergeObject(ESTADO_INICIAL(), game.settings.get(ID, "mesa") ?? {}, { inplace: false }); },

  registrar() {
    game.settings.register(ID, "mesa", { scope: "world", config: false, type: Object, default: ESTADO_INICIAL(), onChange: () => {
      if (painel?.rendered) painel.render();
      if (game.ready) game.danganronpa.voz.mudou();
    } });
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
      if (await fn(e) === false) return;
      await game.settings.set(ID, "mesa", e);
    });
    this.fila = passo.catch(erro => console.error("Danganronpa RPG |", erro));
    return passo;
  },
  pedir(acao, dados) {
    if (game.user.isGM) return this.atender(acao, dados, game.user.id);
    if (!game.users.activeGM) return ui.notifications.warn("O narrador precisa estar conectado.");
    game.socket.emit(CANAL, { acao, dados, usuario: game.user.id });
  },
  /** Cada pedido só vale para um personagem que pertence a quem pediu. */
  async atender(acao, dados, usuario) {
    const u = game.users.get(usuario), ator = game.actors.get(dados?.ator);
    if (!u || !ator || !ator.testUserPermission(u, "OWNER")) return;
    if (acao === "ajudar") return somarAjuda(game.messages.get(dados.mensagem), ator, dados.tipo);
    if (acao === "coberta") return dados.ficha ? rolarCoberta(ator, dados.ficha) : undefined;
    if (acao === "exisal") return chamarExisal(ator);
    if (!ator.system.vivo) return;
    if (acao === "dar") return darPresente(ator, ator.items.get(dados.item), game.actors.get(dados.alvo));
    if (acao === "ponto") return game.danganronpa.palco.clicou(ator, String(dados.ponto ?? ""));
    if (acao === "recibo") return avisar("Recibo da loja", `${ator.name} comprou: ${texto(dados.item)}.`, { para: narradores() });
    const id = ator.id;

    if (acao === "votar") {
      const alvo = game.actors.get(dados.alvo);
      if (!alvo) return;
      return this.mudar(e => { if (e.votacao !== "aberta") return false; e.votos[id] = alvo.id; });
    }
    if (acao === "mao") {
      return this.mudar(e => {
        const tema = e.temas.find(t => t.id === e.temaAtual);
        if (!tema || tema.fora.includes(id)) return false;
        if (e.maos.some(m => m.id === id && m.tipo === "mao")) e.maos = e.maos.filter(m => m.id !== id || m.tipo !== "mao");
        else e.maos.push({ id, tipo: "mao" });
      });
    }
    if (acao === "cortar") {
      const prova = ator.items.get(dados.prova);
      if (prova?.type !== "prova") return;
      await this.mudar(e => {
        const tema = e.temas.find(t => t.id === e.temaAtual);
        if (!tema || tema.fora.includes(id) || tema.cortes.includes(id)) return false;
        tema.cortes.push(id);
        e.maos.push({ id, tipo: "corte", prova: prova.name, lado: dados.lado === "favor" ? "favor" : "contra" });
        e.provas.push({ nome: prova.name, img: prova.img, descricao: prova.system.descricao, completa: prova.system.completa, por: ator.name });
      });
      if (prova.system.estado !== "apresentada") await prova.update({ "system.estado": "apresentada" });
      return avisar(dados.lado === "favor" ? "É isso mesmo!" : "Isso está errado!", `${ator.name} corta o debate com: ${prova.name}.`, { ator });
    }
    if (acao === "passar") return this.mudar(e => { if (e.fala?.id !== id) return false; avancar(e); });
    if (acao === "duelo") {
      const alvo = game.actors.get(dados.alvo);
      if (!alvo?.system.vivo || alvo === ator) return;
      let aceito = false;
      await this.mudar(e => {
        const ja = e.duelos.flatMap(d => [d.ataca, d.defende]);
        if (ja.includes(id) || ja.includes(alvo.id)) return false;
        e.duelos.push({ ataca: id, defende: alvo.id });
        aceito = true;
      });
      return avisar("Duelo", aceito ? `${ator.name} desafia ${alvo.name}. Ninguém mais fala até o fim. Nenhum dado é rolado.` : `${ator.name} pediu um duelo com ${alvo.name}, mas um dos dois já duelou neste julgamento.`, { ator });
    }
    if (acao === "monokuma") {
      const pergunta = texto(dados.texto);
      let resta = -1;
      await this.mudar(e => { if (!pergunta || e.perguntas < 1) return false; resta = --e.perguntas; });
      if (resta >= 0) return avisar("Pergunta ao Monokuma", `${ator.name}: “${pergunta}” (restam ${resta})`, { ator });
    }
  }
};

/** Só um Exisal por capítulo na mesa inteira. Custa todos os pontos. */
async function chamarExisal(ator) {
  const k = ator.system.monokub;
  if (ator.system.vivo || k.pontos < LIMITES.pontosMonokub) return;
  let veio = false;
  await mesa.mudar(e => { if (e.exisal) return false; e.exisal = true; veio = true; });
  if (!veio) return avisar("Exisal", "Um Exisal já apareceu neste capítulo. Só no próximo.", { para: donosDe(ator) });
  await ator.update({ "system.monokub.pontos": 0 });
  return avisar("Exisal!", `${ator.name} chama um robô gigante, que chega quebrando a parede. Todos na escola ouvem. Ele fica por uma cena e obedece a três comandos. O lugar fica danificado, e Monokuma vai cobrar uma tarefa.`, { ator });
}

/** O presente muda de mãos. A reação só aparece para quem recebeu: a pessoa decide o que mostrar. */
async function darPresente(ator, item, alvo) {
  if (item?.type !== "objeto" || alvo?.type !== "aluno" || alvo === ator) return;
  const copia = item.toObject(), nome = item.name, tipo = item.system.tipo;
  copia.system.de = ator.name;
  await Item.create(copia, { parent: alvo });
  await item.delete();
  await avisar("Presente", `${ator.name} dá a ${alvo.name}: ${nome}.`, { ator });
  if (!tipo) return;
  const r = REACOES[reacaoAoPresente(tipo, alvo.system.gosto)];
  return avisar(`${alvo.name}: ${r.nome}`, `${nome}, de ${ator.name}. ${r.texto}`, { para: donosDe(alvo) });
}

/** Passa a palavra: cortes com prova, depois mãos, depois a ordem da iniciativa. */
function avancar(e) {
  const tema = e.temas.find(t => t.id === e.temaAtual);
  if (!tema) { e.fala = null; return; }
  const r = proximaFala({ ordem: e.ordem, vez: e.vez, maos: e.maos, fora: tema.fora });
  // Quem corta continua registrado com a prova que mostrou.
  const origem = r.fala && e.maos.find(m => m.id === r.fala.id && m.tipo === r.fala.tipo);
  Object.assign(e, { vez: r.vez, maos: r.maos, fala: r.fala ? { ...r.fala, lado: origem?.lado ?? null, fim: agora() + r.fala.segundos * 1000 } : null });
}

/** O jogador mostra uma Bala da Verdade contra ou a favor do que foi dito. */
export async function cortarCom(ator, prova) {
  const e = mesa.estado, tema = e.temas.find(t => t.id === e.temaAtual);
  if (!tema) return ui.notifications.warn("Nenhum debate está aberto. O narrador começa um tema na aba Julgamento do Painel.");
  if (tema.fora.includes(ator.id)) return ui.notifications.warn("Seu personagem está fora deste tema. Ele volta no próximo.");
  if (tema.cortes.includes(ator.id)) return ui.notifications.warn("Seu personagem já fez um corte neste tema.");
  const r = await perguntar(`Cortar com ${prova.name}`, "dialogo-corte", { prova }, "Cortar", "fa-solid fa-bolt");
  if (r) return mesa.pedir("cortar", { ator: ator.id, prova: prova.id, lado: r.lado });
}

/** O aluno em nome de quem a pessoa age no julgamento. O narrador escolhe entre os do elenco. */
async function quemAge(titulo, filtro = () => true) {
  const meu = meuAluno();
  if (meu) return meu.system.vivo ? meu : (ui.notifications.warn("Quem morreu participa como Monokub, pela aba Monokub da ficha."), null);
  const pessoas = vivos().filter(a => a.isOwner && filtro(a)).map(a => ({ id: a.id, nome: a.name }));
  if (!pessoas.length) { ui.notifications.warn("Você não tem um aluno vivo."); return null; }
  const r = await perguntar(titulo, "dialogo-vitima", { pessoas }, "Continuar", "fa-solid fa-user");
  return r ? game.actors.get(r.pessoa) : null;
}

async function rolarIniciativa() {
  const lances = [], rolls = [];
  for (const a of vivos().filter(deJogador)) {
    const roll = await new Roll("1d20").evaluate();
    rolls.push(roll);
    lances.push({ id: a.id, total: roll.total + a.system.atributoAtual("social"), dado: roll.total, desespero: a.system.desespero.value });
  }
  if (vivos().some(a => !deJogador(a))) {
    const roll = await new Roll("1d20").evaluate();
    rolls.push(roll);
    lances.push({ id: ELENCO, total: roll.total + 2, dado: roll.total, desespero: 0 });
  }
  if (!lances.length) return ui.notifications.warn("Não há alunos vivos para rolar.");
  lances.sort((a, b) => b.total - a.total || b.desespero - a.desespero);
  await mesa.mudar(e => { e.ordem = lances.map(({ id, total }) => ({ id, total })); e.vez = -1; e.fala = null; e.maos = []; });
  await ChatMessage.create({
    rolls, sound: CONFIG.sounds.dice,
    content: await compat.renderTemplate(`${CAMINHO}/cartao-ordem.hbs`, { lances: lances.map(l => ({ ...l, nome: nomeDe(l.id) })) })
  });
}

/**
 * Disputa coberta entre dois personagens: ler alguém, interrogar ou insistir num pedido.
 * Só o narrador vê os números. Cada lado recebe apenas o que o resultado permite saber.
 */
async function disputar() {
  const pessoas = vivos().map(a => ({ id: a.id, nome: a.name }));
  if (pessoas.length < 2) return ui.notifications.warn("É preciso haver dois alunos vivos.");
  const r = await perguntar("Disputa em segredo", "dialogo-disputa", { pessoas }, "Rolar em segredo", "fa-solid fa-user-secret");
  if (!r) return;
  const defende = game.actors.get(r.defende), ataca = game.actors.get(r.ataca);
  if (defende === ataca) return ui.notifications.warn("Escolha duas pessoas diferentes.");
  const insiste = r.tipo === "insistir", le = r.tipo === "ler";
  if (le && mesa.estado.lidos.includes(defende.id)) return ui.notifications.warn(`Alguém já tentou ler ${defende.name} nesta cena. Só na próxima cena. Quando a cena mudar, use “Nova cena” na aba Capítulo ou troque o lugar no Palco.`);
  if (insiste && !r.gratis) {
    if (ataca.system.esperanca.value < 1) return ui.notifications.warn(`${ataca.name} não tem Esperança para insistir.`);
    await mudarEsperanca(ataca, -1);
  }
  const d = await rolarSimples(defende, r.comDefesa, r.extraDefende);
  const a = await rolarSimples(ataca, r.comAtaque, r.extraAtaca);
  const fim = disputaCoberta(d.total, a.total);
  if (le) await mesa.mudar(e => { if (!e.lidos.includes(defende.id)) e.lidos.push(defende.id); });
  await avisar("Disputa (só o narrador vê)", `${defende.name}, com ${PERICIAS[r.comDefesa].nome}: ${d.total}. ${ataca.name}, com ${PERICIAS[r.comAtaque].nome}: ${a.total}.`, { para: narradores() });

  if (insiste) {
    await avisar("Eu insisto", `${ataca.name} insiste num pedido a ${defende.name}. ${defende.name} vai responder.`, { ator: ataca });
    await avisar("Sua resposta", {
      defesa: "Você venceu. Responda o que quiser: verdade, mentira ou silêncio.",
      leve: "Você perdeu por pouco. Responda algo verdadeiro, mesmo que pequeno e incompleto.",
      forte: "Você perdeu por 5 ou mais. Responda a verdade, completa, para aquela pergunta."
    }[fim], { para: donosDe(defende) });
    if (fim === "forte") await avisar("Você percebe", `A resposta de ${defende.name} é verdadeira e completa.`, { para: donosDe(ataca) });
    return;
  }
  const frase = {
    defesa: "Parece sincero. Pode ser verdade ou uma boa mentira.",
    leve: `Algo não encaixa. ${defende.name} mostra um sinal: uma pausa, um olhar. Pode ser mentira ou nervosismo.`,
    forte: `Algo não encaixa, e ${ataca.name} sabe onde.`
  }[fim];
  // Só quem tentou ler fica sabendo. Quem vai mal não percebe nada, nem que havia algo.
  if (le) {
    const lido = { defesa: "Você não notou nada.", leve: frase, forte: `${frase} Pergunte: “De que parte você quer fugir?” A resposta é verdadeira.` }[fim];
    if (fim === "forte") await avisar("Você foi lido", `${ataca.name} percebeu onde a sua história falha e vai perguntar de que parte você quer fugir. Responda a verdade.`, { para: donosDe(defende) });
    return avisar(`${ataca.name} observa ${defende.name}`, lido, { para: donosDe(ataca) });
  }
  if (fim !== "defesa") await defende.update({ "system.condicoes.suspeito": true });
  const efeito = {
    defesa: `${ataca.name} acredita, até surgir uma prova contra.`,
    leve: `${ataca.name} decide se acredita. ${defende.name} fica Suspeito.`,
    forte: `${defende.name} fica Suspeito e precisa dar um detalhe verdadeiro sobre aquela noite, à sua escolha.`
  }[fim];
  return avisar("Interrogatório", `${frase} ${efeito}`);
}

const limpoDoCaso = () => {
  const { arquivo, temas, temaAtual, ordem, vez, fala, maos, duelos, perguntas, avisados, provas, votacao, votos, acoes } = ESTADO_INICIAL();
  return { arquivo, temas, temaAtual, ordem, vez, fala, maos, duelos, perguntas, avisados, provas, votacao, votos, acoes };
};

const noiteVazia = () => ({ ...Object.fromEntries(Object.keys(HORARIOS).map(h => [h, { onde: "", fazendo: "", com: "" }])), caixa: "", enviado: false });

async function proximoCapitulo() {
  if (!await confirmar("Próximo capítulo", "Avançar o capítulo? O caso e os cartões da Noite são zerados. Quem está vivo ganha 1 avanço, ou 2 com três marcos, recupera toda a Vida e volta a ter pelo menos 3 de Esperança. Dons e alívios são renovados.")) return;
  await mesa.mudar(e => { e.capitulo += 1; e.fase = "cotidiano"; Object.assign(e, limpoDoCaso(), { exisal: false, ordemDaNoite: [], tensao: LIMITES.tensaoInicial, holofote: {} }); });
  const linhas = [];
  for (const a of alunos()) {
    const s = a.system, ganhos = avancosDoCapitulo(Object.values(s.marcos).filter(Boolean).length);
    await a.update(s.vivo ? {
      "system.esperanca.value": Math.max(s.esperanca.value, LIMITES.esperancaInicial), "system.avancos": s.avancos + ganhos,
      "system.marcos": Object.fromEntries(Object.keys(MARCOS).map(k => [k, false])),
      "system.vida.value": null, "system.condicoes.suspeito": false, "system.condicoes.inconsciente": false,
      "system.alivio": { usado: 0, formas: [] }, "system.cenas": 0, "system.complicacoes": 0, "system.livres": 0, "system.noite": noiteVazia()
    } : { "system.monokub.pontos": Math.max(s.monokub.pontos, LIMITES.pontosMonokubInicio), "system.monokub.usos": [] });
    if (s.vivo) linhas.push(`${a.name}: ${ganhos}`);
    const usados = a.items.filter(i => i.type === "dom" && i.system.usado).map(i => ({ _id: i.id, "system.usado": false }));
    if (usados.length) await a.updateEmbeddedDocuments("Item", usados);
  }
  if (linhas.length) await avisar(`Capítulo ${mesa.estado.capitulo}`, `Avanços ganhos. ${linhas.join("; ")}. Cada avanço precisa de uma frase sobre o que a pessoa viveu. Revejam também o Mapa de Desejos.`);
}

/** Ações que só o narrador usa. Ficam separadas para que a conferência seja feita num lugar só. */
const SO_NARRADOR = {
  fase(alvo) { return mudarFase(alvo.dataset.fase); },
  verdade(alvo) { const n = Number(alvo.dataset.n); return mesa.mudar(e => { e.verdades = e.verdades === n ? n - 1 : n; }); },
  proximoCapitulo,
  /** Uma cena nova: quem já foi lido pode ser lido outra vez. */
  novaCena() { return mesa.mudar(e => { e.lidos = []; }); },
  async novaSessao() {
    for (const a of alunos()) if (a.system.cenas || a.system.complicacoes) await a.update({ "system.cenas": 0, "system.complicacoes": 0 });
    await mesa.mudar(e => { Object.assign(e, { tensao: LIMITES.tensaoInicial, holofote: {}, lidos: [] }); });
    ui.notifications.info("Nova sessão: Tensão em 2, holofote zerado, e cada pessoa pode ganhar Esperança com cenas e complicações outra vez.");
  },
  acao(alvo) {
    const { id, n } = alvo.dataset;
    return mesa.mudar(e => { e.acoes[id] = e.acoes[id] === Number(n) ? Number(n) - 1 : Number(n); });
  },
  publicar() { return mesa.mudar(e => { e.arquivo.publicado = !e.arquivo.publicado; }); },
  tensao(alvo) { return mesa.mudar(e => { e.tensao = limitar(alvo.dataset.n ?? e.tensao + Number(alvo.dataset.muda), 0, LIMITES.tensaoMax); }); },
  holofote(alvo) {
    const { id, muda } = alvo.dataset;
    return mesa.mudar(e => { e.holofote[id] = Math.max(0, (e.holofote[id] ?? 0) + Number(muda)); });
  },
  /** A ordem das cenas da Noite é sorteada, para ninguém adivinhar qual foi a do crime. */
  ordemDaNoite() {
    // Quem marcou "Sem cena" não entra na fila.
    const ids = vivos().filter(a => deJogador(a) && a.system.noite.caixa !== "sem").map(a => a.id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    return mesa.mudar(e => { e.ordemDaNoite = ids; });
  },
  async reabrirCartoes() { for (const a of vivos()) if (a.system.noite.enviado) await a.update({ "system.noite.enviado": false }); },
  async acertou() {
    if (!await confirmar("A turma acertou", "Dar 1 de Esperança e 3 Monocoins a cada personagem de jogador que está vivo?")) return;
    for (const a of vivos().filter(deJogador)) await a.update({ "system.esperanca.value": limitar(a.system.esperanca.value + 1, 0, LIMITES.esperancaMax), "system.moedas": a.system.moedas + 3 });
    return avisar("A turma acertou", "Cada pessoa viva ganha 1 de Esperança e 3 Monocoins.");
  },
  disputa: disputar,
  iniciativa: rolarIniciativa,
  async novoTema() {
    const r = await perguntar("Novo tema de debate", "dialogo-texto", { rotulo: "Qual é a pergunta?", dica: "Uma pergunta por debate. Exemplo: de quem é o pó branco?" }, "Criar", "fa-solid fa-plus");
    if (r?.texto) return mesa.mudar(e => { e.temas.push({ id: foundry.utils.randomID(), nome: texto(r.texto), conclusao: "", encerrado: false, fora: [], cortes: [] }); });
  },
  apagarTema(alvo) { return mesa.mudar(e => { e.temas = e.temas.filter(t => t.id !== alvo.dataset.id); if (e.temaAtual === alvo.dataset.id) Object.assign(e, { temaAtual: null, fala: null, maos: [] }); }); },
  async debater(alvo) {
    if (!mesa.estado.ordem.length) return ui.notifications.warn("Role a iniciativa antes de começar um debate.");
    await mesa.mudar(e => {
      const t = e.temas.find(x => x.id === alvo.dataset.id);
      Object.assign(t, { encerrado: false, fora: [], cortes: [] });
      Object.assign(e, { temaAtual: t.id, vez: -1, maos: [], fala: null });
      avancar(e);
    });
    const e = mesa.estado;
    return avisar("Debate Sem Fim", `${e.temas.find(t => t.id === e.temaAtual).nome} ${nomeDe(e.fala?.id)} começa.`);
  },
  proxima() { return mesa.mudar(avancar); },
  maisTempo() { return mesa.mudar(e => { if (!e.fala) return false; e.fala.fim = Math.max(e.fala.fim, agora()) + 30000; }); },
  /** A fala não acrescentou nada: +1 de Desespero e fora deste tema. A primeira vez de cada pessoa é só um aviso. */
  async vazio() {
    let id = null, aviso = false;
    await mesa.mudar(e => {
      if (!e.fala) return false;
      id = e.fala.id;
      if (!e.avisados.includes(id)) { e.avisados.push(id); aviso = true; avancar(e); return; }
      e.temas.find(t => t.id === e.temaAtual).fora.push(id);
      avancar(e);
    });
    const ator = game.actors.get(id);
    if (!id) return;
    if (aviso) return avisar("Aviso de ponto vazio", `A fala de ${nomeDe(id)} não acrescentou nada. Na próxima, a pessoa ganha 1 de Desespero e fica fora do tema.`);
    await avisar("Ponto vazio", `${nomeDe(id)} não acrescentou nada ao debate${ator ? ", ganha 1 de Desespero" : ""} e só volta a falar no próximo tema.`);
    if (ator) await mudarDesespero(ator, 1);
  },
  async encerrarTema() {
    const r = await perguntar("Encerrar o debate", "dialogo-texto", { rotulo: "Qual foi a conclusão da turma?", dica: "Escreva o que a turma acha, mesmo que esteja errado. Não confirme nada." }, "Encerrar", "fa-solid fa-flag-checkered");
    if (!r) return;
    return mesa.mudar(e => {
      const t = e.temas.find(x => x.id === e.temaAtual);
      if (t) Object.assign(t, { conclusao: texto(r.texto), encerrado: true });
      Object.assign(e, { temaAtual: null, fala: null, maos: [], vez: -1 });
    });
  },
  votacao(alvo) {
    const para = alvo.dataset.para;
    return mesa.mudar(e => { e.votacao = para; if (para === "aberta") e.votos = {}; });
  },
  async limparCaso() {
    if (await confirmar("Novo caso", "Zerar ações, Arquivo Monokuma, temas, balas na mesa, duelos e votos?")) return mesa.mudar(e => { Object.assign(e, limpoDoCaso()); });
  },
  sortear(alvo) { return avisar(SORTEIOS[alvo.dataset.tipo], sortearDe(alvo.dataset.tipo), { para: [game.user.id] }); },
  async ambiente() { (await Actor.create(gerarAmbiente())).sheet.render(true); },
  importar() { return importarConteudo(); }
};
const protegidas = Object.fromEntries(Object.entries(SO_NARRADOR).map(([nome, fn]) => [nome, (_e, alvo) => (game.user.isGM ? fn(alvo) : undefined)]));

export class Painel extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "us-painel", classes: ["danganronpa-rpg", "us-painel"], tag: "div",
    window: { title: "Painel do Jogo da Matança", icon: "fa-solid fa-scale-balanced", resizable: true }, position: { width: 700, height: 760 },
    actions: {
      ...protegidas,
      voz() { return game.danganronpa.voz.abrir(); },
      aba(_e, alvo) { this.abaAtual = alvo.dataset.aba; return this.render(); },
      async mao() { const a = await quemAge("Quem levanta a mão?"); if (a) return mesa.pedir("mao", { ator: a.id }); },
      passar() {
        const id = mesa.estado.fala?.id;
        if (id) return game.user.isGM ? mesa.mudar(avancar) : mesa.pedir("passar", { ator: id });
      },
      async cortar() {
        const a = await quemAge("Quem corta?", x => x.items.some(i => i.type === "prova"));
        if (!a) return;
        const balas = a.items.filter(i => i.type === "prova");
        if (!balas.length) return ui.notifications.warn(`${a.name} não tem nenhuma Bala da Verdade.`);
        const r = await perguntar("Qual Bala da Verdade?", "dialogo-balas", { balas: balas.map(b => ({ id: b.id, nome: b.name, incompleta: !b.system.completa })) }, "Escolher", "fa-solid fa-crosshairs");
        if (r?.prova) return cortarCom(a, a.items.get(r.prova));
      },
      async duelo() {
        const a = await quemAge("Quem desafia?");
        if (!a) return;
        const pessoas = vivos().filter(x => x !== a).map(x => ({ id: x.id, nome: x.name }));
        const r = await perguntar(`${a.name} pede um duelo`, "dialogo-vitima", { pessoas, rotulo: "Contra quem?" }, "Desafiar", "fa-solid fa-khanda");
        if (r) return mesa.pedir("duelo", { ator: a.id, alvo: r.pessoa });
      },
      async monokuma() {
        const a = await quemAge("Quem pergunta?");
        if (!a) return;
        const r = await perguntar("Perguntar ao Monokuma", "dialogo-texto", { rotulo: "Sua pergunta", dica: "Ele só responde sobre regras e funcionamento do mapa. Se for direta demais, ele se recusa e a pergunta é gasta." }, "Perguntar", "fa-solid fa-question");
        if (r?.texto) return mesa.pedir("monokuma", { ator: a.id, texto: r.texto });
      }
    }
  };
  static PARTS = { painel: { template: `${CAMINHO}/painel.hbs`, scrollable: [""] } };
  abaAtual = null;

  async _prepareContext() {
    const e = mesa.estado, narra = game.user.isGM;
    // A turma não vê que um crime está sendo combinado ou encenado.
    if (!narra && FASES[e.fase].grupo === ESCONDIDO) e.fase = "noite";
    const pontos = (v, m) => Array.from({ length: m }, (_, i) => ({ n: i + 1, cheio: i < v }));
    const abas = { capitulo: "Capítulo", investigacao: "Investigação", julgamento: "Julgamento", ...(narra ? { narrador: "Narrador" } : {}) };
    // Sem escolha, abre na aba da fase em que a mesa está.
    const daFase = { descoberta: "investigacao", investigacao: "investigacao", julgamento: "julgamento" }[e.fase] ?? "capitulo";
    const aba = abas[this.abaAtual] ? this.abaAtual : daFase;
    this.abaVisivel = aba;
    const grupos = {};
    for (const [id, f] of Object.entries(FASES)) if (narra || f.grupo !== ESCONDIDO) (grupos[f.grupo] ??= { nome: f.grupo, fases: [] }).fases.push({ id, nome: f.nome, ativa: id === e.fase });
    const jogam = vivos().filter(deJogador), maximo = acoesPorJogador(jogam.length);
    const tema = e.temas.find(t => t.id === e.temaAtual), eu = meuAluno();
    const r = apurar(e.votos);
    const fala = e.fala && { ...e.fala, nome: nomeDe(e.fala.id), img: game.actors.get(e.fala.id)?.img, minha: narra || game.actors.get(e.fala.id)?.isOwner,
      como: e.fala.tipo === "corte" ? (e.fala.lado === "favor" ? `É isso mesmo! Com: ${e.fala.prova}` : `Isso está errado! Com: ${e.fala.prova}`) : e.fala.tipo === "mao" ? "Levantou a mão" : "Na sua vez" };
    return {
      narra, e, fase: FASES[e.fase], grupos: Object.values(grupos), verdades: pontos(e.verdades, 5),
      abas: Object.entries(abas).map(([id, nome]) => ({ id, nome, ativa: id === aba })), [aba]: true,
      tensao: Array.from({ length: LIMITES.tensaoMax + 1 }, (_, n) => ({ n, ativa: n === e.tensao })), conselho: conselhoDaTensao(e.tensao),
      turma: narra ? vivos().map(a => {
        const s = a.system;
        return {
          id: a.id, nome: a.name, vida: `${s.vida.value}/${s.vida.max}`, atencao: s.atencao, instinto: s.instinto, movimento: s.movimento, desespero: s.desespero.value, esperanca: s.esperanca.value,
          condicoes: Object.entries(CONDICOES).filter(([k]) => s.condicoes[k]).map(([, c]) => c.nome).join(", "), holofote: e.holofote[a.id] ?? 0
        };
      }) : [],
      noite: narra ? cartoesDaNoite(e, jogam) : null,
      // Um ponto a mais, para o capítulo com dois corpos.
      maximo, maximoDobro: maximo + 1, acoes: jogam.map(a => ({ id: a.id, nome: a.name, usadas: e.acoes[a.id] ?? 0, pontos: pontos(e.acoes[a.id] ?? 0, maximo + 1) })),
      mostraArquivo: narra || e.arquivo.publicado,
      arquivo: [["vitima", "Vítima"], ["hora", "Hora aproximada"], ["local", "Onde o corpo foi achado"], ["causa", "Causa da morte"], ["detalhes", "Ferimentos e observações"]]
        .map(([id, nome]) => ({ id, nome, valor: e.arquivo[id] })).filter(c => narra || c.valor),
      ordem: e.ordem.map((o, i) => ({ ...o, nome: nomeDe(o.id), agora: e.fala?.tipo === "vez" && e.vez === i, fora: tema?.fora.includes(o.id), duelou: e.duelos.some(d => d.ataca === o.id || d.defende === o.id) })),
      rebobina: e.ordem.filter(o => o.id !== ELENCO).map(o => nomeDe(o.id))[0],
      temas: e.temas.map(t => ({ ...t, atual: t.id === e.temaAtual })), tema, fala,
      maos: e.maos.map(m => ({ nome: nomeDe(m.id), corte: m.tipo === "corte", prova: m.prova })),
      minhaMao: !!eu && e.maos.some(m => m.id === eu.id && m.tipo === "mao"), estouFora: !!eu && tema?.fora.includes(eu.id),
      duelos: e.duelos.map(d => `${nomeDe(d.ataca)} contra ${nomeDe(d.defende)}`),
      aberta: e.votacao === "aberta", revelada: e.votacao === "revelada", votaram: Object.keys(e.votos).length, eleitores: vivos().length,
      urnas: e.votacao === "aberta" ? vivos().filter(a => a.isOwner).map(a => ({
        id: a.id, nome: a.name, alvos: vivos().map(x => ({ id: x.id, nome: x.name, sel: e.votos[a.id] === x.id }))
      })) : [],
      resultado: r.ordem.map(([id, n]) => ({ nome: nomeDe(id), n })), escolhido: r.escolhido ? nomeDe(r.escolhido) : null, empate: r.empate,
      sorteios: Object.entries(SORTEIOS).map(([id, nome]) => ({ id, nome }))
    };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    for (const s of this.element.querySelectorAll("select[data-eleitor]")) {
      s.addEventListener("change", () => s.value && mesa.pedir("votar", { ator: s.dataset.eleitor, alvo: s.value }));
    }
    if (game.user.isGM) for (const c of this.element.querySelectorAll("[data-arquivo]")) {
      c.addEventListener("change", () => mesa.mudar(e => { e.arquivo[c.dataset.arquivo] = texto(c.value, 600); }));
    }
    this.#contar();
  }
  _onClose(options) { clearInterval(this.contagem); super._onClose(options); }

  /** O tempo de fala corre igual para todos, pela hora do servidor. Ao zerar, só avisa. */
  #contar() {
    clearInterval(this.contagem);
    const el = this.element.querySelector("[data-fim]");
    if (!el) return;
    const mostrar = () => {
      const s = Math.max(0, Math.ceil((Number(el.dataset.fim) - agora()) / 1000));
      el.textContent = s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : "Tempo!";
      el.classList.toggle("acabou", !s);
      if (!s) clearInterval(this.contagem);
    };
    mostrar();
    this.contagem = setInterval(mostrar, 500);
  }
}

/** Os cartões lado a lado, por horário, para ver quem estava perto de quem. */
function cartoesDaNoite(e, jogam) {
  const enviados = jogam.filter(a => a.system.noite.enviado);
  return {
    faltam: jogam.filter(a => !a.system.noite.enviado).map(a => a.name).join(", "),
    horarios: enviados.length ? Object.entries(HORARIOS).map(([h, nome]) => ({ nome, linhas: enviados.map(a => ({ nome: a.name, ...a.system.noite[h] })) })) : [],
    caixas: enviados.map(a => ({ nome: a.name, caixa: CAIXAS_DA_NOITE[a.system.noite.caixa]?.nome ?? "Nenhuma caixa" })),
    ordem: e.ordemDaNoite.map(nomeDe).join(", ")
  };
}

async function mudarFase(fase) {
  if (mesa.estado.fase === fase) return;
  await mesa.mudar(e => { e.fase = fase; });
  if (painel) painel.abaAtual = null;
  // O planejamento e o crime não são anunciados à turma.
  if (FASES[fase].grupo === ESCONDIDO) return painel?.render();
  await avisar(`Capítulo ${mesa.estado.capitulo}: ${FASES[fase].nome}`, FASES[fase].dica);
  return painel?.render();
}

let painel = null;
/** Vida e cartões vêm das fichas. Só redesenha as abas que os mostram e que não têm texto por salvar. */
export const atualizarPainel = foundry.utils.debounce(() => {
  if (painel?.rendered && game.user.isGM && ["capitulo", "narrador"].includes(painel.abaVisivel)) painel.render();
}, 150);
export function abrirPainel() {
  painel ??= new Painel();
  return painel.render(true);
}
