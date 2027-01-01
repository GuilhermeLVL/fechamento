/** O PDF.js só entrega pedaços de texto soltos. Aqui eles viram pedaços com lugar na página, que é o que o leitor de papel entende. */
import type { Pedaco } from './papel.ts';
import { Recusa } from '../nucleo/tipos.ts';
/** `pdfjs` vem de fora: no navegador é o arquivo ao lado da página, no servidor é o pacote. */
export async function pedacosDoPdf(pdfjs: any, b: Uint8Array, limite = 6, worker?: unknown): Promise<{ pedacos: Pedaco[]; paginas: number }> {
  let doc: any; try { doc = await pdfjs.getDocument({ data: b.slice(), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0, enableXfa: false, ...(worker ? { worker } : {}) }).promise; }
  catch (e) { const nome = String((e as Error).name); if (!/Password|InvalidPDF|FormatError|MissingPDF|UnexpectedResponse/.test(nome)) throw e; throw /Password/.test(nome) ? new Recusa('senha', 'O PDF tem senha.', 'Abra, salve sem senha e solte de novo.') : new Recusa('pdf-quebrado', 'O PDF está quebrado.', 'Baixe de novo no sistema de origem.'); }
  const pedacos: Pedaco[] = []; for (let n = 1; n <= Math.min(doc.numPages, limite); n++) { const p = await doc.getPage(n), v = p.getViewport({ scale: 1 }), t = await p.getTextContent(); for (const i of t.items) { if (!i.str?.trim()) continue; const h = Math.hypot(i.transform[2], i.transform[3]) || i.height || 8, [x, y] = v.convertToViewportPoint(i.transform[4], i.transform[5]); pedacos.push({ t: i.str, x, y: y - h, w: i.width, h, p: n }); } p.cleanup(); }
  const paginas = doc.numPages; await doc.cleanup(); await doc.loadingTask?.destroy?.(); return { pedacos, paginas };
}
