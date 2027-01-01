import { provarMes } from '../nucleo/motor.js';
onmessage = ({ data: d }: MessageEvent<{ vez: number; de: number; meses: number; ruido: number }>) => { let lote: unknown[] = []; for (let i = 0; i < d.meses; i++) { lote.push(provarMes(d.de + i, d.ruido)); if (lote.length === 5 || i === d.meses - 1) { postMessage({ vez: d.vez, lote, feito: i + 1 }); lote = []; } } };
