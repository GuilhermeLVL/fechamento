import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { animate } from 'motion';
import { dinheiro, mostraDoc } from '../nucleo/basico.ts';
import { calmo, loja, useLoja } from './loja.ts';

/** Número que rola até o valor novo. Muda só o texto, sem redesenhar a tela. */
export function Rola({ v, f = (x: number) => dinheiro(Math.round(x)), className }: { v: number; f?: (x: number) => string; className?: string }) {
  const r = useRef<HTMLSpanElement>(null), de = useRef(v);
  useEffect(() => { const e = r.current!; if (calmo() || de.current === v) { e.textContent = f(v); de.current = v; return; } const a = animate(de.current, v, { duration: .7, ease: [.2, .8, .2, 1], onUpdate: (x) => { de.current = x; e.textContent = f(x); } }); return () => a.stop(); }, [v]);
  return <span ref={r} className={className}>{f(de.current)}</span>;
}
const TRACO: Record<string, string> = {
  busca: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.5 15.5 20 20', certo: 'M5 12.5 10 17.5 19 7', x: 'M6 6l12 12M18 6 6 18', seta: 'M9 5l7 7-7 7', volta: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', pasta: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z', baixa: 'M12 4v11m0 0 4-4m-4 4-4-4M5 20h14', olho: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12ZM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z', pausa: 'M8 5v14M16 5v14', toca: 'M8 5l11 7-11 7V5Z', pessoa: 'M12 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM5 20c.6-3.6 3.4-5.5 7-5.5s6.4 1.9 7 5.5', papel: 'M7 3h7l4 4v14H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM14 3v4h4', alerta: 'M12 8v5M12 16.5v.5M12 3 2.8 19.5h18.4L12 3Z',
};
export const Icone = ({ n, t = 20 }: { n: keyof typeof TRACO | string; t?: number }) => <svg viewBox="0 0 24 24" width={t} height={t} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={TRACO[n]} /></svg>;
/** Documento. CPF só aparece inteiro se a pessoa pedir, e o pedido fica na trilha. */
export function Doc({ d, id }: { d: string | null | undefined; id: string }) { const L = useLoja(), cpf = !!d && /^\d{11}$/.test(d), ja = L.base.revelados.has(id); return <span className="doc">{mostraDoc(d, ja)}{cpf && !ja && <button className="liso" onClick={(e) => { e.stopPropagation(); loja.faz(() => L.base.revelar(id, L.quem)); loja.recado('O CPF foi aberto. Isso ficou registrado na trilha com o seu nome.'); }}>Mostrar CPF</button>}</span>; }
/** Frases seguidas, cada uma no seu pedaço de texto, para a tradução achar uma por uma. */
export const Partes = ({ l }: { l: string[] }) => <>{l.map((x, i) => <Fragment key={i}>{x}</Fragment>)}</>;
export const Tecla = ({ children }: { children: ReactNode }) => <kbd>{children}</kbd>;
/** Gaveta que entra pela direita, com foco preso e Esc para sair. */
export function Gaveta({ titulo, fechar, children, larga }: { titulo: ReactNode; fechar: () => void; children: ReactNode; larga?: boolean }) {
  const d = useRef<HTMLDialogElement>(null), [sai, setSai] = useState(false); useEffect(() => { const e = d.current!; if (!e.open) e.showModal(); }, []); const vai = () => { if (calmo()) return fechar(); setSai(true); setTimeout(fechar, 200); };
  return <dialog ref={d} className="gaveta" data-sai={sai || undefined} data-larga={larga || undefined} onCancel={(e) => { e.preventDefault(); vai(); }} onClick={(e) => { if (e.target === d.current) vai(); }}><div className="g-topo"><h2>{titulo}</h2><button className="redondo" onClick={vai} aria-label="Fechar"><Icone n="x" /></button></div><div className="g-miolo">{children}</div></dialog>;
}
export function Vazio({ titulo, children }: { titulo: string; children?: ReactNode }) { return <div className="vazio"><h2>{titulo}</h2>{children}</div>; }
