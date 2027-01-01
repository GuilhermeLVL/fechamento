/** CSV e XLSX. O leitor supõe o que é cada coluna e mostra a dúvida. Quem confirma é a pessoa, e a resposta vale para os próximos arquivos iguais. */
import { strFromU8, unzipSync } from 'fflate';
import { centavos, dataIso, documento, simples } from '../nucleo/basico.ts';
import { lidoVazio, Recusa, type Lido, type SuposicaoPlanilha } from '../nucleo/tipos.ts';
import { lerHistorico } from './banco.ts';
import { lerXml, textoDe, todos, no, acha } from './xml.ts';

/* ---------- CSV ---------- */
export function linhasCsv(b: Uint8Array): string[][] {
  const s = textoDe(b).replace(/^\ufeff/, ''), cabeca = s.split(/\r?\n/, 6).join('\n'), sep = [';', '\t', '|', ','].map((c) => [c, cabeca.split('\n').map((l) => l.replace(/"[^"]*"/g, '').split(c).length - 1)] as const).map(([c, n]) => [c, Math.min(...n.filter((_, i) => i < 1 || n[i] > 0)) * 10 + n.length] as const).sort((a, z) => z[1] - a[1])[0][0];
  const out: string[][] = []; let l: string[] = [], c = '', q = false;
  for (let i = 0; i < s.length; i++) { const x = s[i]; if (q) { if (x === '"') { if (s[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; } else if (x === '"' && !c) q = true; else if (x === sep) { l.push(c.trim()); c = ''; } else if (x === '\n' || x === '\r') { if (x === '\r' && s[i + 1] === '\n') i++; l.push(c.trim()); if (l.some(Boolean)) out.push(l); l = []; c = ''; } else c += x; }
  l.push(c.trim()); if (l.some(Boolean)) out.push(l); return out;
}
/* ---------- XLSX ---------- */
const colDe = (ref: string) => { let n = 0; for (const c of /^[A-Z]+/.exec(ref)?.[0] ?? 'A') n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
const DATAS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);
export function linhasXlsx(b: Uint8Array): string[][] {
  const z = unzipSync(b, { filter: (f) => { if (f.originalSize > 80e6) throw new Recusa('grande', 'A planilha aberta passa de 80 MB.', 'Exporte só o mês que interessa.'); return /^xl\/(workbook|styles|sharedStrings|worksheets\/[^/]+|_rels\/workbook)\.xml(\.rels)?$/.test(f.name); } });
  const abre = (n: string) => (z[n] ? lerXml(strFromU8(z[n])) : null), wb = abre('xl/workbook.xml'); if (!wb) throw new Recusa('xlsx', 'A planilha não abre. Falta a lista de abas.', 'Salve de novo como .xlsx e tente outra vez.');
  const textos = todos(abre('xl/sharedStrings.xml'), 'si').map((si) => (no(si, 't')?.t ?? todos(si, 'r').map((r) => no(r, 't')?.t ?? '').join('')));
  const est = abre('xl/styles.xml'), fmt = new Map(todos(no(est, 'numFmts'), 'numFmt').map((f) => [Number(f.a.numFmtId), f.a.formatCode])), ehData = todos(no(est, 'cellXfs'), 'xf').map((x) => { const id = Number(x.a.numFmtId); return DATAS.has(id) || /[dmy]{2,}|d\/m/i.test((fmt.get(id) ?? '').replace(/\[[^\]]*]|"[^"]*"/g, '')); });
  const base1904 = acha(wb, 'workbookPr')?.a.date1904 === '1', aba = todos(no(wb, 'sheets'), 'sheet').find((s) => s.a.state !== 'hidden'), rel = todos(abre('xl/_rels/workbook.xml.rels'), 'Relationship').find((r) => r.a.Id === aba?.a.id), f = abre(rel ? `xl/${rel.a.Target.replace(/^\/?xl\//, '')}` : 'xl/worksheets/sheet1.xml');
  const out: string[][] = [];
  for (const r of todos(no(f, 'sheetData'), 'row')) {
    const l: string[] = []; for (const [i, c] of todos(r, 'c').entries()) { const k = c.a.r ? colDe(c.a.r) : i, v = no(c, 'v')?.t ?? ''; l[k] = c.a.t === 's' ? (textos[Number(v)] ?? '') : c.a.t === 'inlineStr' ? (no(c, 'is/t')?.t ?? '') : v && ehData[Number(c.a.s ?? 0)] && c.a.t !== 'str' ? new Date(Date.UTC(1899, 11, 30) + (Number(v) + (base1904 ? 1462 : 0)) * 864e5).toISOString().slice(0, 10) : v; }
    const m = Array.from(l, (x) => (x ?? '').trim()); if (m.some(Boolean)) out.push(m);
  }
  return out;
}

/* ---------- que coluna é essa? ---------- */
const NOMES: Record<string, RegExp> = {
  vencimento: /VENC|DUE/, pagamentoEm: /(DATA|DT).*(PAG|CRED|LIQ|BAIXA)|PAGO EM/, emissao: /EMISS|COMPET|ISSUE/, data: /^(DATA|DT|DATE|DIA)\b|LANCAMENTO$/,
  valor: /VALOR|TOTAL|AMOUNT|MONTANTE|^VLR|^VL\b|R\$/, debito: /DEBITO|SAIDA/, credito: /CREDITO|ENTRADA/, doc: /CNPJ|CPF|DOCUMENTO|TAX ID/,
  nome: /CLIENTE|RAZAO|NOME|SACADO|PAGADOR|FAVORECIDO|FORNECEDOR|CUSTOMER/, numero: /\bNF\b|NOTA|NUMERO|N DOC|DOCUMENTO$|FATURA|INVOICE|TITULO/, codigo: /CODIGO|NOSSO NUMERO|TXID|IDENTIFICADOR|REFERENCIA|NSU/,
  historico: /HISTORICO|DESCRICAO|DETALHE|MEMO|LANCAMENTO/, forma: /FORMA|MEIO|TIPO DE PAG/, id: /^ID\b|ID ERP|CHAVE ERP|COD.* INTERNO/, contato: /CONTATO|RESPONSAVEL|SOCIO/, saldo: /SALDO/,
};
const ORDEM = ['saldo', 'vencimento', 'pagamentoEm', 'emissao', 'debito', 'credito', 'doc', 'valor', 'codigo', 'id', 'contato', 'numero', 'nome', 'forma', 'historico', 'data'];
export function supor(linhas: string[][]): SuposicaoPlanilha & { corpo: string[][] } {
  // o cabeçalho é a primeira linha com três nomes conhecidos. Antes dela costuma vir título, filial e período
  let h = -1, melhor = 1; for (let i = 0; i < Math.min(linhas.length, 25); i++) { const n = linhas[i].filter((c) => c && !/\d{3}/.test(c) && Object.values(NOMES).some((r) => r.test(simples(c)))).length; if (n > melhor) { melhor = n; h = i; } }
  const larg = Math.max(...linhas.slice(0, 50).map((l) => l.length)), colunas = h >= 0 ? Array.from({ length: larg }, (_, i) => linhas[h][i] || `Coluna ${i + 1}`) : Array.from({ length: larg }, (_, i) => `Coluna ${i + 1}`);
  const corpo = linhas.slice(h + 1).filter((l) => l.filter(Boolean).length >= 2), am = corpo.slice(0, 60), papeis: Record<string, number> = {}, usada = new Set<number>(), duvidas: string[] = [];
  const quanto = (i: number, f: (s: string) => unknown) => { const v = am.map((l) => l[i]).filter(Boolean); return v.length ? v.filter(f).length / v.length : 0; };
  const serve: Record<string, (i: number) => number> = { vencimento: (i) => quanto(i, (x) => dataIso(x)), pagamentoEm: (i) => quanto(i, (x) => dataIso(x)), emissao: (i) => quanto(i, (x) => dataIso(x)), data: (i) => quanto(i, (x) => dataIso(x)), valor: (i) => quanto(i, (x) => centavos(x) !== null && !dataIso(x) && !documento(x)), debito: (i) => (am.some((l) => l[i]) ? quanto(i, (x) => centavos(x) !== null) : 1), credito: (i) => (am.some((l) => l[i]) ? quanto(i, (x) => centavos(x) !== null) : 1), doc: (i) => quanto(i, (x) => documento(x)) };
  if (h >= 0) for (const p of ORDEM) { const i = colunas.findIndex((c, k) => !usada.has(k) && NOMES[p].test(simples(c)) && (serve[p]?.(k) ?? 1) >= .6); if (i >= 0) { papeis[p] = i; usada.add(i); } }
  // sem nome que ajude, o conteúdo decide
  const falta = (p: string, min = .8) => { if (papeis[p] !== undefined) return; let b = -1, q = min; for (let i = 0; i < larg; i++) if (!usada.has(i)) { const s = serve[p](i); if (s >= q) { q = s + .001; b = i; } } if (b >= 0) { papeis[p] = b; usada.add(b); duvidas.push(p); } };
  if (papeis.vencimento === undefined && papeis.pagamentoEm === undefined) falta('data'); falta('doc', .7); if (papeis.debito === undefined && papeis.credito === undefined) falta('valor');
  if (papeis.nome === undefined) { let b = -1, q = .6; for (let i = 0; i < larg; i++) if (!usada.has(i)) { const s = quanto(i, (x) => /[a-zà-ú]{3}/i.test(x) && !dataIso(x) && x.length > 5); if (s > q) { q = s; b = i; } } if (b >= 0 && papeis.historico === undefined) { papeis[h >= 0 ? 'historico' : 'nome'] = b; usada.add(b); duvidas.push(h >= 0 ? 'historico' : 'nome'); } }
  const tipo = papeis.vencimento !== undefined ? 'cobrancas' : papeis.saldo !== undefined || papeis.debito !== undefined || papeis.credito !== undefined || papeis.historico !== undefined ? 'extrato' : papeis.emissao !== undefined || papeis.numero !== undefined ? 'notas' : 'extrato';
  const pede = tipo === 'cobrancas' ? ['vencimento', 'valor'] : tipo === 'extrato' ? [papeis.data !== undefined ? 'data' : 'pagamentoEm'] : ['numero', 'valor'];
  const certeza = Math.max(0, (pede.every((p) => papeis[p] !== undefined) ? 1 : .3) - duvidas.length * .12 - (h < 0 ? .25 : 0));
  return { assinatura: simples(colunas.join('|')).slice(0, 200), tipo, colunas, papeis, certeza, amostra: corpo.slice(0, 4), linhas: corpo.length, duvidas, corpo };
}
const FORMA: [RegExp, string][] = [[/PIX/, 'pix'], [/BOLETO|TITULO/, 'boleto'], [/CART/, 'cartao'], [/APP|APLICATIVO|IFOOD|99/, 'app'], [/TED|TRANSF|DOC/, 'ted']];
/** Aplica as colunas confirmadas. Linha que não dá para usar sai com aviso, nunca calada. */
export function aplicar(linhas: string[][], s: SuposicaoPlanilha, formato: 'csv' | 'xlsx', empresa?: string): Lido {
  const r = lidoVazio(formato), { corpo } = supor(linhas), g = (l: string[], p: string) => (s.papeis[p] === undefined ? '' : (l[s.papeis[p]] ?? '').trim()); let fora = 0;
  // o separador decimal é decidido pela coluna inteira: uma célula 1.234 sozinha não diz se é mil ou um
  const vals = corpo.flatMap((l) => ['valor', 'debito', 'credito'].map((p) => g(l, p))).filter(Boolean), dec = formato === 'xlsx' && vals.every((v) => /^-?\d+(\.\d+)?(E-?\d+)?$/i.test(v)) ? '.' : vals.some((v) => /,\d{1,2}$/.test(v.replace(/[^\d.,]/g, ''))) ? ',' : vals.some((v) => /\.\d{1,2}$/.test(v.replace(/[^\d.,]/g, ''))) ? '.' : undefined;
  const din = (v: string) => (dec === '.' && /E/i.test(v) ? centavos(Number(v)) : centavos(v, dec));
  for (const l of corpo) {
    const nome = g(l, 'nome'), doc = documento(g(l, 'doc')), cred = din(g(l, 'credito')), deb = din(g(l, 'debito')), v = s.papeis.valor !== undefined ? din(g(l, 'valor')) : cred ? cred : deb ? -Math.abs(deb) : null, id = g(l, 'id');
    if (s.tipo === 'extrato') {
      const dia = dataIso(g(l, 'data') || g(l, 'pagamentoEm')), texto = g(l, 'historico') || nome; if (!dia || !v || /^SALDO/.test(simples(texto))) { if (!/^SALDO|^TOTAL/.test(simples(texto || l.join(' ')))) fora++; continue; }
      const h = lerHistorico(texto); r.pagamentos.push({ classe: 'pagamento', data: dia, valor: Math.abs(v), direcao: v > 0 ? 'receber' : 'pagar', forma: h.forma, nome: nome || h.nome, doc: doc ?? h.doc, codigo: g(l, 'codigo') || null, texto: texto || nome, conta: 'planilha', ids: id ? { planilha: id } : {} });
    } else if (s.tipo === 'cobrancas') {
      const venc = dataIso(g(l, 'vencimento')); if (!venc || !v) { if (!/^TOTAL/.test(simples(l.join(' ')))) fora++; continue; }
      const f = simples(g(l, 'forma')), num = g(l, 'numero'); r.cobrancas.push({ classe: 'cobranca', numero: num, notaNumero: num.replace(/\D*0*(\d+).*/, '$1') || undefined, cliente: { nome: nome || 'sem nome', doc, contato: g(l, 'contato') || undefined }, valor: Math.abs(v), vencimento: venc, forma: FORMA.find(([x]) => x.test(f))?.[1] ?? null, codigo: g(l, 'codigo') || null, direcao: v < 0 ? 'pagar' : 'receber', ids: id ? { erp: id } : {} });
    } else {
      const em = dataIso(g(l, 'emissao') || g(l, 'data')) ?? '', num = g(l, 'numero'); if (!num || !v) { fora++; continue; }
      r.notas.push({ classe: 'nota', formato, numero: num, emissao: em, emissor: { nome: empresa ?? 'sua empresa', doc: null }, tomador: { nome: nome || 'sem nome', doc }, moeda: 'BRL', total: Math.abs(v), liquido: Math.abs(v), itens: [], parcelas: [], impostos: {}, situacao: 'sem-autorizacao', cartas: [], falhas: [{ campo: 'origem', texto: 'Veio de planilha, sem o XML que prova a nota.', grave: false }], ids: id ? { erp: id } : {} });
    }
  }
  if (fora) r.avisos.push(`${fora} ${fora === 1 ? 'linha ficou de fora' : 'linhas ficaram de fora'} por falta de data ou de valor.`); return r;
}
