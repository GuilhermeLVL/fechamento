/** Gerado por src/ajustar.mjs com os meses 1 a 300: 8178 pares verdadeiros e 281997 falsos. Em bits: +1 dobra a chance de ser o par. */
export const LIMIAR = 5.11;
export const PESOS = {
  "valor": {
    "igual": 4.18,
    "parcial": -2.82,
    "juros": 8.58,
    "liquido": 6.98,
    "jurosTorto": 1.44,
    "taxaTorta": 0.77,
    "outro": -11.58
  },
  "nome": {
    "ausente": 0.02,
    "igual": 4.33,
    "outro": -4.49,
    "abreviado": 4.08,
    "fraco": 2.33
  },
  "doc": {
    "ausente": 0,
    "igual": 4.38,
    "parte": 4.35,
    "outro": -3.83
  },
  "codigo": {
    "igual": 8.9,
    "ausente": -0.19,
    "outro": -4.91
  },
  "data": {
    "perto": 1.76,
    "atrasado": -1.62,
    "longe": -12.74
  },
  "forma": {
    "igual": 1.53,
    "outra": -13.39
  }
};
