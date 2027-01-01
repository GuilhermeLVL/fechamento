/** Leitor de XML pequeno e desconfiado. Não conhece DTD nem entidade externa: arquivo que traz isso é recusado antes de qualquer leitura. */
import { Recusa } from '../nucleo/tipos.ts';

export interface No { n: string; a: Record<string, string>; f: No[]; t: string }
export const LIMITES_XML = { bytes: 20 * 1024 * 1024, fundo: 80, nos: 400_000 };

/** Bytes para texto, respeitando BOM e a codificação declarada. Muito emissor antigo ainda manda ISO-8859-1. */
export function textoDe(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  const cabeca = new TextDecoder('latin1').decode(b.subarray(0, 200));
  const cod = /encoding\s*=\s*["']([\w-]+)/i.exec(cabeca)?.[1]?.toLowerCase() ?? '';
  if (/8859|1252|latin/.test(cod)) return new TextDecoder('windows-1252').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); }
}
const ENT: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const solta = (s: string) => (s.includes('&') ? s.replace(/&(#x?[\da-fA-F]+|\w+);/g, (t, e: string) => {
  if (e[0] !== '#') { if (ENT[e]) return ENT[e]; throw new Recusa('entidade', `O arquivo usa um atalho desconhecido (${t.slice(0, 20)}).`, 'Peça o XML original a quem emitiu.'); }
  const c = e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : '';
}) : s);
const local = (s: string) => s.slice(s.indexOf(':') + 1);
const quebrado = (porque: string) => new Recusa('xml-quebrado', `O XML está quebrado: ${porque}.`, 'Baixe o arquivo de novo no sistema que emitiu a nota.');

export function lerXml(entrada: Uint8Array | string): No {
  const s = typeof entrada === 'string' ? entrada : (() => { if (entrada.length > LIMITES_XML.bytes) throw new Recusa('grande', 'O XML passa de 20 MB. Uma nota tem alguns KB.', 'Confira se é o arquivo certo.'); return textoDe(entrada); })();
  if (/<!(DOCTYPE|ENTITY|ELEMENT|ATTLIST)/i.test(s)) throw new Recusa('xxe', 'O XML traz uma instrução DOCTYPE, que serve para puxar arquivos de fora. Nenhuma nota fiscal usa isso.', 'Não abra este arquivo em outro programa. Confirme com quem enviou.');
  const raiz: No = { n: '', a: {}, f: [], t: '' }, pilha = [raiz]; let i = 0, nos = 0;
  while (i < s.length) {
    const a = s.indexOf('<', i), topo = pilha[pilha.length - 1];
    if (a < 0) { if (s.slice(i).trim() && pilha.length > 1) throw quebrado('acaba no meio'); break; }
    if (a > i && pilha.length > 1) { const t = s.slice(i, a); if (t.trim()) topo.t += solta(t.trim()); }
    if (s.startsWith('<!--', a)) { const f = s.indexOf('-->', a); if (f < 0) throw quebrado('um comentário não fecha'); i = f + 3; continue; }
    if (s.startsWith('<![CDATA[', a)) { const f = s.indexOf(']]>', a); if (f < 0) throw quebrado('um bloco não fecha'); topo.t += s.slice(a + 9, f); i = f + 3; continue; }
    if (s[a + 1] === '?') { const f = s.indexOf('?>', a); if (f < 0) throw quebrado('o cabeçalho não fecha'); i = f + 2; continue; }
    const f = fimDaMarca(s, a); if (f < 0) throw quebrado('acaba no meio');
    if (s[a + 1] === '/') {
      const nome = local(s.slice(a + 2, f).trim()); if (pilha.length < 2 || topo.n !== nome) throw quebrado(`a marca ${nome} fecha fora de ordem`);
      pilha.pop(); i = f + 1; continue;
    }
    const so = s[f - 1] === '/', miolo = s.slice(a + 1, so ? f - 1 : f), m = /^[^\s/>]+/.exec(miolo); if (!m) throw quebrado('há uma marca sem nome');
    if (++nos > LIMITES_XML.nos) throw new Recusa('grande', 'O XML tem marcas demais para ser uma nota.', 'Confira se é o arquivo certo.');
    const no: No = { n: local(m[0]), a: {}, f: [], t: '' };
    if (miolo.length > m[0].length) for (const x of miolo.slice(m[0].length).matchAll(/([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) no.a[local(x[1])] = solta(x[3] ?? x[4] ?? '');
    topo.f.push(no); if (!so) { pilha.push(no); if (pilha.length > LIMITES_XML.fundo) throw new Recusa('fundo', 'O XML tem marcas dentro de marcas demais. Isso costuma ser ataque.', 'Confirme com quem enviou.'); }
    i = f + 1;
  }
  if (pilha.length > 1) throw quebrado(`a marca ${pilha[pilha.length - 1].n} não fecha`);
  if (!raiz.f.length) throw quebrado('não há nada dentro');
  return raiz.f[0];
}
/** O > que fecha a marca, sem contar os que estão dentro de aspas. */
function fimDaMarca(s: string, a: number) { let q = ''; for (let i = a + 1; i < s.length; i++) { const c = s[i]; if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '>') return i; } return -1; }

/** Caminho simples: no(x, 'ide/nNF'). Sem diferença de prefixo. */
export function no(x: No | null | undefined, caminho: string): No | null { let r: No | null | undefined = x; for (const p of caminho.split('/')) { r = r?.f.find((y) => y.n === p); if (!r) return null; } return r ?? null; }
export const txt = (x: No | null | undefined, caminho: string): string | null => no(x, caminho)?.t || null;
export const todos = (x: No | null | undefined, nome: string): No[] => x?.f.filter((y) => y.n === nome) ?? [];
/** Procura em qualquer profundidade. */
export function acha(x: No | null | undefined, nome: string): No | null { if (!x) return null; if (x.n === nome) return x; for (const y of x.f) { const r = acha(y, nome); if (r) return r; } return null; }
/** Primeiro caminho que existir. */
export const um = (x: No | null | undefined, ...c: string[]) => { for (const p of c) { const r = txt(x, p); if (r) return r; } return null; };
