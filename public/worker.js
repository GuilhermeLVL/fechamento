import { provarMes } from './motor.js';
onmessage = ({ data: d }) => { let lote = []; for (let i = 0; i < d.meses; i++) { const m = provarMes(d.de + i, d.ruido); lote.push(m); if (lote.length === 5 || i === d.meses - 1) { postMessage({ vez: d.vez, lote, feito: i + 1 }); lote = []; } } };
