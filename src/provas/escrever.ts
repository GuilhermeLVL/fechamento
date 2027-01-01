/** Grava um conjunto de exemplos em disco, para validar com os XSD oficiais: node provas/escrever.ts pasta [semente] [por grupo] */
import fs from 'node:fs'; import path from 'node:path';
import { eventoNfse, nfse } from '../exemplos/emitir.ts'; import { conjunto, EU, sorteiaEmpresa } from './conjunto.ts'; import { sorteio } from '../nucleo/motor.js';
const [pasta, s = '1', n = '6'] = process.argv.slice(2); fs.mkdirSync(pasta, { recursive: true }); for (const p of conjunto(Number(s), Number(n))) fs.writeFileSync(path.join(pasta, p.nome.replace(/[^\w.-]/g, '_')), p.bytes);
const r = sorteio(3); const k = nfse({ prest: EU, toma: sorteiaEmpresa(r), num: 7, data: '2026-12-10', servico: 'x', valor: 1000 }); fs.writeFileSync(path.join(pasta, 'Evento_NFS-e.xml'), eventoNfse({ chave: k.chave, doc: EU.doc, data: '2026-12-11', texto: 'Serviço não prestado ao cliente' }));
