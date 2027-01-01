/** A ponte com public/demos/_idioma/idioma.js, que troca os textos da tela. Aqui fica só o que não passa pela tela: arquivo baixado, busca e texto dentro de <code>. */
interface Ponte { lang: string; t: (s: string, v?: Record<string, unknown>) => string; traduz: (s: string) => string }
const I = (globalThis as { Idioma?: Ponte }).Idioma;
export const LINGUA = I?.lang ?? 'pt';
/** Frase com {nome}. Em português, só preenche. */
export const T = (s: string, v?: Record<string, unknown>) => (I ? I.t(s, v) : s.replace(/\{(\w+)\}/g, (x, n) => (v && n in v ? String(v[n]) : x)));
/** Texto já montado. */
export const traduz = (s: string) => I?.traduz(s) ?? s;
