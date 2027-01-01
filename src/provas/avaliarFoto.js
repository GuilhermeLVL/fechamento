/** Confere a foto de uma nota: junta a leitura, as contas da própria nota e a cobrança. Um campo só passa se alguma conta o confirma. */
import { paraConferir } from '../ler/imagem.js';
import { conferirNota, cnpjValido, consertosCnpj, mostraCnpj, reais, CLIENTES } from '../nucleo/motor.js';
const distancia = (a, b) => {
  let l = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const n = [i];
    for (let j = 1; j <= b.length; j++) n[j] = Math.min(l[j] + 1, n[j - 1] + 1, l[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    l = n;
  }
  return l[b.length];
};
/** Junta a leitura, as contas da nota e a cobrança. Um campo só passa se foi lido com firmeza e se alguma conta o confirma. */
export function avaliar(l, n, cob) {
  const q = paraConferir(l, n),
    f = conferirNota({ ...q, cnpj: q.cnpj || '?' }),
    de = (c) => f.find((x) => x.campo === c)?.texto;
  const r = [];
  r.push({
    c: 'num',
    nome: 'Número',
    v: q.num ? `Nota ${q.num}` : null,
    caixa: l.num?.caixa,
    mal: !q.num ? 'Não deu para ler.' : q.num !== cob.num ? 'Nenhuma cobrança tem este número.' : null,
  });
  let mal = null,
    sugere = null;
  if (!q.cnpj) mal = 'Não deu para ler.';
  else if (q.cnpj.length !== 14) mal = `Saíram ${q.cnpj.length} caracteres. Um CNPJ tem 14.`;
  else if (!cnpjValido(q.cnpj)) mal = 'O dígito no fim não fecha. Algum caractere foi lido errado.';
  else if (q.cnpj !== cob.cnpj) {
    const o = CLIENTES.find((x) => x.cnpj === q.cnpj);
    mal = `É o CNPJ de ${o?.razao ?? 'outra empresa'}, e a cobrança é de ${n.clienteCob}.`;
  }
  if (
    mal &&
    q.cnpj &&
    (q.cnpj.length !== 14 || !cnpjValido(q.cnpj)) &&
    (consertosCnpj(q.cnpj).includes(cob.cnpj) || distancia(q.cnpj, cob.cnpj) <= 3)
  )
    sugere = cob.cnpj;
  r.push({ c: 'cnpj', nome: 'CNPJ', v: q.cnpj ? mostraCnpj(q.cnpj) : null, cru: q.cnpj, caixa: l.cnpj?.caixa, mal, sugere });
  const item = l.itens.length && f.some((x) => x.campo === 'itens' && x.tipo === 'leitura') ? 'Um valor saiu ilegível.' : de('itens');
  r.push({
    c: 'itens',
    nome: 'Serviços',
    v: l.itens.length ? `${l.itens.length} ${l.itens.length > 1 ? 'linhas' : 'linha'}` : null,
    caixas: l.itens.map(
      (i) =>
        i.caixa ?? {
          x0: i.qtd.caixa.x0 - 480,
          x1: i.linha.caixa.x1,
          y0: Math.min(i.qtd.caixa.y0, i.linha.caixa.y0),
          y1: Math.max(i.qtd.caixa.y1, i.linha.caixa.y1),
        },
    ),
    mal: !l.itens.length ? 'Não deu para ler.' : (item ?? null),
  });
  r.push({
    c: 'total',
    nome: 'Total',
    v: q.total ? reais(q.total) : null,
    caixa: l.total?.caixa,
    mal: !q.total ? 'Não deu para ler.' : (de('total') ?? (q.total !== cob.valor ? `A cobrança é de ${reais(cob.valor)}.` : null)),
  });
  r.push({
    c: 'iss',
    nome: 'ISS de 5%',
    v: q.iss ? reais(q.iss) : null,
    caixa: l.iss?.caixa,
    mal: !q.iss ? 'Não deu para ler.' : (de('iss') ?? null),
  });
  return r;
}
