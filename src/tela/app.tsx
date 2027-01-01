import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { dinheiro, mesPorExtenso } from '../nucleo/basico.ts';
import { abrirZip } from '../ler/zip.ts';
import { calmo, loja, PESSOAS, useLoja, type Aba } from './loja.ts';
import { Icone, Rola } from './pecas.tsx';
import { Entrada } from './entrada.tsx';
import { Ligar } from './ligar.tsx';
import { Registros } from './registros.tsx';
import { Saida } from './saida.tsx';
import { Trilha } from './trilha.tsx';
import { Conexoes } from './conexoes.tsx';
import { ProvaTela } from './prova.tsx';
import './estilo.css';

const ABAS: [Aba, string][] = [['entrada', 'Entrada'], ['ligar', 'Conciliação'], ['registros', 'Registros'], ['saida', 'Saída'], ['trilha', 'Trilha'], ['conexoes', 'Conexões'], ['prova', 'Prova']];
/** Uma lasca por pagamento, do tamanho do valor. Branca quando fechou, tangerina quando espera alguém. */
function Regua() {
  const L = useLoja(), b = L.base, l = useMemo(() => [...b.pagamentos.values()].filter((p) => !p.resumoDe).sort((x, y) => (x.data < y.data ? -1 : 1)), [L.versao()]), caso = b.casos.find((k) => k.id === L.caso), pede = new Set(b.casos.map((k) => k.pag));
  return <div className="regua" role="img" aria-label={`${l.filter((p) => b.baixaDe(p.id) || b.tratado(p.id)).length} de ${l.length} pagamentos conferidos`} id="regua">{l.map((p) => <i key={p.id} data-p={p.id} data-s={L.encaixe ? '' : b.baixaDe(p.id) || b.tratado(p.id) ? 'ok' : pede.has(p.id) ? 'falta' : ''} data-eu={caso?.pag === p.id && L.aba === 'ligar' || undefined} style={{ flexGrow: Math.max(p.valor, 20000) }} title={b.rotulo(p.id)} />)}</div>;
}
function Faixa() {
  const L = useLoja(), b = L.base, r = b.resumo(), v = L.encaixe ? 0 : r.receber.valorLigado + r.pagar.valorLigado, t = r.receber.valor + r.pagar.valor, campo = useRef<HTMLInputElement>(null), [q, setQ] = useState(L.busca); useEffect(() => setQ(L.busca), [L.busca]);
  useEffect(() => { const f = (e: KeyboardEvent) => { if ((e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)) || (e.key === 'k' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); campo.current?.focus(); campo.current?.select(); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  const tratado = [...b.pagamentos.values()].filter((p) => b.tratado(p.id) && !b.baixaDe(p.id)).reduce((s, p) => s + p.valor, 0), n = b.casos.length;
  return <header className="faixa" data-fechado={b.fechado ? '' : undefined}>
    <div className="f-linha"><strong className="marca">Fechamento</strong><p className="onde"><b>{b.o.empresa.nome}</b><span>{mesPorExtenso(b.o.mes)}</span></p>
      <label className="busca"><Icone n="busca" /><input ref={campo} type="search" value={q} placeholder="Nota, CNPJ, nome, valor ou mês" aria-label="Buscar em tudo" onFocus={() => q && L.aba !== 'registros' && L.ir('registros')} onChange={(e) => { setQ(e.target.value); if (L.aba !== 'registros') { loja.por({ busca: e.target.value, aba: 'registros', aberto: null, empresa: null, encaixe: false }); } else loja.por({ busca: e.target.value, empresa: null }); }} /><kbd>/</kbd></label>
      <div className="eu" role="group" aria-label="Quem está usando">{PESSOAS.map((p) => <button key={p} aria-pressed={L.quem === p} onClick={() => loja.por({ quem: p })} title={p === 'Marina' ? 'Financeiro' : 'Controladoria, dá a segunda aprovação'}>{p}</button>)}</div></div>
    <div className="f-conta">{t ? <><p className="grande">{b.fechado ? <>Dezembro fechado</> : <><Rola v={v + tratado} /><span>{` de ${dinheiro(t)} conferidos`}</span></>}</p><p className="falta" aria-live="polite">{L.encaixe ? 'Ligando' : L.lendo && L.aba === 'entrada' ? 'Lendo os arquivos' : b.fechado ? `${r.baixas} baixas, ${r.pelaRegra} pela regra e ${r.porPessoa} por pessoa` : n ? <button onClick={() => L.ir('ligar')}>{n === 1 ? '1 caso para decidir' : `${n} casos para decidir`}</button> : 'Tudo decidido'}</p></> : <><p className="grande">Dezembro está aberto<span>. Falta soltar os arquivos do mês.</span></p></>}</div>
    <Regua /><nav aria-label="Telas">{ABAS.map(([a, n2]) => <button key={a} aria-current={L.aba === a ? 'page' : undefined} onClick={() => L.ir(a)}>{n2}{a === 'entrada' && b.arquivos.size > 0 && <small>{b.arquivos.size}</small>}{a === 'ligar' && n > 0 && <small data-falta>{n}</small>}</button>)}</nav>
  </header>;
}
export async function pacote(): Promise<{ nome: string; ler: () => Promise<Uint8Array>; origem?: string }[]> { const r = await fetch('exemplos/dezembro-2026.zip'); if (!r.ok) throw new Error('sem exemplos'); return abrirZip(new Uint8Array(await r.arrayBuffer())).filter((a) => !/LEIA|outros formatos/.test(a.nome)).map((a) => ({ nome: a.nome.split('/').pop()!, ler: async () => a.bytes, origem: 'pacote de exemplo' })); }
/** O mês de exemplo, do começo. A régua só enche na cena da conciliação. Mexer em qualquer coisa solta a mão do roteiro. */
export async function comecar() {
  loja.recomecar(); loja.por({ aba: 'entrada', sozinho: true, encaixe: !calmo() });
  try {
    const l = await pacote(); loja.conhecerPlanilha(await l.find((a) => a.nome.endsWith('.csv'))!.ler()); const fim = loja.processar(l, calmo() ? 0 : 70);
    await new Promise<void>((ok) => { const v = setInterval(() => { if (loja.base.casos.length || !loja.sozinho) { clearInterval(v); ok(); } }, 100); });
    if (loja.sozinho && loja.aba === 'entrada') { await new Promise((ok) => setTimeout(ok, calmo() ? 0 : 900)); if (loja.aba === 'entrada' && loja.sozinho) loja.ir('ligar', { encaixe: !calmo() }); } await fim;
  } catch { loja.recado('O pacote de exemplo não carregou. Você ainda pode soltar os seus arquivos.'); }
  loja.por({ sozinho: false });
}

function App() {
  const L = useLoja(), [arrasta, setArrasta] = useState(false);
  useEffect(() => { // arquivo pode ser solto em qualquer tela
    let n = 0; const entra = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); n++; setArrasta(true); } }, sai = () => { if (--n <= 0) { n = 0; setArrasta(false); } }, sobre = (e: DragEvent) => e.preventDefault(), solta = async (e: DragEvent) => { e.preventDefault(); n = 0; setArrasta(false); const l = await import('./soltar.ts').then((m) => m.doArrasto(e)); receber(l); };
    addEventListener('dragenter', entra); addEventListener('dragleave', sai); addEventListener('dragover', sobre); addEventListener('drop', solta); const f = (e: BeforeUnloadEvent) => { if (loja.daPessoa && loja.base.baixas.size) e.preventDefault(); }; addEventListener('beforeunload', f); return () => { removeEventListener('dragenter', entra); removeEventListener('dragleave', sai); removeEventListener('dragover', sobre); removeEventListener('drop', solta); removeEventListener('beforeunload', f); };
  }, []);
  const T = { entrada: Entrada, ligar: Ligar, registros: Registros, saida: Saida, trilha: Trilha, conexoes: Conexoes, prova: ProvaTela }[L.aba];
  return <><Faixa /><main id="tela" data-aba={L.aba}><T /></main>
    <footer>Empresas, notas e extrato inventados, sem valor fiscal. O que você soltar é lido só neste navegador e some quando a aba fecha.</footer>
    {arrasta && <div className="solte"><p>Solte para ler</p></div>}
    <div className="recados" role="status">{L.recados.map((r) => <div key={r.id}>{r.texto}{r.desfazer && <button onClick={() => { loja.recados = []; loja.desfazer(r.desfazer!); }}>Desfazer <kbd>Z</kbd></button>}{r.ir && <button onClick={() => { loja.recados = []; loja.ir(r.ir!.aba); }}>{r.ir.rotulo}</button>}</div>)}</div></>;
}
export async function receber(l: { nome: string; ler: () => Promise<Uint8Array>; origem?: string }[]) { if (!l.length) return; if (!loja.daPessoa && loja.base.arquivos.size && loja.sozinho) loja.recomecar(); loja.por({ sozinho: false, daPessoa: true, aba: 'entrada', encaixe: false }); const n = await loja.processar(l, l.length < 60 ? 30 : 0); if (n && loja.base.casos.length) loja.recado(`${loja.base.casos.length} casos para decidir.`, { ir: { aba: 'ligar', rotulo: 'Ver' } }); }
const raiz = createRoot(document.getElementById('app')!); flushSync(() => raiz.render(<App />));

/* Ninguém mexeu: o mês começa sozinho. Mover o mouse adia, tocar ou teclar cancela. Com movimento reduzido, espera o clique. */
let conta = 0; const armar = () => { clearTimeout(conta); if (!calmo() && !document.hidden) conta = window.setTimeout(() => { desarmar(); if (!loja.base.arquivos.size && !loja.lendo) void comecar(); }, 3500); };
const desarmar = () => { clearTimeout(conta); removeEventListener('pointermove', armar); document.removeEventListener('visibilitychange', armar); for (const e of ['pointerdown', 'keydown', 'dragenter']) removeEventListener(e, desarmar, true); };
for (const e of ['pointerdown', 'keydown', 'dragenter']) addEventListener(e, desarmar, true); addEventListener('pointermove', armar); document.addEventListener('visibilitychange', armar); armar();
