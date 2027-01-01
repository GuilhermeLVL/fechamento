/**
 * O contrato de todo conector: dizer o que precisa, testar a credencial, puxar por páginas e, quando o serviço deixa, mandar a baixa de volta.
 * Limite, repetição e renovação de acesso moram aqui, para nenhum adaptador inventar o seu jeito.
 */
import { Recusa, type Lido } from '../nucleo/tipos.ts';

export interface Campo { id: string; rotulo: string; onde: string; segredo?: boolean; exemplo?: string }
export interface Chamada { n: number; metodo: string; url: string; codigo: number | null; ms: number; nota?: string }
export interface Contexto {
  fetch: (url: string, o: RequestInit) => Promise<Response>; credencial: Record<string, string>; base: string;
  agora: () => number; dormir: (ms: number) => Promise<void>; sorte?: () => number; aoChamar?: (c: Chamada) => void; guardar?: (c: Record<string, string>) => void; sinal?: AbortSignal;
}
export interface Periodo { de: string; ate: string; empresa: string; /** de onde parou da última vez */ marca?: string | null }
export interface Pagina { lido: Lido; /** guarde e devolva em Periodo.marca para continuar daqui */ marca: string | null; total?: number }
export interface BaixaSaida { id: string; idErp: string; valor: number; data: string; conta?: string; texto: string }
export interface Conector {
  id: string; nome: string; familia: 'nota' | 'gestao' | 'banco' | 'mundo'; doc: string; consultadoEm: string; producao: string; teste: string | null;
  credenciais: Campo[]; traz: string[]; manda: string[]; /** intervalo mínimo entre chamadas, em ms, tirado do limite público */ ritmo: number;
  testar(x: Contexto): Promise<string>; puxar(x: Contexto, p: Periodo): AsyncGenerator<Pagina>; mandarBaixa?(x: Contexto, b: BaixaSaida): Promise<string>;
  /** troca a credencial vencida por uma nova. Chamado uma vez por resposta 401 */ renovar?(x: Contexto): Promise<void>;
}
const TENTATIVAS = 5;
/** Quanto esperar depois de uma recusa. Obedece o serviço quando ele diz. Senão, dobra a cada vez, com sorteio. */
export function espera(r: Response | null, tentativa: number, sorte: number) {
  for (const h of ['retry-after', 'ratelimit-reset', 'x-ratelimit-reset', 'rate-limit-reset']) { const v = Number(r?.headers.get(h)); if (r?.headers.has(h) && Number.isFinite(v) && v >= 0) return Math.min(v, 300) * 1000; }
  return Math.min(1000 * 2 ** tentativa, 60_000) * (.75 + sorte * .5);
}
export class Cliente {
  #ultima = -Infinity; #n = 0; c: Conector; x: Contexto;
  constructor(c: Conector, x: Contexto) { this.c = c; this.x = x; }
  async chamar(metodo: string, caminho: string, o: { corpo?: BodyInit; cabecalhos?: () => Record<string, string>; /** código de erro que o adaptador trata sozinho */ aceita?: number[]; /** há serviço que responde erro de negócio com 500. Isto separa a recusa da queda */ recado?: (texto: string) => boolean; livre?: boolean } = {}): Promise<Response> {
    const { x, c } = this, url = caminho.startsWith('http') ? caminho : x.base + caminho; let renovou = false;
    for (let t = 0; ; t++) {
      x.sinal?.throwIfAborted(); const falta = this.#ultima + c.ritmo - x.agora(); if (falta > 0) await x.dormir(falta); this.#ultima = x.agora(); const t0 = x.agora(); let r: Response | null = null, erro = '';
      try { r = await x.fetch(url, { method: metodo, body: o.corpo, headers: o.cabecalhos?.(), signal: AbortSignal.any([AbortSignal.timeout(30_000), ...(x.sinal ? [x.sinal] : [])]) }); } catch (e) { x.sinal?.throwIfAborted(); erro = (e as Error).name === 'TimeoutError' ? 'não respondeu em 30 segundos' : 'sem conexão'; }
      const log = (nota?: string) => x.aoChamar?.({ n: ++this.#n, metodo, url, codigo: r?.status ?? null, ms: x.agora() - t0, nota });
      if (r && (r.ok || o.aceita?.includes(r.status))) { log(); return r; }
      if (r && o.recado && o.recado(await r.clone().text())) { log(); return r; }
      if (r?.status === 401 && c.renovar && !renovou && !o.livre) { log('acesso venceu, renovando'); renovou = true; await c.renovar(x); continue; }
      const tenta = !r || r.status === 429 || r.status >= 500; if (tenta && t < TENTATIVAS - 1) { const ms = espera(r, t, x.sorte?.() ?? Math.random()); log(`${!r ? erro : r.status === 429 ? 'pediu calma' : 'falhou do lado deles'}, tento de novo em ${Math.ceil(ms / 1000)} s`); await x.dormir(ms); continue; }
      log(erro || undefined); throw erroDe(c, r, erro, r ? await r.text().catch(() => '') : '');
    }
  }
  async json<T = any>(metodo: string, caminho: string, o: Parameters<Cliente['chamar']>[2] = {}): Promise<{ j: T; r: Response }> { const r = await this.chamar(metodo, caminho, o), s = await r.text(); try { return { j: JSON.parse(s || 'null') as T, r }; } catch { throw new Recusa('resposta', `O ${this.c.nome} respondeu algo que não é JSON.`, 'Tente mais tarde. Se continuar, o serviço pode ter mudado.'); } }
}
function erroDe(c: Conector, r: Response | null, erro: string, corpo: string) {
  if (!r) return new Recusa('rede', `O ${c.nome} ${erro}.`, 'Confira a internet e tente de novo. O que já veio está guardado.');
  if (r.status === 401) return new Recusa('401', `O ${c.nome} não aceitou a credencial.`, 'Gere outra no painel dele e cole aqui.');
  if (r.status === 403) return new Recusa('403', `A credencial funciona, mas não tem permissão para isso no ${c.nome}.`, 'No painel dele, libere a leitura do financeiro.');
  if (r.status === 429) return new Recusa('429', `O ${c.nome} está recusando por excesso de pedidos.`, 'Ele volta sozinho. Tente daqui a alguns minutos.');
  if (r.status >= 500) return new Recusa('5xx', `O ${c.nome} está fora do ar (${r.status}).`, 'Tente mais tarde. O que já veio está guardado.');
  return new Recusa(String(r.status), `O ${c.nome} recusou o pedido: ${corpo.replace(/\s+/g, ' ').slice(0, 160) || r.status}.`, 'Confira os dados da conexão.');
}
export const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
/** Junta todas as páginas. Se cair no meio, devolve a marca para continuar de onde parou. */
export async function puxarTudo(c: Conector, x: Contexto, p: Periodo, aoVir: (g: Pagina) => void): Promise<{ marca: string | null; completo: boolean; erro?: Recusa }> {
  let marca = p.marca ?? null; try { for await (const g of c.puxar(x, p)) { aoVir(g); marca = g.marca; } return { marca, completo: true }; } catch (e) { if (e instanceof Recusa) return { marca, completo: false, erro: e }; throw e; }
}
