import { ID, PILARES, TIPOS_PISTA, TIPOS_PRESENTE, compat } from "./config.mjs";
import { PISTA_BASE } from "./regras.mjs";

/** Dons, presentes e sorteios tirados do livro por ferramentas/montar.mjs. Carregados ao abrir o mundo. */
export const conteudo = { dons: [], presentes: [], loja: [], precos: [], eventos: [], surpresas: [], aleatorias: [], motivos: [], monokuma: [], perguntas: [] };
export async function carregarConteudo() {
  const r = await fetch(`systems/${ID}/conteudo.json`);
  if (r.ok) Object.assign(conteudo, await r.json());
}

const PESSOA = {
  talento: ["Relojoeiro", "Dubladora", "Confeiteiro", "Escaladora", "Enxadrista às Cegas", "Restaurador de Quadros", "Meteorologista", "Ilusionista", "Perfumista", "Árbitro", "Apicultora", "Calígrafa", "Socorrista", "Cartógrafo", "Marceneira", "Estatístico", "Dançarina de Salão", "Radioamador", "Figurinista", "Negociadora", "Botânico", "Maquiadora de Efeitos", "Arquivista", "Percussionista"],
  fachada: ["Ri de tudo, até do que assusta", "Organiza a vida de todo mundo, menos a própria", "Fala pouco e anota muito", "Trata cada conversa como competição", "Promete proteger quem acabou de conhecer", "Corrige os outros por reflexo", "Dorme em qualquer lugar, a qualquer hora", "Conta histórias boas demais para serem verdade", "Pede desculpa antes de falar", "Finge que não se importa com ninguém", "Elogia sempre com uma farpa no meio", "Sabe o nome e o aniversário de todos", "Cozinha quando está com medo", "Responde pergunta com pergunta"],
  segredo: ["O talento é de outra pessoa; você assumiu o lugar dela", "Você já conhecia alguém daqui e os dois fingem que não", "Uma pessoa se feriu por um erro seu e ninguém soube", "Você recebeu uma carta avisando desta escola e veio mesmo assim", "Você perdeu o talento há meses e disfarça", "Você vendeu informações sobre um colega", "Você acorda em lugares onde não se lembra de ter ido", "Você prometeu a alguém lá fora que voltaria a qualquer custo", "Você reconhece a voz do Monokuma", "Você escondeu um objeto antes de todos acordarem", "Sua família trabalhou na construção desta escola", "Você já sobreviveu a algo parecido"],
  sonho: ["Ser perdoado por um irmão", "Terminar a obra que deixou pela metade", "Provar que mereceu a vaga", "Abrir um lugar com o próprio nome na porta", "Descobrir quem mandou o convite", "Viver um dia inteiro sem ser Ultimate de nada", "Dar a volta ao mundo sem avião", "Contar a verdade para a pessoa certa", "Voltar para o palco uma última vez", "Dar uma casa para a avó", "Ver o mar com um amigo de infância", "Ganhar de alguém que nunca perdeu"]
};

export const SORTEIOS = {
  eventos: "Evento", perguntas: "Pergunta", presentes: "Presente", motivos: "Motivo", surpresas: "Surpresa da Noite", monokuma: "Movimento do Monokuma", segredo: "Segredo"
};
/** Cada linha do livro como texto corrido, para o chat e para as tabelas. */
const EM_TEXTO = {
  eventos: e => `${e.nome}. ${e.texto}. Desafio: ${e.desafio}. Prêmio: ${e.premio}.`,
  presentes: p => `${p.nome} (${p.tipo}). ${p.uso}.`,
  aleatorias: a => `${a.ficou}. ${a.entrega}.`
};
const emTexto = tipo => conteudo[tipo].map(EM_TEXTO[tipo] ?? String);
/** O livro diz "Conforto"; a ficha guarda "conforto". */
const tipoDePresente = nome => Object.keys(TIPOS_PRESENTE).find(k => TIPOS_PRESENTE[k] === nome) ?? "";
export const dadosDoPresente = p => ({ name: p.nome, type: "objeto", system: { uso: p.uso, tipo: tipoDePresente(p.tipo), descricao: "Presente da Máquina MonoMono" } });

const AMBIENTE = {
  lugar: ["Estufa", "Biblioteca circular", "Cozinha industrial", "Piscina coberta", "Sala de máquinas", "Teatro pequeno", "Enfermaria", "Observatório", "Lavanderia", "Ateliê", "Ginásio", "Sala de química", "Sala de música", "Arquivo", "Refeitório", "Terraço gradeado"],
  torcao: ["onde tudo está em miniatura", "com móveis parafusados no teto", "que alguém limpa toda noite", "dividida ao meio por um vidro", "com uma cadeira para cada aluno, menos uma", "que cheira à infância de alguém", "com retratos da turma, pintados há anos", "que parece maior do lado de dentro", "onde nada faz eco", "com uma câmera a mais do que deveria"],
  visao: ["Luz verde, baixa, vinda do chão", "Poeira em tudo, menos numa prateleira", "Cortinas pesadas sem janela atrás", "Lâmpadas que piscam quando alguém passa", "Azulejos brancos, um deles recém-trocado", "Marcas de mobília arrastada", "Uma parede coberta de bilhetes em branco"],
  som: ["Um zumbido que para quando todos se calam", "Água correndo atrás da parede", "Música de caixinha, uma nota errada", "Passos no andar de cima, onde não há andar", "Ventilador batendo em algo", "Silêncio de algodão"],
  cheiro: ["Cloro e laranja", "Papel velho", "Açúcar queimado", "Terra molhada", "Verniz fresco", "Remédio doce", "Fumaça fria"],
  tato: ["O corrimão está pegajoso", "A maçaneta está gelada, mesmo de dia", "O chão vibra de leve", "O ar é úmido e gruda na pele", "Uma cadeira ainda está morna", "As paredes são acolchoadas"],
  paladar: ["Gosto de metal no ar", "Poeira doce na língua", "Um amargo de remédio", "Sal, como perto do mar", "Nada: nem a água tem gosto aqui", "Hortelã, forte demais"],
  rotina: ["A turma vem aqui para evitar conversas difíceis", "Dois alunos disputam este lugar todo dia", "É onde se lavam a louça e as mágoas", "Alguém sempre chega antes dos outros", "Serve de ponto de encontro antes do horário noturno", "Todos dizem que não gostam daqui; todos voltam"],
  conforto: ["Quem gosta de silêncio", "Quem sente falta de casa", "Quem precisa ocupar as mãos", "Quem gosta de música", "Quem quer ficar sozinho sem estar longe"],
  funcionamento: ["Tranca sozinho às 22h", "As luzes apagam depois de dez minutos sem movimento", "Os aspersores ligam às 22h30", "O elevador só desce depois das 7h", "A ventilação liga a cada hora cheia", "A porta registra a última pessoa que entrou"],
  perigo: ["A porta só abre por fora", "Há altura suficiente para uma queda ruim", "Produtos de limpeza sem rótulo", "A fiação está exposta atrás do painel", "O piso cede num canto", "A temperatura cai muito à noite", "As ferramentas não são contadas"],
  segredo: ["Uma passagem estreita leva ao corredor de serviço", "A câmera daqui está desligada há dias", "Monokuma evita este lugar", "Atrás da parede há um quarto igual ao de um aluno", "Alguém viveu aqui antes da turma", "Os quadros escondem uma sequência de números", "Uma das janelas é uma tela"],
  gancho: ["O que falta aqui, que deveria estar?", "Quem da turma se sente em casa neste lugar, e por quê?", "Que lembrança este cheiro traz para você?", "O que você faria aqui se ninguém estivesse olhando?", "O que mudou desde a última vez que você veio?"],
  mudanca: ["Depois do crime, o cheiro não sai", "No próximo capítulo, há uma porta nova", "Quando descobrirem o segredo, Monokuma sela o lugar", "A cada capítulo, um objeto some daqui", "Vira memorial se alguém querido se for"]
};

const sortear = lista => lista[Math.floor(Math.random() * lista.length)];
export const sortearDe = tipo => sortear(tipo === "segredo" ? PESSOA.segredo : emTexto(tipo));
export const sortearPersonagem = () => ({ talento: `Ultimate ${sortear(PESSOA.talento)}`, fachada: sortear(PESSOA.fachada), segredo: sortear(PESSOA.segredo), sonho: sortear(PESSOA.sonho) });

/** Dados de um novo Local, pronto para Actor.create. */
export function gerarAmbiente() {
  const { lugar, torcao, ...resto } = AMBIENTE, nome = sortear(lugar);
  const campos = Object.fromEntries(Object.entries(resto).map(([k, lista]) => [k, sortear(lista)]));
  return { name: nome, type: "local", system: { conceito: `${nome} ${sortear(torcao)}`, ...campos } };
}

/** A dificuldade final de cada pista, já com o que o culpado conseguiu esconder. */
export function dificuldadesDoPlano(s) {
  const pistas = [
    { tipo: "decisiva", dt: PISTA_BASE.decisiva + s.acobertamento.ajuste, nota: `No pilar ${PILARES[s.pilarDecisiva]}` },
    { tipo: "intermediaria", dt: PISTA_BASE.intermediaria + s.meio.ajuste, nota: "Mostra como ou quando e corta metade dos suspeitos" },
    { tipo: "aleatoria", dt: PISTA_BASE.aleatoria + s.oportunidade.ajuste, nota: conteudo.aleatorias[s.aleatoria - 1]?.ficou ?? "Falta rolar o d12" },
    { tipo: "motivo", dt: PISTA_BASE.motivo, nota: "Por que esta vítima?" }
  ];
  if (s.gestoResultado !== "nao") pistas.push({ tipo: "vitima", dt: s.gestoResultado === "clara" ? 12 : 16, nota: s.gesto || "O último gesto" });
  return pistas.map(p => ({ ...p, nome: TIPOS_PISTA[p.tipo] }));
}

/** Cria as pistas do caso numa pasta que só o narrador vê, com a dificuldade pronta e o texto por escrever. */
export async function criarPistasDoCaso(plano) {
  if (plano.system.criado && !await foundry.applications.api.DialogV2.confirm({
    window: { title: "Criar de novo?" }, rejectClose: false, content: "<p>As pistas deste Plano já foram criadas. Criar outro conjunto?</p>"
  })) return;
  const nome = `Caso do capítulo ${game.danganronpa.mesa.estado.capitulo}`;
  const pasta = game.folders.find(p => p.type === "Item" && p.name === nome) ?? await Folder.create({ name: nome, type: "Item" });
  const sorte = conteudo.aleatorias[plano.system.aleatoria - 1];
  await Item.createDocuments(dificuldadesDoPlano(plano.system).map(p => ({
    name: `Pista: ${p.nome}`, type: "prova", folder: pasta.id, img: "icons/svg/eye.svg",
    system: { tipo: p.tipo, dificuldade: p.dt, verdade: p.tipo === "aleatoria" && sorte ? `${p.nota}. ${sorte.entrega}.` : `${p.nota}.` }
  })));
  await plano.update({ "system.criado": true });
  ui.notifications.info(`Pistas criadas na pasta "${nome}". Escreva o que cada uma mostra e arraste para os locais.`);
}

const TITULO = "Danganronpa RPG: livro de regras";

/** O livro vira um Diário com uma página por capítulo, e as ligações entre capítulos funcionam. */
async function importarLivro() {
  if (game.journal.getName(TITULO)) return;
  const resposta = await fetch(`systems/${ID}/livro.json`);
  if (!resposta.ok) return ui.notifications.error("Não encontrei o arquivo do livro de regras.");
  const paginas = await resposta.json();
  const livro = await JournalEntry.create({ name: TITULO, ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER } });
  const criadas = await livro.createEmbeddedDocuments("JournalEntryPage", paginas.map((p, i) => ({
    name: p.titulo, type: "text", sort: (i + 1) * 100000, text: { content: p.html, format: 1 },
    // Os capítulos do narrador ficam escondidos; o resto a mesa toda lê.
    ownership: { default: p.narrador ? CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE : CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER }
  })));
  const endereco = Object.fromEntries(paginas.map((p, i) => [p.arquivo, criadas[i].uuid]));
  await livro.updateEmbeddedDocuments("JournalEntryPage", paginas.map((p, i) => ({
    _id: criadas[i].id, "text.content": p.html.replace(/\{\{([\w-]+\.md)\|([^}]+)\}\}/g, (_t, arquivo, texto) => `@UUID[${endereco[arquivo]}]{${texto}}`)
  })));
}

/** Cria no mundo o livro, os dons e as tabelas. Não duplica o que já existe. */
export async function importarConteudo({ perguntarAntes = false } = {}) {
  if (!game.user.isGM) return;
  if (perguntarAntes) {
    const sim = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Danganronpa RPG" }, rejectClose: false,
      content: "<p>Criar neste mundo o livro de regras, os dons e as tabelas de sorteio?</p><p>Você também pode fazer isso depois, na aba Narrador do Painel.</p>"
    });
    await game.settings.set(ID, "importado", true);
    if (!sim) return;
  }
  await importarLivro();
  const pasta = async (name, type) => game.folders.find(p => p.type === type && p.name === name) ?? Folder.create({ name, type });
  const faltam = conteudo.dons.filter(d => !game.items.find(i => i.type === "dom" && i.name === d.nome));
  if (faltam.length) {
    const folder = (await pasta("Dons", "Item")).id;
    await Item.createDocuments(faltam.map(({ nome, ...system }) => ({ name: nome, type: "dom", folder, system, ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER } })));
  }
  const tabelas = Object.entries({
    "Máquina MonoMono": emTexto("presentes"), "Motivos": emTexto("motivos"), "Movimentos do Monokuma": emTexto("monokuma"), "Pista aleatória": emTexto("aleatorias"),
    "Eventos": emTexto("eventos"), "Surpresas da Noite": emTexto("surpresas"), "Cem perguntas": emTexto("perguntas"),
    "Fachadas": PESSOA.fachada, "Segredos": PESSOA.segredo, "Sonhos": PESSOA.sonho
  }).filter(([nome]) => !game.tables.getName(nome));
  if (tabelas.length) {
    const folder = (await pasta("Danganronpa RPG", "RollTable")).id;
    await RollTable.createDocuments(tabelas.map(([name, linhas]) => ({
      name, folder, formula: `1d${linhas.length}`,
      results: linhas.map((t, i) => ({ type: "text", [compat.v13 ? "description" : "text"]: t, range: [i + 1, i + 1], weight: 1 }))
    })));
  }
  await game.settings.set(ID, "importado", true);
  ui.notifications.info("Conteúdo pronto. O livro está na aba Diários e os dons, na aba Itens.");
}
