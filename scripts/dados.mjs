import { ATRIBUTOS, CAIXAS_DA_NOITE, CONDICOES, DOSSIE, ESTADOS_DESEJO, FRASES, GESTOS, HORARIOS, MARCOS, MONOKUBS, MONOKUB_PROPRIO, PENALIDADE_CONDICAO, PERICIAS, PILARES, TIPOS_DESESPERO, TIPOS_PISTA, TIPOS_PRESENTE, TIPOS_SEGREDO } from "./config.mjs";
import { BONUS_PERICIA, LIMITES, estaFerido, vidaMaxima } from "./regras.mjs";

const f = foundry.data.fields;
const texto = (initial = "") => new f.StringField({ required: true, blank: true, initial });
const inteiro = (initial, min, max) => new f.NumberField({ required: true, nullable: false, integer: true, initial, min, max });
const sim = (initial = false) => new f.BooleanField({ initial });
const escolha = (mapa, initial = "") => new f.StringField({ required: true, blank: initial === "", initial, choices: Object.keys(mapa) });
const mapa = (chaves, campo) => new f.SchemaField(Object.fromEntries(Object.keys(chaves).map(k => [k, campo(k)])));
const trilha = (initial, max) => new f.SchemaField({ value: inteiro(initial, 0, max), max: inteiro(max, 0) });
const numero = (initial, min, max) => new f.NumberField({ required: true, nullable: false, initial, min, max });
/** Como a pessoa aparece no Palco: um retrato por expressão e a cor da placa com o nome. */
const visual = () => new f.SchemaField({
  retratos: new f.ArrayField(new f.SchemaField({ nome: texto(), img: texto() })),
  cor: new f.StringField({ required: true, blank: false, initial: "#c4115f" }),
  altura: inteiro(100, 40, 160)
});

export class Aluno extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      frases: mapa(FRASES, () => texto()),
      atributos: mapa(ATRIBUTOS, () => inteiro(0, -5, 10)),
      pericias: mapa(PERICIAS, () => inteiro(0, 0, 2)),
      // Vida vazia quer dizer cheia: assim ela acompanha a Resiliência enquanto ninguém se machuca.
      vida: new f.SchemaField({ value: new f.NumberField({ required: true, nullable: true, integer: true, initial: null, min: 0 }) }),
      corpo: inteiro(0, 0, LIMITES.corpoMaisForte),
      esperanca: trilha(LIMITES.esperancaInicial, LIMITES.esperancaMax),
      desespero: trilha(0, LIMITES.desesperoMax),
      tipoDesespero: escolha(TIPOS_DESESPERO),
      alivio: new f.SchemaField({ usado: inteiro(0, 0, LIMITES.alivioPorCapitulo), formas: new f.ArrayField(texto()) }),
      condicoes: mapa(CONDICOES, () => sim()),
      lacos: new f.ArrayField(new f.SchemaField({
        alvo: texto(), nivel: inteiro(0, -LIMITES.lacoMax, LIMITES.lacoMax), frase: texto(), passado: texto(),
        quero: texto(), recusa: texto(), estado: escolha(ESTADOS_DESEJO, "aberto")
      })),
      dossie: mapa(DOSSIE, () => texto()),
      segredo: new f.SchemaField({ tipo: escolha(TIPOS_SEGREDO, "fechado"), rachadura1: texto(), rachadura2: texto(), rachadura3: texto() }),
      gosto: new f.SchemaField({ adora: escolha(TIPOS_PRESENTE), detesta: escolha(TIPOS_PRESENTE) }),
      marcos: mapa(MARCOS, () => sim()),
      noite: new f.SchemaField({
        ...Object.fromEntries(Object.keys(HORARIOS).map(h => [h, new f.SchemaField({ onde: texto(), fazendo: texto(), com: texto() })])),
        caixa: escolha(CAIXAS_DA_NOITE), enviado: sim()
      }),
      livres: inteiro(0, 0, 4), complicacoes: inteiro(0, 0, LIMITES.complicacoesPorSessao),
      cenas: inteiro(0, 0, LIMITES.cenasPorSessao), vivo: sim(true), moedas: inteiro(1, 0), avancos: inteiro(0, 0),
      monokub: new f.SchemaField({
        qual: escolha({ ...MONOKUBS, [MONOKUB_PROPRIO]: 1 }), pontos: inteiro(LIMITES.pontosMonokubInicio, 0, LIMITES.pontosMonokub), lembrancas: inteiro(0, 0, 3),
        pessoa: texto(), usos: new f.ArrayField(texto()),
        nome: texto(), cor: new f.StringField({ required: true, blank: false, initial: "#6a3fa0" }), mania: texto(), defeito: texto(), travessura: texto(), ajuda: texto(),
        custo: inteiro(1, 1, 2), heranca: texto(), comando: texto()
      }),
      pronomes: texto(), voz: texto(), diario: texto(),
      visual: visual()
    };
  }

  /** Na versão 0.2 o atributo Resiliência se chamava Força. */
  static migrateData(dados) {
    const a = dados?.atributos;
    if (a && "forca" in a) { a.resiliencia ??= a.forca; delete a.forca; }
    return super.migrateData(dados);
  }

  prepareDerivedData() {
    const maxima = vidaMaxima(this.atributos.resiliencia, this.corpo);
    this.vida = { value: Math.min(this.vida.value ?? maxima, maxima), max: maxima };
    // Ferido não se marca: vem da Vida.
    this.condicoes.ferido = estaFerido(this.vida.value, maxima);
    this.movimento = LIMITES.movimentoBase + this.atributos.destreza;
    this.iniciativa = this.atributoAtual("destreza");
    this.atencao = LIMITES.passivaBase + this.totalPericia("percepcao");
    this.instinto = LIMITES.passivaBase + this.totalPericia("lerPessoas");
  }

  /** Atributo já com a penalidade da condição que pesa nele. */
  atributoAtual(chave) {
    const pesa = Object.entries(CONDICOES).some(([k, c]) => c.atributo === chave && this.condicoes[k]);
    return this.atributos[chave] + (pesa ? PENALIDADE_CONDICAO : 0);
  }
  bonusPericia(chave) { return BONUS_PERICIA[this.pericias[chave]] ?? 0; }
  /** Atributo da perícia + treino, como aparece na ficha. */
  totalPericia(chave) { return this.atributoAtual(PERICIAS[chave].atributo) + this.bonusPericia(chave); }
}

export class Local extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      conceito: texto(), visao: texto(), som: texto(), cheiro: texto(), tato: texto(), paladar: texto(), rotina: texto(),
      acesso: new f.StringField({ required: true, initial: "aberto", choices: ["aberto", "noturno", "trancado", "oculto"] }),
      gancho: texto(), conforto: texto(), funcionamento: texto(), perigo: texto(), segredo: texto(), mudanca: texto(),
      // Pontos clicáveis do Palco, em porcentagem da imagem. O texto e a pista ficam só aqui, com o narrador.
      pontos: new f.ArrayField(new f.SchemaField({
        id: texto(), nome: texto(), x: numero(40, 0, 100), y: numero(40, 0, 100), w: numero(10, 1, 100), h: numero(10, 1, 100),
        tipo: new f.StringField({ required: true, initial: "olhar", choices: ["olhar", "moeda", "pista"] }), texto: texto(), prova: texto(), direto: sim(), achado: sim(), quem: texto()
      }))
    };
  }
}

export class Prova extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      descricao: texto(), incompleta: texto(), verdade: texto(), onde: texto(),
      tipo: escolha(TIPOS_PISTA, "comum"), dificuldade: inteiro(12, 0, 40), completa: sim(true),
      estado: new f.StringField({ required: true, initial: "oculta", choices: ["oculta", "encontrada", "apresentada"] }),
      quem: texto(), origem: texto()
    };
  }
}

export class Objeto extends foundry.abstract.TypeDataModel {
  static defineSchema() { return { descricao: texto(), uso: texto(), tipo: escolha(TIPOS_PRESENTE), de: texto() }; }
}

export class Dom extends foundry.abstract.TypeDataModel {
  static defineSchema() { return { gatilho: texto(), descricao: texto(), melhoria: texto(), preco: texto(), melhorado: sim(), usado: sim() }; }
}

export class Plano extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    const pilar = pericia => new f.SchemaField({ texto: texto(), preparado: sim(), pericia: escolha(PERICIAS, pericia), ajuste: inteiro(0, -2, 4), rolado: sim() });
    return {
      alvo: texto(), verdade: texto(), motivo: texto(),
      oportunidade: pilar("furtividade"), meio: pilar("trabalhoManual"), acobertamento: pilar("enganacao"),
      pilarDecisiva: escolha(PILARES, "acobertamento"), aleatoria: inteiro(0, 0, 12),
      gesto: texto(), gestoResultado: escolha(GESTOS, "nao"), omite: texto(), alibi: texto(), criado: sim()
    };
  }
}
