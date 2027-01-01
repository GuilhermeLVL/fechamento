/** Monta a demonstração: node montar.mjs <pasta de saída>. Sem a pasta, usa a do portfólio. */
import { createRequire } from 'node:module'; import path from 'node:path'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url';
const aqui = path.dirname(fileURLToPath(import.meta.url)), saida = path.resolve(process.argv[2] ?? path.join(aqui, '../public')), { build } = createRequire(import.meta.url)('esbuild');
const comum = { bundle: true, minify: true, format: 'iife', target: 'es2022', legalComments: 'none', define: { 'process.env.NODE_ENV': '"production"' } };
await build({ ...comum, entryPoints: { app: path.join(aqui, 'tela/app.tsx') }, outdir: saida, jsx: 'automatic', external: ['*.woff2'] });
await build({ ...comum, entryPoints: { worker: path.join(aqui, 'tela/trabalhador.ts') }, outdir: saida });
for (const f of ['app.js', 'app.css', 'worker.js']) console.log(f, Math.round(fs.statSync(path.join(saida, f)).size / 1024), 'KB');
