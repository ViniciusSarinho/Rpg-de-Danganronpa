import { ID, compat } from "./config.mjs";

const TABELAS = {
  talento: ["Relojoaria", "Dublagem", "Confeitaria", "Escalada", "Xadrez às cegas", "Restauração de quadros", "Meteorologia", "Ilusionismo", "Perfumaria", "Arbitragem esportiva", "Apicultura", "Caligrafia", "Primeiros socorros", "Cartografia", "Marcenaria", "Estatística", "Dança de salão", "Radioamadorismo", "Costura de figurino", "Negociação", "Botânica", "Maquiagem de efeitos", "Arquivologia", "Percussão"],
  fachada: ["Ri de tudo, até do que assusta", "Organiza a vida de todo mundo, menos a própria", "Fala pouco e anota muito", "Trata cada conversa como competição", "Promete proteger quem acabou de conhecer", "Corrige os outros por reflexo", "Dorme em qualquer lugar, a qualquer hora", "Conta histórias boas demais para serem verdade", "Pede desculpa antes de falar", "Finge que não se importa com ninguém", "Elogia sempre com uma farpa no meio", "Sabe o nome e o aniversário de todos", "Cozinha quando está com medo", "Responde pergunta com pergunta"],
  segredo: ["O talento é de outra pessoa; você assumiu o lugar dela", "Você já conhecia alguém daqui e os dois fingem que não", "Uma pessoa se feriu por um erro seu e ninguém soube", "Você recebeu uma carta avisando deste lugar e veio mesmo assim", "Você perdeu o talento há meses e disfarça", "Você vendeu informações sobre um dos presentes", "Você acorda em lugares onde não se lembra de ter ido", "Você prometeu a alguém lá fora que voltaria a qualquer custo", "Você reconhece a voz do Anfitrião", "Você escondeu um objeto antes de todos acordarem", "Sua família trabalhou na construção deste lugar", "Você já sobreviveu a algo parecido"],
  desejo: ["Pedir perdão a um irmão antes que seja tarde", "Terminar a obra que deixou pela metade", "Provar que mereceu a vaga", "Buscar alguém que ficou esperando na estação", "Descobrir quem mandou o convite", "Viver um dia inteiro sem ser Prodígio de nada", "Devolver algo que não é seu", "Contar a verdade para a pessoa certa", "Voltar para o palco uma última vez", "Cuidar de quem cuidou de você", "Ver o mar com um amigo de infância", "Ganhar de alguém que nunca perdeu"],
  pergunta: ["O que você faria no primeiro dia fora daqui?", "De quem daqui você sentiria mais falta?", "Qual foi a última mentira que você contou para me proteger?", "O que as pessoas sempre entendem errado sobre você?", "Quando você percebeu que era bom no que faz? Isso te fez feliz?", "Se eu precisasse de um álibi falso, você daria?", "O que você guardou no bolso quando acordou aqui?", "Que pedido de desculpa você nunca recebeu?", "O que eu faço que te irrita e você nunca disse?", "Se só um de nós saísse, o que você gostaria que eu levasse?", "Qual é o seu medo mais bobo? E o mais sério?", "Em quem você não confia, e por quê?"],
  motivo: ["Um vídeo curto de alguém querido, cortado na metade", "Um segredo de cada um, entregue à pessoa errada", "A comida acaba em três dias; um crime reabre a despensa", "Quem confessar a pior coisa que fez ganha uma ligação para fora", "Uma lista com a data em que cada um vai adoecer", "Prova de que alguém na turma trabalha para o Anfitrião", "Uma saída que só comporta duas pessoas", "Memórias de volta, uma por noite, para quem cumprir tarefas cruéis", "Uma herança enorme em nome de quem restar", "O lugar começa a esfriar um grau por hora"],
  anfitriao: ["Muda uma regra e finge que sempre foi assim", "Tranca um cômodo querido e abre outro, perturbador", "Elogia em público quem está escondendo algo", "Dá um presente sincero, o que é ainda pior", "Promove uma festa obrigatória", "Deixa vazar a gravação de uma conversa inocente", "Responde uma pergunta com a verdade, só uma", "Some por um dia inteiro", "Pede ajuda à turma com um problema dele", "Coloca um lugar vazio a mais na mesa"],
  consequencia: ["Alguém guarda um objeto de quem se foi; todos veem", "Dois rivais precisam dividir a mesma tarefa", "Uma acusação errada cobra desculpas em público", "Um cômodo vira memorial, sem ninguém combinar", "Alguém descobre que a vítima deixou uma mensagem", "O grupo cria uma regra nova para se proteger", "Uma pessoa para de usar o próprio talento", "Aparece uma verdade sobre o lugar que o crime escondia"]
};

export const SORTEIOS = {
  pergunta: { nome: "Pergunta de laço" }, motivo: { nome: "Motivo" }, anfitriao: { nome: "Movimento do Anfitrião" },
  consequencia: { nome: "Consequência" }, segredo: { nome: "Segredo" }
};

const AMBIENTE = {
  lugar: ["Estufa", "Biblioteca circular", "Cozinha industrial", "Piscina coberta", "Sala de máquinas", "Teatro pequeno", "Enfermaria", "Observatório", "Lavanderia", "Ateliê", "Capela vazia", "Garagem subterrânea", "Sala de música", "Arquivo morto", "Refeitório", "Terraço gradeado"],
  torcao: ["onde tudo está em miniatura", "com móveis parafusados no teto", "que alguém limpa toda noite", "dividido ao meio por um vidro", "com uma cadeira para cada participante, menos uma", "que cheira à infância de alguém", "onde os relógios andam ao contrário", "com retratos da turma, pintados há anos", "que fica maior do lado de dentro", "onde nada faz eco"],
  visao: ["Luz verde, baixa, vinda do chão", "Poeira em tudo, menos numa prateleira", "Cortinas pesadas sem janela atrás", "Lâmpadas que piscam quando alguém passa", "Azulejos brancos, um deles recém-trocado", "Marcas de mobília arrastada", "Uma parede coberta de bilhetes em branco"],
  som: ["Um zumbido que para quando todos se calam", "Água correndo atrás da parede", "Música de caixinha, uma nota errada", "Passos no andar de cima, onde não há andar", "Ventilador batendo em algo", "Silêncio de algodão"],
  cheiro: ["Cloro e laranja", "Papel velho", "Açúcar queimado", "Terra molhada", "Verniz fresco", "Remédio doce", "Fumaça fria"],
  rotina: ["A turma vem aqui para evitar conversas difíceis", "Dois participantes disputam este lugar todo dia", "É onde se lavam a louça e as mágoas", "Alguém sempre chega antes dos outros", "Serve de ponto de encontro depois do toque de recolher", "Todos dizem que não gostam daqui; todos voltam"],
  perigo: ["A porta só abre por fora", "Há altura suficiente para uma queda ruim", "Produtos de limpeza sem rótulo", "A fiação está exposta atrás do painel", "O piso cede num canto", "A temperatura cai muito à noite", "As ferramentas não são contadas"],
  segredo: ["Uma passagem estreita leva ao corredor de serviço", "A câmera daqui está desligada há dias", "O Anfitrião evita este lugar", "Atrás da parede há um quarto igual ao de um participante", "Alguém viveu aqui antes da turma", "O horário do relógio da parede é uma senha", "Uma das janelas é uma tela"],
  gancho: ["O que falta aqui, que deveria estar?", "Quem da turma se sente em casa neste lugar, e por quê?", "Que lembrança este cheiro traz para você?", "O que você faria aqui se ninguém estivesse olhando?", "O que mudou desde a última vez que você veio?"],
  mudanca: ["Depois do crime, o cheiro não sai", "No próximo capítulo, há uma porta nova", "Quando descobrirem o segredo, o Anfitrião sela o lugar", "A cada capítulo, um objeto some daqui", "Vira memorial se alguém querido se for"]
};

const DONS = [
  ["Olho treinado", "Ao entrar num local", "Faça a quem narra uma pergunta sobre o que está fora do lugar. A resposta é verdadeira."],
  ["Ombro amigo", "Depois de uma cena de laço", "A outra pessoa reduz 2 de Pressão, além do efeito normal da cena."],
  ["Cara de pôquer", "Quando tentarem ler você", "Quem tentou rola com desvantagem."],
  ["Memória fotográfica", "No Julgamento", "Recupere uma prova já apresentada e use de novo num argumento."],
  ["Língua afiada", "Quando alguém declara uma tese", "Faça uma pergunta direta. A pessoa responde agora ou recebe 1 de Pressão."],
  ["Mãos rápidas", "Numa cena cheia", "Pegue ou plante um objeto pequeno sem rolar. Alguém vai notar a falta depois."],
  ["Plano B", "Depois de uma complicação", "Transforme em sucesso com custo. Diga o que você já tinha preparado."],
  ["Coração de ferro", "Quando entraria em Colapso", "Não entre. Fique com 5 de Pressão."],
  ["Conheço gente assim", "Ao conhecer melhor alguém", "Pergunte: do que essa pessoa tem medo? Quem a interpreta responde com a verdade."],
  ["Improviso", "Quando faltar uma ferramenta", "Monte algo que funciona uma única vez, com o que houver na cena."],
  ["Voz da turma", "No Julgamento", "Reduza o Tumulto em 2 com um discurso curto, feito em personagem."],
  ["Sono leve", "Durante a Noite", "Você ouviu alguma coisa. Receba uma prova de força 1 sobre onde alguém estava."],
  ["Guardião de segredos", "Quando alguém revela um segredo a você", "Os dois ganham 1 de Fôlego, e o laço sobe um nível."],
  ["Reconstituir", "Na Investigação", "Junte duas provas suas numa só. A nova tem força 3."]
];

export const sortear = lista => lista[Math.floor(Math.random() * lista.length)];
export const sortearDe = tipo => sortear(TABELAS[tipo]);
export const sortearPersonagem = () => ({ talento: `Prodígio de ${sortearDe("talento")}`, fachada: sortearDe("fachada"), segredo: sortearDe("segredo"), desejo: sortearDe("desejo") });

/** Dados de um novo Local, pronto para Actor.create. */
export function gerarAmbiente() {
  const lugar = sortear(AMBIENTE.lugar), torcao = sortear(AMBIENTE.torcao);
  const campos = Object.fromEntries(["visao", "som", "cheiro", "rotina", "perigo", "segredo", "gancho", "mudanca"].map(k => [k, sortear(AMBIENTE[k])]));
  return { name: lugar, type: "local", system: { conceito: `${lugar} ${torcao}`, ...campos } };
}

/** Cria no mundo o livro de regras, os dons e as tabelas. Não duplica o que já existe. */
export async function importarConteudo({ perguntarAntes = false } = {}) {
  if (!game.user.isGM) return;
  if (perguntarAntes) {
    const sim = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Último Sinal" }, rejectClose: false,
      content: "<p>Criar neste mundo o livro de regras, os dons e as tabelas de sorteio?</p><p>Você também pode fazer isso depois, pelo Painel do Mistério.</p>"
    });
    await game.settings.set(ID, "importado", true);
    if (!sim) return;
  }
  const resposta = await fetch(`systems/${ID}/livro.json`);
  if (!resposta.ok) return ui.notifications.error("Não encontrei o arquivo do livro de regras.");
  const paginas = await resposta.json();
  const TITULO = "Último Sinal: livro de regras";
  if (!game.journal.getName(TITULO)) {
    await JournalEntry.create({
      name: TITULO, ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER },
      pages: paginas.map((p, i) => ({
        name: p.titulo, type: "text", sort: (i + 1) * 100000, text: { content: p.html, format: 1 },
        // Os capítulos de quem narra ficam escondidos; o resto a mesa toda lê.
        ownership: { default: p.narrador ? CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE : CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER }
      }))
    });
  }
  const pasta = async type => game.folders.find(p => p.type === type && p.name === "Último Sinal") ?? Folder.create({ name: "Último Sinal", type });
  const faltam = DONS.filter(([nome]) => !game.items.find(i => i.type === "dom" && i.name === nome));
  if (faltam.length) {
    const folder = (await pasta("Item")).id;
    await Item.createDocuments(faltam.map(([name, gatilho, descricao]) => ({ name, type: "dom", folder, system: { gatilho, descricao }, ownership: { default: 2 } })));
  }
  const tabelas = Object.entries(TABELAS).map(([id, linhas]) => [`Sorteio: ${SORTEIOS[id]?.nome ?? id[0].toUpperCase() + id.slice(1)}`, linhas])
    .filter(([nome]) => !game.tables.getName(nome));
  if (tabelas.length) {
    const folder = (await pasta("RollTable")).id;
    await RollTable.createDocuments(tabelas.map(([name, linhas]) => ({
      name, folder, formula: `1d${linhas.length}`,
      results: linhas.map((t, i) => ({ type: "text", [compat.v13 ? "description" : "text"]: t, range: [i + 1, i + 1], weight: 1 }))
    })));
  }
  await game.settings.set(ID, "importado", true);
  ui.notifications.info("Último Sinal: conteúdo pronto. Veja o livro na aba Diários.");
}
