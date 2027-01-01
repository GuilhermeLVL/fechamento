/** PDF e imagem no navegador. As duas bibliotecas moram ao lado da página e só carregam quando um arquivo pede. */
import { conferirNota } from '../nucleo/motor.js';
import type { Lido } from '../nucleo/tipos.ts';
import { Recusa } from '../nucleo/tipos.ts';
import { ler, paraConferir } from '../ler/imagem.js';
import { lerPapel, type Pedaco } from '../ler/papel.ts';
import { pedacosDoPdf } from '../ler/pdf.ts';

export interface Foto { url: string; w: number; h: number; angulo: number; caixas: { campo: string; x: number; y: number; w: number; h: number }[]; ms: number }
let pdfjs: Promise<any> | null = null;
const abrir = () => (pdfjs ??= (async () => { const base = new URL('./leitor/', document.baseURI).href, m = await import(/* @vite-ignore */ `${base}pdf.min.mjs`); m.GlobalWorkerOptions.workerSrc = `${base}pdf.worker.min.mjs`; return m; })().catch((e) => { pdfjs = null; throw new Recusa('leitor', 'O leitor de PDF não carregou.', `Confira a internet e tente de novo. ${String(e).slice(0, 80)}`); }));
let operario: unknown; /* um trabalhador só para todos os PDFs: abrir um por arquivo custa mais que ler */
export async function lerPdf(b: Uint8Array) { const m = await abrir(); operario ??= new m.PDFWorker(); return pedacosDoPdf(m, b, 6, operario); }

/** PDF escaneado vira desenho, e daí segue como foto. */
async function desenhar(b: Uint8Array, tipo: 'pdf' | 'imagem'): Promise<HTMLCanvasElement> {
  const t = document.createElement('canvas'), c = t.getContext('2d')!;
  if (tipo === 'pdf') { const m = await abrir(), d = await m.getDocument({ data: b.slice(), isEvalSupported: false, verbosity: 0 }).promise, p = await d.getPage(1), v = p.getViewport({ scale: 1000 / p.getViewport({ scale: 1 }).width }); t.width = v.width; t.height = v.height; await p.render({ canvasContext: c, canvas: t, viewport: v }).promise; return t; }
  let img: ImageBitmap; try { img = await createImageBitmap(new Blob([b as BlobPart])); } catch { throw new Recusa('imagem', 'A imagem está quebrada ou em um formato que o navegador não abre.', 'Envie como JPEG ou PNG.'); }
  const k = Math.min(2, Math.max(1, 1000 / img.width), 2200 / img.width); t.width = Math.round(img.width * k); t.height = Math.round(img.height * k); c.drawImage(img, 0, 0, t.width, t.height); return t;
}
export async function lerImagem(b: Uint8Array, tipo: 'pdf' | 'imagem'): Promise<{ lido: Lido; foto: Foto }> {
  const t = await desenhar(b, tipo); let l: any; try { l = await ler(t); } catch { throw new Recusa('leitor', 'O leitor de imagem não carregou.', 'Confira a internet e tente de novo.'); }
  const k = 595 / t.width, ped: Pedaco[] = l.palavras.filter((p: any) => p.text.trim()).map((p: any) => ({ t: p.text, x: p.bbox.x0 * k, y: p.bbox.y0 * k, w: (p.bbox.x1 - p.bbox.x0) * k, h: (p.bbox.y1 - p.bbox.y0) * k, p: 1 })), lido = lerPapel(ped, true);
  const caixas: Foto['caixas'] = []; const põe = (campo: string, c: any) => c && caixas.push({ campo, x: c.x0, y: c.y0, w: c.x1 - c.x0, h: c.y1 - c.y0 }); põe('numero', l.num?.caixa); põe('tomador', l.cnpj?.caixa); põe('total', l.total?.caixa); põe('iss', l.iss?.caixa);
  const foto: Foto = { url: t.toDataURL('image/jpeg', .8), w: t.width, h: t.height, angulo: l.angulo ?? 0, caixas, ms: Math.round(l.ms) };
  if (!lido) throw Object.assign(new Recusa('imagem-outra', 'Li a imagem, mas ela não parece uma nota.', 'Se for nota, tire outra foto, de cima e com luz.'), { foto });
  const n = lido.notas[0]; if (n) { const q = paraConferir(l, null); if (q.num && !n.numero) n.numero = String(q.num); if (!n.tomador.doc && q.cnpj.length === 14) n.tomador.doc = q.cnpj; if (!n.total && q.total) n.total = n.liquido = q.total; if (q.itens.length) { n.itens = q.itens.map((i: any) => ({ nome: i.nome, qtd: i.qtd, unit: i.unit, total: i.linha })); for (const f of conferirNota({ ...q, cnpj: n.tomador.doc ?? '' })) if (f.campo !== 'cnpj') n.falhas.push({ campo: f.campo, texto: f.texto, grave: true }); } if (q.iss) n.impostos.ISS = q.iss; n.falhas = n.falhas.filter((f) => !(f.campo === 'numero' && n.numero) && !(f.campo === 'total' && n.total && f.texto.startsWith('Não achei')) && !(f.campo === 'tomador' && n.tomador.doc)); }
  return { lido, foto };
}
