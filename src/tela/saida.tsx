import { useState } from 'react';
import { createPortal } from 'react-dom';
import { csv, conferirAssinatura, entregar, json, lancamentos, tabelaBaixas, tabelaLancamentos, tabelaRegistros, xlsx, type Celula, type Tentativa } from '../nucleo/saida.ts';
import { sha256Hex } from '../nucleo/sha256.ts';
import { dinheiro, mesPorExtenso, mostraData, mostraDoc, plural } from '../nucleo/basico.ts';
import { REGRA } from '../nucleo/base.ts';
import { calmo, loja, useLoja } from './loja.ts';
import { Icone, Vazio } from './pecas.tsx';
import { LINGUA, T, traduz } from './idioma.ts';

function baixar(nome: string, b: Uint8Array, tipo: string, formato: string, linhas: number) {
  const B = loja.base, u = URL.createObjectURL(new Blob([b as BlobPart], { type: tipo })), a = Object.assign(document.createElement('a'), { href: u, download: nome }); a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); loja.faz(() => B.saiu({ formato, nome, hash: sha256Hex(b), linhas, destino: 'este computador' }, [...B.baixas.values()].flatMap((x) => [x.pag, ...x.cobs]), loja.quem)); loja.recado(`${nome} baixado. A impressão digital dele ficou na trilha.`);
}
/** A planilha sai na língua de quem baixa: cabeçalho, tipo, situação e conta. Nome, número e código ficam como estão. */
const DE_FRASE = new Set(['Tipo', 'Situação', 'Conta', 'Histórico', 'Quem aprovou', 'Regra']);
const naLingua = (t: Celula[][]): Celula[][] => (LINGUA === 'pt' ? t : t.map((l, y) => l.map((x, i) => (typeof x === 'string' && x && (!y || DE_FRASE.has(String(t[0][i]))) ? traduz(x) : x))));
const emCsv = (t: Celula[][]) => (['en', 'zh'].includes(LINGUA) ? csv(naLingua(t), ',', true) : csv(naLingua(t)));
const XL = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export function Saida() {
  const L = useLoja(), b = L.base, l = lancamentos(b), d = l.filter((x) => x.dc === 'D').reduce((t, x) => t + x.valor, 0), c = l.filter((x) => x.dc === 'C').reduce((t, x) => t + x.valor, 0), mes = b.o.mes; if (!b.baixas.size) return <Vazio titulo="Ainda não há o que mandar"><p>As saídas aparecem quando o primeiro pagamento é ligado.</p></Vazio>;
  return <section className="saida"><div className="s-esq"><h1>Mandar para fora</h1>{!b.fechado && <p className="parcial">O mês ainda está aberto. O que sair agora leva só o que já foi aprovado.</p>}
    <ul className="saidas">
      <li><div><b>Lançamentos para a contabilidade</b><span>{`${plural(l.length, 'lançamento', 'lançamentos')}. Débito ${dinheiro(d)}, crédito ${dinheiro(c)}${d === c ? ', fecha em zero' : ', não fecha'}.`}</span></div><button className="bt" onClick={() => { const t = tabelaLancamentos(b); baixar(`${T('lancamentos')}-${mes}.csv`, emCsv(t), 'text/csv', 'csv', t.length - 1); }}>CSV</button><button className="bt" onClick={() => { const t = tabelaLancamentos(b); baixar(`${T('lancamentos')}-${mes}.xlsx`, xlsx([{ nome: T('Lançamentos'), linhas: naLingua(t) }]), XL, 'xlsx', t.length - 1); }}>XLSX</button></li>
      <li><div><b>Planilha do mês inteiro</b><span>Notas, cobranças, pagamentos e baixas, com o id de cada sistema.</span></div><button className="bt" onClick={() => { const t = tabelaRegistros(b); baixar(`${T('registros')}-${mes}.csv`, emCsv(t), 'text/csv', 'csv', t.length - 1); }}>CSV</button><button className="bt" onClick={() => { const t = tabelaRegistros(b); baixar(`fechamento-${mes}.xlsx`, xlsx([{ nome: T('Registros'), linhas: naLingua(t) }, { nome: T('Baixas'), linhas: naLingua(tabelaBaixas(b)) }, { nome: T('Lançamentos'), linhas: naLingua(tabelaLancamentos(b)) }]), XL, 'xlsx', t.length - 1); }}>XLSX</button></li>
      <li><div><b>Arquivo para outro sistema</b><span>Os mesmos dados em JSON, com o selo final da trilha.</span></div><button className="bt" onClick={() => { const j = json(b); baixar(`fechamento-${mes}.json`, new TextEncoder().encode(JSON.stringify(j, null, 2)), 'application/json', 'json', j.registros.length); }}>JSON</button></li>
      <li><div><b>Relatório de fechamento</b><span>Para imprimir, assinar ou salvar em PDF.</span></div><button className="bt" onClick={() => print()}>Imprimir</button></li>
    </ul><Aviso /></div><div className="folha"><Relatorio /></div>{createPortal(<div className="so-papel"><Relatorio /></div>, document.body)}</section>;
}
/** O relatório que a diretoria assina. O mesmo elemento vai para a tela e para a impressora. */
function Relatorio() {
  const b = loja.base, r = b.resumo(), pes = [...b.baixas.values()].filter((x) => x.quem !== 'Regra'), ab = [...b.cobrancas.values()].filter((c) => b.espera(c));
  return <article className="relatorio"><header><div><b>{b.o.empresa.nome}</b><span>{mostraDoc(b.o.empresa.doc)}</span></div><h2>{`Fechamento de ${mesPorExtenso(b.o.mes)}`}</h2></header>
    <table><tbody><tr><th></th><th>Entradas</th><th>Saídas</th></tr><tr><th>Pagamentos no extrato</th><td>{dinheiro(r.receber.valor)}</td><td>{dinheiro(r.pagar.valor)}</td></tr><tr><th>Ligados a cobrança</th><td>{dinheiro(r.receber.valorLigado)}</td><td>{dinheiro(r.pagar.valorLigado)}</td></tr><tr><th>Cobranças em aberto</th><td>{dinheiro(r.receber.emAberto)}</td><td>{dinheiro(r.pagar.emAberto)}</td></tr></tbody></table>
    <h3>Decisões de pessoas</h3>{pes.length || b.tratados.size ? <ul>{pes.map((x) => <li key={x.id}>{b.rotulo(x.pag).replace(/^./, (c) => c.toUpperCase())}, {x.segundo ? 'duas aprovações' : `aprovado por ${x.quem}`}, {`registro ${x.n}`}</li>)}{[...b.tratados.values()].map((t) => <li key={t.n}>{`${t.texto}, por ${t.quem}, registro ${t.n}`}</li>)}</ul> : <p>Nenhuma até agora.</p>}
    <h3>Em aberto</h3>{ab.length ? <ul>{ab.slice(0, 12).map((c) => <li key={c.id}>{`${c.cliente.nome}, ${c.numero}, vence ${mostraData(c.vencimento, true)}, ${dinheiro(c.valor, b.notaDe(c)?.moeda)}`}</li>)}</ul> : <p>Nada.</p>}
    <p>{`${r.pelaRegra} de ${r.baixas} baixas saíram pela regra exata.`} {REGRA.codigo}</p><footer><span>Assinatura</span><span>Selo final da trilha <code>{r.selo.slice(0, 32)}</code></span><em>Dados inventados, sem valor fiscal</em></footer></article>;
}
const SEGREDO = 'whsec_exemplo_troque_este_segredo';
function Aviso() {
  const b = loja.base, [l, setL] = useState<(Tentativa & { assina?: boolean })[]>([]), [vai, setVai] = useState(false), [fim, setFim] = useState('');
  const manda = async () => {
    setVai(true); setL([]); setFim(''); let n = 0, t = Date.now(), ok = false; const x = [...b.baixas.values()].at(-1)!, ev = { id: `evt_${x.id}`, tipo: 'baixa.aprovada', dados: { baixa: x.id, valor: b.pagamentos.get(x.pag)!.valor, cobrancas: x.cobs.map((c) => b.cobrancas.get(c)!.ids.erp ?? c), registro: x.n } };
    const falso: typeof fetch = async (_u, o) => { n++; if (n === 1) return new Response('', { status: 503 }); if (n === 2) throw new Error('sem resposta em 10 s'); ok = conferirAssinatura(String(o!.body), new Headers(o!.headers).get('fechamento-assinatura')!, [SEGREDO], t); return new Response('', { status: ok ? 200 : 400 }); };
    const r = await entregar({ url: 'https://erp.exemplo.invalid/avisos', evento: ev, segredo: SEGREDO, fetch: falso, agora: () => t, sorte: () => .5, dormir: async (ms) => { t += ms; await new Promise((ok2) => setTimeout(ok2, calmo() ? 0 : 900)); }, conta: (q) => setL((a) => [...a, q]) }); setFim(r.ok ? `Entregue na tentativa ${r.tentativas.length}. Quem recebeu refez a assinatura e ela bateu.` : 'Não entregou.'); setVai(false); loja.faz(() => b.saiu({ formato: 'webhook', nome: 'aviso de baixa', hash: sha256Hex(JSON.stringify(ev)), linhas: 1, destino: 'receptor de teste desta página' }, [x.pag, ...x.cobs], loja.quem));
  };
  return <div className="gancho"><h2>Avisar outro sistema na hora</h2><p>A cada baixa, o Fechamento chama o endereço do seu sistema. O aviso vai assinado e tenta de novo se ninguém atender. Aqui quem atende é um receptor de mentira, que falha duas vezes.</p><button className="bt" disabled={vai} onClick={() => void manda()}>{vai ? 'Mandando' : 'Mandar um aviso de teste'}</button>
    {l.length > 0 && <ol>{l.map((t) => <li key={t.n} data-ok={t.codigo === 200 || undefined}><Icone n={t.codigo === 200 ? 'certo' : 'x'} t={18} /><span>{t.n === 1 ? 'Na hora' : `Depois de ${t.espera >= 60000 ? `${Math.round(t.espera / 60000)} min` : `${Math.round(t.espera / 1000)} s`}`}</span><b>{t.codigo === 200 ? 'Recebido' : t.codigo ? `Respondeu ${t.codigo}` : 'Sem resposta'}</b></li>)}</ol>}{fim && <p role="status">{fim}</p>}</div>;
}
