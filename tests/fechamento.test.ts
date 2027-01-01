import test from 'node:test';
import assert from 'node:assert/strict';
import { cnpjValido, digitosCnpj, consertosCnpj, conferirNota, hungaro, nomeParecido, gerarMes, conciliar, corrigir, provarMes, somarProva, jurosDe, valorExato, PROVA, AJUSTE } from '../src/nucleo/motor.js';
import { mesDaMesa } from '../src/nucleo/plano.js';
import { LEITURAS } from '../src/nucleo/leituras.js';
import { LEITURA } from '../src/nucleo/medida.js';

test('fechamento: dígito do CNPJ com letras segue o exemplo oficial do Serpro', () => {
  assert.equal(digitosCnpj('12ABC34501DE'), '35'); assert.ok(cnpjValido('12.ABC.345/01DE-35')); assert.ok(!cnpjValido('12.ABC.345/01DE-36'));
  assert.ok(cnpjValido('11.222.333/0001-81'), 'o formato antigo continua valendo'); assert.ok(!cnpjValido('11.111.111/1111-11')); assert.ok(!cnpjValido('12ABC34501DEA5'), 'dígito final é sempre número');
});
test('fechamento: troca de caractere parecido não passa pelo dígito e tem conserto', () => { assert.ok(!cnpjValido('ZZ4K7821000192')); assert.ok(consertosCnpj('ZZ4K7821000192').includes('ZZ4K7B21000192')); });
test('fechamento: a nota precisa fechar as próprias contas', () => {
  const n = { itens: [{ nome: 'a', qtd: 3, unit: 1000 }, { nome: 'b', qtd: 1, unit: 500 }], total: 3500, aliq: 5, iss: 175, cnpj: '12ABC34501DE35' }; assert.deepEqual(conferirNota(n), []);
  assert.equal(conferirNota({ ...n, total: 3600, iss: 180 })[0].tipo, 'soma'); assert.equal(conferirNota({ ...n, iss: 170 })[0].tipo, 'imposto'); assert.equal(conferirNota({ ...n, cnpj: '12ABC34501DE34' })[0].tipo, 'cnpjInvalido'); assert.ok(conferirNota({ ...n, total: null }).some((f: { tipo: string }) => f.tipo === 'leitura'));
});
test('fechamento: método húngaro acha o menor custo, igual à força bruta', () => {
  let s = 7; const r = () => (s = (s * 48271) % 2147483647) % 50; const perm = (l: number[]): number[][] => (l.length < 2 ? [l] : l.flatMap((x, i) => perm([...l.slice(0, i), ...l.slice(i + 1)]).map((p) => [x, ...p])));
  for (let k = 0; k < 60; k++) { const M = Array.from({ length: 5 }, () => Array.from({ length: 6 }, r)); const a = hungaro(M) as number[]; assert.equal(new Set(a).size, 5); const custo = a.reduce((t, j, i) => t + M[i][j], 0); const melhor = Math.min(...perm([0, 1, 2, 3, 4, 5]).map((p) => M.reduce((t, l, i) => t + l[p[i]], 0))); assert.equal(custo, melhor); }
});
test('fechamento: nome abreviado no banco', () => { assert.ok(nomeParecido('GRAF TINT SECA', 'Gráfica Tinta Seca') > .9); assert.ok(nomeParecido('D QUINT M', 'Dalva Quintão Moraes') > .65); assert.ok(nomeParecido('MARCELO A PINTO', 'Gráfica Tinta Seca') < .4); });
test('fechamento: juros e taxa fecham no centavo', () => { assert.equal(jurosDe(100000, 15), 2500); assert.equal(valorExato({ dia: 20, valor: 102500 }, { venc: 5, valor: 100000, forma: 'pix' })?.conta, 'juros'); assert.equal(valorExato({ dia: 5, valor: 97010 }, { venc: 5, valor: 100000, forma: 'cartao' })?.conta, 'taxa'); assert.equal(valorExato({ dia: 5, valor: 97011 }, { venc: 5, valor: 100000, forma: 'cartao' }), null); });
test('fechamento: cada pagamento e cada cobrança têm um destino só', () => { for (let s = 1; s <= 40; s++) { const m = gerarMes(s), r = conciliar(m); const p = [...r.baixas.map((b: { pag: string }) => b.pag), ...r.casos.filter((c: { pag?: string }) => c.pag).map((c: { pag: string }) => c.pag)]; assert.equal(p.length, m.pag.length); assert.equal(new Set(p).size, m.pag.length); const c = [...r.baixas, ...r.casos].flatMap((x: { cobs: string[] }) => x.cobs); assert.equal(new Set(c).size, c.length); assert.equal(c.length, m.cob.length); } });
test('fechamento: o mês da mesa tem um problema de cada tipo e nenhuma baixa errada', () => { const o = mesDaMesa(); const m = { ...o, nota: o.nota.map((n: { id: string }) => ({ ...n, ...(LEITURAS as Record<string, object>)[n.id] })) }; const r = conciliar(m); assert.equal(corrigir(o, r.baixas).erradas.length, 0); assert.equal(r.baixas.length, 12); for (const t of ['parcial', 'dobro', 'parecido', 'agrupado', 'taxaTorta', 'jurosTorto', 'nota', 'repetida', 'semDono']) assert.ok(r.casos.some((c: { tipo: string }) => c.tipo === t), t); });
test('fechamento: os números publicados saem dos 200 meses de prova', () => {
  assert.ok(PROVA > AJUSTE[1]); const t = somarProva(Array.from({ length: 200 }, (_, i) => provarMes(PROVA + i))); assert.deepEqual([t.motor.erradas, t.data.erradas, t.valor.erradas], [0, 506, 1050]); assert.deepEqual(['motor', 'data', 'valor'].map((k) => Math.round((t[k].certas / t[k].pagamentos) * 100)), [58, 46, 37]); assert.deepEqual(t.sug, [1829, 1906]); assert.deepEqual([LEITURA.soma.certo, LEITURA.soma.pego, LEITURA.soma.passou], [929, 71, 0]);
});
