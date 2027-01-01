/** node provas/medir.ts [semente] [arquivos por formato]. Imprime a tabela de leitura e o tempo de 500 arquivos. */
import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';
import { pedacosDoPdf } from '../ler/pdf.ts'; import { conjunto, PROVA_LEITURA } from './conjunto.ts'; import { medirLeitura } from './leitura.ts';
const s = Number(process.argv[2] ?? PROVA_LEITURA), n = Number(process.argv[3] ?? 50), alvo = process.env.PDFJS ?? createRequire(import.meta.url).resolve('pdfjs-dist/legacy/build/pdf.mjs'), pdfjs = await import(pathToFileURL(alvo).href);
const r = await medirLeitura(conjunto(s, n), { pdf: (b) => pedacosDoPdf(pdfjs, b) }); let a = 0, i = 0, c = 0, k = 0;
for (const [g, x] of Object.entries(r)) { a += x.arquivos; i += x.inteiros; c += x.campos; k += x.certos; console.log(`${g.padEnd(22)} ${String(x.inteiros).padStart(4)}/${x.arquivos} arquivos sem nenhum erro, ${x.certos}/${x.campos} campos, ${(x.ms / x.arquivos).toFixed(1)} ms por arquivo`); for (const e of x.erros.slice(0, Number(process.env.ERROS ?? 2))) console.log('    ', e); }
console.log(`Total: ${i} de ${a} arquivos, ${k} de ${c} campos`);
