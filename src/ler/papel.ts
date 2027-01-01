/** Nota em papel: PDF com texto ou imagem já lida por OCR. Recebe pedaços de texto com lugar na página e procura cada campo perto do seu rótulo. */
import { abrirChave, centavos, chaveValida, dataIso, documento, simples, soDigitos, somaDias } from '../nucleo/basico.ts';
import { lidoVazio, type Falha, type Lido } from '../nucleo/tipos.ts';

/** y cresce para baixo. Página começa no zero de novo. */
export interface Pedaco { t: string; x: number; y: number; w: number; h: number; p?: number }
interface P extends Pedaco { s: string }
const meioY = (a: Pedaco) => a.y + a.h / 2;

/** Procura o valor ao lado ou logo abaixo do rótulo. Fica com o candidato mais perto que passar no teste. */
function perto<T>(ps: P[], rotulos: RegExp[], le: (t: string) => T | null, { lado = 420, baixo = 46 } = {}): { v: T; r: P } | null {
  for (const rot of rotulos) for (const r of ps) {
    const m = rot.exec(r.s); if (!m) continue;
    const resto = r.t.slice(Math.min(r.t.length, m.index + m[0].length)), v0 = /[\dA-Za-z]/.test(resto) ? le(resto.replace(/^[\s:.-]+/, '')) : null; if (v0 !== null) return { v: v0, r };
    // a caixa do campo vai até o rótulo seguinte da mesma linha: o valor costuma vir encostado na direita dela
    const fimCaixa = Math.min(r.x + Math.max(r.w, 90) + 90, ...ps.filter((o) => o !== r && o.p === r.p && o.x > r.x + r.w - 2 && Math.abs(meioY(o) - meioY(r)) < r.h * .7).map((o) => o.x - 1));
    let b: { v: T; r: P } | null = null, q = Infinity;
    for (const c of ps) { if (c === r || c.p !== r.p) continue; const dy = meioY(c) - meioY(r), dx = c.x - (r.x + r.w), mesma = Math.abs(dy) < Math.max(r.h, c.h) * .7; let k = Infinity; if (mesma && dx > -4 && dx < lado) k = dx * .6; else if (dy > 2 && dy < baixo && c.x < Math.max(fimCaixa, r.x + r.w) && (c.x + c.w / 2 > r.x - 4 || c.x > r.x - 8)) k = dy * 2 + Math.abs(c.x - r.x) * .35; if (k >= q) continue; const v = le(c.t); if (v !== null) { q = k; b = { v, r: c }; } }
    if (b) return b;
  }
  return null;
}
const real = (t: string) => (/\d[.,]\d{2}(?!\d)/.test(t) && !/[A-Za-z]{3}/.test(t) ? centavos(/(-?[\d.,]*\d[.,]\d{2})(?!\d)/.exec(t)?.[1]) : null);
const dia = (t: string) => { const m = /\d{2}[/.-]\d{2}[/.-]\d{4}|\d{4}-\d{2}-\d{2}/.exec(t); return m ? dataIso(m[0]) : null; };
const doc = (t: string) => { for (const m of t.toUpperCase().matchAll(/(?<![0-9A-Z])(?:[0-9A-Z]{2}\.?[0-9A-Z]{3}\.?[0-9A-Z]{3}\s?\/?\s?[0-9A-Z]{4}\s?-?\s?\d{2}|\d{3}\.?\d{3}\.?\d{3}-?\d{2})(?![0-9A-Z])/g)) { const d = documento(m[0]); if (d) return d; } return null; };
const inteiro = (t: string) => { const m = /(?:N[º°ºo.]?\s*)?(\d[\d.]*)/i.exec(t.trim()); const n = m ? soDigitos(m[1]) : ''; return n && n.length <= 15 && !/\d[,/]\d/.test(t) ? String(Number(n)) : null; };
const nome = (t: string) => (/[A-Za-zÀ-ú]{3}/.test(t) && t.length > 4 && !/CNPJ|CPF|INSCRI|ENDERE|RAZ[AÃ]O|MUNIC[IÍ]PIO|EMAIL|E-MAIL|TELEFONE/i.test(t) ? t.trim() : null);

/** Junta pedaços vizinhos da mesma linha: muito PDF solta cada palavra, ou cada letra, separada. */
function costura(l: Pedaco[]): P[] {
  const o = [...l].filter((x) => x.t.trim()).sort((a, b) => (a.p ?? 0) - (b.p ?? 0) || meioY(a) - meioY(b) || a.x - b.x), linhas: Pedaco[][] = [];
  for (const x of o) { const u = linhas.at(-1); if (u && u[0].p === x.p && Math.abs(meioY(u[0]) - meioY(x)) < Math.max(u[0].h, x.h) * .5) u.push(x); else linhas.push([x]); }
  return linhas.flatMap((u) => { u.sort((a, b) => a.x - b.x); const r: P[] = []; for (const x of u) { const a = r.at(-1), vao = a ? x.x - (a.x + a.w) : Infinity; if (a && vao < Math.max(a.h, x.h) * .55 && Math.abs(a.h - x.h) < a.h * .2) { a.t += (vao > x.h * .12 ? ' ' : '') + x.t; a.w = x.x + x.w - a.x; } else r.push({ ...x, s: '' }); } return r.map((x) => ({ ...x, s: simplesIgual(x.t) })); });
}
/** Mesmo comprimento do original, para o índice do rótulo valer no texto cru. */
const simplesIgual = (t: string) => [...t].map((c) => c.normalize('NFD')[0].toUpperCase()).join('');

const UFS = new Set('11 12 13 14 15 16 17 21 22 23 24 25 26 27 28 29 31 32 33 35 41 42 43 50 51 52 53'.split(' '));
/** Chave de 44 impressa em blocos de quatro. Um em cada onze números ao acaso fecha o dígito, então estado, mês e modelo também precisam existir. */
export function acharChave(texto: string): string | null {
  const t = texto.toUpperCase(); for (const m of t.matchAll(/(?<![0-9A-Z])\d(?:[ .]?[0-9A-Z]){43}(?![0-9A-Z])/g)) { const k = m[0].replace(/[ .]/g, ''); if (chaveValida(k) && UFS.has(k.slice(0, 2)) && /^(55|65|57|67|58)$/.test(k.slice(20, 22)) && Number(k.slice(4, 6)) <= 12) return k; } return null;
}
/** Linha digitável de boleto: 47 números, com três dígitos de conferência. O fator de vencimento recomeçou em 1000 no dia 22/02/2025. */
export function lerLinhaDigitavel(t: string) {
  const m = /\d{5}\.?\d{5}\s*\d{5}\.?\d{6}\s*\d{5}\.?\d{6}\s*\d\s*\d{14}/.exec(t); if (!m) return null; const d = soDigitos(m[0]), m10 = (s: string) => { let k = 2, r = 0; for (let i = s.length - 1; i >= 0; i--) { const x = Number(s[i]) * k; r += x > 9 ? x - 9 : x; k = k === 2 ? 1 : 2; } return (10 - (r % 10)) % 10; };
  if (d.length !== 47 || m10(d.slice(0, 9)) !== +d[9] || m10(d.slice(10, 20)) !== +d[20] || m10(d.slice(21, 31)) !== +d[31]) return null;
  const f = Number(d.slice(33, 37)), velho = f ? somaDias('1997-10-07', f) : null; return { banco: d.slice(0, 3), linha: d, valor: Number(d.slice(37)), vencimento: f ? (velho! < '2024-06-01' ? somaDias('2025-02-22', f - 1000) : velho!) : null };
}

export function lerPapel(pedacos: Pedaco[], porImagem = false): Lido | null {
  const ps = costura(pedacos), texto = ps.map((p) => p.t).join('\n'), S = simples(texto), r = lidoVazio(porImagem ? 'imagem' : 'pdf'), f: Falha[] = [];
  const bol = lerLinhaDigitavel(texto); if (bol && bol.valor) { const ben = perto(ps, [/BENEFICIARIO|CEDENTE/], nome), d = perto(ps, [/CNPJ\/CPF|CNPJ/], doc); const num = perto(ps, [/N[ºO°]? DO DOCUMENTO|NUMERO DO DOCUMENTO/], inteiro)?.v ?? bol.linha.slice(4, 9); r.cobrancas.push({ classe: 'cobranca', numero: num, cliente: { nome: ben?.v ?? `Boleto ${bol.banco}`, doc: d?.v ?? null }, valor: bol.valor, vencimento: bol.vencimento ?? '', forma: 'boleto', codigo: null, direcao: 'pagar', ids: { linhaDigitavel: bol.linha } }); return r; }
  const chave = ps.map((p) => acharChave(p.t)).find(Boolean) ?? acharChave(ps.map((p) => p.t).join(' ')) ?? null, nac = /(?<!\d)(?:\d ?){50}(?!\d)/.exec(texto)?.[0].replace(/\D/g, '') ?? null;
  const k = chave ? abrirChave(chave) : null, servico = !chave && (/NFS-?E|NOTA FISCAL (ELETRONICA )?DE SERVICO|NOTA DE SERVICO|PREFEITURA|TOMADOR/.test(S) || !!nac), danfe = !!chave || /DANFE/.test(S); if (!danfe && !servico && !/NOTA FISCAL/.test(S)) return null;
  const num = k?.numero ?? perto(ps, [/NUMERO DA NFS-?E/, /NUMERO DA NOTA/, /^N[ºO°.]+ *(?=\d|$)/, /NUMERO\b(?! DO| DE)/, /NOTA N/], inteiro)?.v ?? null;
  const total = perto(ps, servico ? [/VALOR TOTAL (DA|DO) (NFS-?E|NOTA|SERVICO)/, /VALOR (DO|DOS) SERVICOS?/, /VALOR TOTAL/, /^TOTAL DA NOTA/, /^TOTAL/] : [/VALOR TOTAL DA NOTA/, /V\. ?TOTAL DA NOTA/, /VALOR TOTAL DA NF/, /VALOR TOTAL R?\$?$/, /VALOR TOTAL/], real), liq = servico ? perto(ps, [/VALOR LIQUIDO( DA NFS-?E| DA NOTA)?/, /LIQUIDO/], real) : null, iss = servico ? perto(ps, [/VALOR DO ISS(QN)?/, /ISSQN APURADO/, /\bISS(QN)?\b/], real) : null;
  const em = perto(ps, [/DATA (DA|DE) EMISSAO/, /EMISSAO DA NFS-?E/, /EMITIDA EM/, /EMISSAO/, /COMPETENCIA/], dia);
  const corta = (re: RegExp) => { const q = ps.find((p) => re.test(p.s)); return q ? ps.filter((p) => (p.p ?? 0) > (q.p ?? 0) || (p.p === q.p && p.y >= q.y - 1)) : null; };
  // o bloco do cliente: o que está até 95 pontos abaixo do título. Sem documento ali, fica vazio, porque o próximo CNPJ da página é da transportadora
  const bloco = (re: RegExp, ultimo = false) => { const l = ps.filter((p) => re.test(p.s)), q = ultimo ? l.at(-1) : l[0]; return q ? ps.filter((p) => p.p === q.p && p.y >= q.y - 1 && p.y < q.y + (porImagem ? 2e4 : 95) && (p.x >= q.x - 12 || !ps.some((o) => o.p === q.p && o !== q && Math.abs(o.y - q.y) < 3 && o.x < q.x - 60 && o.s.length > 5))) : null; };
  const dest = k?.modelo === '57' ? bloco(/TOMADOR DO SERVICO/, true) : (bloco(/^(DADOS DO )?(DESTINATARIO|TOMADOR|CLIENTE)/) ?? bloco(/DESTINATARIO|TOMADOR|CLIENTE/)), docs = ps.map((p) => doc(p.t)).filter((x): x is string => !!x), emissor = k?.emissor ?? (danfe ? ps.filter((p) => !/RECEBEMOS|DESTINATARIO ?:/.test(p.s) && dest?.[0] && p.p === dest[0].p && p.y < dest[0].y).map((p) => doc(p.t)).filter(Boolean).at(-1) ?? null : null) ?? (danfe ? null : (corta(/PRESTADOR|EMITENTE/) ?? ps).map((p) => doc(p.t)).find(Boolean) ?? docs[0] ?? null), cli = dest ? dest.map((p) => doc(p.t)).find((x) => x && x !== emissor) ?? null : porImagem ? docs.find((x) => x !== emissor) ?? null : null;
  const nDest = dest ? perto(dest, [/NOME ?\/ ?RAZAO SOCIAL/, /NOME ?\/ ?NOME EMPRESARIAL/, /RAZAO SOCIAL/, /^NOME/, /^CLIENTE/, /TOMADOR/], nome)?.v : null, pr = corta(/PRESTADOR|EMITENTE|IDENTIFICACAO DO EMITENTE|RECEBEMOS DE/), nEmi = /RECEBEMOS DE (.+?) OS PRODUTOS/i.exec(texto.replace(/\n/g, ' '))?.[1]?.trim() ?? (pr ? perto(pr, [/NOME ?\/ ?RAZAO SOCIAL/, /NOME ?\/ ?NOME EMPRESARIAL/, /RAZAO SOCIAL/, /^NOME/, /PRESTADOR/], nome)?.v : null);
  const falta = (campo: string, q: string) => f.push({ campo, texto: `Não achei ${q} no papel.`, grave: true });
  if (!num) falta('numero', 'o número'); if (!total) falta('total', 'o total'); if (!emissor) falta('emissor', 'o CNPJ de quem emitiu'); if (!cli) falta('tomador', 'o documento do cliente'); if (!em) falta('emissao', 'a data'); if (danfe && !chave) falta('chave', 'a chave de acesso');
  f.push({ campo: 'origem', texto: porImagem ? 'Lida da imagem. Confira antes de aprovar.' : 'Lida do PDF. O XML é a nota que vale.', grave: false });
  r.notas.push({ classe: 'nota', formato: porImagem ? 'imagem' : 'pdf', numero: num ?? '', serie: k?.serie, chave: chave ?? nac ?? undefined, emissao: em?.v ?? '', emissor: { nome: nEmi ?? 'sem nome', doc: emissor }, tomador: { nome: nDest ?? 'sem nome', doc: cli }, moeda: 'BRL', total: total?.v ?? 0, liquido: liq?.v ?? total?.v ?? 0, itens: [], parcelas: [], impostos: iss ? { ISS: iss.v } : {}, situacao: /CANCELAD[AO]/.test(S) ? 'cancelada' : chave || nac ? 'valida' : 'sem-autorizacao', cartas: [], falhas: f, ids: { ...(chave ? { sefaz: chave } : {}), ...(nac ? { nfse: nac } : {}) }, lidaPorImagem: porImagem || undefined });
  return r;
}
