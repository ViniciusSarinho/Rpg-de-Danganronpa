/**
 * Quem ouve quem. Só contas, sem nada do Foundry, para poder testar fora dele.
 *
 * O narrador guarda as cenas particulares e manda a cada pessoa só as ordens dela: para cada colega,
 * se fala e se ouve. O valor "comum" quer dizer "vale o modo da mesa": todos, distância ou silêncio.
 */
export const MODOS = {
  auto: { nome: "Seguir o jogo", dica: "Na Noite, silêncio fora das cenas particulares. No Palco aberto e no Julgamento, todos se ouvem. No resto, pela distância no mapa." },
  todos: { nome: "Todos se ouvem", dica: "O mesmo volume para a mesa inteira." },
  distancia: { nome: "Pela distância no mapa", dica: "A voz enfraquece quando os tokens se afastam. Quem não tem token no mapa é ouvido por todos." },
  silencio: { nome: "Silêncio", dica: "Só as cenas particulares e o narrador." }
};
/** A turma vê Noite durante o planejamento e o crime, então a voz também não muda. */
const NOITE = ["noite", "planejamento", "assassinato"];
export const ehNoite = fase => NOITE.includes(fase);

/** Até 2 metros, o "Perto" do livro, a voz chega inteira. */
export const PERTO = 2;
/** "Na sala" vai até 10 metros. */
export const ALCANCE = 10;
export const CENAS = ["A", "B", "C", "D", "E", "F"];

export function modoDaMesa({ modo = "auto", fase = "cotidiano", palco = false } = {}) {
  if (modo !== "auto" && MODOS[modo]) return modo;
  if (ehNoite(fase)) return "silencio";
  return palco || fase === "julgamento" ? "todos" : "distancia";
}

/** De 0 a 1, em passos iguais para o ouvido. */
export function volumePorDistancia(metros, alcance = ALCANCE) {
  const fim = Math.max(alcance, PERTO + 1);
  if (!(metros > PERTO)) return 1;
  return metros >= fim ? 0 : 1 - (metros - PERTO) / (fim - PERTO);
}

const cenaDe = (cenas, id) => cenas.find(c => c.gente.includes(id)) ?? null;

/** O narrador fala ou ouve: "todos", "ninguem", a letra de uma cena ou "u:" e o id de uma pessoa. */
export function narradorAlcanca(escolha, id, cenas) {
  if (!escolha || escolha === "todos") return true;
  if (escolha === "ninguem") return false;
  if (escolha.startsWith("u:")) return escolha.slice(2) === id;
  return cenaDe(cenas, id)?.id === escolha;
}

/** As ordens de uma pessoa, e só as dela: { cena, pares: { id: { fala, ouve } } }. */
export function ordensPara(eu, { usuarios, cenas = [], narra = {}, silencio = false }) {
  const minha = eu.gm ? null : cenaDe(cenas, eu.id), pares = {};
  for (const o of usuarios) {
    if (o.id === eu.id) continue;
    if (eu.gm && o.gm) pares[o.id] = { fala: true, ouve: true };
    else if (eu.gm || o.gm) {
      const gm = eu.gm ? eu : o, pessoa = eu.gm ? o : eu, n = narra[gm.id] ?? {};
      const fala = narradorAlcanca(n.fala, pessoa.id, cenas), ouve = narradorAlcanca(n.ouve, pessoa.id, cenas);
      pares[o.id] = eu.gm ? { fala, ouve } : { fala: ouve, ouve: fala };
    } else {
      const dele = cenaDe(cenas, o.id);
      let v = "comum";
      if (minha && minha === dele) v = true;
      else if (minha || dele) v = false;
      // Em silêncio, ninguém precisa saber que o colega está numa cena: o resultado é o mesmo.
      if (silencio && !minha && v === false) v = "comum";
      pares[o.id] = { fala: v, ouve: v };
    }
  }
  return { cena: minha?.id ?? null, pares };
}

/**
 * O volume de um lado de um par. A medida é null quando um dos dois não tem token no mapa,
 * ou { mesma, parede, metros }.
 */
export function volumeDoPar(ordem, { modo, medida = null, alcance = ALCANCE }) {
  if (ordem === true) return 1;
  if (ordem !== "comum" || modo === "silencio") return 0;
  if (modo === "todos" || !medida) return 1;
  if (!medida.mesma || medida.parede) return 0;
  return volumePorDistancia(medida.metros, alcance);
}

/** Muda alguém de cena. Sem letra, sai de todas. Cena sem ninguém some. */
export function porNaCena(cenas, id, letra) {
  const novas = cenas.map(c => ({ ...c, gente: c.gente.filter(g => g !== id) }));
  if (CENAS.includes(letra)) {
    const c = novas.find(x => x.id === letra);
    if (c) c.gente.push(id);
    else novas.push({ id: letra, gente: [id] });
  }
  return novas.filter(c => c.gente.length).sort((a, b) => a.id.localeCompare(b.id));
}
