import { useRef, useState } from 'react';
import { CONECTORES } from '../conectores/adaptadores.ts';
import { puxarTudo, type Chamada, type Conector } from '../conectores/base.ts';
import { FALSOS } from '../conectores/falsos.ts';
import { ESTADOS, MATRIZ, type Linha } from '../conectores/matriz.ts';
import { dinheiro, plural } from '../nucleo/basico.ts';
import { Recusa } from '../nucleo/tipos.ts';
import { NOS } from '../exemplos/dezembro.ts';
import { calmo } from './loja.ts';
import { T } from './idioma.ts';
import { Gaveta, Icone } from './pecas.tsx';
const GRUPOS = ['Sistema de gestão', 'Banco', 'Emissor de nota', 'Governo', 'Mundo'] as const;
export function Conexoes() {
  const [ver, setVer] = useState<Linha | null>(null), conta = (e: string) => MATRIZ.filter((m) => m.estado === e).length;
  return <section className="conexoes"><div className="c-topo"><h1>De onde vem e para onde vai</h1><p>{`Nenhuma está ligada a uma conta real. ${conta('falso')} têm o código pronto e testado contra um servidor falso, ${conta('arquivo')} funcionam por arquivo e ${conta('mapeada')} só foram estudadas.`}</p></div>
    <div className="grupos">{GRUPOS.map((g) => <div key={g} className="grupo"><h2>{g}</h2><ul>{MATRIZ.filter((m) => m.grupo === g).sort((a, b) => 'falso arquivo mapeada'.indexOf(a.estado) - 'falso arquivo mapeada'.indexOf(b.estado)).map((m) => <li key={m.id}><button onClick={() => setVer(m)}><b>{m.nome}</b><span>{m.puxa}</span><em data-e={m.estado}>{ESTADOS[m.estado].nome}</em></button></li>)}</ul></div>)}</div>{ver && <Ficha m={ver} fechar={() => setVer(null)} />}</section>;
}
function Ficha({ m, fechar }: { m: Linha; fechar: () => void }) {
  const c = CONECTORES.find((x) => x.id === m.id);
  return <Gaveta titulo={m.nome} fechar={fechar} larga><p className="estado" data-e={m.estado}><b>{`${ESTADOS[m.estado].nome}.`}</b> {ESTADOS[m.estado].texto}</p>{c && <Passos c={c} />}
    <h3>O que a documentação diz</h3><dl className="fatos"><dt>Como entra</dt><dd>{m.acesso}</dd><dt>Ambiente de teste</dt><dd>{m.teste}</dd><dt>Traz</dt><dd>{m.puxa}</dd><dt>Recebe</dt><dd>{m.manda}</dd><dt>Limite</dt><dd>{m.limite}</dd><dt>Custo</dt><dd>{m.custo}</dd><dt>Li em</dt><dd><a href={m.link} target="_blank" rel="noreferrer">{new URL(m.link).hostname}</a>{`, em ${m.em.split('-').reverse().join('/')}`}</dd></dl></Gaveta>;
}
function Passos({ c }: { c: Conector }) {
  const [log, setLog] = useState<Chamada[]>([]), [traz, setTraz] = useState<{ n: number; total: number; linhas: string[][] } | null>(null), [roda, setRoda] = useState(false), [fim, setFim] = useState(''), [torto, setTorto] = useState(true), para = useRef<AbortController | null>(null);
  const testar = async () => {
    setRoda(true); setLog([]); setTraz(null); setFim(''); const f = FALSOS[c.id](torto ? [{ n: 3, codigo: 429 }, { n: 5, codigo: 503 }, { n: 7, codigo: 0 }] : []), ac = (para.current = new AbortController()); let t = Date.now(), n = 0, total = 0; const linhas: string[][] = [], ch: Chamada[] = [];
    const x = { fetch: async (u: string, o: RequestInit) => { await new Promise((ok) => setTimeout(ok, calmo() ? 0 : 60)); return f.fetch(u, o); }, credencial: { ...f.credencial }, base: f.base, agora: () => t, sorte: () => .5, sinal: ac.signal, dormir: async (ms: number) => { t += ms; if (ms > 900) await new Promise((ok) => setTimeout(ok, calmo() ? 0 : 700)); }, aoChamar: (k: Chamada) => { ch.push(k); setLog([...ch]); } };
    try { await c.testar(x); const r = await puxarTudo(c, x, { de: '2026-12-01', ate: '2026-12-31', empresa: NOS.doc }, (g) => { const l = [...g.lido.cobrancas.map((k) => [k.cliente.nome, k.numero, dinheiro(k.valor)]), ...g.lido.pagamentos.map((k) => [k.nome ?? k.texto, k.codigo ?? '', dinheiro(k.valor)]), ...g.lido.notas.map((k) => [k.emissor.nome, k.numero, dinheiro(k.total)])]; n += l.length; total = [...g.lido.cobrancas, ...g.lido.pagamentos].reduce((s, k) => s + k.valor, total) + g.lido.notas.reduce((s, k) => s + k.total, 0); linhas.push(...l.slice(0, Math.max(0, 5 - linhas.length))); setTraz({ n, total, linhas: [...linhas] }); }); setFim(r.completo ? 'Veio tudo, sem repetir nem perder.' : r.erro!.message); }
    catch (e) { setFim(e instanceof Recusa ? `${e.message} ${e.acao}` : 'Parado.'); } setRoda(false);
  };
  return <ol className="passos"><li><h3>Pegue a credencial</h3><ul>{c.credenciais.map((k) => <li key={k.id}><b>{k.rotulo}</b><span>{k.onde}</span></li>)}</ul><p className="miudo">Aqui não há campo para colar. Segredo de verdade fica no servidor, nunca em uma página.</p></li>
    <li><h3>Ensaie no servidor falso</h3><p>Ele responde como a documentação descreve, com páginas, limite e queda.</p><label className="liga"><input type="checkbox" checked={torto} onChange={(e) => setTorto(e.target.checked)} />Com excesso de pedidos, queda e falta de rede no meio</label><div className="acoes"><button className="bt cheio" disabled={roda} onClick={() => void testar()}>{roda ? 'Rodando' : 'Rodar o ensaio'}</button>{roda && <button className="bt" onClick={() => para.current?.abort()}>Parar</button>}</div>
      {log.length > 0 && <ol className="chamadas" ref={(e) => { if (e) e.scrollTop = 1e6; }}>{log.map((k) => <li key={k.n} data-mal={k.nota ? '' : undefined}><code>{k.codigo ?? T('rede')}</code><span>{k.metodo} {new URL(k.url).pathname}{k.nota && <em>{k.nota}</em>}</span></li>)}</ol>}{fim && <p role="status" className="fim-ensaio"><Icone n="certo" />{fim}</p>}</li>
    <li><h3>Veja o que viria</h3>{traz ? <><p>{`${plural(traz.n, 'registro', 'registros')}, ${dinheiro(traz.total)} no total.`}</p><table className="tab mini"><tbody>{traz.linhas.map((l, i) => <tr key={i}>{l.map((x, j) => <td key={j} className={j === 2 ? 'num' : ''}>{x}</td>)}</tr>)}</tbody></table></> : <ul className="traz">{c.traz.map((t) => <li key={t}>{t}</li>)}</ul>}{c.manda.length > 0 && <p>{`De volta vai: ${c.manda.join(', ').toLowerCase()}.`}</p>}</li></ol>;
}
