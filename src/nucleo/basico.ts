/** Documentos, dinheiro e datas. Tudo puro, igual no navegador e no servidor. */
import { cnpjValido, limpaCnpj, mostraCnpj } from './motor.js';

export { cnpjValido, limpaCnpj, mostraCnpj };
export const soDigitos = (s: unknown) => String(s ?? '').replace(/\D/g, '');
export const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const simples = (s: string) => semAcento(s).toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

export function cpfValido(s: unknown) {
  const c = soDigitos(s);
  if (c.length !== 11 || /^(.)\1+$/.test(c)) return false;
  const dv = (n: number) => { let t = 0; for (let i = 0; i < n; i++) t += Number(c[i]) * (n + 1 - i); const r = (t * 10) % 11; return r === 10 ? 0 : r; };
  return dv(9) === Number(c[9]) && dv(10) === Number(c[10]);
}
export const digitosCpf = (base9: string) => { for (let d = 0; d < 100; d++) { const t = base9 + String(d).padStart(2, '0'); if (cpfValido(t)) return t.slice(9); } return '00'; };
/** CPF com 11 dígitos, CNPJ com 14 caracteres (letras valem desde julho de 2026). Devolve limpo ou null. */
export function documento(s: unknown): string | null {
  const c = limpaCnpj(s as string);
  if (c.length === 14 && cnpjValido(c)) return c;
  if (/^\d{11}$/.test(c) && cpfValido(c)) return c;
  return null;
}
export const mostraCpf = (s: string) => `${s.slice(0, 3)}.${s.slice(3, 6)}.${s.slice(6, 9)}-${s.slice(9)}`;
export const ehCpf = (d: string | null | undefined): boolean => !!d && /^\d{11}$/.test(d);
/** CPF sai mascarado por padrão. Empresa é dado público. */
export function mostraDoc(d: string | null | undefined, revelado = false) {
  if (!d) return 'sem documento';
  if (d.startsWith('***')) return `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`;
  if (ehCpf(d)) return revelado ? mostraCpf(d) : `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`;
  return d.length === 14 ? mostraCnpj(d) : d;
}

/* ---------- chave de acesso ---------- */
const MODELO: Record<string, string> = { '55': 'NF-e', '65': 'NFC-e', '57': 'CT-e', '67': 'CT-e OS', '58': 'MDF-e' };
/** Dígito da chave de 44: pesos 2 a 9 da direita, módulo 11, caractere vale ASCII menos 48 (serve para CNPJ com letras). */
export function digitoChave(base43: string) {
  let s = 0, p = 2;
  for (let i = base43.length - 1; i >= 0; i--) { s += (base43.charCodeAt(i) - 48) * p; p = p === 9 ? 2 : p + 1; }
  const r = s % 11;
  return String(r < 2 ? 0 : 11 - r);
}
export const chaveValida = (k: string) => /^[0-9]{6}[0-9A-Z]{12}[0-9]{26}$/.test(k) && digitoChave(k.slice(0, 43)) === k[43];
export function abrirChave(k: string) {
  return { uf: k.slice(0, 2), ano: 2000 + Number(k.slice(2, 4)), mes: Number(k.slice(4, 6)), emissor: k.slice(6, 20), modelo: k.slice(20, 22), nomeModelo: MODELO[k.slice(20, 22)] ?? 'outro', serie: String(Number(k.slice(22, 25))), numero: String(Number(k.slice(25, 34))) };
}

/* ---------- dinheiro ---------- */
/** Entende 1.234,56, 1,234.56, 1234.56, -45,10, (45,10), R$ 10. `decimal` força o separador quando a planilha inteira já mostrou qual é. */
export function centavos(v: unknown, decimal?: ',' | '.'): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) : null;
  let s = String(v ?? '').trim();
  if (!s) return null;
  const menos = /^\(.*\)$/.test(s) || /^-|-$/.test(s.replace(/^[^\d\-(]+/, '')) || /\bD$/i.test(s);
  s = s.replace(/[^\d.,]/g, '');
  if (!/\d/.test(s)) return null;
  const v1 = s.lastIndexOf(','), p1 = s.lastIndexOf('.');
  let d = decimal ?? (v1 > p1 ? ',' : p1 > v1 ? '.' : null);
  if (!decimal && d) { // um separador só, com três casas depois, é milhar: 1.234
    const so = (d === ',' ? p1 : v1) < 0, casas = s.length - Math.max(v1, p1) - 1;
    if (so && (s.split(d).length > 2 || casas === 3)) d = null;
  }
  const i = d ? s.lastIndexOf(d) : -1;
  const int = (i >= 0 ? s.slice(0, i) : s).replace(/\D/g, '') || '0', frac = i >= 0 ? s.slice(i + 1).replace(/\D/g, '') : '';
  const c = Number(int) * 100 + Math.round(Number(`0.${frac || '0'}`) * 100);
  return menos ? -c : c;
}
/** Decimal de XML: ponto é sempre decimal, e quatro casas são comuns. */
export const decimal = (s: string | null | undefined) => (s && /^-?\d*\.?\d+$/.test(s.trim()) ? Math.round(Number(s) * 100) : null);
const MOEDA: Record<string, Intl.NumberFormat> = {};
export const dinheiro = (c: number, moeda = 'BRL') => (MOEDA[moeda] ??= new Intl.NumberFormat('pt-BR', { style: 'currency', currency: moeda })).format(c / 100);
export const numero = (c: number) => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* ---------- datas ---------- */
const d2 = (n: number | string) => String(n).padStart(2, '0');
export const dataExiste = (a: number, m: number, d: number) => { const x = new Date(Date.UTC(a, m - 1, d)); return a > 1990 && a < 2100 && x.getUTCMonth() === m - 1 && x.getUTCDate() === d; };
/** Aceita AAAA-MM-DD…, DD/MM/AAAA, DD/MM/AA, AAAAMMDD, DDMMAAAA (com dica) e DDMMAA (CNAB 400). */
export function dataIso(v: unknown, dica?: 'dma'): string | null {
  const s = String(v ?? '').trim();
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s), a = 0, b = 0, c = 0;
  if (m) [a, b, c] = [+m[1], +m[2], +m[3]];
  else if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/.exec(s))) [c, b, a] = [+m[1], +m[2], m[3].length === 2 ? 2000 + +m[3] : +m[3]];
  else if (/^\d{6}$/.test(s)) [c, b, a] = [+s.slice(0, 2), +s.slice(2, 4), 2000 + +s.slice(4)];
  else if (/^\d{8}/.test(s) && dica === 'dma') [c, b, a] = [+s.slice(0, 2), +s.slice(2, 4), +s.slice(4, 8)];
  else if (/^\d{8}/.test(s)) [a, b, c] = [+s.slice(0, 4), +s.slice(4, 6), +s.slice(6, 8)];
  else return null;
  return dataExiste(a, b, c) ? `${a}-${d2(b)}-${d2(c)}` : null;
}
export const mostraData = (iso: string, curta = false) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}${curta ? '' : `/${iso.slice(0, 4)}`}` : '');
export const diasEntre = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
export const somaDias = (iso: string, n: number) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const mesPorExtenso = (am: string) => `${MESES[Number(am.slice(5, 7)) - 1]} de ${am.slice(0, 4)}`;
export const plural = (n: number, um: string, varios: string) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;
