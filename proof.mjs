// Runs the 200 held-out months from the README. Takes a few seconds.
import { provarMes, somarProva, PROVA } from './public/motor.js';
const t = somarProva(Array.from({ length: 200 }, (_, i) => provarMes(PROVA + i)));
for (const [k, name] of [['motor', 'Fechamento'], ['data', 'same amount, close date'], ['valor', 'same amount only']])
  console.log(`${name.padEnd(24)} ${String(t[k].erradas).padStart(5)} wrong settlements, ${Math.round((t[k].certas / t[k].pagamentos) * 100)}% settled with nobody involved`);
console.log(`Suggestions: ${t.sug[0]} of ${t.sug[1]} pointed to the right charge`);
