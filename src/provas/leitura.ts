/** Mede a leitura por formato no conjunto separado. Campo certo é campo igual ao gabarito, sem tolerância. */
import { dataIso } from '../nucleo/basico.ts';
import type { Lido } from '../nucleo/tipos.ts';
import { lerArquivo, type Ajudas } from '../ler/porta.ts';
import { lerPlanilhaConfirmada } from '../ler/porta.ts';
import type { Prova } from './conjunto.ts';

export interface Placar { arquivos: number; inteiros: number; campos: number; certos: number; ms: number; erros: string[] }
export function comparar(p: Prova, r: Lido): [number, number, string[]] {
  const c = p.certo; let n = 0, ok = 0; const e: string[] = [], v = (campo: string, a: unknown, b: unknown) => { n++; if (a === b) ok++; else e.push(`${p.nome} ${campo}: leu ${JSON.stringify(a)}, era ${JSON.stringify(b)}`); };
  if (c.evento) { const x = r.eventos[0]; v('evento', `${x?.tipo}|${x?.chave}`, c.evento); return [n, ok, e]; }
  if (c.linhas) { const l = [...r.pagamentos.map((x) => ({ data: x.data, valor: x.direcao === 'pagar' ? -x.valor : x.valor, extra: p.grupo === 'OFX' ? x.ids.banco : x.ids.seuNumero })), ...r.cobrancas.map((x) => ({ data: x.vencimento, valor: x.valor, extra: x.cliente.doc }))]; v('linhas', l.length, c.linhas.length); c.linhas.forEach((g, i) => { v('data', l[i]?.data, g.data); v('valor', l[i]?.valor, g.valor); if (g.extra) v('id', l[i]?.extra, g.extra); }); return [n, ok, e]; }
  const x = r.notas[0]; v('número', x?.numero, c.numero); v('total', x?.total, c.total); v('emissor', x?.emissor.doc, c.emissor); v('data', x?.emissao && dataIso(x.emissao), c.emissao); if (c.tomador) v('cliente', x?.tomador.doc, c.tomador); if (c.liquido !== undefined) v('líquido', x?.liquido, c.liquido); if (c.itens !== undefined) v('itens', x?.itens.length, c.itens); if (c.parcelas !== undefined) v('parcelas', x?.parcelas.length, c.parcelas); if (c.moeda) v('moeda', x?.moeda, c.moeda); return [n, ok, e];
}
export async function medirLeitura(l: Prova[], aj: Ajudas): Promise<Record<string, Placar>> {
  const r: Record<string, Placar> = {}; for (const p of l) { const g = (r[p.grupo] ??= { arquivos: 0, inteiros: 0, campos: 0, certos: 0, ms: 0, erros: [] }), t = performance.now(); g.arquivos++; try { let x = await lerArquivo(p.nome, p.bytes, aj); if (x.planilha) x = lerPlanilhaConfirmada(p.bytes, x.planilha); g.ms += performance.now() - t; const [n, ok, e] = comparar(p, x); g.campos += n; g.certos += ok; if (n === ok) g.inteiros++; g.erros.push(...e); } catch (e) { g.campos++; g.erros.push(`${p.nome}: ${(e as Error).message}`); } } return r;
}
