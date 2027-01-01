/**
 * A base do mês. Nada muda sem virar um evento na trilha, e cada evento leva o selo do anterior.
 * O estado é só a soma dos eventos: dá para refazer tudo do zero a partir da trilha, e é assim que o desfazer funciona.
 */
import { conciliar as motor, jurosDe, nomeParecido, valorExato } from './motor.js';
import { canonico, sha256Hex } from './sha256.ts';
import { diasEntre, dinheiro, mostraData, mostraDoc, plural, simples } from './basico.ts';
import { NOME_FORMATO, type Cobranca, type Formato, type IdsExternos, type Lido, type Nota, type Pagamento, type Registro, type SuposicaoPlanilha } from './tipos.ts';

export interface EventoTrilha { n: number; quando: string; quem: string; tipo: string; alvos: string[]; dados: any; ant: string; selo: string }
export interface Arquivo {
  id: string; nome: string; tamanho: number; hash: string; formato: Formato; origem: string; quando: string;
  situacao: 'lido' | 'repetido' | 'problema' | 'confirmar' | 'recusado'; motivo?: string; acao?: string; avisos: string[]; registros: string[]; ms?: number; planilha?: SuposicaoPlanilha;
}
export interface Baixa { id: string; pag: string; cobs: string[]; regra: string; quem: string; quando: string; n: number; juros: number; taxa: number; diferenca: number; motivo?: string; segundo?: string }
export type TipoCaso = 'parcial' | 'jurosTorto' | 'taxaTorta' | 'parecido' | 'agrupado' | 'dobro' | 'semDono' | 'semPagar' | 'nota' | 'repetida' | 'cancelada' | 'moeda' | 'desfeita';
export interface Caso {
  id: string; tipo: TipoCaso; direcao: 'receber' | 'pagar'; pag?: string; cobs: string[]; nota?: string; valor: number; diferenca: number;
  titulo: string; motivo: string; /** o motivo frase por frase, quando são várias */ motivos?: string[]; sugestao: string; acoes: Acao[]; exato?: boolean; sinais?: { k: string; n: string; v: number }[]; pontos?: number; segundo?: { cob: string; total: number } | null; gemeo?: string; aguarda?: { quem: string; n: number };
}
export interface Acao { id: string; rotulo: string; principal?: boolean }
export interface Empresa { nome: string; doc: string }
export interface Opcoes { empresa: Empresa; mes: string; /** decisão de pessoa acima deste valor pede uma segunda */ doisOlhos?: number; agora?: () => string; aceitaTeste?: boolean }

const GENESE = '0'.repeat(64);
export const selar = (e: Omit<EventoTrilha, 'selo'>) => sha256Hex(canonico({ n: e.n, quando: e.quando, quem: e.quem, tipo: e.tipo, alvos: e.alvos, dados: e.dados, ant: e.ant }));
/** Refaz selo por selo. Diz onde quebrou e por quê. */
export function verificarTrilha(l: EventoTrilha[]): { ok: boolean; conferidos: number; quebra?: number; porque?: string } {
  let ant = GENESE;
  for (let i = 0; i < l.length; i++) {
    const e = l[i];
    if (e.n !== i + 1) return { ok: false, conferidos: i, quebra: i, porque: `Falta o registro ${i + 1}. Alguém apagou ou trocou a ordem.` };
    if (e.ant !== ant) return { ok: false, conferidos: i, quebra: i, porque: `O registro ${e.n} não aponta para o anterior.` };
    if (selar(e) !== e.selo) return { ok: false, conferidos: i, quebra: i, porque: `O conteúdo do registro ${e.n} mudou depois de selado.` };
    ant = e.selo;
  }
  return { ok: true, conferidos: l.length };
}
const raiz = (d: string | null | undefined) => (d ?? '').replace(/^BR/, '').slice(0, 8);
const soma = <T>(l: T[], f: (x: T) => number) => l.reduce((t, x) => t + f(x), 0);

export class Base {
  o: Required<Opcoes>; eventos: EventoTrilha[] = [];
  arquivos = new Map<string, Arquivo>(); notas = new Map<string, Nota>(); cobrancas = new Map<string, Cobranca>(); pagamentos = new Map<string, Pagamento>();
  baixas = new Map<string, Baixa>(); casos: Caso[] = []; tratados = new Map<string, { destino: string; quem: string; n: number; texto: string; alvos: string[] }>();
  recusas = new Set<string>(); semAuto = new Set<string>(); comentarios: { alvo: string; quem: string; quando: string; texto: string }[] = []; donos = new Map<string, string>();
  esperaSegundo = new Map<string, { quem: string; n: number; dados: any }>(); revelados = new Set<string>(); fechado: { quem: string; quando: string; n: number } | null = null;
  planilhas: Record<string, Pick<SuposicaoPlanilha, 'tipo' | 'papeis'>> = {}; eventosSoltos: { chave: string; ev: any; arquivo: string }[] = []; visoes: { nome: string; q: string }[] = [];
  #porHash = new Map<string, string>(); #porNota = new Map<string, string>(); #porPag = new Map<string, string>(); #seq = { arq: 0, N: 0, C: 0, P: 0, B: 0 };

  constructor(o: Opcoes) { this.o = { doisOlhos: 500_000, agora: () => new Date().toISOString(), aceitaTeste: false, ...o }; }
  get(id: string): Registro | undefined { return this.notas.get(id) ?? this.cobrancas.get(id) ?? this.pagamentos.get(id); }

  /* ---------- a trilha ---------- */
  #emitir(tipo: string, quem: string, alvos: string[], dados: any = {}): EventoTrilha {
    const e = { n: this.eventos.length + 1, quando: this.o.agora(), quem, tipo, alvos, dados: JSON.parse(JSON.stringify(dados)), ant: this.eventos.at(-1)?.selo ?? GENESE } as EventoTrilha;
    e.selo = selar(e); this.eventos.push(e); this.#aplicar(e); return e;
  }
  /** Refaz o estado do zero. Evento desfeito fica na trilha e deixa de contar. */
  #refazer() {
    const ev = this.eventos, fora = new Set(ev.filter((e) => e.tipo === 'desfeito').map((e) => e.dados.n as number)); const v = new Base(this.o);
    for (const k of ['arquivos', 'notas', 'cobrancas', 'pagamentos', 'baixas', 'tratados', 'recusas', 'semAuto', 'comentarios', 'donos', 'esperaSegundo', 'revelados', 'fechado', 'planilhas', 'eventosSoltos', 'visoes'] as const) (this as any)[k] = v[k];
    this.#porHash = new Map(); this.#porNota = new Map(); this.#porPag = new Map(); this.#seq = { arq: 0, N: 0, C: 0, P: 0, B: 0 }; this.#ix = null; for (const e of ev) if (!fora.has(e.n)) this.#aplicar(e); else if (e.tipo === 'derivadas') this.#seq.C += e.dados.cobrancas.length; else if (e.tipo === 'baixa') this.#seq.B++; // número já usado não volta a ser usado
  }
  static deTrilha(o: Opcoes, eventos: EventoTrilha[]) { const b = new Base(o); b.eventos = structuredClone(eventos); b.#refazer(); b.#recalcular(); return b; }

  #aplicar(e: EventoTrilha) {
    const d = e.dados; this.#ix = null;
    switch (e.tipo) {
      case 'arquivo': {
        const a: Arquivo = { ...d.arquivo, quando: e.quando }; this.arquivos.set(a.id, a); this.#seq.arq++; if (a.situacao === 'lido' || a.situacao === 'confirmar') this.#porHash.set(a.hash, a.id);
        for (const r of d.novos as Registro[]) { const c = structuredClone(r); if (c.classe === 'nota') { this.notas.set(c.id, c); this.#porNota.set(chaveDaNota(c), c.id); if (c.chave) this.#porNota.set(c.chave, c.id); this.#seq.N++; } else if (c.classe === 'cobranca') { this.cobrancas.set(c.id, c); this.#seq.C++; } else { this.pagamentos.set(c.id, c); this.#porPag.set(chaveDoPag(c), c.id); this.#seq.P++; } }
        for (const m of d.mudou ?? []) { const r = this.get(m.id); if (r) { Object.assign(r, structuredClone(m.campos), { ids: { ...r.ids, ...m.campos.ids } }); if (r.classe === 'nota' && r.chave) this.#porNota.set(r.chave, r.id); } }
        for (const v of d.eventos ?? []) { const n = this.notas.get(this.#porNota.get(v.chave) ?? ''); if (n) aplicarEvento(n, v); else this.eventosSoltos.push({ chave: v.chave, ev: v, arquivo: a.id }); }
        this.eventosSoltos = this.eventosSoltos.filter((s) => { const n = this.notas.get(this.#porNota.get(s.chave) ?? ''); if (n) aplicarEvento(n, s.ev); return !n; });
        if (d.resolve) this.arquivos.delete(d.resolve); break; // a tentativa anterior sai da fila e continua na trilha
      }
      case 'colunas': this.planilhas[d.assinatura] = { tipo: d.tipo, papeis: d.papeis }; break;
      case 'derivadas': for (const c of d.cobrancas as Cobranca[]) { this.cobrancas.set(c.id, structuredClone(c)); this.#seq.C++; } break;
      case 'resumo': { const p = this.pagamentos.get(d.pag); if (p) p.resumoDe = d.de; break; }
      case 'baixa': { const b: Baixa = { ...d, n: e.n, quem: e.quem, quando: e.quando }; this.baixas.set(b.id, b); this.#seq.B++; this.esperaSegundo.delete(d.caso ?? ''); break; }
      case 'primeira': this.esperaSegundo.set(d.caso, { quem: e.quem, n: e.n, dados: d }); break;
      case 'recusa': for (const c of d.cobs) this.recusas.add(`${d.pag}|${c}`); break;
      case 'tratado': this.tratados.set(d.caso, { destino: d.destino, quem: e.quem, n: e.n, texto: d.texto, alvos: e.alvos }); break;
      case 'corrigido': { const r = this.get(d.id); if (r) { Object.assign(r, d.campos); if (r.classe === 'nota') r.falhas = r.falhas.filter((f) => !(d.resolve as string[]).includes(f.campo)); } break; }
      case 'comentario': this.comentarios.push({ alvo: d.alvo, quem: e.quem, quando: e.quando, texto: d.texto }); break;
      case 'dono': if (d.pessoa) this.donos.set(d.alvo, d.pessoa); else this.donos.delete(d.alvo); break;
      case 'revelado': this.revelados.add(d.id); break;
      case 'visao': this.visoes = [...this.visoes.filter((v) => v.nome !== d.nome), { nome: d.nome, q: d.q }]; break;
      case 'id-externo': { const r = this.get(d.id); if (r) r.ids = { ...r.ids, [d.sistema]: d.valor }; break; }
      case 'fechado': this.fechado = { quem: e.quem, quando: e.quando, n: e.n }; break;
      case 'reaberto': this.fechado = null; break;
      case 'desfeito': if (d.pag) this.semAuto.add(d.pag); break;
    }
  }

  /* ---------- entrada ---------- */
  jaTem(hash: string) { return this.#porHash.get(hash); }
  /** Guarda o que um arquivo trouxe. Repetido não entra duas vezes, e o XML toma o lugar do PDF da mesma nota. */
  receber(f: { nome: string; tamanho: number; hash: string; origem?: string; ms?: number }, lido: Lido | { codigo: string; message: string; acao: string; formato?: Formato }, quem = 'Você', resolve?: string): Arquivo {
    const arq: Arquivo = { id: `A${this.#seq.arq + 1}`, nome: f.nome, tamanho: f.tamanho, hash: f.hash, origem: f.origem ?? 'solto na tela', ms: f.ms, formato: 'desconhecido', quando: '', situacao: 'lido', avisos: [], registros: [] };
    const fim = (x: Partial<Arquivo>, novos: Registro[] = [], mudou: any[] = [], eventos: any[] = []) => { Object.assign(arq, x); this.#emitir('arquivo', quem, [arq.id, ...novos.map((n) => n.id), ...mudou.map((m) => m.id)], { arquivo: arq, novos, mudou, eventos, resolve }); return this.arquivos.get(arq.id)!; };
    if ('acao' in lido) return fim({ situacao: ['xxe', 'bomba', 'fundo'].includes(lido.codigo) ? 'recusado' : 'problema', motivo: lido.message, acao: lido.acao, formato: lido.formato ?? 'desconhecido' });
    arq.formato = lido.formato; arq.avisos = [...lido.avisos]; const igual = resolve ? undefined : this.#porHash.get(f.hash);
    if (igual) return fim({ situacao: 'repetido', formato: this.arquivos.get(igual)!.formato, motivo: `É o mesmo arquivo que ${this.arquivos.get(igual)!.nome}, byte por byte.`, acao: 'Nada a fazer. Ele não entrou de novo.' });
    if (lido.planilha) return fim({ situacao: 'confirmar', planilha: lido.planilha, motivo: `Achei ${plural(lido.planilha.linhas, 'linha', 'linhas')}. Falta você confirmar o que é cada coluna.`, acao: 'Confirmar as colunas' });
    const novos: Registro[] = [], mudou: { id: string; campos: any }[] = [], rep: string[] = [], alheias: string[] = [], conflito: string[] = []; const id = { N: this.#seq.N, C: this.#seq.C, P: this.#seq.P }; const vistos = new Map<string, number>(), aqui = new Map<string, string>();
    for (const n0 of lido.notas) {
      const n: Nota = { ...n0, id: '', arquivo: arq.id }, minha = this.direcao(n); if (!minha) { alheias.push(n.numero); continue; } if (n.teste && !this.o.aceitaTeste) { arq.avisos.push(`A nota ${n.numero} foi emitida em teste e não tem valor fiscal.`); continue; }
      const ja = this.notas.get((n.chave && this.#porNota.get(n.chave)) || this.#porNota.get(chaveDaNota(n)) || ''), dup = (n.chave && aqui.get(n.chave)) || aqui.get(chaveDaNota(n));
      if (dup) { rep.push(n.numero); continue; }
      if (ja) {
        const papel = (x: Nota) => ['pdf', 'imagem'].includes(x.formato) || x.situacao === 'sem-autorizacao';
        if (n.total && ja.total && n.total !== ja.total && !papel(ja) && !papel(n)) { conflito.push(`A nota ${n.numero} já está aqui com ${dinheiro(ja.total)}, e este arquivo diz ${dinheiro(n.total)}.`); continue; }
        if (papel(ja) && !papel(n)) { const { id: _, ids, cartas, ...c } = n; mudou.push({ id: ja.id, campos: { ...c, ids, cartas: [...ja.cartas, ...cartas] } }); arq.avisos.push(`Tomou o lugar da versão em papel da nota ${n.numero}.`); } else rep.push(n.numero); continue;
      }
      n.id = `N${++id.N}`; aqui.set(chaveDaNota(n), n.id); if (n.chave) aqui.set(n.chave, n.id); novos.push(n);
    }
    const porErp = new Map<string, Cobranca>(), porNum = new Map<string, Cobranca[]>(); if (lido.cobrancas.length) for (const c of this.cobrancas.values()) { if (c.ids.erp) porErp.set(c.ids.erp, c); porNum.set(numeroDe(c), [...(porNum.get(numeroDe(c)) ?? []), c]); }
    for (const c0 of lido.cobrancas) {
      const ja = (c0.ids.erp && porErp.get(c0.ids.erp)) || (porNum.get(numeroDe(c0)) ?? []).find((c) => (c.numero && c.direcao === c0.direcao && c.valor === c0.valor && numeroDe(c) === numeroDe(c0) && Math.abs(diasEntre(c.vencimento || c0.vencimento, c0.vencimento)) <= (c.arquivo.startsWith('A') && c.ids.derivada ? 40 : 3)));
      if (ja) { if (ja.ids.derivada && !c0.ids.derivada) { const { derivada: _, ...ids } = ja.ids; mudou.push({ id: ja.id, campos: { ...c0, notaId: ja.notaId, ids: { ...ids, ...c0.ids, derivada: '' } } }); } else rep.push(c0.numero); continue; }
      novos.push({ ...c0, id: `C${++id.C}`, arquivo: arq.id });
    }
    for (const p0 of lido.pagamentos) {
      const p: Pagamento = { ...p0, id: '', arquivo: arq.id }; let k = chaveDoPag(p); if (!p.ids.banco) { const v = (vistos.get(k) ?? 0) + 1; vistos.set(k, v); k += `#${v}`; p.ids.ordem = String(v); } // iguais no mesmo arquivo são dois pagamentos. Em outro arquivo, é o mesmo
      if (this.#porPag.has(k) || aqui.has(k)) { rep.push(p.texto); continue; } p.id = `P${++id.P}`; aqui.set(k, p.id); novos.push(p);
    }
    const evs = lido.eventos.filter((e) => { if (!e.aceito) arq.avisos.push('O evento veio sem a resposta da SEFAZ. Confirme se ele foi aceito.'); return e.chave; }); arq.registros = [...novos.map((n) => n.id), ...mudou.map((m) => m.id)];
    const nada = !novos.length && !mudou.length && !evs.length;
    if (conflito.length) return fim({ situacao: 'problema', motivo: conflito[0], acao: 'Veja qual das duas é a certa na SEFAZ e apague a outra.' }, novos, mudou, evs);
    if (nada && alheias.length) return fim({ situacao: 'problema', motivo: `A nota ${alheias[0]} não tem ${this.o.empresa.nome} como emitente nem como cliente.`, acao: 'Confira se ela é de outra filial ou de outro cliente seu.' });
    if (nada && rep.length) return fim({ situacao: 'repetido', motivo: rep.length === 1 ? `${lido.notas.length ? `A nota ${rep[0]}` : 'O registro'} já tinha entrado por outro arquivo.` : `Os ${rep.length} registros já tinham entrado por outro arquivo.`, acao: 'Nada a fazer. Nada entrou duas vezes.' });
    if (nada) return fim({ situacao: lido.avisos.length ? 'lido' : 'problema', motivo: arq.avisos[0] ?? 'O arquivo abriu, mas não traz nenhum registro.', acao: 'Confira o período escolhido na hora de exportar.' });
    if (rep.length) arq.avisos.push(`${plural(rep.length, 'registro já existia e não entrou', 'registros já existiam e não entraram')} de novo.`); return fim({}, novos, mudou, evs);
  }
  confirmarColunas(s: SuposicaoPlanilha, quem = 'Você') { this.#emitir('colunas', quem, [], { assinatura: s.assinatura, tipo: s.tipo, papeis: s.papeis }); }
  direcao(n: Pick<Nota, 'emissor' | 'tomador' | 'credito'>): 'receber' | 'pagar' | null {
    const e = raiz(this.o.empresa.doc); let d: 'receber' | 'pagar' | null = raiz(n.emissor.doc) === e ? 'receber' : raiz(n.tomador.doc) === e ? 'pagar' : null;
    if (!d && n.tomador.pais && simples(n.tomador.nome).includes(simples(this.o.empresa.nome).split(' ').slice(0, 3).join(' '))) d = 'pagar'; return d;
  }
  /** Depois do lote: nota sem cobrança ganha uma, e linha do extrato que só soma boletos já detalhados sai da conta. */
  completar(quem = 'Regra') {
    const porNota = new Map<string, Cobranca[]>(); for (const c of this.cobrancas.values()) { const n = this.notaDe(c); if (n) porNota.set(n.id, [...(porNota.get(n.id) ?? []), c]); } const novas: Cobranca[] = []; let k = this.#seq.C;
    for (const n of this.notas.values()) {
      if (porNota.has(n.id) || n.credito || !n.total || n.situacao === 'cancelada' || n.situacao === 'denegada') continue; const dir = this.direcao(n); if (!dir) continue; const cli = dir === 'receber' ? n.tomador : n.emissor;
      for (const p of n.parcelas.length ? n.parcelas : [{ numero: '1', venc: n.emissao, valor: n.liquido || n.total }]) novas.push({ id: `C${++k}`, classe: 'cobranca', numero: n.parcelas.length > 1 ? `${n.numero}/${p.numero.replace(/^0+/, '')}` : n.numero, notaNumero: n.numero, notaId: n.id, cliente: cli, valor: p.valor, vencimento: p.venc || n.emissao, forma: null, codigo: null, direcao: dir, ids: { derivada: n.parcelas.length ? 'duplicata da nota' : 'nota sem vencimento' }, arquivo: n.arquivo });
    }
    if (novas.length) this.#emitir('derivadas', quem, novas.flatMap((c) => [c.id, c.notaId!]), { cobrancas: novas });
    const det = [...this.pagamentos.values()].filter((p) => p.ids.nossoNumero && !p.resumoDe), dias = new Map<string, Pagamento[]>(); for (const p of det) { const d = p.ids.credito || p.data; dias.set(d, [...(dias.get(d) ?? []), p]); }
    for (const p of this.pagamentos.values()) {
      if (p.ids.nossoNumero || p.resumoDe || p.direcao !== 'receber' || this.#baixaDoPag(p.id) || !/COBRANCA|BOLETO|TITULO|LIQ/.test(simples(p.texto))) continue;
      const l = dias.get(p.data); if (!l) continue; const s = soma(l, (x) => x.valor), t = soma(l, (x) => x.tarifa ?? 0); if (p.valor === s || p.valor === s - t) { this.#emitir('resumo', quem, [p.id, ...l.map((x) => x.id)], { pag: p.id, de: l.map((x) => x.id) }); dias.delete(p.data); }
    }
  }
  /** Índices feitos quando alguém pergunta e jogados fora a cada evento. Sem eles, 500 notas viram milhões de comparações. */
  #ix: { numero: Map<string, Nota>; daNota: Map<string, Cobranca[]>; baixa: Map<string, Baixa> } | null = null;
  #indice() {
    if (this.#ix) return this.#ix; const numero = new Map<string, Nota>(), daNota = new Map<string, Cobranca[]>(), baixa = new Map<string, Baixa>();
    for (const n of this.notas.values()) { const k = `${this.direcao(n)}|${n.numero}`; if (!numero.has(k)) numero.set(k, n); } for (const b of this.baixas.values()) { baixa.set(b.pag, b); b.cobs.forEach((c) => baixa.set(c, b)); } this.#ix = { numero, daNota, baixa };
    for (const c of this.cobrancas.values()) { const n = this.notaDe(c); if (n) daNota.set(n.id, [...(daNota.get(n.id) ?? []), c]); } return this.#ix;
  }
  notaDe(c: Cobranca): Nota | undefined { return c.notaId ? this.notas.get(c.notaId) : c.notaNumero ? this.#indice().numero.get(`${c.direcao}|${c.notaNumero}`) : undefined; }
  cobrancasDa(n: Nota) { return this.#indice().daNota.get(n.id) ?? []; }
  #baixaDoPag(id: string) { return this.#indice().baixa.get(id); }
  baixaDe(id: string) { return this.#indice().baixa.get(id); }

  /* ---------- conciliação ---------- */
  /** Por que esta cobrança não pode receber baixa sozinha, olhando a nota dela. */
  falhasDa(c: Cobranca) {
    const n = this.notaDe(c), f: { campo: string; tipo: string; texto: string }[] = []; if (!n) return f;
    for (const x of n.falhas) if (x.grave) f.push({ campo: x.campo, tipo: 'nota', texto: x.texto });
    if (n.situacao === 'cancelada') f.push({ campo: 'situacao', tipo: 'cancelada', texto: `A nota ${n.numero} foi cancelada${n.cancelamento ? ` em ${mostraData(n.cancelamento.quando.slice(0, 10), true)}` : ''}.` });
    const outro = c.direcao === 'receber' ? n.tomador : n.emissor; if (outro.doc && c.cliente.doc && outro.doc !== c.cliente.doc) f.push({ campo: 'cnpj', tipo: 'cnpjTrocado', texto: `A nota saiu para ${outro.nome && nomeParecido(outro.nome, c.cliente.nome) < .7 ? `${outro.nome} (${mostraDoc(outro.doc)})` : mostraDoc(outro.doc)}, e a cobrança é de ${c.cliente.nome} (${mostraDoc(c.cliente.doc)}).` });
    const s = soma(this.cobrancasDa(n).filter((x) => !x.cancelada), (x) => x.valor); if (n.moeda === 'BRL' && ![n.liquido, n.total].some((v) => Math.abs(v - s) <= 1)) f.push({ campo: 'total', tipo: 'valorNota', texto: `A nota diz ${dinheiro(n.liquido || n.total)}, e ${n.parcelas.length > 1 ? 'as cobranças somam' : 'a cobrança é de'} ${dinheiro(s)}.` }); return f;
  }
  /** Roda a regra exata e a semelhança. Baixa só sai pela regra exata. */
  conciliar() {
    if (this.fechado) return { baixas: 0 }; let feitas = 0;
    for (const dir of ['receber', 'pagar'] as const) {
      const { mes, r } = this.#rodar(dir);
      for (const b of r.baixas) { const c = this.cobrancas.get(b.cobs[0])!, p = this.pagamentos.get(b.pag)!; if (this.semAuto.has(b.pag) || (dir === 'pagar' && b.conta === 'juros')) continue; this.#emitir('baixa', 'Regra', [b.pag, ...b.cobs, ...(c.notaId ?? this.notaDe(c)?.id ? [this.notaDe(c)!.id] : [])], { id: `B${this.#seq.B + 1}`, pag: b.pag, cobs: b.cobs, regra: b.regra, juros: b.juros, taxa: b.taxa, diferenca: p.valor - c.valor }); feitas++; } void mes;
    }
    this.#recalcular(); return { baixas: feitas };
  }
  #aberto(dir: 'receber' | 'pagar') {
    const ligP = new Set<string>(), ligC = new Set<string>(); for (const b of this.baixas.values()) { ligP.add(b.pag); b.cobs.forEach((c) => ligC.add(c)); }
    const trat = (id: string) => this.tratado(id);
    return { cob: [...this.cobrancas.values()].filter((c) => c.direcao === dir && !ligC.has(c.id) && !c.cancelada && !trat(c.id) && (this.notaDe(c)?.moeda ?? 'BRL') === 'BRL'), pag: [...this.pagamentos.values()].filter((p) => p.direcao === dir && !ligP.has(p.id) && !p.resumoDe && !trat(p.id)) };
  }
  /** Registro que uma pessoa já classificou sem dar baixa: devolvido, outra receita, próximo mês. */
  tratado(id: string) { for (const t of this.tratados.values()) if (t.alvos.includes(id)) return true; return false; }
  /** Ainda se espera dinheiro por ela? Devolvida, cancelada ou dada como perda não conta mais. */
  espera(c: Cobranca) { if (c.cancelada || this.baixaDe(c.id)) return false; for (const t of this.tratados.values()) if (t.alvos.includes(c.id) && t.destino !== 'segue-aberto') return false; return true; }
  #rodar(dir: 'receber' | 'pagar') {
    const { cob, pag } = this.#aberto(dir), zero = `${this.o.mes}-01`, dia = (d: string) => diasEntre(zero, d) + 1, presas: Record<string, any> = {}, deNota: Record<string, string> = {}; for (const c of cob) { const f = this.falhasDa(c), n = this.notaDe(c); if (n) deNota[c.id] = n.id; if (f.length) presas[c.id] = f; }
    const codigos = new Map<string, string>(); for (const c of cob) for (const k of [c.codigo, c.ids.nossoNumero, c.ids.txid]) if (k && k.length >= 4) codigos.set(simples(k), c.codigo ?? k);
    // o código pode vir no campo certo ou perdido no meio do histórico
    const acha = (p: Pagamento) => { for (const k of [p.codigo, p.ids.nossoNumero, p.ids.seuNumero, p.ids.documento, p.ids.txid, ...simples(p.texto).split(' ')]) if (k && codigos.has(simples(k))) return codigos.get(simples(k))!; return p.codigo && p.ids.nossoNumero ? p.codigo : /\b(TX|NN|NSU|PED)\d{4,}\b/.exec(simples(p.texto))?.[0] ?? null; };
    const mes = { nota: [], presas, deNota, recusas: this.recusas, cob: cob.map((c) => ({ id: c.id, cli: c.cliente.doc ?? c.cliente.nome, razao: c.cliente.nome, contato: c.cliente.contato ?? '', cnpj: c.cliente.doc ?? '', valor: c.valor, venc: dia(c.vencimento), forma: c.forma, codigo: c.codigo ?? c.ids.nossoNumero ?? null, num: c.notaNumero })), pag: pag.map((p) => ({ id: p.id, dia: dia(p.data), valor: p.valor, forma: p.forma, nome: p.nome, doc: p.doc, codigo: acha(p), texto: p.texto })).sort((a, b) => a.dia - b.dia) };
    return { mes, r: motor(mes as any) as any };
  }
  #recalcular() {
    const l: Caso[] = []; const esp = this.esperaSegundo;
    for (const dir of ['receber', 'pagar'] as const) {
      const { r } = this.#rodar(dir); for (const b of r.baixas) l.push(this.#caso(dir, { ...b, tipo: 'desfeita', id: '' })); // fecha, mas alguém desfez ou a regra não pode agir sozinha aqui
      for (const k of r.casos) { if (k.tipo === 'semPagar' && (this.cobrancas.get(k.cobs[0])!.vencimento > `${this.o.mes}-31` || this.cobrancas.get(k.cobs[0])!.ids.saldoDe)) continue; // ainda não venceu, ou é o saldo que alguém já decidiu deixar: fica em aberto, sem virar pendência
        if (k.tipo === 'semDono') { const p = this.pagamentos.get(k.pag)!, g = [...this.baixas.values()].map((b) => this.pagamentos.get(b.pag)!).find((q) => q && q.valor === p.valor && q.direcao === p.direcao && ((p.ids.nossoNumero && q.ids.nossoNumero === p.ids.nossoNumero) || (p.codigo && q.codigo === p.codigo) || (p.doc && q.doc === p.doc) || (p.nome && q.nome === p.nome)) && Math.abs(diasEntre(p.data, q.data)) <= 15); if (g) Object.assign(k, { tipo: 'dobro', gemeo: g.id, ja: this.#baixaDoPag(g.id)!.cobs[0] }); }
        if (k.tipo === 'nota' && k.pag && this.notas.get(k.nota)?.situacao === 'cancelada') k.tipo = 'cancelada'; l.push(this.#caso(dir, k)); }
    }
    for (const c of this.cobrancas.values()) { const n = this.notaDe(c); if (n && n.moeda !== 'BRL' && !this.baixaDe(c.id) && !this.tratados.has(`moeda:${c.id}`)) { const p = [...this.pagamentos.values()].filter((p) => p.direcao === c.direcao && !this.#baixaDoPag(p.id) && !this.recusas.has(`${p.id}|${c.id}`) && p.nome && nomeParecido(p.nome, c.cliente.nome) >= .6).sort((a, b) => Math.abs(diasEntre(a.data, c.vencimento)) - Math.abs(diasEntre(b.data, c.vencimento)))[0]; if (p) { const i = l.findIndex((k) => k.pag === p.id && !k.cobs.length); if (i >= 0) l.splice(i, 1); } l.push(this.#caso(c.direcao, { tipo: 'moeda', pag: p?.id, cobs: [c.id] })); } }
    const iguais = new Map<string, Nota[]>(), K = (n: Nota) => `${n.emissor.doc}|${n.tomador.doc}|${n.total}`; for (const n of this.notas.values()) iguais.set(K(n), [...(iguais.get(K(n)) ?? []), n]);
    for (const n of this.notas.values()) {
      const b = this.cobrancasDa(n).map((c) => this.baixaDe(c.id)).find(Boolean); if (n.situacao === 'cancelada' && b && !this.tratados.has(`cancelada:${n.id}`)) l.push(this.#caso(this.direcao(n)!, { tipo: 'cancelada', pag: b.pag, cobs: b.cobs, nota: n.id }));
      const g = iguais.get(K(n))!.find((m) => m.id !== n.id && Math.abs(diasEntre(m.emissao, n.emissao)) <= 4 && Number(m.numero) < Number(n.numero) && canonico(m.itens) === canonico(n.itens) && m.itens.length); const cs = this.cobrancasDa(n);
      if (g && cs.every((c) => c.ids.derivada && !this.baixaDe(c.id)) && !this.tratados.has(`repetida:${n.id}`)) { for (const c of cs) { const i = l.findIndex((k) => k.cobs.includes(c.id) && k.tipo === 'semPagar'); if (i >= 0) l.splice(i, 1); } l.push(this.#caso(this.direcao(n)!, { tipo: 'repetida', nota: n.id, igual: g.id, cobs: cs.map((c) => c.id) })); }
    }
    this.casos = l.filter((k) => !this.tratados.has(k.id)).map((k) => { const e = esp.get(k.id); return e ? { ...k, aguarda: { quem: e.quem, n: e.n } } : k; }).sort((a, b) => ORDEM[a.tipo] - ORDEM[b.tipo] || b.valor - a.valor);
  }
  #caso(dir: 'receber' | 'pagar', k: any): Caso {
    const p = k.pag ? this.pagamentos.get(k.pag) : undefined, cs = (k.cobs ?? []).map((c: string) => this.cobrancas.get(c)!) as Cobranca[], c = cs[0], n = k.nota ? this.notas.get(k.nota) : c ? this.notaDe(c) : undefined; const alvo = k.tipo === 'repetida' || k.tipo === 'cancelada' ? n!.id : p && k.tipo !== 'moeda' ? p.id : c.id;
    const o: Caso = { id: `${k.tipo === 'desfeita' ? 'parecido' : k.tipo}:${alvo}`, tipo: k.tipo, direcao: dir, pag: k.pag, cobs: k.cobs ?? [], nota: n?.id, valor: p?.valor ?? c?.valor ?? n?.total ?? 0, diferenca: p && c ? p.valor - soma(cs, (x) => x.valor) : 0, titulo: '', motivo: '', sugestao: '', acoes: [], sinais: k.partes, pontos: k.pontos, segundo: k.segundo, gemeo: k.gemeo };
    return explicar(o, { p, cs, n, base: this, ja: k.ja, igual: k.igual });
  }

  /* ---------- o que a pessoa faz ---------- */
  decidir(casoId: string, acao: string, quem: string, extra: { texto?: string } = {}): { ok: boolean; aviso?: string; evento?: EventoTrilha } {
    if (this.fechado) return { ok: false, aviso: 'O mês está fechado. Reabra para mudar.' }; const k = this.casos.find((x) => x.id === casoId); if (!k) return { ok: false, aviso: 'Este caso já foi resolvido.' };
    const alvos = [k.pag, ...k.cobs, k.nota].filter((x): x is string => !!x);
    if (acao === 'aprovar' || acao === 'abater') {
      if (!k.pag || !k.cobs.length) return { ok: false, aviso: 'Falta o pagamento ou a cobrança.' }; const e = this.esperaSegundo.get(k.id);
      if (k.valor >= this.o.doisOlhos && !e) { const ev = this.#emitir('primeira', quem, alvos, { caso: k.id, acao, pag: k.pag, cobs: k.cobs }); this.#recalcular(); return { ok: true, aviso: `Acima de ${dinheiro(this.o.doisOlhos)}, falta uma segunda pessoa aprovar.`, evento: ev }; }
      if (e && e.quem === quem) return { ok: false, aviso: `${quem} já aprovou. Outra pessoa precisa dar o segundo sim.` };
      const ev = this.#emitir('baixa', quem, alvos, { id: `B${this.#seq.B + 1}`, pag: k.pag, cobs: k.cobs, regra: 'pessoa', caso: k.id, tipoCaso: k.tipo, juros: k.tipo === 'jurosTorto' ? Math.max(0, k.diferenca) : 0, taxa: k.tipo === 'taxaTorta' ? -k.diferenca : 0, diferenca: k.diferenca, motivo: extra.texto ?? k.motivo, ...(e ? { segundo: quem, primeiro: e.quem } : {}) });
      if (k.tipo === 'parcial' && acao === 'aprovar') { const c = this.cobrancas.get(k.cobs[0])!; this.#emitir('derivadas', 'Regra', [c.id, `C${this.#seq.C + 1}`], { cobrancas: [{ ...c, id: `C${this.#seq.C + 1}`, valor: -k.diferenca, numero: `${c.numero} saldo`, codigo: null, notaId: undefined, notaNumero: undefined, ids: { saldoDe: c.id } }] }); }
      this.#recalcular(); return { ok: true, evento: ev };
    }
    if (acao === 'recusar') { const ev = this.#emitir('recusa', quem, alvos, { caso: k.id, pag: k.pag, cobs: k.cobs, motivo: extra.texto }); this.conciliar(); return { ok: true, evento: ev }; }
    if (acao === 'conferi') return { ok: true, evento: this.corrigir(k.nota!, {}, this.notas.get(k.nota!)!.falhas.map((f) => f.campo), quem) };
    const a = k.acoes.find((x) => x.id === acao); if (!a) return { ok: false, aviso: 'Essa opção não vale para este caso.' };
    const ev = this.#emitir('tratado', quem, alvos, { caso: k.id, destino: acao, texto: extra.texto ?? a.rotulo }); this.#recalcular(); return { ok: true, evento: ev };
  }
  /** Liga na mão. Passa pela mesma regra dos dois olhos. */
  ligar(pag: string, cobs: string[], quem: string, motivo = 'Ligado na mão') {
    if (this.fechado) return { ok: false, aviso: 'O mês está fechado. Reabra para mudar.' }; const p = this.pagamentos.get(pag), cs = cobs.map((c) => this.cobrancas.get(c)); if (!p || cs.some((c) => !c) || this.#baixaDoPag(pag) || cobs.some((c) => this.baixaDe(c))) return { ok: false, aviso: 'Um dos dois já tem par.' };
    if (p.direcao !== cs[0]!.direcao) return { ok: false, aviso: 'Um é dinheiro que entra, e o outro, dinheiro que sai.' }; const id = `ligar:${pag}+${cobs.join('+')}`, e = this.esperaSegundo.get(id);
    if (p.valor >= this.o.doisOlhos && !e) { this.#emitir('primeira', quem, [pag, ...cobs], { caso: id, pag, cobs }); return { ok: true, aviso: `Acima de ${dinheiro(this.o.doisOlhos)}, falta uma segunda pessoa aprovar.` }; } if (e?.quem === quem) return { ok: false, aviso: `${quem} já aprovou. Outra pessoa precisa dar o segundo sim.` };
    const ev = this.#emitir('baixa', quem, [pag, ...cobs], { id: `B${this.#seq.B + 1}`, pag, cobs, regra: 'pessoa', caso: id, juros: 0, taxa: 0, diferenca: p.valor - soma(cs, (c) => c!.valor), motivo, ...(e ? { segundo: quem, primeiro: e.quem } : {}) }); this.#recalcular(); return { ok: true, evento: ev };
  }
  /** Desfazer não apaga: entra um evento novo que anula o antigo. */
  desfazer(n: number, quem: string) {
    const e = this.eventos[n - 1]; if (!e || !['baixa', 'primeira', 'recusa', 'tratado', 'corrigido', 'dono', 'fechado'].includes(e.tipo)) return { ok: false, aviso: 'Este registro não tem como desfazer.' }; if (this.fechado && e.tipo !== 'fechado') return { ok: false, aviso: 'O mês está fechado. Reabra para mudar.' };
    if (this.eventos.some((x) => x.tipo === 'desfeito' && x.dados.n === n)) return { ok: false, aviso: 'Já foi desfeito.' };
    const ev = this.#emitir('desfeito', quem, e.alvos, { n, era: e.tipo, ...(e.tipo === 'baixa' ? { pag: e.dados.pag } : {}) }); if (e.tipo === 'baixa') for (const d of this.eventos.filter((x) => x.tipo === 'derivadas' && x.n > n && e.dados.cobs.includes(x.dados.cobrancas[0]?.ids.saldoDe))) this.#emitir('desfeito', 'Regra', d.alvos, { n: d.n, era: 'saldo' }); // o saldo que nasceu desta baixa sai junto
    this.#refazer(); this.#recalcular(); return { ok: true, evento: ev };
  }
  comentar(alvo: string, texto: string, quem: string) { return this.#emitir('comentario', quem, [alvo], { alvo, texto }); }
  atribuir(alvo: string, pessoa: string | null, quem: string) { return this.#emitir('dono', quem, [alvo], { alvo, pessoa }); }
  revelar(id: string, quem: string) { if (!this.revelados.has(id)) this.#emitir('revelado', quem, [id], { id, campo: 'documento' }); }
  corrigir(id: string, campos: Partial<Nota>, resolve: string[], quem: string) { const r = this.get(id) as any, antes = Object.fromEntries(Object.keys(campos).map((k) => [k, r?.[k]])); const e = this.#emitir('corrigido', quem, [id], { id, campos, antes, resolve }); this.completar(); this.conciliar(); return e; }
  idExterno(id: string, sistema: string, valor: string, quem: string) { return this.#emitir('id-externo', quem, [id], { id, sistema, valor }); }
  salvarVisao(nome: string, q: string, quem: string) { return this.#emitir('visao', quem, [], { nome, q }); }
  saiu(o: { formato: string; nome: string; hash: string; linhas: number; destino?: string }, alvos: string[], quem: string) { return this.#emitir('saida', quem, alvos, o); }
  fechar(quem: string) { const r = this.resumo(); if (this.casos.some((k) => k.aguarda)) return { ok: false, aviso: 'Há aprovação esperando a segunda pessoa.' }; if (this.casos.length) return { ok: false, aviso: `Ainda ${this.casos.length === 1 ? 'há 1 caso' : `há ${this.casos.length} casos`} para decidir.` }; const e = this.#emitir('fechado', quem, [], { resumo: r, selo: this.eventos.at(-1)?.selo }); return { ok: true, evento: e }; }
  reabrir(quem: string, motivo: string) { return this.#emitir('reaberto', quem, [], { motivo }); }

  resumo() {
    const v = (d: string) => { const ps = [...this.pagamentos.values()].filter((p) => p.direcao === d && !p.resumoDe), lig = ps.filter((p) => this.#baixaDoPag(p.id)), cs = [...this.cobrancas.values()].filter((c) => c.direcao === d && !c.cancelada); return { pagamentos: ps.length, valor: soma(ps, (p) => p.valor), ligados: lig.length, valorLigado: soma(lig, (p) => p.valor), cobrado: soma(cs, (c) => c.valor), emAberto: soma(cs.filter((c) => this.espera(c)), (c) => c.valor) }; };
    const b = [...this.baixas.values()]; return { receber: v('receber'), pagar: v('pagar'), baixas: b.length, pelaRegra: b.filter((x) => x.quem === 'Regra').length, porPessoa: b.filter((x) => x.quem !== 'Regra').length, casos: this.casos.length, arquivos: this.arquivos.size, notas: this.notas.size, selo: this.eventos.at(-1)?.selo ?? GENESE };
  }
  /** Tudo que se sabe de um registro: de onde veio, quem mexeu, para onde foi. */
  linhaDoTempo(id: string): { e: EventoTrilha; texto: string; detalhe?: string; partes: string[] }[] {
    const ids = new Set([id]), r = this.get(id); if (r) ids.add(r.arquivo); const b = this.baixaDe(id); if (b) { ids.add(b.pag); b.cobs.forEach((c) => ids.add(c)); } if (r?.classe === 'cobranca') { const n = this.notaDe(r); if (n) ids.add(n.id); } if (r?.classe === 'nota') this.cobrancasDa(r).forEach((c) => ids.add(c.id)); for (const i of [...ids]) { const x = this.get(i); if (x) ids.add(x.arquivo); }
    return this.eventos.filter((e) => e.alvos.some((a) => ids.has(a))).map((e) => ({ e, ...this.contar(e, ids) }));
  }
  /** Um evento em português. `partes` é o detalhe frase por frase, para a tela traduzir cada uma. */
  contar(e: EventoTrilha, so?: Set<string>): { texto: string; detalhe?: string; partes: string[] } { const { texto, detalhe, partes } = this.#conta(e, so); return partes ? { texto, detalhe: partes.join(''), partes } : { texto, detalhe, partes: detalhe ? [detalhe] : [] }; }
  #conta(e: EventoTrilha, so?: Set<string>): { texto: string; detalhe?: string; partes?: string[] } {
    const d = e.dados, R = (i: string) => this.rotulo(i);
    switch (e.tipo) {
      case 'arquivo': { const a = d.arquivo as Arquivo, t = { lido: 'leu', repetido: 'reconheceu como repetido', problema: 'não conseguiu usar', confirmar: 'abriu e pediu confirmação de', recusado: 'recusou' }[a.situacao], n = d.novos.length + (d.mudou?.length ?? 0); return { texto: a.situacao === 'lido' ? `${NOME_FORMATO[a.formato]} recebido: ${a.nome}` : `O Fechamento ${t} ${a.nome}`, partes: junta([a.motivo, n && !so ? plural(n, 'registro', 'registros') : '', `Arquivo original SHA-256 ${a.hash.slice(0, 16)}…`]) }; }
      case 'colunas': return { texto: `Confirmou as colunas da planilha`, partes: junta(Object.keys(d.papeis), ', ') };
      case 'derivadas': { const l = (d.cobrancas as Cobranca[]).filter((c) => !so || so.has(c.id) || so.has(c.notaId ?? '') || so.has(c.ids.saldoDe ?? '')); return { texto: l[0]?.ids.saldoDe ? `Ficou um saldo de ${dinheiro(l[0].valor)} em aberto` : plural(l.length, 'cobrança criada a partir da nota', 'cobranças criadas a partir das notas'), partes: junta(l.slice(0, 3).map((c) => `${c.numero}, ${dinheiro(c.valor)}, vence ${mostraData(c.vencimento)}`), '. ') }; }
      case 'resumo': return { texto: 'Linha do extrato que só soma boletos', detalhe: `${plural(d.de.length, 'boleto já detalhado', 'boletos já detalhados')} no arquivo de retorno. Não conta duas vezes.` };
      case 'baixa': return { texto: d.regra === 'pessoa' ? `Aprovou: ${R(d.pag)} paga ${d.cobs.map(R).join(' e ')}` : `Regra exata ligou ${R(d.pag)} a ${d.cobs.map(R).join(' e ')}`, partes: junta([REGRA[d.regra] ?? '', d.primeiro ? `Primeira aprovação de ${d.primeiro}, segunda de ${d.segundo}.` : '', d.diferenca ? `Diferença de ${dinheiro(d.diferenca)}${d.taxa ? ', taxa' : d.juros ? ', juros' : ''}.` : '']) };
      case 'primeira': return { texto: 'Primeira aprovação. Falta a segunda pessoa', detalhe: R(d.pag) };
      case 'recusa': return { texto: `Recusou ligar ${R(d.pag)} a ${d.cobs.map(R).join(' e ')}`, detalhe: d.motivo };
      case 'tratado': return { texto: d.texto, partes: junta(e.alvos.slice(0, 2).map(R), ', ') };
      case 'corrigido': return !Object.keys(d.campos).length ? { texto: `Conferiu ${R(d.id)} e deu como certa`, detalhe: `O que não fechava: ${d.resolve.join(', ')}` } : { texto: `Corrigiu ${R(d.id)}`, detalhe: Object.keys(d.campos).map((k) => `${k}: ${curto(d.antes[k])} virou ${curto(d.campos[k])}`).join('. ') };
      case 'comentario': return { texto: 'Comentou', detalhe: d.texto };
      case 'dono': return { texto: d.pessoa ? `Passou para ${d.pessoa}` : 'Tirou o responsável', detalhe: R(d.alvo) };
      case 'revelado': return { texto: 'Viu o CPF completo', detalhe: R(d.id) };
      case 'visao': return { texto: `Salvou a busca "${d.nome}"`, detalhe: d.q };
      case 'id-externo': return { texto: `Guardou o id no ${d.sistema}`, partes: [R(d.id), ': ', d.valor] };
      case 'saida': return { texto: `Enviou ${d.nome}`, detalhe: `${plural(d.linhas, 'linha', 'linhas')}${d.destino ? ` para ${d.destino}` : ''}. SHA-256 ${d.hash.slice(0, 16)}…` };
      case 'fechado': return { texto: 'Fechou o mês', detalhe: `${plural(d.resumo.baixas, 'baixa', 'baixas')}, ${d.resumo.pelaRegra} pela regra e ${d.resumo.porPessoa} por pessoa.` };
      case 'reaberto': return { texto: 'Reabriu o mês', detalhe: d.motivo };
      case 'desfeito': return { texto: `Desfez o registro ${d.n}`, detalhe: 'O registro antigo continua na trilha.' };
      default: return { texto: e.tipo };
    }
  }
  rotulo(id: string): string {
    if (id[0] === 'A') return this.arquivos.get(id)?.nome ?? id; const r = this.get(id); if (!r) return id; if (r.classe === 'nota') return `nota ${r.numero}`; if (r.classe === 'cobranca') return `cobrança ${r.numero}`; return `${FORMA[r.forma ?? ''] ?? 'lançamento'} de ${dinheiro(r.valor)} em ${mostraData(r.data, true)}`;
  }
}
const junta = (l: (string | number | undefined)[], sep = ' ') => l.filter((x): x is string => !!x).flatMap((x, i) => (i ? [sep, x] : [x]));
const curto = (v: unknown) => { const s = typeof v === 'string' ? v : typeof v === 'number' ? dinheiro(v) : v && typeof v === 'object' && 'doc' in v ? mostraDoc((v as any).doc) : canonico(v ?? ''); return s.length > 40 ? `${s.slice(0, 40)}…` : s || 'vazio'; };
export const FORMA: Record<string, string> = { pix: 'Pix', boleto: 'boleto', cartao: 'cartão', app: 'repasse de aplicativo', ted: 'transferência' };
export const REGRA: Record<string, string> = { codigo: 'O código da cobrança é o mesmo e o valor fecha no centavo.', cnpj: 'O documento de quem pagou é o mesmo, o valor fecha no centavo e não existe outra cobrança possível.', nome: 'O nome completo é o mesmo, o valor fecha no centavo e não existe outra cobrança possível.', pessoa: '' };
const ORDEM: Record<TipoCaso, number> = { cancelada: 0, dobro: 1, nota: 2, parcial: 3, taxaTorta: 4, jurosTorto: 5, agrupado: 6, parecido: 7, desfeita: 8, moeda: 9, repetida: 10, semDono: 11, semPagar: 12 };
const numeroDe = (c: { numero: string; notaNumero?: string }) => c.numero || c.notaNumero || '';
const chaveDaNota = (n: Pick<Nota, 'emissor' | 'numero' | 'serie' | 'total'>) => `${n.emissor.doc ?? simples(n.emissor.nome)}|${Number(n.numero) || n.numero}|${n.total}`;
const chaveDoPag = (p: Pagamento) => (p.ids.banco ? `${p.conta}|${p.ids.banco}|${p.data}|${p.direcao}${p.valor}` : p.ids.nossoNumero ? `${p.conta}|${p.ids.nossoNumero}|${p.data}|${p.valor}${p.ids.ordem ? `#${p.ids.ordem}` : ''}` : `${p.conta}|${p.data}|${p.direcao}${p.valor}|${simples(p.texto)}${p.ids.ordem ? `#${p.ids.ordem}` : ''}`);
function aplicarEvento(n: Nota, v: any) { if (v.tipo === 'cancelamento' && v.aceito) { n.situacao = 'cancelada'; n.cancelamento = { quando: v.quando, motivo: v.texto }; } else if (v.tipo === 'carta' && !n.cartas.some((c) => c.seq === v.seq)) n.cartas.push({ seq: v.seq, texto: v.texto, quando: v.quando }); }

/* ---------- cada caso em português, com conta e saída ---------- */
const APROVA: Acao = { id: 'aprovar', rotulo: 'Aprovar', principal: true }, RECUSA: Acao = { id: 'recusar', rotulo: 'Não é este' };
function explicar(k: Caso, { p, cs, n, base, ja, igual }: { p?: Pagamento; cs: Cobranca[]; n?: Nota; base: Base; ja?: string; igual?: string }): Caso {
  const c = cs[0], quem = c?.cliente.nome ?? p?.nome ?? '', dif = Math.abs(k.diferenca), rec = k.direcao === 'receber';
  const com = (titulo: string, motivo: string, sugestao: string, acoes: Acao[], exato = false) => Object.assign(k, { titulo, motivo, sugestao, acoes, exato });
  switch (k.tipo) {
    case 'parcial': return com(`${rec ? 'Pagou' : 'Você pagou'} só uma parte`, `A cobrança é de ${dinheiro(c.valor)} e ${rec ? 'entraram' : 'saíram'} ${dinheiro(p!.valor)}. Faltam ${dinheiro(dif)}.`, `Dar baixa no que ${rec ? 'entrou' : 'saiu'} e deixar ${dinheiro(dif)} em aberto.`, [{ ...APROVA, rotulo: 'Baixar a parte paga' }, { id: 'abater', rotulo: 'Dar desconto do resto' }, RECUSA]);
    case 'taxaTorta': { const comb = -k.diferenca; return com('A taxa veio maior que a combinada', `De ${dinheiro(c.valor)}, ${c.forma === 'app' ? 'o aplicativo' : 'a maquininha'} ficou com ${dinheiro(comb)}, que são ${((comb / c.valor) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%. O contrato diz ${c.forma === 'app' ? '12' : '2,99'}%.`, 'Aceitar a baixa e contestar a diferença da taxa.', [{ ...APROVA, rotulo: 'Baixar e contestar a taxa' }, RECUSA]); }
    case 'jurosTorto': { const at = diasEntre(c.vencimento, p!.data), certo = jurosDe(c.valor, at); return com('Os juros não fecham', `Pagou ${plural(at, 'dia', 'dias')} depois, com ${dinheiro(k.diferenca)} a mais. Pelo contrato seriam ${dinheiro(certo)}.`, k.diferenca < certo ? `Aceitar e abrir mão de ${dinheiro(certo - k.diferenca)}.` : `Aceitar. Entraram ${dinheiro(k.diferenca - certo)} além do devido.`, [{ ...APROVA, rotulo: 'Aceitar assim' }, RECUSA]); }
    case 'parecido': case 'desfeita': { const ex = valorExato({ dia: diasEntre(c.vencimento, p!.data), valor: p!.valor }, { venc: 0, valor: c.valor, forma: c.forma }); if (k.tipo === 'desfeita' && !base.semAuto.has(p!.id)) return com('Fecha com juros', `Saíram ${dinheiro(dif)} a mais que o boleto, pagos ${plural(diasEntre(c.vencimento, p!.data), 'dia', 'dias')} depois do vencimento.`, 'Aprovar se o fornecedor cobra esses juros.', [APROVA, RECUSA], true); return com(k.tipo === 'desfeita' ? 'Alguém desfez esta ligação' : `Parece ser de ${quem}`, k.tipo === 'desfeita' ? 'O valor fecha no centavo, mas a baixa foi desfeita. A regra não liga de novo sozinha.' : `${ex ? 'O valor fecha no centavo' : `A diferença é de ${dinheiro(dif)}`}, mas ${p!.nome ? `o banco escreveu "${p!.nome}"` : p!.codigo && p!.codigo !== c.codigo ? 'o código é de outra cobrança' : 'o banco não disse quem pagou'}.`, `Ligar à cobrança ${c.numero} de ${quem}.`, [APROVA, RECUSA]); }
    case 'agrupado': return com(`Um pagamento para ${cs.length} cobranças`, `${cs.map((x) => dinheiro(x.valor)).join(' mais ')} dá ${dinheiro(p!.valor)}, e as cobranças são do mesmo cliente.`, `Dar baixa nas ${cs.length} de uma vez.`, [{ ...APROVA, rotulo: `Baixar as ${cs.length}` }, RECUSA], true);
    case 'dobro': { const o = base.cobrancas.get(ja ?? ''); return com(rec ? 'Pago em dobro' : 'Você pagou em dobro', `A cobrança ${o?.numero ?? ''} de ${o?.cliente.nome ?? ''} já estava paga. Entrou outro valor igual em ${mostraData(p!.data, true)}.`.replace('Entrou', rec ? 'Entrou' : 'Saiu'), rec ? 'Devolver, ou guardar como crédito do cliente.' : 'Pedir a devolução ao fornecedor.', rec ? [{ id: 'devolver', rotulo: 'Devolver ao cliente', principal: true }, { id: 'credito', rotulo: 'Guardar como crédito' }] : [{ id: 'pedir-devolucao', rotulo: 'Pedir devolução', principal: true }]); }
    case 'semDono': return com(rec ? 'Entrou dinheiro sem cobrança' : 'Saiu dinheiro sem nota', `O banco escreveu "${p!.texto}".`, /RENDIMENTO|APLICACAO|ESTORNO|TARIFA|IOF|SALARIO|FOLHA|ALUGUEL/.test(simples(p!.texto)) ? 'Pelo texto, não vem de cliente. Classificar e seguir.' : 'Procurar a cobrança ou classificar.', [{ id: 'outra-receita', rotulo: rec ? 'É outra receita' : 'É outra despesa', principal: true }, { id: 'pedir-nota', rotulo: rec ? 'Perguntar ao cliente' : 'Pedir a nota' }]);
    case 'semPagar': return com(rec ? 'Ninguém pagou ainda' : 'Conta sem pagamento', `${dinheiro(c.valor)}, ${c.ids.derivada === 'nota sem vencimento' ? 'sem vencimento na nota' : `venceu em ${mostraData(c.vencimento, true)}`}.`, rec ? 'Lembrar o cliente e deixar em aberto para o próximo mês.' : 'Conferir se já foi paga por outra conta.', [{ id: 'segue-aberto', rotulo: 'Passar para o próximo mês', principal: true }, { id: 'perda', rotulo: 'Dar como perda' }]);
    case 'nota': { const f = base.falhasDa(c); k.motivos = junta(f.map((x) => x.texto)); if (n?.lidaPorImagem && f.every((x) => x.tipo === 'nota')) return com('A foto pede o seu olho', f.map((x) => x.texto).join(' '), 'O leitor pode ter errado uma letra. Abra a imagem em Entrada e compare.', [{ id: 'conferi', rotulo: 'Conferi, a nota está certa', principal: true }, { id: 'pedir-correcao', rotulo: 'A nota está errada mesmo' }]); return com(f[0]?.tipo === 'cnpjTrocado' ? 'A nota saiu para outra empresa' : f[0]?.tipo === 'cancelada' ? 'A nota foi cancelada' : 'A nota tem um erro', f.map((x) => x.texto).join(' '), p ? (f[0]?.tipo === 'cnpjTrocado' ? 'O dinheiro é desta cobrança. Aprovar e reemitir a nota.' : 'O dinheiro bate. Aprovar e pedir a correção da nota.') : 'Pedir a correção antes de cobrar.', p ? [{ ...APROVA, rotulo: 'Aprovar e pedir correção' }, RECUSA] : [{ id: 'pedir-correcao', rotulo: 'Pedir a correção', principal: true }, { id: 'segue-aberto', rotulo: 'Passar para o próximo mês' }]); }
    case 'cancelada': return com('Nota cancelada depois de paga', `A nota ${n!.numero} foi cancelada em ${mostraData(n!.cancelamento?.quando.slice(0, 10) ?? '', true)}, e o pagamento de ${dinheiro(p!.valor)} já tinha entrado. Motivo: ${n!.cancelamento?.motivo || 'não informado'}.`, 'Devolver o dinheiro ou emitir outra nota.', [{ id: 'devolver', rotulo: 'Devolver ao cliente', principal: true }, { id: 'nova-nota', rotulo: 'Emitir outra nota' }]);
    case 'repetida': { const g = base.notas.get(igual ?? '')!; return com('Nota emitida duas vezes', `As notas ${g.numero} e ${n!.numero} têm o mesmo cliente, os mesmos itens e o mesmo valor, com ${plural(diasEntre(g.emissao, n!.emissao), 'dia', 'dias')} de diferença.`, `Cancelar a ${n!.numero}, para não pagar imposto duas vezes.`, [{ id: 'cancelar-nota', rotulo: `Pedir o cancelamento da ${n!.numero}`, principal: true }, { id: 'duas-vendas', rotulo: 'São duas vendas' }]); }
    case 'moeda': { const v = n!.moeda; return com(`Nota em ${v}`, p ? `São ${dinheiro(c.valor, v)}, e ${rec ? 'entraram' : 'saíram'} ${dinheiro(p.valor)}. O câmbio sai a ${(p.valor / c.valor).toLocaleString('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 })} por ${v}.` : `São ${dinheiro(c.valor, v)}, com vencimento em ${mostraData(c.vencimento, true)}. Nenhum pagamento com este nome apareceu.`, p ? 'Conferir o câmbio com o contrato e aprovar.' : 'Passar para o próximo mês.', p ? [{ ...APROVA, rotulo: 'Aprovar com este câmbio' }, RECUSA] : [{ id: 'segue-aberto', rotulo: 'Passar para o próximo mês', principal: true }]); }
  }
}
export type { IdsExternos };
