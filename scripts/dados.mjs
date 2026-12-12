import { ATRIBUTOS, CONDICOES, DOSSIE, FRASES, GESTOS, MONOKUBS, PENALIDADE_CONDICAO, PERICIAS, PILARES, TIPOS_DESESPERO, TIPOS_PISTA } from "./config.mjs";
import { BONUS_PERICIA, LIMITES, limitar } from "./regras.mjs";

const f = foundry.data.fields;
const texto = (initial = "") => new f.StringField({ required: true, blank: true, initial });
const inteiro = (initial, min, max) => new f.NumberField({ required: true, nullable: false, integer: true, initial, min, max });
const sim = (initial = false) => new f.BooleanField({ initial });
const escolha = (mapa, initial = "") => new f.StringField({ required: true, blank: initial === "", initial, choices: Object.keys(mapa) });
const mapa = (chaves, campo) => new f.SchemaField(Object.fromEntries(Object.keys(chaves).map(k => [k, campo(k)])));
const trilha = (initial, max) => new f.SchemaField({ value: inteiro(initial, 0, max), max: inteiro(max, 0) });

export class Aluno extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      frases: mapa(FRASES, () => texto()),
      atributos: mapa(ATRIBUTOS, () => inteiro(0, -5, 10)),
      pericias: mapa(PERICIAS, () => inteiro(0, 0, 2)),
      esperanca: trilha(LIMITES.esperancaInicial, LIMITES.esperancaMax),
      desespero: trilha(0, LIMITES.desesperoMax),
      tipoDesespero: escolha(TIPOS_DESESPERO),
      alivio: new f.SchemaField({ usado: inteiro(0, 0, LIMITES.alivioPorCapitulo), formas: new f.ArrayField(texto()) }),
      condicoes: mapa(CONDICOES, () => sim()),
      lacos: new f.ArrayField(new f.SchemaField({
        alvo: texto(), nivel: inteiro(0, -LIMITES.lacoMax, LIMITES.lacoMax), frase: texto(), passado: texto()
      })),
      dossie: mapa(DOSSIE, () => texto()),
      cenas: inteiro(0, 0, 2), vivo: sim(true), moedas: inteiro(0, 0), avancos: inteiro(0, 0),
      monokub: new f.SchemaField({
        qual: escolha(MONOKUBS), pontos: inteiro(LIMITES.pontosMonokubInicio, 0, LIMITES.pontosMonokub), lembrancas: inteiro(0, 0, 3)
      }),
      pronomes: texto(), voz: texto(), diario: texto()
    };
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
      gancho: texto(), conforto: texto(), funcionamento: texto(), perigo: texto(), segredo: texto(), mudanca: texto()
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
  static defineSchema() { return { descricao: texto(), uso: texto() }; }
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

export { limitar };
