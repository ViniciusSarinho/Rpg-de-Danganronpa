export const ID = "danganronpa-rpg";
export const CAMINHO = `systems/${ID}/templates`;

export const ATRIBUTOS = {
  intuicao: { nome: "Intuição", icone: "fa-eye", dica: "Entender: máquinas, documentos, pistas, mentiras" },
  social: { nome: "Social", icone: "fa-comments", dica: "Mexer com as pessoas: amizade, mentira, liderança, pose" },
  resiliencia: { nome: "Resiliência", icone: "fa-shield-heart", dica: "O corpo: força, fôlego, dor, doença. Define a Vida" },
  destreza: { nome: "Destreza", icone: "fa-person-running", dica: "Rapidez e precisão. Define o Movimento e quem age primeiro" }
};

const p = (nome, atributo, dica) => ({ nome, atributo, dica });
export const PERICIAS = {
  investigacao: p("Investigação", "intuicao", "Vasculhar um lugar com calma"),
  percepcao: p("Percepção", "intuicao", "Notar algo na hora, sem procurar"),
  deducao: p("Dedução", "intuicao", "Ligar fatos e testar hipóteses"),
  lerPessoas: p("Ler Pessoas", "intuicao", "Perceber mentira, medo e intenção"),
  tecnologia: p("Tecnologia", "intuicao", "Entender e mexer em aparelhos"),
  medicina: p("Medicina e Ciências", "intuicao", "Corpo, venenos, química, primeiros socorros"),
  conhecimentos: p("Conhecimentos", "intuicao", "História, arte, leis, idiomas, documentos"),
  persuasao: p("Persuasão", "social", "Convencer com sinceridade e argumentos"),
  enganacao: p("Enganação", "social", "Fazer alguém acreditar no que não é verdade"),
  empatia: p("Empatia", "social", "Acolher e dar apoio emocional"),
  intimidacao: p("Intimidação", "social", "Pressionar pelo medo ou pela presença"),
  atuacao: p("Atuação", "social", "Representar, se disfarçar, imitar"),
  lideranca: p("Liderança", "social", "Organizar e mover um grupo"),
  compostura: p("Compostura", "social", "Controlar a si mesmo"),
  atletismo: p("Atletismo", "resiliencia", "Escalar, nadar, saltar"),
  luta: p("Luta", "resiliencia", "Brigar corpo a corpo"),
  potencia: p("Potência", "resiliencia", "Erguer, empurrar, quebrar"),
  vigor: p("Vigor", "resiliencia", "Aguentar dor, veneno, frio e sono"),
  obraPesada: p("Obra Pesada", "resiliencia", "Construir, demolir, usar ferramentas grandes"),
  furtividade: p("Furtividade", "destreza", "Se esconder e andar sem ser notado"),
  maoLeve: p("Mão Leve", "destreza", "Pegar, trocar ou plantar objetos"),
  acrobacia: p("Acrobacia", "destreza", "Equilíbrio, quedas, espaços apertados"),
  corrida: p("Corrida", "destreza", "Fugir, perseguir, chegar antes"),
  reflexos: p("Reflexos", "destreza", "Reagir na hora certa"),
  pontaria: p("Pontaria", "destreza", "Arremessar e acertar alvos"),
  trabalhoManual: p("Trabalho Manual", "destreza", "Fazer coisas pequenas e precisas")
};
export const NIVEIS_PERICIA = ["Sem treino", "Treinada", "Especialista"];

/** Cada condição tira 2 de um atributo enquanto durar. Inconsciente impede de agir. */
export const CONDICOES = {
  assustado: { nome: "Assustado", atributo: "intuicao" },
  suspeito: { nome: "Suspeito", atributo: "social" },
  ferido: { nome: "Ferido", atributo: "resiliencia" },
  exausto: { nome: "Exausto", atributo: "destreza" },
  inconsciente: { nome: "Inconsciente", atributo: null }
};
export const PENALIDADE_CONDICAO = -2;

export const FRASES = {
  talento: { nome: "Talento", dica: "Ultimate de quê? Soma +3 quando ajuda de verdade." },
  fachada: { nome: "Fachada", dica: "O que todos veem em você." },
  segredo: { nome: "Segredo", dica: "O que você esconde. Só você e o narrador leem." },
  sonho: { nome: "Sonho", dica: "O que você quer da vida. É o que faria você querer sair daqui." }
};

export const DOSSIE = {
  conforto: "O que acalma você quando tudo vai mal? (conforto)",
  medo: "Do que você tem medo de verdade?",
  espera: "Quem espera por você lá fora? Se ninguém, o que isso faz com você?",
  confianca: "O que faz você confiar em alguém?",
  perdao: "O que você não perdoa?",
  limite: "O que faria você pensar em matar?",
  cena: "Para o narrador: que tipo de cena você quer viver com este personagem?",
  descoberta: "Para o narrador: como você gostaria que o Segredo fosse descoberto, e por quem?"
};

export const TIPOS_DESESPERO = {
  medo: { nome: "Medo", sinal: "Confere a porta três vezes; se assusta com barulho", ajuda: "Companhia e um plano simples" },
  culpa: { nome: "Culpa", sinal: "Pede desculpa demais; evita um lugar ou uma pessoa", ajuda: "Contar a alguém e tentar reparar" },
  luto: { nome: "Luto", sinal: "Guarda um objeto; põe um prato a mais na mesa", ajuda: "Uma despedida feita com a turma" },
  paranoia: { nome: "Paranoia", sinal: "Anota horários; só come o que preparou", ajuda: "Um fato confirmado; alguém que abra o jogo" },
  isolamento: { nome: "Isolamento", sinal: "Responde com uma palavra; some das refeições", ajuda: "Ser procurado, sem motivo nenhum" },
  raiva: { nome: "Raiva", sinal: "Quebra coisas; acusa antes de pensar", ajuda: "Uma tarefa, um treino, uma conversa dura" }
};

export const COLAPSOS = [
  { id: "desmaio", nome: "Desmaio", texto: "O corpo desliga. Fica Inconsciente até o fim da cena e acorda Exausto." },
  { id: "explosao", nome: "Explosão", texto: "Diz ou quebra o que não devia, na frente de alguém." },
  { id: "fuga", nome: "Fuga", texto: "Sai correndo e para num lugar ruim, sozinho." },
  { id: "confissao", nome: "Confissão", texto: "Conta uma verdade, grande ou pequena." },
  { id: "silencio", nome: "Silêncio", texto: "Não fala até alguém vir até você." },
  { id: "acusacao", nome: "Acusação", texto: "Aponta alguém com toda a certeza do mundo. Essa pessoa fica Suspeita." },
  { id: "riso", nome: "Riso", texto: "Ri quando não devia. Quem estiver por perto ganha 1 de Desespero." },
  { id: "apego", nome: "Apego", texto: "Escolhe uma pessoa e não sai de perto dela até a próxima cena." }
];

/** Formas de aliviar. Cada uma vale uma vez por capítulo. */
export const ALIVIOS = {
  apoio: { nome: "Apoio de alguém", dica: "Quem apoia rola Empatia, DT 12", graus: { total: 3, sucesso: 2, parcial: 1, falha: 0 } },
  cuidar: { nome: "Cuidar de si", dica: "Seu conforto. Role Compostura, DT 12", graus: { total: 2, sucesso: 1, parcial: 1, falha: 0 } },
  lugar: { nome: "Lugar de conforto", dica: "Uma cena num local que faz bem a você", valor: 1 },
  presente: { nome: "Presente certo", dica: "Alguém deu um presente do tipo que você adora", valor: 1 },
  sono: { nome: "Noite de sono", dica: "Porta trancada, sem interrupção", valor: 1 },
  encarar: { nome: "Encarar", dica: "Faça em cena o que ajuda o seu tipo de Desespero", valor: 2 }
};

/** Tipos de presente: cada pessoa adora um e detesta outro. */
export const TIPOS_PRESENTE = { conforto: "Conforto", arte: "Arte", utilidade: "Utilidade", misterio: "Mistério", humor: "Humor", passado: "Passado" };
export const REACOES = {
  amou: { nome: "Amou", texto: "Quem recebeu alivia 1 de Desespero, e o laço com quem deu sobe 1. Quem deu faz uma pergunta pessoal, e a resposta é verdadeira." },
  gostou: { nome: "Gostou", texto: "Guarda como boa lembrança e pode citá-la uma vez para somar +2 numa rolagem. Conta a quem deu um tipo que prefere." },
  detestou: { nome: "Não gostou", texto: "Quem recebeu decide se finge ou fala a verdade. Quem deu descobre o que a pessoa detesta." }
};

/** Em que pé está um desejo do Mapa de Desejos. */
export const ESTADOS_DESEJO = { aberto: "Aberto", atendido: "Atendido", recusado: "Recusado", mudou: "Mudou" };

export const TIPOS_SEGREDO = {
  fechado: { nome: "Fechado", dica: "Só você e o narrador sabem" },
  dividido: { nome: "Dividido", dica: "Você, o narrador e mais um jogador sabem" },
  aberto: { nome: "Aberto", dica: "Todos os jogadores sabem. Os personagens, não" }
};
export const RACHADURAS = [
  { nome: "1ª: um hábito", dica: "Algo que você faz e não explica" },
  { nome: "2ª: uma contradição", dica: "Duas coisas que não combinam" },
  { nome: "3ª: uma prova", dica: "Um objeto, um nome, uma testemunha" }
];

/** Três marcos ou mais rendem 1 avanço extra no fim do capítulo. */
export const MARCOS = {
  vinculo: { nome: "Vínculo", dica: "Um laço seu subiu ou desceu por causa de uma cena" },
  desejo: { nome: "Desejo", dica: "Um desejo do seu mapa foi atendido ou recusado de vez" },
  queda: { nome: "Queda", dica: "Você aceitou uma complicação ou entrou em Colapso" },
  verdade: { nome: "Verdade", dica: "Você contou algo que custava contar, ou mostrou uma rachadura" },
  cuidado: { nome: "Cuidado", dica: "Você aliviou o Desespero ou curou a Vida de alguém" },
  prova: { nome: "Prova", dica: "Uma bala sua ajudou a responder a um tema do julgamento" }
};

/** O Cartão da Noite. */
export const HORARIOS = { cedo: "Cedo (22h à 0h)", tarde: "Tarde (0h às 3h)", madrugada: "Madrugada (3h às 7h)" };
export const CAIXAS_DA_NOITE = {
  plano: { nome: "Tenho um plano", dica: "Quero tentar algo contra alguém, ou a favor. Precisamos conversar" },
  encontro: { nome: "Quero um encontro", dica: "Combinei, ou gostaria de combinar, com uma pessoa" },
  surpresa: { nome: "Quero uma surpresa", dica: "Não sei o que fazer. O narrador sorteia uma cena" },
  sem: { nome: "Sem cena", dica: "Passo a noite como escrevi. Se algo acontecer perto de mim, o narrador me chama" }
};

/** Colunas da tabela de preço de um sucesso parcial. */
export const PRECOS = { procurar: "Procurar ou analisar", conversar: "Conversar", corpo: "Agir com o corpo" };
export const DANOS = {
  "1d4": "1d4: soco, empurrão, corte raso", "1d6": "1d6: objeto pesado, escada, água fervendo", "1d8": "1d8: faca, ferramenta, queda de um andar",
  "1d10": "1d10: choque, fogo, máquina", "1d12": "1d12: explosão, estrutura que desaba"
};

export const PILARES = { motivo: "Motivo", meio: "Meio", oportunidade: "Oportunidade", acobertamento: "Acobertamento" };
/** Cada rolagem de esconder protege uma pista. */
export const PROTEGE = { acobertamento: "decisiva", meio: "intermediaria", oportunidade: "aleatoria" };
export const TIPOS_PISTA = {
  comum: "Comum", decisiva: "Decisiva", intermediaria: "Intermediária", aleatoria: "Aleatória", motivo: "Motivo", vitima: "Da vítima"
};
export const GESTOS = { nao: "Não há", clara: "Clara (DT 12)", interpretar: "Precisa de interpretação (DT 16)", ambigua: "Pode ser lida de dois jeitos (DT 16)" };

export const FASES = {
  cotidiano: { nome: "Cotidiano", grupo: "Sessão 1", dica: "Duas cenas livres para cada pessoa e uma ou duas cenas em grupo." },
  motivo: { nome: "Motivo", grupo: "Sessão 1", dica: "Monokuma oferece uma razão para quebrar a paz. Cada um mostra como ela toca o seu Sonho ou Segredo." },
  noite: { nome: "Noite", grupo: "Sessão extra", dica: "Cada pessoa preenche o Cartão da Noite na ficha, na aba Capítulo, e envia. Depois, todos têm uma cena particular." },
  planejamento: { nome: "Planejamento", grupo: "Escondido", dica: "Quem quer agir combina o crime com o narrador, em particular. A turma continua vendo Noite." },
  assassinato: { nome: "Assassinato", grupo: "Escondido", dica: "Assassino e vítima encenam. Gravem, se todos concordarem. A turma continua vendo Noite." },
  descoberta: { nome: "Descoberta", grupo: "Sessão 2", dica: "Um corpo foi encontrado! Cada um descreve como reage." },
  investigacao: { nome: "Investigação", grupo: "Sessão 2", dica: "Rodada de álibis e depois as ações: procurar, analisar, interrogar." },
  julgamento: { nome: "Julgamento", grupo: "Sessão 2", dica: "Iniciativa, Debate Sem Fim, duelos, Rebobinar e voto." },
  consequencia: { nome: "Consequência", grupo: "Sessão 2", dica: "Castigo, gravação do crime, luto e uma verdade sobre o lugar." }
};

export const GRAUS = {
  total: { nome: "Sucesso total", dica: "Consegue e ganha algo a mais." },
  sucesso: { nome: "Sucesso", dica: "Consegue." },
  parcial: { nome: "Sucesso parcial", dica: "Consegue só uma parte, ou consegue e paga um preço." },
  falha: { nome: "Falha", dica: "Não consegue, e a situação muda para pior." }
};

const t = (nome, texto, custo = null) => ({ nome, texto, custo });
export const TRAVESSURAS = {
  barulho: t("Barulho", "Alguém rola com desvantagem."),
  confisco: t("Confisco", "Pega um objeto comum de alguém até a próxima cena."),
  fofoca: t("Fofoca", "Conta algo verdadeiro e embaraçoso sobre alguém. Nada sobre o crime."),
  tarefa: t("Tarefa absurda", "Dá uma missão boba. Quem cumpre ganha 1 Monocoin. Quem recusa ganha 1 de Desespero.")
};
export const AJUDAS = {
  empurrao: t("Empurrãozinho", "+2 numa rolagem, depois de rolada.", 1),
  cochicho: t("Cochicho", "Diz a uma pessoa se um local ainda tem alguma pista.", 1),
  porta: t("Porta aberta", "Abre um lugar trancado por uma cena.", 2),
  lembranca: t("Lembrança", "A máscara cai por um minuto: uma cena curta como o antigo personagem. A outra pessoa alivia 2 de Desespero. Uma por capítulo.", 2)
};
/** O que cada Lembrança recuperada libera. */
export const LEMBRANCAS = [
  { nome: "1ª: a Voz", texto: "A antiga Fachada volta. Uma vez por capítulo, o Cochicho é de graça" },
  { nome: "2ª: o Rosto", texto: "Escolha uma pessoa. Uma vez por capítulo, o Empurrãozinho para ela é de graça e vale +3" },
  { nome: "3ª: o Nome", texto: "Você pode desobedecer, uma única vez" }
];
export const DESOBEDECER = "Conta uma verdade sobre Monokuma ou a escola, salva alguém de um castigo menor, ou aponta um Exisal contra o próprio Monokuma. Depois disso, Monokuma desmonta o filhote.";
/** O Exisal obedece a três comandos e vai embora no fim da cena. */
export const COMANDOS = {
  erguer: { nome: "Erguer", texto: "Levanta ou arrasta qualquer coisa" },
  barrar: { nome: "Barrar", texto: "Fecha uma passagem por uma cena" },
  abrir: { nome: "Abrir", texto: "Faz um caminho onde não havia" },
  carregar: { nome: "Carregar", texto: "Leva até três pessoas a outro local" },
  proteger: { nome: "Proteger", texto: "Recebe no lugar de alguém todo o dano desta cena" },
  assustar: { nome: "Assustar", texto: "Todos na cena obedecem ou ganham 1 de Desespero" }
};
export const MONOKUBS = {
  monotaro: { nome: "Monotaro", cor: "#c62828", jeito: "Se acha o líder, mas esquece tudo", defeito: "Esquece o que veio fazer",
    travessura: t("Eu que mando", "Troca duas pessoas de lugar na ordem de fala."), ajuda: t("Regra suspensa", "Uma regra pequena da escola não vale por uma cena.", 2),
    comando: { nome: "Formação", texto: "A turma inteira muda de lugar na cena, como ele mandar" } },
  monosuke: { nome: "Monosuke", cor: "#a87900", jeito: "Vê negócio em tudo", defeito: "Não consegue recusar uma proposta",
    travessura: t("Taxa", "Cobra 1 Monocoin para alguém passar ou usar algo."), ajuda: t("Negócio fechado", "Diz de onde veio um objeto.", 1),
    comando: { nome: "Cofre", texto: "Guarda um objeto dentro do robô até o próximo capítulo" } },
  monophanie: { nome: "Monophanie", cor: "#c2407f", jeito: "Doce e fácil de impressionar", defeito: "Mente muito mal",
    travessura: t("Passei mal", "A cena acaba agora, cada um vai para um lado."), ajuda: t("Vai ficar tudo bem", "Alguém alivia 1 de Desespero sem rolar.", 1),
    comando: { nome: "Abraço", texto: "Uma pessoa em Colapso vai direto para 4 de Desespero" } },
  monokid: { nome: "Monokid", cor: "#1565c0", jeito: "Barulhento, quer palco", defeito: "Faz qualquer coisa por aplauso",
    travessura: t("Solo", "Todos na cena têm -2 em Social até alguém elogiar a música."), ajuda: t("Volume máximo", "Alguém fala agora, fora da ordem.", 1),
    comando: { nome: "Grave", texto: "Quebra todos os vidros e trancas de uma sala" } },
  monodam: { nome: "Monodam", cor: "#2e7d32", jeito: "Quieto, fala pouco, quer paz", defeito: "Só fala frases de três palavras",
    travessura: t("Silêncio", "Uma pessoa só se comunica por gestos por cinco minutos."), ajuda: t("Façam as pazes", "Duas pessoas brigadas fazem uma cena. As duas ganham 1 de Esperança.", 2),
    comando: { nome: "Trégua", texto: "Até o fim da cena, ninguém consegue causar dano" } }
};

/** A pessoa também pode criar o próprio filhote. O resto vem da ficha. */
export const MONOKUB_PROPRIO = "proprio";

export const TEMAS = ["Qual foi a arma do crime?", "Em que horário aconteceu?", "Como o culpado entrou e saiu?", "Quem poderia ter feito isso?", "Por que esta vítima?"];

export const ESTADO_INICIAL = () => ({
  capitulo: 1, fase: "cotidiano", verdades: 0, acoes: {}, tensao: 2, holofote: {}, exisal: false, ordemDaNoite: [],
  arquivo: { publicado: false, vitima: "", hora: "", local: "", causa: "", detalhes: "" },
  temas: TEMAS.map((nome, i) => ({ id: `tema${i + 1}`, nome, conclusao: "", encerrado: false, fora: [], cortes: [] })),
  temaAtual: null, ordem: [], vez: -1, fala: null, maos: [], duelos: [], perguntas: 3, avisados: [],
  provas: [], votacao: "fechada", votos: {},
  // Quem já foi lido nesta cena. Ninguém mais tenta ler a mesma pessoa até a próxima.
  lidos: []
});

/* Os nomes abaixo mudaram de lugar entre a v12 e a v13. */
export const compat = {
  get v13() { return Number(game.release?.generation ?? 12) >= 13; },
  get renderTemplate() { return foundry.applications.handlebars?.renderTemplate ?? globalThis.renderTemplate; },
  get loadTemplates() { return foundry.applications.handlebars?.loadTemplates ?? globalThis.loadTemplates; },
  get FilePicker() { return foundry.applications.apps?.FilePicker?.implementation ?? globalThis.FilePicker; },
  get SheetConfig() { return foundry.applications.apps?.DocumentSheetConfig ?? globalThis.DocumentSheetConfig; }
};
