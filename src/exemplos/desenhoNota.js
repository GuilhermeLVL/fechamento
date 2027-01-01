/** O desenho dos papéis: a nota inteira (a que o leitor lê), e o estrago que a pessoa faz na nota. */
import { EMPRESA, cliente, mostraCnpj, reais, data, linhaDe, FORMAS, sorteio } from '../nucleo/motor.js';
export const COR = {
  mesa: '#ff8a3d',
  funda: '#f0701c',
  ameixa: '#3a0f2c',
  ameixa2: '#5b1d46',
  papel: '#ffffff',
  pessego: '#ffe0c2',
  regra: '#0c7a55',
  pessoa: '#c2185b',
  mal: '#c8102e',
};
const num = (c) => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const NOTA_L = 1000,
  NOTA_A = 1290;
/** Nota de serviço em tamanho de leitura. Layout nosso, empresas inventadas. */
export function desenharNota(tela, n) {
  tela.width = NOTA_L;
  tela.height = NOTA_A;
  const c = tela.getContext('2d');
  const t = (s, x, y, f, cor = '#1c1418', al = 'left') => {
    c.font = f;
    c.fillStyle = cor;
    c.textAlign = al;
    c.fillText(s, x, y);
  };
  const B = (p) => `600 ${p}px Nota`,
    N = (p) => `400 ${p}px Nota`;
  c.fillStyle = '#fff';
  c.fillRect(0, 0, NOTA_L, NOTA_A);
  c.fillStyle = COR.ameixa;
  c.fillRect(0, 0, NOTA_L, 20);
  c.textBaseline = 'alphabetic';
  c.save();
  c.translate(104, 124);
  c.rotate(-0.7);
  c.fillStyle = COR.mesa;
  c.beginPath();
  c.roundRect(-44, -15, 50, 30, 12);
  c.fill();
  c.fillStyle = COR.ameixa;
  c.fillRect(6, -5, 42, 10);
  c.restore();
  t(EMPRESA.nome, 176, 118, `700 38px Gaba`, COR.ameixa);
  t(`CNPJ ${mostraCnpj(EMPRESA.cnpj)}`, 176, 158, N(25));
  t('NOTA DE SERVIÇO', 930, 110, B(25), '#1c1418', 'right');
  t(`Nº ${n.num}`, 930, 158, B(38), '#1c1418', 'right');
  c.fillStyle = '#f6efe9';
  c.beginPath();
  c.roundRect(60, 216, 880, 220, 22);
  c.fill();
  t('Cliente', 96, 268, N(25), '#5c4a52');
  t(n.cliente, 96, 314, B(36));
  t(`CNPJ do cliente: ${mostraCnpj(n.cnpj)}`, 96, 362, B(30));
  t(`Emissão: ${data(n.emissao)}/2026`, 96, 408, N(27));
  t(`Vencimento: ${data(n.venc)}/2026`, 904, 408, N(27), '#1c1418', 'right');
  let y = 510;
  t('Serviço', 70, y, N(25), '#5c4a52');
  t('Qtd', 548, y, N(25), '#5c4a52', 'right');
  t('Unitário', 740, y, N(25), '#5c4a52', 'right');
  t('Valor', 930, y, N(25), '#5c4a52', 'right');
  c.fillStyle = '#1c1418';
  c.fillRect(60, y + 20, 880, 3);
  y += 78;
  for (const i of n.itens) {
    t(i.nome, 70, y, N(32));
    t(String(i.qtd), 548, y, B(33), '#1c1418', 'right');
    t(num(i.unit), 740, y, N(33), '#1c1418', 'right');
    t(num(linhaDe(i)), 930, y, N(33), '#1c1418', 'right');
    c.fillStyle = '#e6d9d0';
    c.fillRect(60, y + 26, 880, 2);
    y += 76;
  }
  y = 900;
  t('Total da nota', 70, y, B(36));
  t(`R$ ${num(n.total)}`, 930, y, B(46), '#1c1418', 'right');
  t(`ISS ${n.aliq}%`, 70, y + 66, B(32));
  t(`R$ ${num(n.iss)}`, 930, y + 66, B(36), '#1c1418', 'right');
  c.fillStyle = COR.pessego;
  c.beginPath();
  c.roundRect(60, 1090, 880, 130, 22);
  c.fill();
  t('Documento inventado para demonstração.', 500, 1146, B(27), COR.ameixa, 'center');
  t('Sem valor fiscal.', 500, 1186, B(27), COR.ameixa, 'center');
  return tela;
}
/** Estraga a nota como a vida estraga: amassa, gira e borra. Tudo por pixel, igual em qualquer navegador. */
export function estragar(orig, dest, { giro = 0, amasso = 0, borrao = 0, semente = 7 } = {}) {
  const W = orig.width,
    H = orig.height;
  dest.width = W;
  dest.height = H;
  const d = dest.getContext('2d', { willReadFrequently: true });
  d.fillStyle = '#efe6df';
  d.fillRect(0, 0, W, H);
  d.save();
  d.translate(W / 2, H / 2);
  d.rotate((giro * Math.PI) / 180);
  const k = 1 - Math.abs(giro) * 0.011;
  d.scale(k, k);
  d.drawImage(orig, -W / 2, -H / 2);
  d.restore();
  if (amasso > 0) {
    // facetas: cada triângulo de uma malha torta tem a própria inclinação, que entorta a letra e muda a luz
    const r = sorteio(semente),
      s = d.getImageData(0, 0, W, H),
      o = d.createImageData(W, H),
      a = s.data,
      b = o.data;
    const malha = (G) => {
      const M = Math.ceil((G * H) / W) + 1,
        h = Array.from({ length: (G + 3) * (M + 3) }, () => r() - 0.5);
      return (x, y) => {
        const X = (x / W) * G + 1,
          Y = (y / W) * G + 1,
          i = X | 0,
          j = Y | 0,
          fx = X - i,
          fy = Y - j,
          q = (u, v) => h[v * (G + 3) + u];
        return fx + fy < 1
          ? [q(i + 1, j) - q(i, j), q(i, j + 1) - q(i, j)]
          : [q(i + 1, j + 1) - q(i, j + 1), q(i + 1, j + 1) - q(i + 1, j)];
      };
    };
    const m1 = malha(4),
      m2 = malha(9),
      onda = [r() * 6, r() * 6, r() * 6];
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const wx = x + 46 * Math.sin(y / 97 + onda[0]) + 20 * Math.sin(y / 31 + onda[1]),
          wy = y + 46 * Math.sin(x / 109 + onda[2]) + 18 * Math.sin(x / 37);
        const A = m1(Math.max(0, Math.min(W - 1, wx)), Math.max(0, Math.min(H - 1, wy))),
          C = m2(Math.max(0, Math.min(W - 1, wx)), Math.max(0, Math.min(H - 1, wy)));
        const gx = A[0] * 0.9 + C[0] * 0.22,
          gy = A[1] * 0.9 + C[1] * 0.22;
        const u = Math.min(W - 1, Math.max(0, x + 13 * amasso * Math.sin(y / 83 + onda[0]) + gx * amasso * 7)),
          v = Math.min(H - 1, Math.max(0, y + 13 * amasso * Math.sin(x / 121 + onda[1]) + gy * amasso * 7)),
          i = u | 0,
          j = v | 0,
          fx = u - i,
          fy = v - j,
          i1 = Math.min(W - 1, i + 1),
          j1 = Math.min(H - 1, j + 1);
        const luz = 1 - amasso * Math.max(0, 0.07 + 0.24 * (gx * 0.8 + gy * 0.6)),
          p = (y * W + x) * 4;
        for (let q = 0; q < 3; q++)
          b[p + q] = Math.min(
            255,
            ((a[(j * W + i) * 4 + q] * (1 - fx) + a[(j * W + i1) * 4 + q] * fx) * (1 - fy) +
              (a[(j1 * W + i) * 4 + q] * (1 - fx) + a[(j1 * W + i1) * 4 + q] * fx) * fy) *
              luz,
          );
        b[p + 3] = 255;
      }
    d.putImageData(o, 0, 0);
  }
  if (borrao > 0) {
    const f = 1 + borrao * 3.4,
      w = Math.round(W / f),
      h = Math.round(H / f),
      t = document.createElement('canvas');
    t.width = w;
    t.height = h;
    const q = t.getContext('2d');
    q.imageSmoothingQuality = 'high';
    q.drawImage(dest, 0, 0, w, h);
    d.imageSmoothingQuality = 'high';
    d.globalAlpha = 1;
    d.drawImage(t, 0, 0, W, H);
    const e = borrao * 3;
    d.globalAlpha = 0.5;
    for (const [x, y] of [
      [e, 0],
      [-e, 0],
      [0, e],
      [0, -e],
    ]) {
      d.drawImage(t, x, y, W, H);
    }
    d.globalAlpha = 1;
  }
  return dest;
}
