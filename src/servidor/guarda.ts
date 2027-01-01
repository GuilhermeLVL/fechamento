/**
 * O mês em disco: a trilha em JSONL, uma linha por evento, e cada arquivo original guardado pelo próprio SHA-256.
 * Ao ligar, o estado é refeito só a partir da trilha. Se ela foi mexida, o servidor não sobe.
 */
import fs from 'node:fs'; import path from 'node:path';
import { Base, verificarTrilha, type Arquivo, type EventoTrilha, type Opcoes } from '../nucleo/base.ts';
import { sha256Hex } from '../nucleo/sha256.ts';
import { lerArquivo, lerPlanilhaConfirmada, casca, formatoDaCasca, type Ajudas } from '../ler/porta.ts';
import { abrirZip } from '../ler/zip.ts';
import { pedacosDoPdf } from '../ler/pdf.ts';
import { Recusa, type SuposicaoPlanilha } from '../nucleo/tipos.ts';

let pdfjs: Promise<unknown> | null = null;
/** PDF.js avisa no console que não vai desenhar. Aqui só interessa o texto. */
const abrirPdf = () => (pdfjs ??= (async () => { const w = console.warn; console.warn = () => {}; try { return await import('pdfjs-dist/legacy/build/pdf.mjs' as string); } finally { console.warn = w; } })());

export class Guarda {
  base: Base; pasta: string | null; #escritos = 0; #fila: Promise<unknown> = Promise.resolve(); ouvintes: ((e: EventoTrilha) => void)[] = [];
  constructor(o: Opcoes, pasta: string | null) {
    this.pasta = pasta; if (!pasta) { this.base = new Base(o); return; } fs.mkdirSync(path.join(pasta, 'originais'), { recursive: true });
    const t = this.#trilha(), l: EventoTrilha[] = fs.existsSync(t) ? fs.readFileSync(t, 'utf8').split('\n').filter(Boolean).map((x) => JSON.parse(x)) : [], v = verificarTrilha(l); if (!v.ok) throw new Error(`A trilha em ${t} foi mexida. ${v.porque} O servidor não sobe até alguém conferir.`);
    this.base = l.length ? Base.deTrilha(o, l) : new Base(o); this.#escritos = l.length;
  }
  #trilha() { return path.join(this.pasta!, 'trilha.jsonl'); }
  /** Uma mudança por vez. Só responde depois que os eventos novos estão no disco. */
  async mudar<T>(f: () => T | Promise<T>): Promise<T> {
    const vez = this.#fila.then(async () => { const r = await f(); const novos = this.base.eventos.slice(this.#escritos); if (novos.length) { if (this.pasta) { const h = await fs.promises.open(this.#trilha(), 'a'); try { await h.appendFile(novos.map((e) => `${JSON.stringify(e)}\n`).join('')); await h.datasync(); } finally { await h.close(); } } this.#escritos = this.base.eventos.length; for (const e of novos) for (const o of this.ouvintes) o(e); } return r; });
    this.#fila = vez.catch(() => {}); return vez;
  }
  #ajudas(): Ajudas { return { planilhas: this.base.planilhas, empresa: this.base.o.empresa.nome, pdf: async (b) => pedacosDoPdf(await abrirPdf(), b) }; }
  async #um(nome: string, bytes: Uint8Array, quem: string, origem: string): Promise<Arquivo> {
    const hash = sha256Hex(bytes), t = performance.now(); if (this.pasta) { const p = path.join(this.pasta, 'originais', hash); if (!fs.existsSync(p)) fs.writeFileSync(p, bytes, { flag: 'wx' }); }
    let r: any; if (this.base.jaTem(hash)) r = { formato: 'desconhecido', notas: [], cobrancas: [], pagamentos: [], eventos: [], avisos: [] }; else try { r = await lerArquivo(nome, bytes, this.#ajudas()); } catch (e) { if (!(e instanceof Recusa)) throw e; r = Object.assign(e, { formato: formatoDaCasca(casca(bytes)) }); } return this.base.receber({ nome, tamanho: bytes.length, hash, origem, ms: Math.round(performance.now() - t) }, r, quem);
  }
  receber(nome: string, bytes: Uint8Array, quem: string, origem = 'API') {
    return this.mudar(async () => { const limpo = path.basename(nome.replace(/\\/g, '/')).slice(0, 200) || 'arquivo'; let l: Arquivo[] = []; if (casca(bytes) === 'zip') { let dentro; try { dentro = abrirZip(bytes); } catch (e) { if (!(e instanceof Recusa)) throw e; return [this.base.receber({ nome: limpo, tamanho: bytes.length, hash: sha256Hex(bytes), origem }, Object.assign(e, { formato: 'zip' }) as any, quem)]; } for (const s of dentro) l.push(await this.#um(s.nome.split('/').pop()!, s.bytes, quem, `dentro de ${limpo}`)); } else l = [await this.#um(limpo, bytes, quem, origem)]; this.base.completar(); this.base.conciliar(); return l.map((a) => this.base.arquivos.get(a.id)!); });
  }
  colunas(id: string, s: Pick<SuposicaoPlanilha, 'tipo' | 'papeis'>, quem: string) {
    return this.mudar(() => { const a = this.base.arquivos.get(id); if (!a?.planilha) return null; if (!this.pasta) throw new Error('Sem pasta de dados, o original não está guardado.'); const b = new Uint8Array(fs.readFileSync(path.join(this.pasta, 'originais', a.hash))), q = { ...a.planilha, ...s }; this.base.confirmarColunas(q, quem); const n = this.base.receber({ nome: a.nome, tamanho: a.tamanho, hash: a.hash, origem: a.origem }, lerPlanilhaConfirmada(b, q, this.base.o.empresa.nome), quem, id); this.base.completar(); this.base.conciliar(); return n; });
  }
}
