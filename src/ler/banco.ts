/** Extrato OFX e retorno de cobrança CNAB 240 e 400. */
import { cpfValido, cnpjValido, dataIso, limpaCnpj, simples, soDigitos } from '../nucleo/basico.ts';
import { lidoVazio, Recusa, type Lido } from '../nucleo/tipos.ts';
import { textoDe } from './xml.ts';

type Pg = Lido['pagamentos'][number];
const RUIDO = new Set('PIX TED DOC TEF RECEBIDO RECEBIDA RECEBIMENTO ENVIADO ENVIADA TRANSF TRANSFERENCIA TRANSFERIDA BOLETO CARTAO CREDITO DEBITO PAGAMENTO PGTO PAGTO PAG LIQUIDACAO LIQ COBRANCA REPASSE QR CODE QRCODE DEP DEPOSITO CNPJ CPF DE DA DO REF CONTA CC AG AGENCIA BANCO REM DES REMETENTE DESTINATARIO SISPAG'.split(' '));
/** Banco escreve tudo numa linha só. Daqui saem a forma, o documento e o nome de quem pagou. */
export function lerHistorico(texto: string): Pick<Pg, 'forma' | 'nome' | 'doc'> {
  const s = simples(texto), cru = texto.toUpperCase();
  const forma = /\bPIX\b|QR ?CODE/.test(s) ? 'pix' : /BOLETO|COBRANCA|TITULO|\bLIQ/.test(s) ? 'boleto' : /CARTAO|CIELO|REDECARD|STONE|GETNET|PAGSEGURO|VISA|MASTER|\bELO\b/.test(s) ? 'cartao' : /IFOOD|\b99\b|RAPPI|REPASSE/.test(s) ? 'app' : /\bTED\b|\bDOC\b|\bTEF\b|TRANSF/.test(s) ? 'ted' : null;
  let doc: string | null = null;
  const m = /\*{3}[.\s]?(\d{3})[.\s]?(\d{3})[-.\s]?\*{2,3}/.exec(cru); if (m) doc = `***${m[1]}${m[2]}**`;
  if (!doc) for (const x of cru.matchAll(/(?<![0-9A-Z])[0-9A-Z]{2}\.?[0-9A-Z]{3}\.?[0-9A-Z]{3}\/?[0-9A-Z]{4}-?\d{2}(?![0-9A-Z])/g)) { const c = limpaCnpj(x[0]); if (/\d/.test(c.slice(0, 12)) && cnpjValido(c)) { doc = c; break; } }
  if (!doc) for (const x of cru.matchAll(/(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/g)) if (cpfValido(x[0])) { doc = soDigitos(x[0]); break; }
  const nome = s.split(' ').filter((p) => /^[A-Z]+$/.test(p) && !RUIDO.has(p)).join(' ') || null;
  return { forma, doc, nome: nome && nome.length > 2 && !/^(RENDIMENTO|ESTORNO|TARIFA|IOF|JUROS|SALDO|APLICACAO)/.test(nome) ? nome : null };
}

/* ---------- OFX 1 (SGML) e 2 (XML) ---------- */
export function lerOfx(b: Uint8Array): Lido {
  const cab = new TextDecoder('latin1').decode(b.subarray(0, 600)), utf = /ENCODING:\s*(UTF-?8|UNICODE)/i.test(cab) || /<\?xml/i.test(cab), s = utf ? textoDe(b) : /CHARSET:\s*1252|8859/i.test(cab) ? new TextDecoder('windows-1252').decode(b) : textoDe(b);
  const r = lidoVazio('ofx'), campo = (t: string, k: string) => { const m = new RegExp(`<${k}>([^<\\r\\n]*)`, 'i').exec(t); const v = m?.[1].trim().replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'); return v || null; };
  if (!/<OFX>/i.test(s)) throw new Recusa('ofx', 'O arquivo tem cara de OFX, mas falta a parte do extrato.', 'Exporte de novo no site do banco.');
  const extratos = s.split(/<(?:CC|INV)?STMTRS>/i).slice(1); if (!extratos.length) throw new Recusa('ofx', 'O OFX não traz nenhum extrato.', 'No site do banco, escolha o período e exporte de novo.');
  for (const e of extratos) {
    const conta = [campo(e, 'BANKID'), campo(e, 'ACCTID')].filter(Boolean).join('/') || 'conta', blocos = e.split(/<STMTTRN>/i).slice(1);
    for (const t0 of blocos) {
      const t = t0.split(/<\/STMTTRN>|<\/BANKTRANLIST>/i)[0], cru = campo(t, 'TRNAMT') ?? '', v = Number(/,\d{1,2}$/.test(cru) ? cru.replace(/\./g, '').replace(',', '.') : cru.replace(/,/g, '')), dia = dataIso((campo(t, 'DTPOSTED') ?? '').slice(0, 8)), fit = campo(t, 'FITID');
      if (!Number.isFinite(v) || !dia) { r.avisos.push(`Um lançamento veio sem valor ou sem data e ficou de fora${fit ? ` (${fit})` : ''}.`); continue; }
      if (!v) continue;
      const nome = campo(t, 'NAME'), memo = campo(t, 'MEMO'), texto = [nome, memo].filter((x, i, l) => x && l.indexOf(x) === i).join(' '), h = lerHistorico(texto), ref = campo(t, 'CHECKNUM') ?? campo(t, 'REFNUM');
      r.pagamentos.push({ classe: 'pagamento', data: dia, valor: Math.round(Math.abs(v) * 100), direcao: v > 0 ? 'receber' : 'pagar', ...h, codigo: null, texto: texto || (campo(t, 'TRNTYPE') ?? 'lançamento'), conta, ids: { ...(fit ? { banco: fit } : {}), ...(ref && ref !== fit && !/^0+$/.test(ref) ? { documento: ref } : {}) } });
    }
  }
  return r;
}

/* ---------- CNAB ---------- */
export const BANCOS: Record<string, string> = { '001': 'Banco do Brasil', '033': 'Santander', '041': 'Banrisul', '077': 'Inter', '104': 'Caixa', '136': 'Unicred', '208': 'BTG', '237': 'Bradesco', '341': 'Itaú', '422': 'Safra', '748': 'Sicredi', '756': 'Sicoob' };
/**
 * Onde cada banco guarda o que interessa. Conferido com os manuais do Itaú e do Bradesco e com os leiautes abertos de @banco-br/cnab_yaml (MIT), em 01/01/2027.
 * As posições são as do manual: a primeira é 1. O que o banco não muda fica no padrão.
 */
interface Leiaute400 { nosso: [number, number]; credito: [number, number]; tarifa: [number, number]; liquida: string[] }
const P400 = (nosso: [number, number], o: Partial<Leiaute400> = {}): Leiaute400 => ({ nosso, credito: [296, 301], tarifa: [176, 188], liquida: ['06', '07', '08', '10', '15', '17'], ...o });
export const LEIAUTE400: Record<string, Leiaute400> = {
  '341': P400([63, 70], { liquida: ['06', '07', '08', '10', '59'] }), '237': P400([71, 82], { liquida: ['06', '15', '17'] }), '033': P400([63, 70]), '041': P400([63, 72], { liquida: ['06', '07', '08', '15'] }),
  '001': P400([64, 80], { credito: [176, 181], tarifa: [182, 188], liquida: ['05', '06', '07', '08', '15'] }), '756': P400([63, 74], { credito: [176, 181], tarifa: [182, 188], liquida: ['05', '06', '15'] }), '104': P400([63, 73], { credito: [294, 299], liquida: ['21', '22'] }),
};
interface LeiauteT { nosso: [number, number]; seu: [number, number]; venc: [number, number]; valor: [number, number]; tipo: number; doc: [number, number]; nome: [number, number]; tarifa: [number, number] }
const T240: LeiauteT = { nosso: [38, 57], seu: [59, 73], venc: [74, 81], valor: [82, 96], tipo: 133, doc: [134, 148], nome: [149, 188], tarifa: [199, 213] };
/** O Santander anda quatro casas para trás no segmento T. Ler pelo padrão troca o valor do título por lixo. */
export const LEIAUTE240: Record<string, LeiauteT> = { '033': { nosso: [41, 53], seu: [55, 69], venc: [70, 77], valor: [78, 92], tipo: 128, doc: [129, 143], nome: [144, 183], tarifa: [194, 208] }, '104': { ...T240, nosso: [47, 57], seu: [59, 69] } };
const CONFERIDOS240 = new Set(['001', '033', '041', '104', '237', '341', '748', '756']), LIQUIDA240 = new Set(['06', '17']);
const int = (l: string, a: number, b: number) => Number(soDigitos(l.slice(a - 1, b)) || 0), corte = (l: string, a: number, b: number) => l.slice(a - 1, b).trim(), zeros = (s: string) => s.replace(/^0+/, '') || s;
const pagamento = (o: Partial<Pg>): Pg => ({ classe: 'pagamento', data: '', valor: 0, direcao: 'receber', forma: 'boleto', nome: null, doc: null, codigo: null, texto: '', conta: '', ids: {}, ...o });

export function lerCnab400(b: Uint8Array): Lido {
  const linhas = new TextDecoder('windows-1252').decode(b).split(/\r?\n/).filter((l) => l.trim()), h = linhas[0], r = lidoVazio('cnab400'), banco = h.slice(76, 79), certo = LEIAUTE400[banco], L = certo ?? P400([63, 82]); let outras = 0;
  if (h[1] === '1') throw new Recusa('remessa', 'Este é o arquivo de remessa, o que você manda ao banco.', 'Baixe o arquivo de retorno, que diz o que foi pago.');
  if (!certo) r.avisos.push(`Ainda não conferi o leiaute do banco ${banco}. Compare dois ou três valores antes de aprovar.`);
  linhas.slice(1).forEach((l, i) => {
    if (!'17'.includes(l[0]) || l.length < 300) return; const pago = int(l, 254, 266); if (!L.liquida.includes(l.slice(108, 110)) || !pago) { outras++; return; }
    const nosso = corte(l, ...L.nosso), seu = corte(l, 117, 126), oco = dataIso(l.slice(110, 116)) ?? '', cred = dataIso(corte(l, ...L.credito)) ?? oco;
    r.pagamentos.push(pagamento({ data: oco || cred, valor: pago, bruto: int(l, 153, 165), tarifa: int(l, ...L.tarifa), codigo: seu || nosso || null, texto: `Boleto ${seu || nosso}`, conta: banco, ids: { ...(nosso ? { nossoNumero: nosso } : {}), ...(seu ? { seuNumero: seu } : {}), credito: cred, linha: String(i + 2) } }));
  });
  if (outras) r.avisos.push(`${outras} ${outras === 1 ? 'linha avisa' : 'linhas avisam'} registro, baixa ou alteração, sem dinheiro novo.`); return r;
}
export function lerCnab240(b: Uint8Array): Lido {
  const linhas = new TextDecoder('windows-1252').decode(b).split(/\r?\n/).filter((l) => l.trim()), h = linhas[0], r = lidoVazio('cnab240'), banco = h.slice(0, 3), L = LEIAUTE240[banco] ?? T240; let t: string | null = null, outras = 0;
  if (h[142] === '1') throw new Recusa('remessa', 'Este é o arquivo de remessa, o que você manda ao banco.', 'Baixe o arquivo de retorno, que diz o que foi pago.');
  if (!CONFERIDOS240.has(banco)) r.avisos.push(`Ainda não conferi o leiaute do banco ${banco}. Compare dois ou três valores antes de aprovar.`);
  linhas.forEach((l, i) => {
    if (l[7] !== '3') return; if (l[13] === 'T') { t = l; return; } if (l[13] !== 'U' || !t) return; const T = t, pago = int(l, 78, 92); t = null; if (!LIQUIDA240.has(l.slice(15, 17)) || !pago) { outras++; return; }
    const tipo = T[L.tipo - 1], cru = corte(T, ...L.doc), doc = tipo === '1' ? soDigitos(cru).slice(-11) : tipo === '2' ? limpaCnpj(cru).slice(-14) : null, nosso = corte(T, ...L.nosso), seu = corte(T, ...L.seu), oco = dataIso(l.slice(137, 145), 'dma') ?? '', cred = dataIso(l.slice(145, 153), 'dma') ?? oco;
    r.pagamentos.push(pagamento({ data: oco || cred, valor: pago, bruto: int(T, ...L.valor), tarifa: int(T, ...L.tarifa), codigo: seu || zeros(nosso) || null, texto: `Boleto ${seu || zeros(nosso)}`, conta: banco, nome: corte(T, ...L.nome) || null, doc: doc && !/^0+$/.test(doc) ? doc : null, ids: { ...(nosso ? { nossoNumero: nosso } : {}), ...(seu ? { seuNumero: seu } : {}), credito: cred, linha: String(i + 1) } }));
  });
  if (outras) r.avisos.push(`${outras} ${outras === 1 ? 'título só avisa' : 'títulos só avisam'} registro ou alteração, sem dinheiro novo.`);
  if (!r.pagamentos.length && !outras) throw new Recusa('cnab-vazio', 'O arquivo é CNAB 240, mas não traz retorno de cobrança.', 'Pode ser retorno de pagamento ou de extrato. Exporte o retorno de cobrança.'); return r;
}
