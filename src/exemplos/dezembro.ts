/** O mês da demonstração: dezembro de 2026 de uma empresa inventada, como ele chega na vida real. Cada pagamento, nota e planilha vira um arquivo de verdade. */
import { strToU8, zipSync } from 'fflate';
import { mostraCnpj, mostraCpf, somaDias } from '../nucleo/basico.ts';
import { cliente, digitosCnpj, EMPRESA, FORMAS, gerarMes } from '../nucleo/motor.js';
import { csv, type Celula } from '../nucleo/saida.ts';
import { AVISO, boletoDe, danfseDe } from './atalhos.ts';
import * as E from './emitir.ts';

export const MES_DEMO = '2026-12';
export const NOS: E.EmpresaEx = { nome: EMPRESA.nome, doc: EMPRESA.cnpj, uf: 'MG' };
const cnpj = (raiz: string) => { const b = `${raiz}0001`; return b + digitosCnpj(b); };
/** O CPF de exemplo mais conhecido que existe. Não é de ninguém. */
export const CPF_EXEMPLO = '12345678909';
const PLANO = Object.assign([
  { s: 'normal', o: { c: 'c1', forma: 'pix' }, p: { codigo: true, jeito: 'cheio' } }, { s: 'normal', o: { c: 'c2', forma: 'boleto' }, p: { codigo: true } },
  { s: 'parcial', o: { c: 'c9', forma: 'pix', itens: [{ nome: 'Revisão elétrica', qtd: 4, unit: 42000 }] }, p: { codigo: false, jeito: 'cheio', doc: 'cheio', valor: 120000 } },
  { s: 'normal', o: { c: 'c3', forma: 'cartao' }, p: { codigo: true } }, { s: 'juros', o: { c: 'c12', forma: 'pix', venc: 9 }, p: { codigo: true, atraso: 6 } }, { s: 'dobro', o: { c: 'c6', forma: 'boleto' }, p: { codigo: true } },
  { s: 'normal', o: { c: 'c8', forma: 'app' }, p: { codigo: true } }, { s: 'normal', o: { c: 'c10', forma: 'pix', itens: [{ nome: 'Pintura de parede', qtd: 3, unit: 36500 }, { nome: 'Vedação de janela', qtd: 2, unit: 13000 }] }, p: { codigo: false, jeito: 'donoAbrev', doc: 'nada' } },
  { s: 'repetida', o: { c: 'c20', forma: 'boleto' }, p: { codigo: true } }, { s: 'normal', o: { c: 'c18', forma: 'boleto' }, p: { codigo: true } }, { s: 'cnpjTrocado', o: { c: 'c17', forma: 'pix' }, p: { codigo: true, outro: 'c9' } },
  { s: 'taxaTorta', o: { c: 'c15', forma: 'app', itens: [{ nome: 'Conserto de porta', qtd: 2, unit: 21500 }, { nome: 'Visita técnica', qtd: 1, unit: 18000 }] }, p: { codigo: true, a: 300 } }, { s: 'normal', o: { c: 'c4', forma: 'pix' }, p: { codigo: false, jeito: 'cheio', doc: 'cheio' } },
  { s: 'agrupado', o: { c: 'c7', forma: 'pix' }, p: { doc: 'parte' } }, { s: 'normal', o: { c: 'c19', forma: 'cartao' }, p: { codigo: true } }, { s: 'normal', o: { c: 'c16', forma: 'boleto', venc: 14 }, p: { codigo: true } },
  { s: 'normal', o: { c: 'c21', forma: 'pix' }, p: { codigo: true } }, { s: 'normal', o: { c: 'c22', forma: 'pix' }, p: { codigo: true, doc: 'cheio' } }, { s: 'normal', o: { c: 'c23', forma: 'boleto' }, p: { codigo: true } }, { s: 'normal', o: { c: 'c24', forma: 'pix', valor: 129000 }, p: { codigo: true } },
], { soltos: 1 });
const dia = (d: number) => somaDias('2026-12-01', d - 1), doc = (d: string) => (d.length === 11 ? mostraCpf(d) : mostraCnpj(d));
export interface ArquivoEx { nome: string; bytes: Uint8Array; dica: string }

/** A nota que chega por foto. O desenho dela é feito no navegador, por exemplos/fotografar.mjs. */
export function notaDaFoto() { const m = mes(); return m.nota.find((n: any) => n.num === m.cob.find((c: any) => c.cli === 'c19').num); }
export function mes(): any { return gerarMes(20261, PLANO as any); }
export function montarDezembro(foto?: Uint8Array): { arquivos: ArquivoEx[]; verdade: Map<string, string[]>; cobrancas: any[] } {
  const m = mes(), out: ArquivoEx[] = [], put = (nome: string, bytes: Uint8Array, dica: string) => { out.push({ nome, bytes, dica }); return bytes; };
  const cli = (id: string): E.EmpresaEx => { const c = cliente(id)!; return id === 'c22' ? { nome: c.contato, doc: CPF_EXEMPLO, uf: 'MG' } : { nome: c.razao, doc: c.cnpj, uf: 'MG' }; }, doCnpj = (x: string) => { for (let i = 1; i < 25; i++) if (cliente(`c${i}`)!.cnpj === x) return cli(`c${i}`); return cli('c9'); };
  // notas que a empresa emitiu
  const cobDe = (n: any) => m.cob.find((c: any) => c.num === n.num), chaves: Record<number, string> = {}; let vistos = 0;
  const comoProduto = new Set(['c18', 'c16', 'c21']), soPdf = new Set(['c8', 'c3', 'c23']), prefeitura = new Set(['c4', 'c24']);
  for (const n of m.nota) {
    const c = cobDe(n), id = c?.cli ?? 'c20', toma = c && n.cnpj !== c.cnpj && id !== 'c22' ? doCnpj(n.cnpj) : cli(id), data = dia(n.emissao), serv = n.itens.map((i: any) => `${i.qtd} x ${i.nome}`).join(', '), base: E.NfseEx = { prest: NOS, toma, num: n.num, data, servico: serv, valor: n.total };
    if (id === 'c19') { if (foto) put(`IMG_${4300 + n.num}.jpg`, foto, 'foto'); continue; }
    if (comoProduto.has(id)) { const r = E.nfe({ emit: NOS, dest: toma, num: n.num, data, itens: n.itens, parcelas: [{ venc: dia(c.venc), valor: n.total }] }); chaves[n.num] = r.chave; put(`NFe${r.chave}-procNFe.xml`, r.xml, 'nfe'); }
    else if (soPdf.has(id)) put(`nota ${n.num} ${toma.nome.split(' ').slice(0, 2).join(' ').toLowerCase()}.pdf`, danfseDe(base, vistos++ % 3), 'pdf');
    else if (prefeitura.has(id)) put(`nfse_${n.num}.xml`, E.nfseAbrasf(base), 'nfse');
    else put(`NFSe_${E.chave50(base).slice(-20)}.xml`, E.nfse(base).xml, 'nfse');
  }
  const cancelada = m.cob.find((c: any) => c.cli === 'c18'); put(`110111-${chaves[cancelada.num].slice(25, 34)}-procEventoNFe.xml`, E.eventoNfe({ chave: chaves[cancelada.num], doc: NOS.doc, data: '2026-12-29', tipo: 'cancelamento', texto: 'Material devolvido pelo cliente no dia seguinte' }), 'evento');
  // contas a pagar
  const F = { fio: { nome: 'Distribuidora Fio Terra', doc: cnpj('98410220'), uf: 'SP' }, tinta: { nome: 'Tintas Arco Baixo', doc: cnpj('98522341'), uf: 'MG' }, porca: { nome: 'Ferragens Porca e Parafuso', doc: cnpj('ZZ3F9C10'), uf: 'MG' }, pinho: { nome: 'Madeireira Nó de Pinho', doc: cnpj('98633452'), uf: 'PR' }, curva: { nome: 'Expresso Curva Fechada', doc: cnpj('98744563'), uf: 'SP' }, posto: { nome: 'Posto Tanque Cheio', doc: cnpj('98855674'), uf: 'MG' }, sala: { nome: 'Imóveis Chave Dourada', doc: cnpj('98966785'), uf: 'MG' }, douro: { nome: 'Ferramentas do Douro Lda', doc: 'PT999999990', pais: 'PT' } } as const;
  const deb: E.LancEx[] = [], paga = (f: E.EmpresaEx, d: string, v: number, t = 'PAGTO TITULO') => deb.push({ data: d, valor: -v, texto: `${t} ${f.nome.toUpperCase()} ${f.doc.length === 14 ? f.doc : ''}`.trim(), id: '' });
  const compra = (f: E.EmpresaEx, num: number, data: string, itens: E.ItemEx[], venc: string[], pagas: number, extra: Partial<E.NfeEx> = {}) => { const t = itens.reduce((s, i) => s + i.qtd * i.unit, 0) + (extra.frete ?? 0), n = venc.length, ps = venc.map((v, k) => ({ venc: v, valor: Math.floor((t * (k + 1)) / n) - Math.floor((t * k) / n) })), r = E.nfe({ emit: f, dest: NOS, num, data, itens, parcelas: ps, ...extra }); put(`${r.chave}.xml`, r.xml, 'nfe'); ps.slice(0, pagas).forEach((p) => paga(f, p.venc, p.valor)); return r; };
  const fio = compra(F.fio, 88120, '2026-11-20', [{ nome: 'Cabo flexível 2,5 mm² 100 m', qtd: 6, unit: 18990 }, { nome: 'Disjuntor 20A', qtd: 24, unit: 1480 }], ['2026-12-10', '2027-01-10'], 1); compra(F.tinta, 4107, '2026-12-02', [{ nome: 'Tinta acrílica branca 18 L', qtd: 5, unit: 28900 }, { nome: 'Massa corrida 25 kg', qtd: 4, unit: 6250 }], ['2026-12-16'], 1); compra(F.porca, 991, '2026-12-04', [{ nome: 'Parafuso sextavado 1/4" cx 100', qtd: 12, unit: 3190 }], ['2026-12-18'], 1); compra(F.pinho, 23011, '2026-12-07', [{ nome: 'Prancha de pinus 2,5 m', qtd: 30, unit: 4170 }], ['2026-12-21'], 1, { frete: 18000 });
  put(`110110-${fio.chave.slice(25, 34)}-cce.xml`, E.eventoNfe({ chave: fio.chave, doc: F.fio.doc, data: '2026-11-22', tipo: 'carta', texto: 'Volume correto: 7 caixas, e não 6' }), 'evento');
  const frete = E.cte({ emit: F.curva, rem: F.fio, dest: NOS, num: 51877, data: '2026-11-21', valor: 24350, toma: 3 }); put(`CTe${frete.chave}.xml`, frete.xml, 'cte'); paga(F.curva, '2026-12-03', 24350, 'PIX ENVIADO');
  const gas = E.nfe({ emit: F.posto, dest: NOS, num: 70233, serie: 3, data: '2026-12-11', itens: [{ nome: 'Gasolina comum', qtd: 42, unit: 589 }], mod: '65' }); put(`nfce_${gas.chave.slice(-12)}.xml`, gas.xml, 'nfce'); paga(F.posto, '2026-12-11', gas.total, 'PIX ENVIADO');
  put('boleto sala dezembro.pdf', boletoDe({ banco: '237', benef: F.sala, pagador: NOS, num: 1226, venc: '2026-12-10', valor: 245000 }), 'pdf'); paga(F.sala, '2026-12-10', 245000, 'PAGTO BOLETO');
  const eu = E.ubl({ emit: F.douro, dest: { ...NOS, pais: 'BR' }, num: 'FT 2026/318', data: '2026-12-03', venc: '2026-12-17', taxa: 0, itens: [{ nome: 'Jogo de chaves de precisão', qtd: 8, unit: 7450 }, { nome: 'Alicate amperímetro', qtd: 2, unit: 11900 }] }); put('Invoice FT2026-318.xml', eu.xml, 'ubl'); deb.push({ data: '2026-12-17', valor: -Math.round(eu.total * 6.1375), texto: 'TED CAMBIO FERRAMENTAS DO DOURO', id: '' });
  // o banco
  const bol: E.TituloEx[] = [], cred: E.LancEx[] = [];
  for (const p of m.pag) {
    const c = m.cob.find((x: any) => x.codigo === p.codigo && p.codigo), d = dia(p.dia);
    if (p.forma === 'boleto') { bol.push({ nosso: String(c?.num ?? 9999).padStart(8, '1'), seu: p.codigo ?? '', valor: c?.valor ?? p.valor, pago: p.valor, venc: dia(c?.venc ?? p.dia), pagoEm: d, credito: somaDias(d, 1), tarifa: 190, sacado: cli(c?.cli ?? 'c6') }); continue; }
    const pd = p.doc && c?.cli === 'c22' ? `***${CPF_EXEMPLO.slice(3, 9)}**` : p.doc, nome = c?.cli === 'c22' ? 'REGINA S MOTTA' : p.nome, mask = pd?.startsWith('***') ? `***.${pd.slice(3, 6)}.${pd.slice(6, 9)}-**` : pd;
    cred.push({ data: d, valor: p.valor, texto: p.forma === 'pix' ? ['PIX RECEBIDO', nome, mask, p.codigo].filter(Boolean).join(' ') : p.forma === 'cartao' ? `CREDITO CARTAO ${p.codigo ?? ''}` : p.forma === 'app' ? `REPASSE CONSERTAI ${p.codigo ?? ''}` : p.texto, id: '' });
  }
  const porDia = new Map<string, number>(); for (const b of bol) porDia.set(b.credito, (porDia.get(b.credito) ?? 0) + b.pago - b.tarifa); for (const [d, v] of porDia) cred.push({ data: d, valor: v, texto: 'LIQUIDACAO COBRANCA', id: '' });
  const lanc = [...cred, ...deb].sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0)).map((l, i) => ({ ...l, id: `${l.data.replace(/-/g, '')}${String(i + 1).padStart(4, '0')}` }));
  const cortado = out.find((a) => a.dica === 'nfse')!; put('extrato_dezembro.ofx', E.ofx({ banco: '0341', conta: '1234-56789-0', de: '2026-12-01', ate: '2026-12-31', lanc }), 'ofx'); put('CB3112A1.RET', E.cnab400({ banco: '341', empresa: NOS, data: '2026-12-31', titulos: [...bol, { ...bol[0], nosso: '11119001', seu: 'NN9001', ocorrencia: '02' }] }), 'cnab');
  // o sistema de gestão
  const linhas: Celula[][] = [['ID ERP', 'Nota', 'Cliente', 'CNPJ/CPF', 'Contato', 'Vencimento', 'Valor', 'Forma', 'Código'], ...m.cob.map((c: any, i: number): Celula[] => [`CR-${10400 + i}`, String(c.num), cli(c.cli).nome, doc(cli(c.cli).doc), cliente(c.cli)!.contato, { data: dia(c.venc) }, { valor: c.valor }, FORMAS[c.forma as 'pix'], c.codigo])]; put('contas a receber dezembro.csv', csv(linhas), 'csv');
  // o que sempre vem junto: repetido, quebrado e perigoso
  const outro = out.filter((a) => a.dica === 'nfse')[3]; put(`${outro.nome.replace('.xml', '')} (1).xml`, outro.bytes, 'nfse'); const n1 = m.nota[0]; put(`Nota ${n1.num}.pdf`, danfseDe({ prest: NOS, toma: cli('c1'), num: n1.num, data: dia(n1.emissao), servico: 'Serviços', valor: n1.total }, 0), 'pdf');
  put('nota_baixada.xml', cortado.bytes.slice(0, Math.floor(cortado.bytes.length * .6)), 'nfse'); put('URGENTE nota em aberto.xml', strToU8(`<?xml version="1.0"?>\n<!DOCTYPE nfe [<!ENTITY senha SYSTEM "file:///etc/passwd">]>\n<NFe xmlns="http://www.portalfiscal.inf.br/nfe"><infNFe><emit><xNome>&senha;</xNome></emit></infNFe></NFe>`), 'nfe');
  const verdade = new Map<string, string[]>(); for (const p of m.pag) if (p.verdade.cobs.length) verdade.set(`${dia(p.dia)}|${p.valor}|${p.codigo ?? ''}`, p.verdade.cobs.map((c: string) => String(m.cob.find((x: any) => x.id === c).num))); return { arquivos: out, verdade, cobrancas: m.cob };
}
/** Parte dos arquivos chega dentro de um ZIP, como a contadora manda. */
export function emLote(l: ArquivoEx[]): ArquivoEx[] { const dentro = l.filter((a) => ['nfe', 'cte', 'nfce'].includes(a.dica) && !a.nome.startsWith('URGENTE')), z: Record<string, Uint8Array> = {}; for (const a of dentro) z[`notas/${a.nome}`] = a.bytes; return [...l.filter((a) => !dentro.includes(a)), { nome: 'notas da contadora.zip', bytes: zipSync(z, { mtime: new Date('2026-12-31T12:00:00Z') }), dica: 'zip' }]; }
export const LEIA = `${AVISO}\r\n\r\nArquivos de dezembro de 2026 de uma empresa inventada, para testar o Fechamento.\r\nSolte a pasta inteira ou este ZIP na tela. Nada sai do seu navegador.\r\n`;
