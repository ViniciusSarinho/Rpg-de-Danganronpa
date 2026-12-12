export const ID = "ultimo-sinal";
export const CAMINHO = `systems/${ID}/templates`;

export const ATRIBUTOS = {
  razao: { nome: "Razão", icone: "fa-brain", dica: "Deduzir, planejar, entender máquinas e documentos" },
  faro: { nome: "Faro", icone: "fa-eye", dica: "Notar detalhes, vasculhar, perceber mentiras" },
  labia: { nome: "Lábia", icone: "fa-comments", dica: "Convencer, mentir, encenar, provocar" },
  coracao: { nome: "Coração", icone: "fa-heart", dica: "Acolher, resistir ao medo, dizer a verdade que dói" },
  corpo: { nome: "Corpo", icone: "fa-person-running", dica: "Correr, lutar, se esconder, usar as mãos" }
};

/** Cada condição pesa num atributo só: -2 enquanto durar. */
export const CONDICOES = {
  exausto: { nome: "Exausto", atributo: "razao" },
  assustado: { nome: "Assustado", atributo: "faro" },
  suspeito: { nome: "Suspeito", atributo: "labia" },
  abalado: { nome: "Abalado", atributo: "coracao" },
  ferido: { nome: "Ferido", atributo: "corpo" }
};
export const PENALIDADE_CONDICAO = -2;

export const FRASES = {
  talento: { nome: "Talento", dica: "Prodígio de quê? Soma +3 quando ajuda de verdade." },
  fachada: { nome: "Fachada", dica: "O que todos veem em você." },
  segredo: { nome: "Segredo", dica: "O que você esconde. Só você e quem narra leem." },
  desejo: { nome: "Desejo", dica: "O que espera por você lá fora." }
};

export const PILARES = {
  motivo: "Motivo", meio: "Meio", oportunidade: "Oportunidade", acobertamento: "Acobertamento", geral: "Geral"
};

export const FASES = {
  cotidiano: { nome: "Cotidiano", dica: "Cada participante tem duas cenas: laço, explorar, projeto ou descanso." },
  motivo: { nome: "Motivo", dica: "O Anfitrião dá à turma uma razão para quebrar a paz." },
  noite: { nome: "Noite", dica: "Cenas privadas com quem narra. Planos acontecem aqui." },
  descoberta: { nome: "Descoberta", dica: "O sinal toca. Cada um mostra como reage." },
  investigacao: { nome: "Investigação", dica: "Seis passos no relógio. Pista essencial nunca depende do dado." },
  julgamento: { nome: "Julgamento", dica: "Fechem as perguntas antes que o Tumulto encha." },
  consequencia: { nome: "Consequência", dica: "Luto, laços que mudam e uma verdade sobre o lugar." }
};

export const PERGUNTAS = [
  { id: "como", nome: "Como foi feito?", pilar: "meio" },
  { id: "quando", nome: "Quando e onde aconteceu?", pilar: "oportunidade" },
  { id: "porque", nome: "Por que esta vítima?", pilar: "motivo" }
];

export const GRAUS = {
  pleno: { nome: "Sucesso pleno", dica: "Você consegue o que queria, do seu jeito." },
  custo: { nome: "Sucesso com custo", dica: "Você consegue, mas paga: tempo, Pressão, uma condição ou uma escolha difícil." },
  complicacao: { nome: "Complicação", dica: "A cena vira contra você. A história anda, nunca trava." }
};

export const ESTADO_INICIAL = () => ({
  capitulo: 1, fase: "cotidiano",
  relogios: [
    { id: "investigacao", nome: "Investigação", valor: 0, max: 6 },
    { id: "tumulto", nome: "Tumulto", valor: 0, max: 8 },
    { id: "misterio", nome: "Grande Mistério", valor: 0, max: 10 }
  ],
  perguntas: PERGUNTAS.map(p => ({ id: p.id, nome: p.nome, marcas: 0, resposta: "" })),
  tese: null, provas: [], votacao: "fechada", votos: {}
});

/* Os nomes abaixo mudaram de lugar entre a v12 e a v13. */
export const compat = {
  get v13() { return Number(game.release?.generation ?? 12) >= 13; },
  get renderTemplate() { return foundry.applications.handlebars?.renderTemplate ?? globalThis.renderTemplate; },
  get loadTemplates() { return foundry.applications.handlebars?.loadTemplates ?? globalThis.loadTemplates; },
  get FilePicker() { return foundry.applications.apps?.FilePicker?.implementation ?? globalThis.FilePicker; },
  get SheetConfig() { return foundry.applications.apps?.DocumentSheetConfig ?? globalThis.DocumentSheetConfig; }
};
