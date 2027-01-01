/** O leitor de imagem. Tesseract rodando no navegador, sem mandar a nota para lugar nenhum. Carrega só quando alguém pede. */
import { limpaCnpj } from '../nucleo/motor.js';
let pronto = null;
export function abrirLeitor(avisa = () => {}) {
  return (pronto ??= (async () => {
    const base = new URL('./leitor/', document.baseURI).href;
    if (!globalThis.Tesseract)
      await new Promise((ok, mal) => {
        const s = document.createElement('script');
        s.src = `${base}tesseract.min.js`;
        s.onload = ok;
        s.onerror = mal;
        document.head.append(s);
      });
    const w = await Tesseract.createWorker('por', 1, {
      workerPath: `${base}worker.min.js`,
      corePath: `${base}tesseract-core-simd-lstm.js`,
      langPath: base.replace(/\/$/, ''),
      workerBlobURL: false,
      cacheMethod: 'none',
      logger: avisa,
    });
    await w.setParameters({ tessedit_pageseg_mode: '6' });
    return w;
  })().catch((e) => {
    pronto = null;
    throw e;
  }));
}
const centavos = (s) => {
  const t = String(s).replace(/[^\d.,;:]/g, '');
  const m = /^(\d{1,3}(?:\.?\d{3})*|\d+)[,;:.](\d{2})$/.exec(t);
  return m ? Number(m[1].replace(/\./g, '')) * 100 + Number(m[2]) : null;
};
/** Das linhas lidas para os campos da nota. Cada campo leva a confiança e o lugar na imagem. */
export function campos(linhas) {
  const r = { itens: [] };
  const junta = (ps) => ({
    x0: Math.min(...ps.map((p) => p.bbox.x0)),
    y0: Math.min(...ps.map((p) => p.bbox.y0)),
    x1: Math.max(...ps.map((p) => p.bbox.x1)),
    y1: Math.max(...ps.map((p) => p.bbox.y1)),
  });
  const campo = (valor, ps) => ({
    valor,
    texto: ps.map((p) => p.text).join(' '),
    conf: Math.min(...ps.map((p) => p.confidence)),
    caixa: junta(ps),
  });
  for (const l of linhas) {
    const w = l.words.filter((p) => p.text.trim() && !/^[|_—–\-.~]+$/.test(p.text)),
      t = w.map((p) => p.text).join(' ');
    if (!w.length) continue;
    if (!r.num && /N[º°ºo*"']?\W*\d{4}\b/i.test(t) && /\d{4}$/.test(w.at(-1).text))
      r.num = campo(Number(w.at(-1).text.slice(-4)), [w.at(-1)]);
    if (/do\s+cliente/i.test(t)) {
      const i = w.findIndex((p) => /cliente/i.test(p.text)),
        v = w.slice(i + 1);
      if (v.length) r.cnpj = campo(limpaCnpj(v.map((p) => p.text).join('')), v);
      continue;
    }
    if (/^Total/i.test(t)) {
      const v = w.filter((p) => /\d/.test(p.text));
      if (v.length)
        r.total = campo(
          centavos(
            v
              .map((p) => p.text)
              .join('')
              .replace(/^R?\$?S?/, ''),
          ),
          v,
        );
      continue;
    }
    const im = /(\d+)\s*[%9]?\s*%/.exec(t);
    if (/[I1l]SS/i.test(t) && /\d[,;:.]?\d/.test(w.at(-1).text)) {
      const v = [w.at(-1)];
      r.aliq = im ? Number(im[1]) : null;
      r.iss = campo(centavos(v[0].text.replace(/^R?\$/, '')), v);
      continue;
    }
    if (!r.total && w.length >= 4) {
      const [q, u, v] = w.slice(-3);
      if (/^\D?\d{1,3}\D?$/.test(q.text) && /,\d\d\D?$/.test(u.text) && /,\d\d\D?$/.test(v.text))
        r.itens.push({
          nome: w
            .slice(0, -3)
            .map((p) => p.text)
            .join(' '),
          qtd: campo(Number(q.text.replace(/\D/g, '')), [q]),
          unit: campo(centavos(u.text), [u]),
          linha: campo(centavos(v.text), [v]),
        });
      else if (r.cnpj && /\d{3}|\d[,.;]\d/.test(v.text) && /^\D{5}/.test(t) && !/emiss|vencim|cnp/i.test(t))
        r.itens.push({ nome: t, ilegivel: true, caixa: junta(w) });
    } else if (!r.total && r.cnpj && w.length === 3 && /\d\d$/.test(w[2].text) && /^[A-Za-zÀ-ú]{3}/.test(t) && !/emiss|vencim/i.test(t))
      r.itens.push({ nome: t, ilegivel: true, caixa: junta(w) });
  }
  return r;
}
export async function ler(tela) {
  const w = await abrirLeitor(),
    t0 = performance.now();
  const { data } = await w.recognize(tela, { rotateAuto: true }, { text: true, blocks: true });
  const linhas = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines));
  return {
    ...campos(linhas),
    texto: data.text,
    palavras: linhas.flatMap((l) => l.words),
    ms: performance.now() - t0,
    angulo: data.rotateRadians ?? 0,
  };
}
/** Leitura pronta para as contas do motor. Campo que não deu para ler vira null. */
export const paraConferir = (l, n) => ({
  num: l.num?.valor ?? null,
  cnpj: l.cnpj?.valor ?? '',
  total: l.total?.valor ?? null,
  iss: l.iss?.valor ?? null,
  aliq: l.aliq ?? 5,
  itens: l.itens.map((i) => ({
    nome: i.nome,
    ...(i.ilegivel ? { ilegivel: true } : {}),
    qtd: i.qtd?.valor ?? 0,
    unit: i.unit?.valor ?? 0,
    linha: i.linha?.valor ?? 0,
  })),
  cliente: n?.cliente,
  venc: n?.venc,
  emissao: n?.emissao,
  id: n?.id,
});
