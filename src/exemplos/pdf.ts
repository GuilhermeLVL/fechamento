/** PDF mínimo, escrito à mão: texto, linha e uma imagem. Serve para os papéis de exemplo e para nada mais. */
import { zlibSync } from 'fflate';
import { latin } from './emitir.ts';
type Passo = { t: 'texto'; s: string; x: number; y: number; tam: number; forte?: boolean } | { t: 'caixa'; x: number; y: number; w: number; h: number; cheia?: boolean } | { t: 'imagem'; jpg: Uint8Array; w: number; h: number };
export class Folha {
  p: Passo[] = [];
  texto(s: string, x: number, y: number, tam = 9, forte = false) { this.p.push({ t: 'texto', s, x, y, tam, forte }); return this; }
  caixa(x: number, y: number, w: number, h: number, cheia = false) { this.p.push({ t: 'caixa', x, y, w, h, cheia }); return this; }
  /** Rótulo pequeno em cima, valor embaixo, como o DANFE faz. */
  campo(rot: string, val: string, x: number, y: number, w: number, h = 24) { return this.caixa(x, y, w, h).texto(rot, x + 3, y + 8, 6).texto(val, x + 3, y + 19, 9); }
  imagem(jpg: Uint8Array, w: number, h: number) { this.p.push({ t: 'imagem', jpg, w, h }); return this; }
}
export function pdf(folhas: Folha[]) {
  const A = 842, objs: Uint8Array[] = [], junta = (...l: (string | Uint8Array)[]) => { const b = l.map((x) => (typeof x === 'string' ? latin(x) : x)), r = new Uint8Array(b.reduce((t, x) => t + x.length, 0)); let i = 0; for (const x of b) { r.set(x, i); i += x.length; } return r; }, add = (...l: (string | Uint8Array)[]) => objs.push(junta(...l));
  const esc = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`).replace(/[–—]/g, '-'); const pags: number[] = []; add('<</Type/Catalog/Pages 2 0 R>>'); add(''); add('<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>'); add('<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>');
  for (const f of folhas) {
    let c = '', im = ''; for (const s of f.p) { if (s.t === 'texto') c += `BT /F${s.forte ? 2 : 1} ${s.tam} Tf 1 0 0 1 ${s.x.toFixed(1)} ${(A - s.y).toFixed(1)} Tm (${esc(s.s)}) Tj ET\n`; else if (s.t === 'caixa') c += `0.4 w ${s.x} ${A - s.y - s.h} ${s.w} ${s.h} re ${s.cheia ? '0.9 g f 0 g' : 'S'}\n`; else { add(`<</Type/XObject/Subtype/Image/Width ${s.w}/Height ${s.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${s.jpg.length}>>\nstream\n`, s.jpg, '\nendstream'); im = `/XObject<</I ${objs.length} 0 R>>`; c += `q 595 0 0 ${A} 0 0 cm /I Do Q\n`; } }
    const z = zlibSync(latin(c)); add(`<</Length ${z.length}/Filter/FlateDecode>>\nstream\n`, z, '\nendstream'); const n = objs.length; add(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 ${A}]/Resources<</Font<</F1 3 0 R/F2 4 0 R>>${im}>>/Contents ${n} 0 R>>`); pags.push(objs.length);
  }
  objs[1] = latin(`<</Type/Pages/Count ${pags.length}/Kids[${pags.map((n) => `${n} 0 R`).join(' ')}]>>`); const partes: Uint8Array[] = [latin('%PDF-1.5\n%\xe2\xe3\xcf\xd3\n')]; let pos = partes[0].length; const xr: number[] = []; objs.forEach((o, i) => { xr.push(pos); const b = junta(`${i + 1} 0 obj\n`, o, '\nendobj\n'); partes.push(b); pos += b.length; });
  partes.push(latin(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${xr.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${pos}\n%%EOF\n`)); return junta(...partes);
}
