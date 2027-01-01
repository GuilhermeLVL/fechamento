/** O estado da tela. A base do mês manda em tudo, e aqui só mora o que é de tela: aba, seleção, fila em andamento e recados. */
import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { Base, type EventoTrilha } from '../nucleo/base.ts';
import { Recusa, type Formato, type Lido, type SuposicaoPlanilha } from '../nucleo/tipos.ts';
import { casca, formatoDaCasca, lerArquivo, lerPlanilhaConfirmada, type Ajudas } from '../ler/porta.ts';
import { linhasCsv, supor } from '../ler/planilha.ts';
import { abrirZip } from '../ler/zip.ts';
import { dinheiro } from '../nucleo/basico.ts';
import { hex } from '../nucleo/sha256.ts';
import { MES_DEMO, NOS } from '../exemplos/dezembro.ts';
import { lerImagem, lerPdf, type Foto } from './papel.ts';

export type Aba = 'entrada' | 'ligar' | 'registros' | 'saida' | 'trilha' | 'conexoes' | 'prova';
export const PESSOAS = ['Marina', 'Caio'] as const;
export interface Voo { id: number; nome: string; formato: Formato; fase: 'chegou' | 'lendo' | 'pronto'; arquivo?: string; ruim?: boolean }
export interface Recado { id: number; texto: string; desfazer?: number; ir?: { aba: Aba; rotulo: string } }
const esperar = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));
export const calmo = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

class Loja {
  base = this.#nova(); aba: Aba = 'entrada'; quem: (typeof PESSOAS)[number] = 'Marina'; busca = ''; aberto: string | null = null; empresa: string | null = null; caso: string | null = null; verArquivo: string | null = null;
  voo: Voo[] = []; lendo = false; recados: Recado[] = []; bytes = new Map<string, Uint8Array>(); fotos = new Map<string, Foto>(); encaixe = false; sozinho = false; adulterado: { l: EventoTrilha[]; i: number } | null = null; daPessoa = false;
  #v = 0; #ouvem = new Set<() => void>(); #n = 0; #vez = 0;
  #nova() { const b = new Base({ empresa: { nome: NOS.nome, doc: NOS.doc }, mes: MES_DEMO, aceitaTeste: true }); return b; }
  ouvir = (f: () => void) => { this.#ouvem.add(f); return () => this.#ouvem.delete(f); };
  versao = () => this.#v;
  mudou() { this.#v++; this.#ouvem.forEach((f) => f()); }
  por(o: Partial<Loja>) { Object.assign(this, o); this.mudou(); }
  ir(aba: Aba, o: Partial<Loja> = {}) {
    const muda = () => this.por({ aba, aberto: null, empresa: null, recados: [], encaixe: false, ...(aba === 'registros' ? {} : { busca: '' }), ...o }); const d = document as Document & { startViewTransition?: (f: () => void) => unknown };
    if (aba === this.aba || calmo() || !d.startViewTransition || document.hidden) return muda(); const t = d.startViewTransition(() => flushSync(muda)) as { ready?: Promise<void>; finished?: Promise<void> }; t.ready?.catch(() => {}); t.finished?.catch(() => {});
  }
  recado(texto: string, o: Partial<Recado> = {}) { const r = { id: ++this.#n, texto, ...o }; this.recados = [r]; this.mudou(); setTimeout(() => { this.recados = this.recados.filter((x) => x !== r); this.mudou(); }, o.desfazer || o.ir ? 7000 : 5000); }
  recomecar() { this.#vez++; this.por({ base: this.#nova(), voo: [], lendo: false, busca: '', aberto: null, empresa: null, caso: null, encaixe: false, recados: [], bytes: new Map(), fotos: new Map(), adulterado: null, daPessoa: false }); }

  /* ---------- entrada ---------- */
  #ajudas(nome: string): Ajudas { return { planilhas: this.base.planilhas, empresa: NOS.nome, pdf: lerPdf, ocr: async (b, tipo) => { const { lido, foto } = await lerImagem(b, tipo); this.fotos.set(nome, foto); return lido; } }; }
  async #ler(nome: string, bytes: Uint8Array): Promise<Parameters<Base['receber']>[1]> { try { return await lerArquivo(nome, bytes, this.#ajudas(nome)); } catch (e) { if (e instanceof Recusa) return Object.assign(e, { formato: formatoDaCasca(casca(bytes)) }) as any; console.error(e); return Object.assign(new Recusa('interno', 'O leitor falhou neste arquivo.', 'Ele ficou de fora. Os outros seguem normalmente.'), { formato: formatoDaCasca(casca(bytes)) }) as any; } }
  /** Um lote inteiro. `passo` segura o ritmo para o olho acompanhar. Arquivo da pessoa em grande quantidade vai sem espera. */
  async processar(entrada: { nome: string; ler: () => Promise<Uint8Array>; origem?: string }[], passo = 0) {
    const vez = this.#vez; if (!entrada.length) return; this.lendo = true; if (entrada.length > 1 || this.voo.every((v) => v.fase === 'pronto')) this.voo = []; this.mudou(); let antes = this.base.arquivos.size;
    const fila: { nome: string; bytes: Uint8Array; origem?: string }[] = [], tarde: typeof fila = [];
    for (const e of entrada) {
      if (/^(leia|readme)/i.test(e.nome)) continue;
      let b: Uint8Array; try { b = await e.ler(); } catch { this.recado(`Não consegui abrir ${e.nome}.`); continue; }
      if (casca(b) === 'zip') { try { for (const s of abrirZip(b)) { const nome = s.nome.split('/').pop()!; if (/^(leia|readme)/i.test(nome)) continue; if (casca(s.bytes) === 'zip') for (const d of abrirZip(s.bytes)) fila.push({ nome: d.nome.split('/').pop()!, bytes: d.bytes, origem: `dentro de ${nome}` }); else fila.push({ nome, bytes: s.bytes, origem: `dentro de ${e.nome}` }); } } catch (x) { if (!(x instanceof Recusa)) throw x; this.base.receber({ nome: e.nome, tamanho: b.length, hash: await sha(b), origem: e.origem }, Object.assign(x, { formato: 'zip' as const }) as any, this.quem); } } else fila.push({ nome: e.nome, bytes: b, origem: e.origem });
    }
    if (vez !== this.#vez) return; const novos: Voo[] = fila.map((f) => ({ id: ++this.#n, nome: f.nome, formato: formatoDaCasca(casca(f.bytes)), fase: 'chegou' })); this.voo = [...this.voo, ...novos]; this.mudou(); let ultimo = performance.now();
    const um = async (f: (typeof fila)[number], v: Voo) => {
      v.fase = 'lendo'; const t = performance.now(), hash = await sha(f.bytes), r = this.base.jaTem(hash) ? ({ formato: v.formato, notas: [], cobrancas: [], pagamentos: [], eventos: [], avisos: [] } as Lido) : await this.#ler(f.nome, f.bytes); if (vez !== this.#vez) return;
      const a = this.base.receber({ nome: f.nome, tamanho: f.bytes.length, hash, origem: f.origem, ms: Math.round(performance.now() - t) }, r, this.quem); this.bytes.set(a.id, f.bytes); const foto = this.fotos.get(f.nome); if (foto) this.fotos.set(a.id, foto); if (a.situacao === 'repetido' && a.formato === 'desconhecido') a.formato = v.formato; Object.assign(v, { fase: 'pronto', arquivo: a.id, formato: a.formato === 'desconhecido' ? v.formato : a.formato, ruim: a.situacao === 'problema' || a.situacao === 'recusado' });
    };
    for (const [i, f] of fila.entries()) { const v = novos[i]; if (v.formato === 'imagem') { tarde.push(f); continue; } await um(f, v); if (vez !== this.#vez) return; if (passo) { this.mudou(); await esperar(passo); } else if (performance.now() - ultimo > 40) { this.mudou(); await esperar(0); ultimo = performance.now(); } }
    const fecha = () => { this.base.completar(); const r = this.base.conciliar(); this.caso ??= this.base.casos[0]?.id ?? null; this.mudou(); return r; }; fecha();
    for (const f of tarde) { const v = novos[fila.indexOf(f)]; v.fase = 'lendo'; this.mudou(); await um(f, v); if (vez !== this.#vez) return; fecha(); }
    this.lendo = false; antes = this.base.arquivos.size - antes; this.mudou(); return antes;
  }
  /** No exemplo, esta planilha já foi confirmada em novembro. Planilha nova continua perguntando. */
  conhecerPlanilha(b: Uint8Array) { this.base.confirmarColunas(supor(linhasCsv(b)), 'Marina'); }
  async confirmarColunas(id: string, s: SuposicaoPlanilha) { const a = this.base.arquivos.get(id)!, b = this.bytes.get(id)!; this.base.confirmarColunas(s, this.quem); const r = lerPlanilhaConfirmada(b, s, NOS.nome), n = this.base.receber({ nome: a.nome, tamanho: a.tamanho, hash: a.hash, origem: a.origem }, r, this.quem, id); this.bytes.set(n.id, b); this.base.completar(); this.base.conciliar(); this.recado(`Entraram ${n.registros.length} registros de ${n.nome}.`); this.mudou(); }
  async tentarDeNovo(id: string) { const a = this.base.arquivos.get(id)!, b = this.bytes.get(id); if (!b) return; const r = await this.#ler(a.nome, b); this.base.receber({ nome: a.nome, tamanho: a.tamanho, hash: a.hash, origem: a.origem }, r, this.quem, id); this.base.completar(); this.base.conciliar(); this.mudou(); }

  /* ---------- decisões ---------- */
  decidir(casoId: string, acao: string) {
    const l = this.base.casos, i = l.findIndex((k) => k.id === casoId), k = l[i]; if (!k) return; const r = this.base.decidir(casoId, acao, this.quem); if (!r.ok) { this.recado(r.aviso!); return; }
    const vem = this.base.casos; if (!vem.some((x) => x.id === casoId)) this.caso = vem[Math.min(i, vem.length - 1)]?.id ?? null; const c = this.base.cobrancas.get(k.cobs[0] ?? ''), quemE = c?.cliente.nome ?? '', v = dinheiro(k.valor); this.recado(r.aviso ?? (['aprovar', 'abater'].includes(acao) ? `Baixa feita. ${quemE}, ${v}.` : acao === 'recusar' ? `Ligação recusada. O pagamento de ${v} voltou para a fila.` : `Anotado: ${k.acoes.find((a) => a.id === acao)!.rotulo.replace(/^./, (x) => x.toLowerCase())}.`), { desfazer: r.evento?.n }); this.mudou();
  }
  desfazer(n: number) { const r = this.base.desfazer(n, this.quem); this.recado(r.ok ? 'Desfeito. Os dois registros ficam na trilha.' : r.aviso!); this.caso = this.base.casos[0]?.id ?? null; this.mudou(); }
  faz<T>(f: () => T): T { const r = f(); this.mudou(); return r; }
}
const sha = async (b: Uint8Array) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', b as BufferSource)));
export const loja = new Loja();
export const useLoja = () => { useSyncExternalStore(loja.ouvir, loja.versao); return loja; };
