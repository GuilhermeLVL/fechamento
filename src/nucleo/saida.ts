/** O que sai do Fechamento: planilhas, lançamentos para a contabilidade e avisos assinados para outros sistemas. */
import { strToU8, zipSync } from 'fflate';
import { Base, FORMA } from './base.ts';
import { mostraData, mostraDoc, numero } from './basico.ts';
import { fichas, type Ficha } from './busca.ts';
import { hmacHex, iguais } from './sha256.ts';

export type Celula = string | number | { data: string } | { valor: number };
/** Texto que começa com = + - @ vira fórmula no Excel. Um cliente chamado "=HYPERLINK" não pode rodar nada na máquina do contador. */
const seguro = (s: string) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);
/** `ponto`: dinheiro com ponto decimal e data em AAAA-MM-DD, para a planilha de quem não usa vírgula. */
export function csv(t: Celula[][], sep = ';', ponto = false) {
  const c = (x: Celula) => { const s = typeof x === 'number' ? String(x) : typeof x === 'string' ? seguro(x) : 'data' in x ? (ponto ? x.data : mostraData(x.data)) : ponto ? (x.valor / 100).toFixed(2) : numero(x.valor).replace(/\./g, ''); return /["\n\r]/.test(s) || s.includes(sep) ? `"${s.replace(/"/g, '""')}"` : s; };
  return strToU8(`\ufeff${t.map((l) => l.map(c).join(sep)).join('\r\n')}\r\n`);
}
const xe = (s: string) => s.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');
const coluna = (i: number) => { let s = ''; for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
/** XLSX de verdade: dinheiro é número, data é data, primeira linha fica presa. */
export function xlsx(abas: { nome: string; linhas: Celula[][] }[]) {
  const folha = (l: Celula[][]) => { const larg = (l[0] ?? []).map((_, i) => Math.min(48, Math.max(10, ...l.slice(0, 200).map((r) => { const x = r[i]; return (typeof x === 'string' ? x.length : 12) + 2; })))); return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${larg.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${l.map((r, y) => `<row r="${y + 1}">${r.map((x, i) => { const ref = `${coluna(i)}${y + 1}`, s = y === 0 ? ' s="3"' : ''; return typeof x === 'string' ? `<c r="${ref}" t="inlineStr"${s}><is><t xml:space="preserve">${xe(x)}</t></is></c>` : typeof x === 'number' ? `<c r="${ref}"><v>${x}</v></c>` : 'data' in x ? (x.data ? `<c r="${ref}" s="1"><v>${Math.round(Date.parse(x.data) / 864e5) + 25569}</v></c>` : `<c r="${ref}"/>`) : `<c r="${ref}" s="2"><v>${(x.valor / 100).toFixed(2)}</v></c>`; }).join('')}</row>`).join('')}</sheetData></worksheet>`; };
  const z: Record<string, Uint8Array> = { '[Content_Types].xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${abas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`), '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'), 'xl/workbook.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${abas.map((a, i) => `<sheet name="${xe(a.nome.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`), 'xl/_rels/workbook.xml.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${abas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${abas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`), 'xl/styles.xml': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>') };
  abas.forEach((a, i) => { z[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(folha(a.linhas)); }); return zipSync(z, { level: 6 });
}

/* ---------- as tabelas ---------- */
const NOME = { nota: 'Nota', cobranca: 'Cobrança', pagamento: 'Pagamento' };
export function tabelaRegistros(b: Base, l: Ficha[] = fichas(b)): Celula[][] {
  return [['Tipo', 'Número', 'Empresa', 'Documento', 'Data', 'Valor', 'Moeda', 'Situação', 'Responsável', 'Id no Fechamento', 'Id no ERP', 'Id no banco', 'Id no emissor', 'Arquivo'], ...l.map((f): Celula[] => [NOME[f.r.classe], f.numero, f.quem, mostraDoc(f.doc, b.revelados.has(f.r.id)), { data: f.data }, { valor: f.valor }, f.r.classe === 'nota' ? f.r.moeda : 'BRL', f.situacao, f.dono ?? '', f.r.id, f.r.ids.erp ?? '', f.r.ids.banco ?? f.r.ids.nossoNumero ?? '', f.r.ids.sefaz ?? f.r.ids.nfse ?? f.r.ids.sat ?? f.r.ids.sdi ?? '', b.arquivos.get(f.r.arquivo)?.nome ?? ''])];
}
export function tabelaBaixas(b: Base): Celula[][] {
  return [['Pagamento em', 'Valor pago', 'Cobrança', 'Cliente', 'Documento', 'Valor cobrado', 'Juros', 'Taxa', 'Diferença', 'Quem aprovou', 'Regra', 'Registro na trilha', 'Id no ERP', 'Id no banco'], ...[...b.baixas.values()].flatMap((x) => x.cobs.map((id, i): Celula[] => { const p = b.pagamentos.get(x.pag)!, c = b.cobrancas.get(id)!; return [{ data: p.data }, { valor: i ? 0 : p.valor }, c.numero, c.cliente.nome, mostraDoc(c.cliente.doc), { valor: c.valor }, { valor: i ? 0 : x.juros }, { valor: i ? 0 : x.taxa }, { valor: i ? 0 : x.diferenca }, x.segundo ? `${x.quem} (segunda aprovação)` : x.quem, x.regra, x.n, c.ids.erp ?? '', p.ids.banco ?? p.ids.nossoNumero ?? '']; }))];
}
/**
 * Lançamentos em partidas dobradas, no leiaute genérico descrito em docs/journal-layout.md. Cada baixa soma zero.
 * As contas são nomes de exemplo: cada contador troca pelo código do seu plano.
 */
export const CONTAS = { banco: 'Bancos conta movimento', clientes: 'Clientes a receber', fornecedores: 'Fornecedores a pagar', juros: 'Juros recebidos', taxa: 'Taxas de cartão e aplicativo', desconto: 'Descontos concedidos', jurosPagos: 'Juros pagos', cambio: 'Variação cambial' };
export interface Lancamento { lote: string; data: string; conta: string; dc: 'D' | 'C'; valor: number; historico: string; documento: string; origem: number }
export function lancamentos(b: Base): Lancamento[] {
  const l: Lancamento[] = [];
  for (const x of b.baixas.values()) {
    const p = b.pagamentos.get(x.pag)!, cs = x.cobs.map((c) => b.cobrancas.get(c)!), rec = p.direcao === 'receber', hist = `${FORMA[p.forma ?? ''] ?? 'pagamento'} ${cs[0].cliente.nome}`.replace(/^./, (c) => c.toUpperCase()), doc = cs.map((c) => c.numero).join('+'), moeda = cs.some((c) => (b.notaDe(c)?.moeda ?? 'BRL') !== 'BRL');
    const põe = (conta: string, dc: 'D' | 'C', valor: number) => valor > 0 && l.push({ lote: x.id, data: p.data, conta, dc, valor, historico: hist, documento: doc, origem: x.n }); const parcial = [...b.cobrancas.values()].some((c) => c.ids.saldoDe && x.cobs.includes(c.ids.saldoDe)), cob = moeda || parcial ? p.valor : cs.reduce((t, c) => t + c.valor, 0), d = p.valor - cob;
    if (rec) { põe(CONTAS.banco, 'D', p.valor); if (d < 0) põe(x.taxa ? CONTAS.taxa : CONTAS.desconto, 'D', -d); põe(CONTAS.clientes, 'C', cob); if (d > 0) põe(CONTAS.juros, 'C', d); }
    else { põe(CONTAS.fornecedores, 'D', cob); if (d > 0) põe(CONTAS.jurosPagos, 'D', d); põe(CONTAS.banco, 'C', p.valor); if (d < 0) põe(CONTAS.desconto, 'C', -d); }
  }
  return l;
}
export const tabelaLancamentos = (b: Base): Celula[][] => [['Lote', 'Data', 'Conta', 'Débito ou crédito', 'Valor', 'Histórico', 'Documento', 'Registro na trilha'], ...lancamentos(b).map((x): Celula[] => [x.lote, { data: x.data }, x.conta, x.dc, { valor: x.valor }, x.historico, x.documento, x.origem])];
export function json(b: Base) {
  return { gerado: b.o.agora(), empresa: b.o.empresa, mes: b.o.mes, seloFinal: b.eventos.at(-1)?.selo ?? null, resumo: b.resumo(), registros: fichas(b).map((f) => ({ id: f.r.id, tipo: f.r.classe, numero: f.numero, empresa: f.quem, documento: ehAberto(b, f), data: f.data, valor: f.valor / 100, situacao: f.situacao, ids: f.r.ids })), baixas: [...b.baixas.values()].map((x) => ({ id: x.id, pagamento: x.pag, cobrancas: x.cobs, regra: x.regra, quem: x.quem, quando: x.quando, registro: x.n })) };
}
const ehAberto = (b: Base, f: Ficha) => (f.doc && /^\d{11}$/.test(f.doc) && !b.revelados.has(f.r.id) ? mostraDoc(f.doc) : f.doc);

/* ---------- webhook ---------- */
/** Assinatura no mesmo desenho da Stripe: t=segundos,v1=HMAC-SHA256(segredo, "t.corpo"). Quem recebe recusa o que passou de cinco minutos. */
export const assinar = (corpo: string, segredo: string, agora: number) => `t=${Math.floor(agora / 1000)},v1=${hmacHex(segredo, `${Math.floor(agora / 1000)}.${corpo}`)}`;
export function conferirAssinatura(corpo: string, cabecalho: string, segredos: string[], agora: number, tolera = 300) { const p = cabecalho.split(',').map((x) => x.split('=')), t = Number(p.find(([k]) => k === 't')?.[1]), v = p.filter(([k]) => k === 'v1').map(([, x]) => x); return Number.isFinite(t) && Math.abs(agora / 1000 - t) <= tolera && segredos.some((s) => v.some((x) => iguais(x, hmacHex(s, `${t}.${corpo}`)))); }
export interface Tentativa { n: number; quando: number; codigo: number | null; espera: number; erro?: string }
/** Seis tentativas: na hora, 30 s, 2 min, 10 min, 1 h, 6 h, com sorteio de 20% para não voltar todo mundo junto. */
export const ESPERAS = [0, 30, 120, 600, 3600, 21600];
export async function entregar(o: { url: string; evento: { id: string; tipo: string; dados: unknown }; segredo: string; fetch: typeof fetch; agora: () => number; dormir: (ms: number) => Promise<void>; sorte?: () => number; conta?: (t: Tentativa) => void }) {
  const corpo = JSON.stringify(o.evento), l: Tentativa[] = [];
  for (let i = 0; i < ESPERAS.length; i++) {
    const espera = ESPERAS[i] * 1000 * (1 + (o.sorte?.() ?? Math.random()) * .2); if (espera) await o.dormir(espera); const t: Tentativa = { n: i + 1, quando: o.agora(), codigo: null, espera };
    try { const r = await o.fetch(o.url, { method: 'POST', body: corpo, headers: { 'content-type': 'application/json', 'fechamento-id': o.evento.id, 'fechamento-tentativa': String(i + 1), 'fechamento-assinatura': assinar(corpo, o.segredo, o.agora()) }, redirect: 'manual', signal: AbortSignal.timeout(10_000) }); t.codigo = r.status; l.push(t); o.conta?.(t); if (r.status >= 200 && r.status < 300) return { ok: true, tentativas: l }; if (r.status === 410) return { ok: false, tentativas: l, desligar: true }; }
    catch (e) { t.erro = String((e as Error).message ?? e); l.push(t); o.conta?.(t); }
  }
  return { ok: false, tentativas: l };
}
