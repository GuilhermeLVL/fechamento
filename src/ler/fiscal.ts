/** Notas em XML, do Brasil e de fora. Cada leitor tira os campos e refaz as contas que o próprio documento promete fechar. */
import { abrirChave, chaveValida, dataIso, decimal, dinheiro, documento, limpaCnpj } from '../nucleo/basico.ts';
import { lidoVazio, type EventoNota, type Falha, type Formato, type Item, type Lido, type Nota, type Parcela, type Parte } from '../nucleo/tipos.ts';
import { acha, no, todos, txt, um, type No } from './xml.ts';

type Rascunho = Lido['notas'][number];
const nota = (o: Partial<Rascunho> & Pick<Rascunho, 'formato'>): Rascunho => ({
  classe: 'nota', numero: '', emissao: '', emissor: { nome: '', doc: null }, tomador: { nome: '', doc: null }, moeda: 'BRL', total: 0, liquido: 0,
  itens: [], parcelas: [], impostos: {}, situacao: 'valida', cartas: [], falhas: [], ids: {}, ...o,
});
const d = (x: No | null, c: string) => decimal(txt(x, c)) ?? 0;
const qtd = (s: string | null) => Number(s ?? 0) || 0;
/** Nota guarda preço unitário com até dez casas. Um centavo por item é arredondamento normal. */
const perto = (a: number, b: number, folga = 1) => Math.abs(a - b) <= folga;
const falha = (l: Falha[], campo: string, texto: string, grave = true) => l.push({ campo, texto, grave });

/* ---------- NF-e, NFC-e ---------- */
const parteBr = (x: No | null, doc = ['CNPJ', 'CPF', 'idEstrangeiro']): Parte => {
  const bruto = um(x, ...doc); return { nome: um(x, 'xNome', 'xFant') ?? (x ? 'sem nome' : 'Consumidor não identificado'), doc: bruto ? (documento(bruto) ?? limpaCnpj(bruto)) : null };
};
function lerNfe(inf: No, prot: No | null): Rascunho {
  const ide = no(inf, 'ide'), tot = no(inf, 'total/ICMSTot'), mod = txt(ide, 'mod'), chave = (txt(prot, 'infProt/chNFe') ?? inf.a.Id ?? '').replace(/^NFe/, '');
  const itens: Item[] = todos(inf, 'det').map((x) => { const p = no(x, 'prod'); return { nome: txt(p, 'xProd') ?? 'item', qtd: qtd(txt(p, 'qCom')), unit: d(p, 'vUnCom'), total: d(p, 'vProd') }; });
  const parcelas: Parcela[] = todos(no(inf, 'cobr'), 'dup').map((x, i) => ({ numero: txt(x, 'nDup') ?? String(i + 1).padStart(3, '0'), venc: dataIso(txt(x, 'dVenc')) ?? '', valor: d(x, 'vDup') }));
  const n = nota({
    formato: mod === '65' ? 'nfce' : 'nfe', numero: txt(ide, 'nNF') ?? '', serie: txt(ide, 'serie') ?? undefined, chave: chave || undefined, emissao: dataIso(um(ide, 'dhEmi', 'dEmi')) ?? '',
    emissor: parteBr(no(inf, 'emit')), tomador: parteBr(no(inf, 'dest')), total: d(tot, 'vNF'), itens, parcelas,
    impostos: { ICMS: d(tot, 'vICMS'), ST: d(tot, 'vST'), IPI: d(tot, 'vIPI'), PIS: d(tot, 'vPIS'), COFINS: d(tot, 'vCOFINS'), IBS: d(no(inf, 'total/IBSCBSTot/gIBS'), 'vIBS'), CBS: d(no(inf, 'total/IBSCBSTot/gCBS'), 'vCBS') },
    teste: txt(ide, 'tpAmb') === '2', credito: txt(ide, 'finNFe') === '4' || txt(ide, 'tpNF') === '0',
  });
  n.liquido = n.total; const f = n.falhas;
  if (chave.length !== 44 || !chaveValida(chave)) falha(f, 'chave', 'O dígito da chave de acesso não fecha.');
  else { const k = abrirChave(chave); if (n.emissor.doc && n.emissor.doc.length === 14 && k.emissor !== n.emissor.doc) falha(f, 'chave', 'A chave traz o CNPJ de outra empresa.'); if (k.numero !== String(Number(n.numero))) falha(f, 'chave', `A chave diz nota ${k.numero}, e o documento diz ${n.numero}.`); }
  const soma = todos(inf, 'det').filter((x) => txt(x, 'prod/indTot') !== '0').reduce((t, x) => t + d(x, 'prod/vProd'), 0);
  if (tot && !perto(soma, d(tot, 'vProd'), itens.length)) falha(f, 'itens', `Os itens somam ${dinheiro(soma)}, e a nota diz ${dinheiro(d(tot, 'vProd'))}.`);
  const conta = d(tot, 'vProd') - d(tot, 'vDesc') - d(tot, 'vICMSDeson') + d(tot, 'vST') + d(tot, 'vFCPST') + d(tot, 'vFrete') + d(tot, 'vSeg') + d(tot, 'vOutro') + d(tot, 'vII') + d(tot, 'vIPI') + d(tot, 'vIPIDevol') + d(no(inf, 'total/ISSQNtot'), 'vServ');
  /* na importação há quem some o II no total e há quem não some. As duas formas passam */
  if (tot && ![0, d(tot, 'vICMSDeson'), -d(tot, 'vII')].some((x) => perto(conta + x, n.total, 2))) falha(f, 'total', `As contas da nota dão ${dinheiro(conta)}, e o total diz ${dinheiro(n.total)}.`);
  if (parcelas.length) { const s = parcelas.reduce((t, p) => t + p.valor, 0), liq = d(no(inf, 'cobr/fat'), 'vLiq') || n.total; if (!perto(s, liq, parcelas.length)) falha(f, 'parcelas', `As parcelas somam ${dinheiro(s)}, e a fatura é de ${dinheiro(liq)}.`); }
  const st = txt(prot, 'infProt/cStat'); n.protocolo = txt(prot, 'infProt/nProt') ?? undefined;
  if (!prot) { n.situacao = 'sem-autorizacao'; falha(f, 'protocolo', 'Falta o protocolo da SEFAZ. Sem ele não dá para provar que a nota foi autorizada.', false); }
  else if (['110', '301', '302', '303', '205'].includes(st ?? '')) { n.situacao = 'denegada'; falha(f, 'protocolo', 'A SEFAZ negou o uso desta nota.'); }
  else if (['101', '151', '155'].includes(st ?? '')) n.situacao = 'cancelada';
  else if (!['100', '150'].includes(st ?? '')) { n.situacao = 'sem-autorizacao'; falha(f, 'protocolo', `A SEFAZ respondeu ${st}, que não é autorização.`); }
  if (chave.length === 44) n.ids.sefaz = chave; return n;
}

/* ---------- CT-e ---------- */
function lerCte(inf: No, prot: No | null): Rascunho {
  const ide = no(inf, 'ide'), chave = (txt(prot, 'infProt/chCTe') ?? inf.a.Id ?? '').replace(/^CTe/, ''), t = um(ide, 'toma3/toma', 'toma03/toma', 'toma4/toma');
  const quem = t === '4' ? no(ide, 'toma4') : no(inf, { '0': 'rem', '1': 'exped', '2': 'receb', '3': 'dest' }[t ?? '3'] ?? 'dest') ?? no(inf, 'toma');
  const n = nota({ formato: 'cte', numero: txt(ide, 'nCT') ?? '', serie: txt(ide, 'serie') ?? undefined, chave: chave || undefined, emissao: dataIso(txt(ide, 'dhEmi')) ?? '', emissor: parteBr(no(inf, 'emit')), tomador: parteBr(quem), total: d(inf, 'vPrest/vTPrest'), itens: todos(no(inf, 'vPrest'), 'Comp').map((c) => ({ nome: txt(c, 'xNome') ?? 'frete', qtd: 1, unit: d(c, 'vComp'), total: d(c, 'vComp') })), teste: txt(ide, 'tpAmb') === '2', protocolo: txt(prot, 'infProt/nProt') ?? undefined });
  n.liquido = d(inf, 'vPrest/vRec') || n.total; if (!n.itens.length) n.itens.push({ nome: txt(ide, 'natOp') ?? 'Frete', qtd: 1, unit: n.total, total: n.total });
  if (chave.length !== 44 || !chaveValida(chave)) falha(n.falhas, 'chave', 'O dígito da chave de acesso não fecha.'); else n.ids.sefaz = chave;
  if (!prot) { n.situacao = 'sem-autorizacao'; falha(n.falhas, 'protocolo', 'Falta o protocolo da SEFAZ.', false); } return n;
}

/* ---------- NFS-e: padrão nacional e ABRASF ---------- */
function lerNfse(inf: No): Rascunho {
  const dps = no(inf, 'DPS/infDPS'), v = no(inf, 'valores'), vd = no(dps, 'valores'), chave = (inf.a.Id ?? '').replace(/^NFS/, ''), bruto = d(vd, 'vServPrest/vServ') || d(v, 'vBC'), aliq = Number(um(v, 'pAliqAplic') ?? um(vd, 'trib/tribMun/pAliq') ?? 0);
  const n = nota({ formato: 'nfse', numero: txt(inf, 'nNFSe') ?? '', serie: txt(dps, 'serie') ?? undefined, chave: chave || undefined, emissao: dataIso(um(dps, 'dhEmi', 'dCompet') ?? txt(inf, 'dhProc')) ?? '', emissor: parteBr(no(inf, 'emit') ?? no(dps, 'prest'), ['CNPJ', 'CPF', 'NIF']), tomador: parteBr(no(dps, 'toma'), ['CNPJ', 'CPF', 'NIF']), total: bruto, liquido: d(v, 'vLiq') || bruto, itens: [{ nome: txt(dps, 'serv/cServ/xDescServ') ?? 'Serviço', qtd: 1, unit: bruto, total: bruto }], impostos: { ISS: d(v, 'vISSQN') }, teste: txt(dps, 'tpAmb') === '2' });
  if (!dps) falha(n.falhas, 'dps', 'Falta a declaração do prestador, que traz o cliente e o valor do serviço.');
  if (v && aliq && txt(v, 'vBC') && !perto(Math.round((d(v, 'vBC') * aliq) / 100), d(v, 'vISSQN'), 1)) falha(n.falhas, 'iss', `${aliq}% de ${dinheiro(d(v, 'vBC'))} dá ${dinheiro(Math.round((d(v, 'vBC') * aliq) / 100))}, e a nota diz ${dinheiro(d(v, 'vISSQN'))}.`);
  if (/^[0-9A-Z]{50}$/.test(chave)) n.ids.nfse = chave; else falha(n.falhas, 'chave', 'A chave da NFS-e deveria ter 50 caracteres.', false); return n;
}
function lerAbrasf(inf: No, cancelada: boolean): Rascunho {
  const decl = no(inf, 'DeclaracaoPrestacaoServico/InfDeclaracaoPrestacaoServico') ?? inf, s = no(decl, 'Servico') ?? no(inf, 'Servico'), v = no(s, 'Valores'), vn = no(inf, 'ValoresNfse'), pj = (x: No | null, id: string): Parte => { const i = no(x, id), b = um(i, 'CpfCnpj/Cnpj', 'CpfCnpj/Cpf', 'Cnpj', 'Cpf'); return { nome: um(x, 'RazaoSocial', 'NomeFantasia') ?? 'sem nome', doc: b ? documento(b) ?? limpaCnpj(b) : null }; };
  const prest = no(inf, 'PrestadorServico'), p = pj(prest, 'IdentificacaoPrestador'); if (!p.doc) { const q = no(decl, 'Prestador'); p.doc = documento(um(q, 'CpfCnpj/Cnpj', 'CpfCnpj/Cpf', 'Cnpj')); }
  const total = d(v, 'ValorServicos'), ret = ['ValorPis', 'ValorCofins', 'ValorInss', 'ValorIr', 'ValorCsll', 'ValorIssRetido', 'OutrasRetencoes'].reduce((t, k) => t + d(v, k), 0), tom = no(decl, 'Tomador') ?? no(decl, 'TomadorServico') ?? no(inf, 'TomadorServico');
  const n = nota({ formato: 'nfse-abrasf', numero: txt(inf, 'Numero') ?? '', emissao: dataIso(txt(inf, 'DataEmissao')) ?? '', emissor: p, tomador: pj(tom, 'IdentificacaoTomador'), total, liquido: d(vn, 'ValorLiquidoNfse') || d(v, 'ValorLiquidoNfse') || total - ret, itens: [{ nome: (txt(s, 'Discriminacao') ?? 'Serviço').slice(0, 200), qtd: 1, unit: total, total }], impostos: { ISS: d(vn, 'ValorIss') || d(v, 'ValorIss') }, situacao: cancelada ? 'cancelada' : 'valida' });
  const cv = txt(inf, 'CodigoVerificacao'); if (cv) n.ids.prefeitura = cv; return n;
}

/* ---------- eventos ---------- */
/** NF-e 110111 e 110112 (por substituição). NFS-e nacional e101101 e e105102 (por substituição), e305101 (de ofício). */
const CANCELA = new Set(['110111', '110112', '101101', '105102', '305101']);
function lerEvento(x: No): EventoNota {
  const i = acha(x, 'infEvento'), ped = acha(x, 'infPedReg'); // NFS-e embrulha o pedido dentro do evento
  if (ped) { const e = ped.f.find((y) => /^e\d{6}$/.test(y.n)), c = (e?.n ?? '').slice(1); return { tipo: CANCELA.has(c) ? 'cancelamento' : 'outro', chave: txt(ped, 'chNFSe') ?? '', quando: um(ped, 'dhEvento') ?? um(i, 'dhProc') ?? '', seq: Number(um(i, 'nSeqEvento', 'nPedRegEvento') ?? 1), texto: um(e ?? null, 'xMotivo', 'xDesc') ?? '', aceito: x.n !== 'pedRegEvento', codigo: c }; }
  const c = txt(i, 'tpEvento') ?? '', det = no(i, 'detEvento'), evC = acha(det, 'evCancCTe') ?? acha(det, 'evCCeCTe') ?? det, ret = acha(x, 'retEvento') ?? acha(x, 'retEventoCTe'), st = txt(no(ret, 'infEvento'), 'cStat');
  return { tipo: CANCELA.has(c) ? 'cancelamento' : c === '110110' ? 'carta' : 'outro', chave: um(i, 'chNFe', 'chCTe') ?? '', quando: txt(i, 'dhEvento') ?? '', seq: Number(txt(i, 'nSeqEvento') ?? 1), texto: um(evC, 'xCorrecao', 'xJust', 'infCorrecao/valorAlterado') ?? '', aceito: !!st && ['135', '136', '155'].includes(st), codigo: c };
}

/* ---------- UBL 2.1, CFDI 4.0, FatturaPA ---------- */
function lerUbl(x: No): Rascunho {
  const parte = (c: string): Parte => { const p = no(x, `${c}/Party`), v = um(p, 'PartyTaxScheme/CompanyID', 'PartyLegalEntity/CompanyID', 'PartyIdentification/ID', 'EndpointID'); return { nome: um(p, 'PartyLegalEntity/RegistrationName', 'PartyName/Name') ?? 'sem nome', doc: v, pais: txt(p, 'PostalAddress/Country/IdentificationCode') ?? undefined }; };
  const cred = x.n === 'CreditNote', m = no(x, 'LegalMonetaryTotal'), linhas = todos(x, cred ? 'CreditNoteLine' : 'InvoiceLine'), moedaDoc = txt(x, 'DocumentCurrencyCode') ?? 'EUR', iva = d(todos(x, 'TaxTotal').find((y) => no(y, 'TaxAmount')?.a.currencyID === moedaDoc) ?? null, 'TaxAmount'); // pode vir um segundo total de imposto, na moeda da contabilidade
  const n = nota({ formato: 'ubl', numero: txt(x, 'ID') ?? '', emissao: dataIso(txt(x, 'IssueDate')) ?? '', emissor: parte('AccountingSupplierParty'), tomador: parte('AccountingCustomerParty'), moeda: txt(x, 'DocumentCurrencyCode') ?? 'EUR', total: d(m, 'TaxInclusiveAmount') || d(m, 'PayableAmount'), liquido: d(m, 'PayableAmount'), credito: cred, impostos: { IVA: iva }, itens: linhas.map((l) => ({ nome: um(l, 'Item/Name', 'Item/Description') ?? 'item', qtd: qtd(um(l, 'InvoicedQuantity', 'CreditedQuantity')), unit: d(l, 'Price/PriceAmount'), total: d(l, 'LineExtensionAmount') })) });
  const s = n.itens.reduce((t, i) => t + i.total, 0), base = d(m, 'LineExtensionAmount'); if (m && !perto(s, base, n.itens.length)) falha(n.falhas, 'itens', `As linhas somam ${dinheiro(s, n.moeda)}, e a nota diz ${dinheiro(base, n.moeda)}.`);
  const sem = d(m, 'TaxExclusiveAmount'); if (txt(m, 'TaxInclusiveAmount') && !perto(sem + iva, n.total, 2)) falha(n.falhas, 'total', `Base mais imposto dá ${dinheiro(sem + iva, n.moeda)}, e o total diz ${dinheiro(n.total, n.moeda)}.`);
  const pg = d(m, 'TaxInclusiveAmount') - d(m, 'PrepaidAmount') + d(m, 'PayableRoundingAmount'); if (txt(m, 'TaxInclusiveAmount') && !perto(pg, n.liquido, 1)) falha(n.falhas, 'liquido', `O total menos o já pago dá ${dinheiro(pg, n.moeda)}, e a nota pede ${dinheiro(n.liquido, n.moeda)}.`);
  const venc = dataIso(um(x, 'DueDate', 'PaymentMeans/PaymentDueDate')); if (venc) n.parcelas.push({ numero: '1', venc, valor: n.liquido }); const ref = txt(x, 'PaymentMeans/PaymentID'); if (ref) n.ids.pagamento = ref; return n;
}
function lerCfdi(x: No): Rascunho {
  const a = x.a, e = no(x, 'Emisor'), r = no(x, 'Receptor'), imp = no(x, 'Impuestos'), tras = decimal(imp?.a.TotalImpuestosTrasladados) ?? 0, ret = decimal(imp?.a.TotalImpuestosRetenidos) ?? 0, uuid = acha(x, 'TimbreFiscalDigital')?.a.UUID;
  const n = nota({ formato: 'cfdi', numero: `${a.Serie ?? ''}${a.Folio ?? ''}` || (uuid?.slice(0, 8) ?? ''), serie: a.Serie, chave: uuid?.toUpperCase(), emissao: dataIso(a.Fecha) ?? '', emissor: { nome: e?.a.Nombre ?? 'sem nome', doc: e?.a.Rfc ?? null, pais: 'MX' }, tomador: { nome: r?.a.Nombre ?? 'sem nome', doc: r?.a.Rfc ?? null, pais: 'MX' }, moeda: a.Moneda === 'XXX' ? 'MXN' : (a.Moneda ?? 'MXN'), total: decimal(a.Total) ?? 0, impostos: { 'IVA e outros': tras, Retido: ret }, credito: a.TipoDeComprobante === 'E', itens: todos(no(x, 'Conceptos'), 'Concepto').map((c) => ({ nome: c.a.Descripcion ?? 'item', qtd: qtd(c.a.Cantidad), unit: decimal(c.a.ValorUnitario) ?? 0, total: decimal(c.a.Importe) ?? 0 })) });
  n.liquido = n.total; const sub = decimal(a.SubTotal) ?? 0, desc = decimal(a.Descuento) ?? 0, s = n.itens.reduce((t, i) => t + i.total, 0);
  if (!perto(s, sub, n.itens.length)) falha(n.falhas, 'itens', `Os conceitos somam ${dinheiro(s, n.moeda)}, e o subtotal diz ${dinheiro(sub, n.moeda)}.`);
  const locais = acha(x, 'ImpuestosLocales'), loc = (decimal(locais?.a.TotaldeTraslados) ?? 0) - (decimal(locais?.a.TotaldeRetenciones) ?? 0);
  if (!perto(sub - desc + tras - ret + loc, n.total, 2)) falha(n.falhas, 'total', `As contas dão ${dinheiro(sub - desc + tras - ret + loc, n.moeda)}, e o total diz ${dinheiro(n.total, n.moeda)}.`);
  if (uuid) n.ids.sat = uuid.toUpperCase(); else { n.situacao = 'sem-autorizacao'; falha(n.falhas, 'timbre', 'Falta o selo do SAT. Sem ele a nota mexicana não vale.', false); } return n;
}
function lerFattura(x: No): Rascunho[] {
  const h = no(x, 'FatturaElettronicaHeader'), parte = (c: string): Parte => { const a = no(h, `${c}/DatiAnagrafici`), i = no(a, 'IdFiscaleIVA'); return { nome: txt(a, 'Anagrafica/Denominazione') ?? ([txt(a, 'Anagrafica/Nome'), txt(a, 'Anagrafica/Cognome')].filter(Boolean).join(' ') || 'sem nome'), doc: i ? `${txt(i, 'IdPaese') ?? ''}${txt(i, 'IdCodice') ?? ''}` : txt(a, 'CodiceFiscale'), pais: txt(h, `${c}/Sede/Nazione`) ?? 'IT' }; };
  return todos(x, 'FatturaElettronicaBody').map((b) => {
    const g = no(b, 'DatiGenerali/DatiGeneraliDocumento'), bens = no(b, 'DatiBeniServizi'), res = todos(bens, 'DatiRiepilogo'), base = res.reduce((t, r) => t + d(r, 'ImponibileImporto'), 0), iva = res.reduce((t, r) => t + d(r, 'Imposta'), 0), dito = txt(g, 'ImportoTotaleDocumento');
    const n = nota({ formato: 'fatturapa', numero: txt(g, 'Numero') ?? '', emissao: dataIso(txt(g, 'Data')) ?? '', emissor: parte('CedentePrestatore'), tomador: parte('CessionarioCommittente'), moeda: txt(g, 'Divisa') ?? 'EUR', total: decimal(dito) ?? base + iva, impostos: { IVA: iva }, credito: txt(g, 'TipoDocumento') === 'TD04', itens: todos(bens, 'DettaglioLinee').map((l) => ({ nome: txt(l, 'Descrizione') ?? 'item', qtd: qtd(txt(l, 'Quantita')) || 1, unit: d(l, 'PrezzoUnitario'), total: d(l, 'PrezzoTotale') })), parcelas: todos(b, 'DatiPagamento').flatMap((p) => todos(p, 'DettaglioPagamento')).map((p, i) => ({ numero: String(i + 1), venc: dataIso(txt(p, 'DataScadenzaPagamento')) ?? '', valor: d(p, 'ImportoPagamento') })) });
    n.liquido = n.parcelas.reduce((t, p) => t + p.valor, 0) || n.total; n.parcelas = n.parcelas.filter((p) => p.venc);
    const s = n.itens.reduce((t, i) => t + i.total, 0); if (!perto(s, base, n.itens.length + 1)) falha(n.falhas, 'itens', `As linhas somam ${dinheiro(s, n.moeda)}, e a base diz ${dinheiro(base, n.moeda)}.`);
    const bollo = d(g, 'DatiBollo/ImportoBollo'); if (dito && ![0, bollo].some((e) => perto(base + iva + e, n.total, 2))) falha(n.falhas, 'total', `Base mais IVA dá ${dinheiro(base + iva, n.moeda)}, e o total diz ${dinheiro(n.total, n.moeda)}.`);
    const id = txt(h, 'DatiTrasmissione/ProgressivoInvio'); if (id) n.ids.sdi = id; return n;
  });
}

/* ---------- porta de entrada ---------- */
export function formatoDoXml(x: No): Formato {
  switch (x.n) {
    case 'nfeProc': case 'NFe': case 'enviNFe': { const m = txt(acha(x, 'infNFe'), 'ide/mod'); return m === '65' ? 'nfce' : 'nfe'; }
    case 'cteProc': case 'CTe': case 'cteOSProc': case 'CTeOS': return 'cte';
    case 'NFSe': return 'nfse';
    case 'CompNfse': case 'Nfse': case 'ConsultarNfseResposta': case 'ListaNfse': case 'GerarNfseResposta': case 'ConsultarNfseRpsResposta': case 'ConsultarLoteRpsResposta': return 'nfse-abrasf';
    case 'procEventoNFe': case 'evento': case 'envEvento': case 'procEventoCTe': case 'eventoCTe': case 'pedRegEvento': return 'evento';
    case 'Invoice': case 'CreditNote': case 'StandardBusinessDocument': return 'ubl';
    case 'Comprobante': return 'cfdi';
    case 'FatturaElettronica': return 'fatturapa';
    case 'retDistDFeInt': return 'sefaz-lote';
    case 'OFX': return 'ofx';
    default: return 'desconhecido';
  }
}
export function lerFiscal(x: No, formato: Formato): Lido {
  const r = lidoVazio(formato);
  if (formato === 'nfe' || formato === 'nfce') { const prot = acha(x, 'protNFe'); const l = x.n === 'enviNFe' ? todos(x, 'NFe') : [x.n === 'NFe' ? x : no(x, 'NFe')!]; for (const n of l) { const i = no(n, 'infNFe'); if (i) r.notas.push(lerNfe(i, prot)); } }
  else if (formato === 'cte') { const i = acha(x, 'infCte'); if (i) r.notas.push(lerCte(i, acha(x, 'protCTe'))); }
  else if (formato === 'nfse') { const i = no(x, 'infNFSe'); if (i) r.notas.push(lerNfse(i)); }
  else if (formato === 'nfse-abrasf') { const v = (y: No) => { const i = acha(y, 'InfNfse'); if (i) r.notas.push(lerAbrasf(i, !!acha(y, 'NfseCancelamento'))); }; const comps: No[] = []; const anda = (y: No) => { if (y.n === 'CompNfse' || (y.n === 'Nfse' && y === x)) comps.push(y); else y.f.forEach(anda); }; anda(x); comps.forEach(v); }
  else if (formato === 'evento') { const l = x.n === 'envEvento' ? todos(x, 'evento') : [x]; r.eventos.push(...l.map(lerEvento)); }
  else if (formato === 'ubl') { const i = x.n === 'StandardBusinessDocument' ? (acha(x, 'Invoice') ?? acha(x, 'CreditNote')) : x; if (i) r.notas.push(lerUbl(i)); }
  else if (formato === 'cfdi') r.notas.push(lerCfdi(x));
  else if (formato === 'fatturapa') r.notas.push(...lerFattura(x));
  return r;
}
