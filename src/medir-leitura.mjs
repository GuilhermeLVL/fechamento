/** Roda o OCR de verdade no Chrome. Grava leituras.js (o mês da mesa) e medida.js (notas dos meses de prova, em quatro estados).
 *  Uso: node src/medir-leitura.mjs http://localhost:3187 [notas por estado] */
import fs from 'node:fs';
import { chromium } from '@playwright/test';
const base = process.argv[2] ?? 'http://localhost:3000',
  quantas = Number(process.argv[3] ?? 50),
  aqui = new URL('.', import.meta.url),
  saida = new URL('nucleo/', aqui);
const b = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' }),
  g = await b.newPage();
await g.route('**/medir.html', (r) =>
  r.fulfill({ contentType: 'text/html', body: fs.readFileSync(new URL('medir-leitura.html', aqui), 'utf8') }),
);
await g.goto(`${base}/medir.html`);
const r = await g.evaluate(async (quantas) => {
  const M = await import('/src/nucleo/motor.js'),
    D = await import('/src/exemplos/desenhoNota.js'),
    L = await import('/src/ler/imagem.js'),
    P = await import('/src/nucleo/plano.js'),
    A = await import('/src/provas/avaliarFoto.js');
  for (const f of ['400 30px Nota', '600 30px Nota', '700 38px Gaba']) await document.fonts.load(f);
  const a = document.createElement('canvas'),
    d = document.createElement('canvas');
  const mesa = {},
    mes = P.mesDaMesa(),
    s = M.sorteio(99);
  for (const n of mes.nota) {
    D.desenharNota(a, n);
    const giro = +((s() - 0.5) * 4).toFixed(2);
    D.estragar(a, d, { giro });
    const l = await L.ler(d),
      q = L.paraConferir(l, n);
    mesa[n.id] = { num: q.num, cnpj: q.cnpj, total: q.total, iss: q.iss, aliq: 5, itens: q.itens, giro };
  }
  const estados = { 'nota limpa': {}, girada: { giro: 5 }, amassada: { amasso: 0.5 }, borrada: { borrao: 0.45 } };
  const t = {};
  const notas = [];
  for (let m = M.PROVA + 500; notas.length < quantas; m++) {
    const g = M.gerarMes(m);
    for (const c of g.cob.slice(0, 5)) {
      const n = g.nota.find((x) => x.num === c.num);
      if (notas.length < quantas) notas.push({ n, c });
    }
  }
  for (const [nome, e] of Object.entries(estados)) {
    const z = (t[nome] = { campos: 0, certo: 0, pego: 0, passou: 0, alarme: 0, ms: 0, casos: [] });
    for (const [i, { n, c }] of notas.entries()) {
      D.desenharNota(a, n);
      D.estragar(a, d, { ...e, giro: (e.giro ?? 0) * (i % 2 ? 1 : -1), semente: 500 + i });
      const l = await L.ler(d),
        q = L.paraConferir(l, n);
      z.ms += l.ms;
      const av = Object.fromEntries(A.avaliar(l, { ...n, clienteCob: n.cliente }, c).map((x) => [x.c, x.mal]));
      const bom = {
        num: q.num === n.num,
        cnpj: q.cnpj === n.cnpj,
        total: q.total === n.total,
        iss: q.iss === n.iss,
        itens:
          q.itens.length === n.itens.length &&
          q.itens.every((x, k) => x.qtd === n.itens[k].qtd && x.unit === n.itens[k].unit && x.linha === M.linhaDe(n.itens[k])),
      };
      const defeito = new Set(M.conferirNota(n).map((f) => f.campo));
      if (n.cnpj !== c.cnpj) defeito.add('cnpj');
      for (const k in bom) {
        z.campos++;
        if (bom[k]) {
          z.certo++;
          if (av[k] && !defeito.has(k)) z.alarme++;
        } else if (av[k]) z.pego++;
        else {
          z.passou++;
          z.casos.push([k, n.num, l.texto.slice(0, 900)]);
        }
      }
    }
    z.ms = Math.round(z.ms / notas.length);
  }
  return { mesa, t, n: notas.length };
}, quantas);
await b.close();
fs.writeFileSync(
  new URL('leituras.js', saida),
  `/** O que o leitor de imagem tirou das notas da mesa. Gravado por src/medir-leitura.mjs, com o mesmo OCR da tela Ler nota. */\nexport const LEITURAS = ${JSON.stringify(r.mesa)};\n`,
);
for (const k in r.t) {
  console.log(k, JSON.stringify({ ...r.t[k], casos: undefined }));
  for (const c of r.t[k].casos.slice(0, 3)) console.log(c[0], c[1], c[2]);
}
const s = Object.values(r.t).reduce((a, x) => {
  for (const k of ['campos', 'certo', 'pego', 'passou', 'alarme']) a[k] = (a[k] ?? 0) + x[k];
  return a;
}, {});
console.log(s);
fs.writeFileSync(
  new URL('medida.js', saida),
  `/** ${r.n} notas em quatro estados, lidas de verdade. Gerado por src/medir-leitura.mjs */\nexport const LEITURA = ${JSON.stringify({ notas: r.n, soma: s, estados: Object.fromEntries(Object.entries(r.t).map(([k, x]) => [k, { campos: x.campos, certo: x.certo, pego: x.pego, passou: x.passou, ms: x.ms }])) })};\n`,
);
