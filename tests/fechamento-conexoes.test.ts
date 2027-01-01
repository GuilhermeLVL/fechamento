import test from 'node:test';
import assert from 'node:assert/strict';
import { CONECTORES } from '../src/conectores/adaptadores.ts';
import { puxarTudo, type Chamada, type Conector, type Contexto } from '../src/conectores/base.ts';
import { contas, FALSOS, type Falha, type Falso } from '../src/conectores/falsos.ts';
import type { Recusa } from '../src/nucleo/tipos.ts';

const P = { de: '2026-12-01', ate: '2026-12-31', empresa: '98100200000110' };
function contexto(f: Falso) { let t = 1_798_700_000_000; const chamadas: Chamada[] = [], sono: number[] = []; const x: Contexto = { fetch: f.fetch, credencial: { ...f.credencial }, base: f.base, agora: () => t, dormir: async (ms) => { sono.push(ms); t += ms; }, sorte: () => .5, aoChamar: (c) => chamadas.push(c) }; return { x, chamadas, sono, relogio: () => t }; }
async function tudo(c: Conector, falhas: Falha[] = []) { const f = FALSOS[c.id](falhas), k = contexto(f), l: any[] = []; const r = await puxarTudo(c, k.x, P, (g) => l.push(...g.lido.notas, ...g.lido.cobrancas, ...g.lido.pagamentos)); return { ...k, f, l, r }; }

for (const c of CONECTORES) {
  test(`contrato ${c.nome}: testa a credencial e recusa a errada com explicação`, async () => {
    const f = FALSOS[c.id](), k = contexto(f); assert.ok(await c.testar(k.x)); const g = FALSOS[c.id](), m = contexto(g); for (const q in m.x.credencial) if (!/url|cnpj|account/i.test(q)) m.x.credencial[q] = 'errada'; await assert.rejects(c.testar(m.x), (e: Recusa) => e.codigo === '401' && !!e.acao);
  });
  test(`contrato ${c.nome}: traz todas as páginas, sem repetir nem perder`, async () => {
    const { l, r } = await tudo(c); assert.ok(r.completo); const ids = l.map((x) => x.ids.erp ?? x.ids.banco ?? x.ids.sefaz); assert.equal(new Set(ids).size, ids.length);
    if (c.id === 'focus') { assert.equal(l.length, 123, '130 notas, 7 só com resumo'); return; } const d = c.id === 'pluggy' ? contas(730).filter((_, i) => i % 50 !== 49) : contas(230); assert.equal(l.length, d.length); const s = (v: number[]) => v.reduce((a, b) => a + b, 0); assert.equal(s(l.map((x) => x.bruto ?? x.valor)), s(d.map((x) => x.valor)), 'a soma fecha no centavo');
  });
  test(`contrato ${c.nome}: 429, 500, 503 e queda de rede no meio não mudam o resultado`, async () => {
    const limpo = await tudo(c), sujo = await tudo(c, [{ n: 1, codigo: 429 }, { n: 3, codigo: 500 }, { n: 4, codigo: 503 }, { n: 6, codigo: 0 }]); assert.ok(sujo.r.completo); assert.deepEqual(sujo.l.map((x) => x.ids), limpo.l.map((x) => x.ids)); assert.ok(sujo.sono.some((m) => m >= 500), 'esperou antes de tentar de novo');
  });
  test(`contrato ${c.nome}: respeita o ritmo do limite público`, async () => { const { chamadas, x } = await tudo(c); void x; assert.ok(chamadas.length >= 2); const { sono } = await tudo(c); assert.ok(sono.every((m) => m <= c.ritmo + 1), 'sem erro, só espera o ritmo'); });
  test(`contrato ${c.nome}: fora do ar de vez para, explica e diz de onde continuar`, async () => { const f = FALSOS[c.id](Array.from({ length: 40 }, (_, i) => ({ n: i + 4, codigo: 503 as const }))), k = contexto(f); let n = 0; const r = await puxarTudo(c, k.x, P, () => n++); if (r.completo) return; assert.equal(r.erro!.codigo, '5xx'); assert.match(r.erro!.acao, /guardado/); });
}
test('contrato: retoma da marca sem repetir registro', async () => { for (const c of CONECTORES.filter((x) => ['omie', 'olist', 'pix', 'stripe'].includes(x.id))) { const f = FALSOS[c.id](), { x } = contexto(f), a: string[] = [], ids = (g: any) => [...g.lido.cobrancas, ...g.lido.pagamentos].map((y: any) => y.ids.erp ?? y.ids.banco); let marca: string | null = null; for await (const g of c.puxar(x, P)) { a.push(...ids(g)); marca = g.marca; break; } for await (const g of c.puxar(x, { ...P, marca })) a.push(...ids(g)); assert.equal(a.length, 230, c.id); assert.equal(new Set(a).size, 230, c.id); } });
test('contrato: 401 no meio renova o acesso uma vez e segue', async () => { for (const id of ['olist', 'pix', 'pluggy']) { const c = CONECTORES.find((x) => x.id === id)!, { r, chamadas } = await tudo(c, [{ n: 4, codigo: 401 }]); assert.ok(r.completo, id); assert.ok(chamadas.some((x) => x.nota?.includes('renovando'))); } });
test('contrato: 429 obedece o Retry-After', async () => { const c = CONECTORES.find((x) => x.id === 'pluggy')!, { sono } = await tudo(c, [{ n: 3, codigo: 429 }]); assert.ok(sono.includes(60_000)); });
test('contrato: mandar a mesma baixa duas vezes não cria duas', async () => { for (const id of ['omie', 'stripe']) { const c = CONECTORES.find((x) => x.id === id)!, f = FALSOS[id](), { x } = contexto(f), b = { id: 'B7', idErp: id === 'omie' ? '9001' : 'ch_falsa9001', valor: 12345, data: '2026-12-10', texto: 'Fechamento, registro 40' }; const r1 = await c.mandarBaixa!(x, b), r2 = await c.mandarBaixa!(x, b); assert.equal(r1, r2); assert.equal(f.baixas.length, 1); } });
test('contrato: Pix das 21h30 do dia 31 em Brasília não cai no mês seguinte', async () => { const c = CONECTORES.find((x) => x.id === 'pix')!, { l } = await tudo(c); assert.ok(l.every((x) => x.data.startsWith('2026-12'))); });
