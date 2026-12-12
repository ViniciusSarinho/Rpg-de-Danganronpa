import { ATRIBUTOS, CONDICOES, FRASES, PENALIDADE_CONDICAO, PILARES } from "./config.mjs";
import { LIMITES } from "./regras.mjs";

const f = foundry.data.fields;
const texto = (initial = "") => new f.StringField({ required: true, blank: true, initial });
const inteiro = (initial, min, max) => new f.NumberField({ required: true, nullable: false, integer: true, initial, min, max });
const mapa = (chaves, campo) => new f.SchemaField(Object.fromEntries(Object.keys(chaves).map(k => [k, campo(k)])));

export class Participante extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      frases: mapa(FRASES, () => texto()),
      atributos: mapa(ATRIBUTOS, () => inteiro(0, -1, 4)),
      folego: new f.SchemaField({ value: inteiro(LIMITES.folegoInicial, 0, LIMITES.folegoMax), max: inteiro(LIMITES.folegoMax, 0) }),
      pressao: new f.SchemaField({ value: inteiro(0, 0, LIMITES.pressaoMax), max: inteiro(LIMITES.pressaoMax, 0) }),
      condicoes: mapa(CONDICOES, () => new f.BooleanField({ initial: false })),
      lacos: new f.ArrayField(new f.SchemaField({
        alvo: texto(), nivel: inteiro(0, -LIMITES.lacoMax, LIMITES.lacoMax), frase: texto()
      })),
      vivo: new f.BooleanField({ initial: true }),
      pronomes: texto(), voz: texto(), diario: texto()
    };
  }

  /** Atributo já com a penalidade da condição que pesa nele. */
  atributoAtual(chave) {
    const pesa = Object.entries(CONDICOES).some(([k, c]) => c.atributo === chave && this.condicoes[k]);
    return this.atributos[chave] + (pesa ? PENALIDADE_CONDICAO : 0);
  }
}

export class Local extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      conceito: texto(), visao: texto(), som: texto(), cheiro: texto(), rotina: texto(),
      acesso: new f.StringField({ required: true, initial: "aberto", choices: ["aberto", "restrito", "oculto"] }),
      gancho: texto(), perigo: texto(), segredo: texto(), mudanca: texto()
    };
  }
}

export class Prova extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      descricao: texto(), verdade: texto(), onde: texto(),
      pilar: new f.StringField({ required: true, initial: "geral", choices: Object.keys(PILARES) }),
      forca: inteiro(1, 1, 3),
      essencial: new f.BooleanField({ initial: false }),
      estado: new f.StringField({ required: true, initial: "oculta", choices: ["oculta", "encontrada", "apresentada"] }),
      quem: texto(), origem: texto()
    };
  }
}

export class Objeto extends foundry.abstract.TypeDataModel {
  static defineSchema() { return { descricao: texto(), uso: texto(), perigo: inteiro(0, 0, 3) }; }
}

export class Dom extends foundry.abstract.TypeDataModel {
  static defineSchema() { return { descricao: texto(), gatilho: texto(), usado: new f.BooleanField({ initial: false }) }; }
}

export class Plano extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    const pilar = atributo => new f.SchemaField({
      texto: texto(), atributo: new f.StringField({ required: true, initial: atributo, choices: Object.keys(ATRIBUTOS) }),
      pistas: inteiro(0, 0, 3)
    });
    return {
      alvo: texto(), motivo: texto(), meio: pilar("corpo"), oportunidade: pilar("faro"), acobertamento: pilar("razao"),
      gesto: texto(), aprovado: new f.BooleanField({ initial: false })
    };
  }
}
