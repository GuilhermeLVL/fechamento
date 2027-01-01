/** Uma busca só. Ela entende o que a pessoa escreveu, diz como entendeu, e cada pedaço pode ser tirado. */
import { Base } from './base.ts';
import { centavos, dataIso, dinheiro, ehCpf, limpaCnpj, MESES, mesPorExtenso, mostraData, mostraDoc, semAcento, simples, soDigitos } from './basico.ts';
import { nomeParecido } from './motor.js';
import { PALAVRAS, separaChines, type Lingua } from './linguas.ts';
import type { Cobranca, Nota, Pagamento, Registro } from './tipos.ts';

export type Situacao = 'em aberto' | 'atrasada' | 'paga' | 'sem par' | 'ligado' | 'cancelada' | 'com problema' | 'esperando a segunda pessoa' | 'resolvido' | 'soma de boletos' | 'valida';
export interface Ficha { r: Registro; quem: string; doc: string | null; valor: number; data: string; situacao: Situacao; dono: string | null; numero: string; texto: string; codigos: string }
export interface Filtro { tipo: 'texto' | 'doc' | 'valor' | 'mes' | 'dia' | 'situacao' | 'classe' | 'dono' | 'forma' | 'chave' | 'codigo'; rotulo: string; cru: string; bate: (f: Ficha) => boolean }

export function situacaoDe(b: Base, r: Registro, hoje = `${b.o.mes}-31`): Situacao {
  const caso = b.casos.find((k) => k.pag === r.id || k.cobs.includes(r.id) || k.nota === r.id); if (caso?.aguarda) return 'esperando a segunda pessoa';
  if (r.classe === 'nota') { if (r.situacao === 'cancelada') return 'cancelada'; if (r.falhas.some((f) => f.grave) || r.situacao === 'denegada' || (caso && ['nota', 'repetida'].includes(caso.tipo))) return 'com problema'; const cs = b.cobrancasDa(r); if (cs.length && cs.every((c) => b.baixaDe(c.id))) return 'paga'; return cs.some((c) => !b.baixaDe(c.id)) ? 'em aberto' : 'valida'; }
  if (r.classe === 'cobranca') { if (r.cancelada) return 'cancelada'; if (b.baixaDe(r.id)) return 'paga'; if (b.tratado(r.id)) return 'resolvido'; return r.vencimento && r.vencimento < hoje ? 'atrasada' : 'em aberto'; }
  if (r.resumoDe) return 'soma de boletos'; if (b.baixaDe(r.id)) return 'ligado'; return b.tratado(r.id) ? 'resolvido' : 'sem par';
}
export function fichas(b: Base): Ficha[] {
  const l: Ficha[] = []; for (const r of [...b.notas.values(), ...b.cobrancas.values(), ...b.pagamentos.values()]) {
    const o = r.classe === 'nota' ? (b.direcao(r) === 'pagar' ? r.emissor : r.tomador) : r.classe === 'cobranca' ? r.cliente : null, par = r.classe === 'pagamento' ? b.cobrancas.get(b.baixaDe(r.id)?.cobs[0] ?? '') : undefined, quem = o?.nome ?? par?.cliente.nome ?? (r as Pagamento).nome ?? (r as Pagamento).texto, doc = o?.doc ?? (r as Pagamento).doc ?? par?.cliente.doc ?? null;
    l.push({ r, quem, doc, valor: r.classe === 'nota' ? r.total : r.valor, data: r.classe === 'nota' ? r.emissao : r.classe === 'cobranca' ? r.vencimento : r.data, situacao: situacaoDe(b, r), dono: b.donos.get(r.id) ?? null, numero: r.classe === 'pagamento' ? '' : r.numero, texto: simples([quem, (o as any)?.contato, r.classe === 'pagamento' ? `${r.nome ?? ''} ${r.texto}` : '', r.classe === 'nota' ? r.itens.map((i) => i.nome).join(' ') : ''].filter(Boolean).join(' ')), codigos: simples([r.classe === 'nota' ? r.chave : (r as Cobranca | Pagamento).codigo, ...Object.values(r.ids), r.id].filter(Boolean).join(' ')).replace(/ /g, '|') });
  }
  return l;
}
const SIT: [RegExp, string, (f: Ficha) => boolean][] = [
  [/^(em aberto|abertas?|abertos?|a receber)$/, 'em aberto', (f) => f.situacao === 'em aberto' || f.situacao === 'atrasada'], [/^(atrasad[ao]s?|vencid[ao]s?)$/, 'atrasada', (f) => f.situacao === 'atrasada'], [/^(pag[ao]s?|recebid[ao]s?|baixad[ao]s?|quitad[ao]s?)$/, 'paga', (f) => f.situacao === 'paga' || f.situacao === 'ligado'],
  [/^(sem par|sem dono|sobrando)$/, 'sem par', (f) => f.situacao === 'sem par'], [/^(cancelad[ao]s?)$/, 'cancelada', (f) => f.situacao === 'cancelada'], [/^(com problema|com erro|erradas?|erros?|pendentes?|pendencias?)$/, 'com problema', (f) => f.situacao === 'com problema' || f.situacao === 'sem par' || f.situacao === 'esperando a segunda pessoa'],
];
const CLASSE: [RegExp, Registro['classe'], string][] = [[/^notas?$/, 'nota', 'notas'], [/^(cobrancas?|contas?|titulos?)$/, 'cobranca', 'cobranças'], [/^(pagamentos?|extrato|lancamentos?)$/, 'pagamento', 'pagamentos']];
const FORMAS: Record<string, string> = { pix: 'pix', boleto: 'boleto', boletos: 'boleto', cartao: 'cartao', ted: 'ted', aplicativo: 'app', app: 'app' };
const V = String.raw`(?:r\$ ?)?(\d[\d.,]*(?: ?mil)?)`; const din = (s: string) => { const mil = /mil$/.test(s), c = centavos(s.replace(/ ?mil$/, '')); return c === null ? null : mil ? c * 1000 : c; };
const ROTULO_FORMA = { pix: 'Pix', boleto: 'Boleto', cartao: 'Cartão', ted: 'Transferência', app: 'Aplicativo' };
/** Lê a frase da esquerda para a direita e tira dela tudo que reconhece. O que sobra é nome. O português vale sempre, e `lingua` soma as palavras de outra língua. */
export function entender(q: string, b?: Base, lingua: string = 'pt'): Filtro[] {
  const O = PALAVRAS[lingua as Exclude<Lingua, 'pt'>] as (typeof PALAVRAS)['en'] | undefined;
  let s = ` ${semAcento(q).toLowerCase().replace(/\s+/g, ' ').trim()} `; if (lingua === 'zh') s = separaChines(s); const out: Filtro[] = []; const ano = b?.o.mes.slice(0, 4) ?? '2026';
  const tira = (re: RegExp, f: (m: RegExpExecArray) => Omit<Filtro, 'cru'> | null) => { for (let m = re.exec(s); m; m = re.exec(s)) { const r = f(m); if (!r) return; out.push({ ...r, cru: m[0].trim() }); s = `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`; } };
  // chave de acesso e documentos
  tira(/ (?:\d[ .]?){44,50} /, (m) => { const k = soDigitos(m[0]); return { tipo: 'chave', rotulo: `Chave ${k.slice(0, 4)}…${k.slice(-4)}`, bate: (f) => f.codigos.includes(k) }; });
  tira(/ ([0-9a-z]{2}\.?[0-9a-z]{3}\.?[0-9a-z]{3}\/?[0-9a-z]{4}-?\d{2}) /, (m) => { const c = limpaCnpj(m[1]); return /\d{2}/.test(c.slice(0, 12)) ? { tipo: 'doc', rotulo: `CNPJ ${mostraDoc(c)}`, bate: (f) => f.doc === c || !!(f.doc?.startsWith('***') && f.doc.slice(3, 9) === c.slice(3, 9)) } : null; });
  tira(/ (\d{3}\.\d{3}\.\d{3}-?\d{2}|\d{11}) /, (m) => { const c = soDigitos(m[1]); return { tipo: 'doc', rotulo: `CPF ${mostraDoc(c)}`, bate: (f) => f.doc === c || !!(f.doc?.startsWith('***') && f.doc.slice(3, 9) === c.slice(3, 9)) }; });
  tira(/ (\d{2}\.\d{3}\.\d{3}(?:\/\d*)?) /, (m) => { const c = soDigitos(m[1]); return { tipo: 'doc', rotulo: `CNPJ começa por ${m[1]}`, bate: (f) => !!f.doc?.startsWith(c) }; });
  // valores
  tira(new RegExp(` entre ${V} e ${V} `), (m) => { const x = din(m[1]), y = din(m[2]); return x === null || y === null ? null : { tipo: 'valor', rotulo: `Entre ${dinheiro(x)} e ${dinheiro(y)}`, bate: (f) => f.valor >= x && f.valor <= y }; });
  tira(new RegExp(` (?:acima de|mais de|maior(?:es)? que|a partir de|>) ?${V} `), (m) => { const x = din(m[1]); return x === null ? null : { tipo: 'valor', rotulo: `Acima de ${dinheiro(x)}`, bate: (f) => f.valor > x }; });
  tira(new RegExp(` (?:abaixo de|menos de|menor(?:es)? que|ate|<) ?${V} `), (m) => { const x = din(m[1]); return x === null ? null : { tipo: 'valor', rotulo: `Abaixo de ${dinheiro(x)}`, bate: (f) => f.valor < x }; });
  tira(/ (?:r\$ ?)?(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2}) /, (m) => { const x = centavos(m[1]); return x === null ? null : { tipo: 'valor', rotulo: dinheiro(x), bate: (f) => f.valor === x }; });
  tira(/ r\$ ?(\d[\d.]*) /, (m) => { const x = centavos(m[1]); return x === null ? null : { tipo: 'valor', rotulo: dinheiro(x), bate: (f) => f.valor === x }; });
  if (O) { // os mesmos valores, escritos em outra língua
    const vz = Object.keys(O.vezes).join('|'), W = `(?:r\\$ ?)?(\\d[\\d.,]*(?: ?(?:${vz}))?)${O.moeda}`, num = (x: string | undefined) => { if (!x) return null; const k = new RegExp(`(${vz})$`).exec(x), c = centavos(k ? x.slice(0, k.index) : x.replace(/[.,]$/, '')); return c === null ? null : c * (k ? O.vezes[k[1]] : 1); }, um = (m: RegExpExecArray) => num(m.slice(1).find(Boolean));
    tira(new RegExp(` ${O.entre(W)} `), (m) => { const x = num(m[1]), y = num(m[2]); return x === null || y === null ? null : { tipo: 'valor', rotulo: `Entre ${dinheiro(x)} e ${dinheiro(y)}`, bate: (f) => f.valor >= x && f.valor <= y }; });
    tira(new RegExp(` ${O.abaixo(W)} `), (m) => { const x = um(m); return x === null ? null : { tipo: 'valor', rotulo: `Abaixo de ${dinheiro(x)}`, bate: (f) => f.valor < x }; });
    tira(new RegExp(` ${O.acima(W)} `), (m) => { const x = um(m); return x === null ? null : { tipo: 'valor', rotulo: `Acima de ${dinheiro(x)}`, bate: (f) => f.valor > x }; });
    tira(/ (?:r\$ ?)?(\d{1,3}(?:,\d{3})*\.\d{2}|\d+\.\d{2}) /, (m) => { const x = centavos(m[1]); return x === null ? null : { tipo: 'valor', rotulo: dinheiro(x), bate: (f) => f.valor === x }; });
    tira(/ r\$ ?(\d[\d.,]*) /, (m) => { const x = centavos(m[1]); return x === null ? null : { tipo: 'valor', rotulo: dinheiro(x), bate: (f) => f.valor === x }; });
  }
  // datas
  tira(/ (\d{1,2}\/\d{1,2}\/\d{2,4}) /, (m) => { const d = dataIso(m[1]); return d ? { tipo: 'dia', rotulo: mostraData(d), bate: (f) => f.data === d } : null; });
  tira(/ (0?[1-9]|1[0-2])\/(20\d{2}) /, (m) => { const am = `${m[2]}-${m[1].padStart(2, '0')}`; return { tipo: 'mes', rotulo: mesPorExtenso(am), bate: (f) => f.data.startsWith(am) }; });
  tira(/ (\d{1,2})\/(\d{1,2}) /, (m) => { const d = dataIso(`${m[1]}/${m[2]}/${ano}`); return d ? { tipo: 'dia', rotulo: mostraData(d, true), bate: (f) => f.data === d } : null; });
  const meses = MESES.map(semAcento).join('|'); tira(new RegExp(` (?:de |em )?(${meses})(?: (?:de )?(20\\d{2}))? `), (m) => { const am = `${m[2] ?? ano}-${String(MESES.map(semAcento).indexOf(m[1]) + 1).padStart(2, '0')}`; return { tipo: 'mes', rotulo: mesPorExtenso(am), bate: (f) => f.data.startsWith(am) }; });
  if (O) {
    const nomes = O.meses.map(([n]) => n).sort((x, y) => y.length - x.length).join('|'), qual = (n: string) => String(O.meses.find(([k]) => k === n)![1]).padStart(2, '0');
    for (const r of O.dia(nomes)) tira(new RegExp(` ${r.re} `), (m) => { const d = dataIso(`${m[r.a] ?? ano}-${qual(m[r.m])}-${m[r.d]}`); return d ? { tipo: 'dia', rotulo: mostraData(d, !m[r.a]), bate: (f) => f.data === d } : null; });
    tira(new RegExp(` ${O.mes(nomes)} `), (m) => { const [n, a] = /^20\d\d$/.test(m[1] ?? '') || lingua === 'zh' ? [m[2], m[1]] : [m[1], m[2]], am = `${a ?? ano}-${qual(n)}`; return { tipo: 'mes', rotulo: mesPorExtenso(am), bate: (f) => f.data.startsWith(am) }; });
    tira(new RegExp(` ${O.semDono} `), () => ({ tipo: 'dono', rotulo: 'Sem responsável', bate: (f) => !f.dono }));
    tira(new RegExp(` ${O.dono} `), (m) => ({ tipo: 'dono', rotulo: `Com ${m[1][0].toUpperCase()}${m[1].slice(1)}`, bate: (f) => !!f.dono && semAcento(f.dono).toLowerCase().startsWith(m[1]) }));
    for (const [, nome, bate] of SIT) tira(new RegExp(` (?:${O.situacao[nome as keyof typeof O.situacao]}) `), () => ({ tipo: 'situacao', rotulo: nome[0].toUpperCase() + nome.slice(1), bate }));
    for (const [, classe, nome] of CLASSE) tira(new RegExp(` (?:${O.classe[classe]}) `), () => ({ tipo: 'classe', rotulo: `Só ${nome}`, bate: (f) => f.r.classe === classe }));
    for (const k of Object.keys(O.forma) as (keyof typeof O.forma)[]) tira(new RegExp(` (?:${O.forma[k]}) `), () => ({ tipo: 'forma', rotulo: ROTULO_FORMA[k], bate: (f) => f.r.classe !== 'nota' && f.r.forma === k }));
  }
  // responsável, situação, tipo, forma
  tira(/ (?:@|responsavel |com o |com a )([a-z]+) /, (m) => ({ tipo: 'dono', rotulo: `Com ${m[1][0].toUpperCase()}${m[1].slice(1)}`, bate: (f) => !!f.dono && semAcento(f.dono).toLowerCase().startsWith(m[1]) })); tira(/ sem responsavel /, () => ({ tipo: 'dono', rotulo: 'Sem responsável', bate: (f) => !f.dono }));
  for (const [re, nome, bate] of SIT) tira(new RegExp(` (?:${re.source.slice(1, -1)}) `), () => ({ tipo: 'situacao', rotulo: nome[0].toUpperCase() + nome.slice(1), bate }));
  for (const [re, classe, nome] of CLASSE) tira(new RegExp(` (?:${re.source.slice(1, -1)}) `), () => ({ tipo: 'classe', rotulo: `Só ${nome}`, bate: (f) => f.r.classe === classe }));
  tira(/ (pix|boletos?|cartao|ted|aplicativo) /, (m) => ({ tipo: 'forma', rotulo: m[1][0].toUpperCase() + m[1].slice(1), bate: (f) => f.r.classe !== 'nota' && f.r.forma === FORMAS[m[1]] }));
  // o que sobra: código com número, ou nome
  for (const p of s.trim().split(' ').filter((x) => x && !['de', 'da', 'do', 'e', 'em', 'a', 'o', 'n', 'no', 'com', 'para', ...(O?.vazias ?? [])].includes(x))) {
    if (/\d/.test(p)) { const cru = simples(p).replace(/ /g, '|'), n = soDigitos(p); out.push({ tipo: 'codigo', cru: p, rotulo: `"${p}" em número, valor ou código`, bate: (f) => (n && String(Number(f.numero.replace(/\D.*/, '')) || '').startsWith(n)) || f.codigos.includes(cru) || (n.length >= 3 && String(Math.floor(f.valor / 100)).startsWith(n)) || (n.length >= 3 && !!f.doc?.includes(n) && !ehCpf(f.doc)) || false }); }
    else { const P = p.toUpperCase(); out.push({ tipo: 'texto', cru: p, rotulo: `"${p}"`, bate: (f) => f.texto.split(' ').some((t) => t.startsWith(P)) || (P.length > 4 && f.texto.split(' ').some((t) => Math.abs(t.length - P.length) < 2 && t[0] === P[0] && nomeParecido(P, t) >= .8)) || (P.length >= 3 && f.codigos.includes(P)) }); }
  }
  return out;
}
export function buscar(b: Base, q: string, base = fichas(b), lingua = 'pt') { const filtros = entender(q, b, lingua); return { filtros, itens: base.filter((f) => filtros.every((x) => x.bate(f))) }; }

/** Tudo de uma empresa, junto pela raiz do documento. Sem documento, junta pelo nome. */
export function empresas(b: Base, fs = fichas(b)) {
  const m = new Map<string, { chave: string; nome: string; doc: string | null; fichas: Ficha[]; faturado: number; pago: number; aberto: number }>();
  for (const f of fs) { if (f.r.classe === 'pagamento' && !b.baixaDe(f.r.id) && (!f.doc || f.doc.startsWith('***'))) continue; const k = f.doc && !f.doc.startsWith('***') ? f.doc : simples(f.quem), e = m.get(k) ?? { chave: k, nome: f.quem, doc: f.doc, fichas: [], faturado: 0, pago: 0, aberto: 0 }; e.fichas.push(f); if (f.r.classe !== 'pagamento') e.nome = f.quem; if (f.r.classe === 'cobranca') { e.faturado += f.valor; if (f.situacao === 'paga') e.pago += f.valor; else if (b.espera(f.r)) e.aberto += f.valor; } m.set(k, e); }
  return [...m.values()].sort((x, y) => y.faturado - x.faturado);
}
export type { Nota };
