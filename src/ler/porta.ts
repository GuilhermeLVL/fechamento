/** A porta de entrada: olha os primeiros bytes, decide o que é e chama o leitor certo. Não confia no nome do arquivo. */
import { gunzipSync } from 'fflate';
import { soDigitos } from '../nucleo/basico.ts';
import { lidoVazio, Recusa, type Formato, type Lido, type SuposicaoPlanilha } from '../nucleo/tipos.ts';
import { lerCnab240, lerCnab400, lerOfx } from './banco.ts';
import { formatoDoXml, lerFiscal } from './fiscal.ts';
import { lerPapel, type Pedaco } from './papel.ts';
import { aplicar, linhasCsv, linhasXlsx, supor } from './planilha.ts';
import { acha, lerXml, todos, type No } from './xml.ts';

export const MAIOR_ARQUIVO = 40 * 1024 * 1024;
/** O que depende do ambiente: abrir PDF e ler imagem. No navegador e no servidor são peças diferentes. */
export interface Ajudas {
  pdf?: (b: Uint8Array) => Promise<{ pedacos: Pedaco[]; paginas: number }>;
  ocr?: (b: Uint8Array, tipo: 'pdf' | 'imagem') => Promise<Lido>;
  /** colunas que a pessoa já confirmou para planilhas com este cabeçalho */
  planilhas?: Record<string, Pick<SuposicaoPlanilha, 'tipo' | 'papeis'>>;
  empresa?: string;
}
const comeca = (b: Uint8Array, ...x: number[]) => x.every((v, i) => b[i] === v);
export type Casca = 'vazio' | 'zip' | 'xlsx' | 'xls' | 'pdf' | 'imagem' | 'heic' | 'xml' | 'ofx' | 'cnab240' | 'cnab400' | 'p7m' | 'csv' | 'binario';
export function casca(b: Uint8Array): Casca {
  if (!b.length) return 'vazio';
  if (comeca(b, 0x50, 0x4b, 3, 4) || comeca(b, 0x50, 0x4b, 5, 6)) { const s = new TextDecoder('latin1').decode(b.length > 400_000 ? new Uint8Array([...b.subarray(0, 4000), ...b.subarray(-60_000)]) : b); return s.includes('xl/workbook.xml') ? 'xlsx' : 'zip'; }
  if (comeca(b, 0x25, 0x50, 0x44, 0x46)) return 'pdf';
  if (comeca(b, 0xff, 0xd8, 0xff) || comeca(b, 0x89, 0x50, 0x4e, 0x47) || (comeca(b, 0x52, 0x49, 0x46, 0x46) && b[8] === 0x57)) return 'imagem';
  if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return 'heic';
  if (comeca(b, 0xd0, 0xcf, 0x11, 0xe0)) return 'xls';
  const t = new TextDecoder(b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : 'latin1').decode(b.subarray(0, 3000)).replace(/^(\ufeff|ï»¿)/, '').trimStart();
  if (/^OFXHEADER|^<OFX>/i.test(t) || /<\?OFX/i.test(t)) return 'ofx';
  if (t.startsWith('<')) return 'xml';
  if (b[0] === 0x30 && (b[1] & 0x80) && /FatturaElettronica/.test(new TextDecoder('latin1').decode(b.subarray(0, 4000)))) return 'p7m';
  const l1 = t.split(/\r?\n/, 1)[0]; if (l1.length === 240 && /^\d{7}0/.test(l1)) return 'cnab240'; if (l1.length === 400 && /^0[12]/.test(l1)) return 'cnab400';
  let ruins = 0; const am = b.subarray(0, 2000); for (const x of am) if (x < 9 || (x > 13 && x < 32)) ruins++; return ruins > am.length * .02 && b[1] !== 0 ? 'binario' : 'csv';
}
const NAO: Partial<Record<Casca, [string, string, string]>> = {
  vazio: ['vazio', 'O arquivo está vazio.', 'Baixe de novo no sistema de origem.'], xls: ['xls', 'É uma planilha no formato antigo do Excel (.xls).', 'Abra e salve como .xlsx, ou exporte em CSV.'],
  heic: ['heic', 'É uma foto HEIC, do iPhone, que o navegador não abre.', 'No iPhone, compartilhe a foto como JPEG.'], p7m: ['p7m', 'É uma fatura italiana assinada (.p7m).', 'Solte o XML sem a assinatura, que o sistema da Itália também entrega.'],
  binario: ['binario', 'Não é um tipo de arquivo que eu conheço.', 'Aceito XML, PDF, foto, OFX, CNAB, CSV, XLSX e ZIP.'],
};
/** Lote da SEFAZ (Distribuição DF-e) e do ambiente nacional da NFS-e: cada documento vem compactado em base64. */
function lote(x: No): Lido {
  const r = lidoVazio('sefaz-lote'); for (const z of todos(acha(x, 'loteDistDFeInt'), 'docZip')) { let b: Uint8Array; try { b = gunzipSync(Uint8Array.from(atob(z.t), (c) => c.charCodeAt(0))); } catch { r.avisos.push(`O documento NSU ${z.a.NSU} do lote não abriu.`); continue; } const y = lerXml(b); if (/^resNFe|^resEvento/.test(y.n)) { r.avisos.push(`NSU ${z.a.NSU} é só um resumo. Falta a manifestação para baixar a nota inteira.`); continue; } const k = lerFiscal(y, formatoDoXml(y)); r.notas.push(...k.notas); r.eventos.push(...k.eventos); } return r;
}
export async function lerArquivo(nome: string, b: Uint8Array, aj: Ajudas = {}): Promise<Lido> {
  if (b.length > MAIOR_ARQUIVO) throw new Recusa('grande', 'O arquivo passa de 40 MB.', 'Exporte um período menor ou divida o arquivo.');
  const c = casca(b), nao = NAO[c]; if (nao) throw new Recusa(...nao);
  if (c === 'xml') {
    const x = lerXml(b), f = formatoDoXml(x); if (f === 'ofx') return lerOfx(b); if (f === 'sefaz-lote') return lote(x);
    if (f === 'desconhecido') { const so = { DPS: 'É a declaração que vira NFS-e, ainda sem autorização.', inutNFe: 'É um pedido para inutilizar números, sem nota dentro.', html: 'É uma página da internet salva com nome de XML.', mdfeProc: 'É um manifesto de carga (MDF-e). Ele não traz valor a receber.', MDFe: 'É um manifesto de carga (MDF-e). Ele não traz valor a receber.' }[x.n]; throw new Recusa('xml-outro', so ?? `É um XML, mas começa por "${x.n.slice(0, 40)}", que não é uma nota que eu conheço.`, 'Solte o XML autorizado da nota.'); }
    const r = lerFiscal(x, f); if (!r.notas.length && !r.eventos.length) throw new Recusa('xml-oco', 'O XML tem o nome de uma nota, mas sem os dados dela.', 'Baixe de novo no sistema que emitiu.'); return r;
  }
  if (c === 'ofx') return lerOfx(b); if (c === 'cnab240') return lerCnab240(b); if (c === 'cnab400') return lerCnab400(b);
  if (c === 'csv' || c === 'xlsx') {
    const l = c === 'csv' ? linhasCsv(b) : linhasXlsx(b); if (l.length < 2 || Math.max(...l.slice(0, 20).map((x) => x.length)) < 2) throw new Recusa('planilha', 'Não achei uma tabela aí dentro.', 'A planilha precisa de pelo menos uma coluna de data e uma de valor.');
    const s = supor(l), sabe = aj.planilhas?.[s.assinatura]; if (sabe) return aplicar(l, { ...s, ...sabe }, c, aj.empresa);
    const { corpo: _, ...so } = s, r = lidoVazio(c); r.planilha = so; return r;
  }
  if (c === 'pdf') {
    if (!aj.pdf) throw new Recusa('pdf', 'Este ambiente não abre PDF.', 'Solte o XML.'); const p = await aj.pdf(b);
    if (p.pedacos.reduce((t, x) => t + soDigitos(x.t).length, 0) >= 20) { const r = lerPapel(p.pedacos); if (r) return r; throw new Recusa('pdf-outro', 'O PDF tem texto, mas não parece nota nem boleto.', 'Se for nota, solte o XML.'); }
    if (aj.ocr) return aj.ocr(b, 'pdf'); throw new Recusa('sem-ocr', 'O PDF é uma imagem, e a leitura de imagem está desligada aqui.', 'Solte o XML.');
  }
  if (c === 'imagem') { if (aj.ocr) return aj.ocr(b, 'imagem'); throw new Recusa('sem-ocr', 'É uma foto, e a leitura de imagem está desligada aqui.', 'Solte o XML.'); }
  throw new Recusa('binario', `Não sei ler ${nome}.`, 'Aceito XML, PDF, foto, OFX, CNAB, CSV, XLSX e ZIP.');
}
/** Depois que a pessoa confirma as colunas. */
export function lerPlanilhaConfirmada(b: Uint8Array, s: SuposicaoPlanilha, empresa?: string): Lido { const c = casca(b) as 'csv' | 'xlsx'; return aplicar(c === 'csv' ? linhasCsv(b) : linhasXlsx(b), s, c, empresa); }
export const formatoDaCasca = (c: Casca): Formato => (({ zip: 'zip', xlsx: 'xlsx', pdf: 'pdf', imagem: 'imagem', ofx: 'ofx', cnab240: 'cnab240', cnab400: 'cnab400', csv: 'csv' }) as Partial<Record<Casca, Formato>>)[c] ?? 'desconhecido';
