/** O mês que a tela mostra. Os erros foram escolhidos para aparecer um de cada tipo. O resto segue o mesmo gerador da prova. */
import { gerarMes } from './motor.js';
export const PLANO = Object.assign(
  [
    { s: 'normal', o: { c: 'c1', forma: 'pix' }, p: { codigo: true, jeito: 'cheio' } },
    { s: 'normal', o: { c: 'c2', forma: 'boleto' }, p: { codigo: true } },
    {
      s: 'parcial',
      o: { c: 'c9', forma: 'pix', itens: [{ nome: 'Revisão elétrica', qtd: 4, unit: 42000 }] },
      p: { codigo: false, jeito: 'cheio', doc: 'cheio', valor: 120000 },
    },
    { s: 'normal', o: { c: 'c3', forma: 'cartao' }, p: { codigo: true } },
    { s: 'juros', o: { c: 'c12', forma: 'pix', venc: 9 }, p: { codigo: true, atraso: 6 } },
    { s: 'dobro', o: { c: 'c6', forma: 'boleto' }, p: { codigo: true } },
    { s: 'normal', o: { c: 'c8', forma: 'app' }, p: { codigo: true } },
    {
      s: 'normal',
      o: {
        c: 'c10',
        forma: 'pix',
        itens: [
          { nome: 'Pintura de parede', qtd: 3, unit: 36500 },
          { nome: 'Vedação de janela', qtd: 2, unit: 13000 },
        ],
      },
      p: { codigo: false, jeito: 'donoAbrev', doc: 'nada' },
    },
    { s: 'repetida', o: { c: 'c20', forma: 'boleto' }, p: { codigo: true } },
    { s: 'normal', o: { c: 'c18', forma: 'boleto' }, p: { codigo: true } },
    { s: 'cnpjTrocado', o: { c: 'c17', forma: 'pix' }, p: { codigo: true, outro: 'c9' } },
    {
      s: 'taxaTorta',
      o: {
        c: 'c15',
        forma: 'app',
        itens: [
          { nome: 'Conserto de porta', qtd: 2, unit: 21500 },
          { nome: 'Visita técnica', qtd: 1, unit: 18000 },
        ],
      },
      p: { codigo: true, a: 300 },
    },
    { s: 'normal', o: { c: 'c4', forma: 'pix' }, p: { codigo: false, jeito: 'cheio', doc: 'cheio' } },
    { s: 'agrupado', o: { c: 'c7', forma: 'pix' }, p: { doc: 'parte' } },
    { s: 'normal', o: { c: 'c19', forma: 'cartao' }, p: { codigo: true } },
    { s: 'jurosTorto', o: { c: 'c16', forma: 'boleto', venc: 14 }, p: { codigo: true, atraso: 9, semMulta: true } },
    { s: 'normal', o: { c: 'c21', forma: 'pix' }, p: { codigo: true } },
    { s: 'normal', o: { c: 'c22', forma: 'pix' }, p: { codigo: true } },
    { s: 'normal', o: { c: 'c23', forma: 'boleto' }, p: { codigo: true } },
  ],
  { soltos: 1 },
);
export const SEMENTE = 20261;
export const mesDaMesa = () => gerarMes(SEMENTE, PLANO);
