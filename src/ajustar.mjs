/** Aprende os pesos da semelhança nos meses de ajuste (1 a 300) e grava nucleo/pesos.js.
 *  Método de Fellegi e Sunter: peso = log2(chance do nível em pares verdadeiros / chance em pares falsos). */
import fs from 'node:fs';
import { gerarMes, sinais, AJUSTE } from './nucleo/motor.js';
const m = {},
  u = {};
let nm = 0,
  nu = 0;
for (let s = AJUSTE[0]; s <= AJUSTE[1]; s++) {
  const g = gerarMes(s);
  for (const p of g.pag)
    for (const c of g.cob) {
      const ok = p.verdade.cobs.includes(c.id);
      if (p.verdade.cobs.length > 1 && ok) continue;
      const q = sinais(p, c);
      for (const k in q) {
        const d = ok ? m : u;
        (d[k] ??= {})[q[k]] = (d[k]?.[q[k]] ?? 0) + 1;
      }
      if (ok) nm++;
      else nu++;
    }
}
const P = {};
for (const k of Object.keys(u)) {
  P[k] = {};
  const ns = new Set([...Object.keys(m[k] ?? {}), ...Object.keys(u[k])]);
  for (const n of ns)
    P[k][n] = +Math.log2(((m[k][n] ?? 0) + 0.5) / (nm + ns.size / 2) / (((u[k][n] ?? 0) + 0.5) / (nu + ns.size / 2))).toFixed(2);
}
const lim = +Math.log2(nu / nm).toFixed(2);
fs.writeFileSync(
  new URL('./nucleo/pesos.js', import.meta.url),
  `/** Gerado por src/ajustar.mjs com os meses ${AJUSTE.join(' a ')}: ${nm} pares verdadeiros e ${nu} falsos. Em bits: +1 dobra a chance de ser o par. */\nexport const LIMIAR = ${lim};\nexport const PESOS = ${JSON.stringify(P, null, 2)};\n`,
);
console.log(lim, P);
