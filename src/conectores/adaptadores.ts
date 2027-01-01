/** Seis adaptadores. Cada um segue a documentação pública lida em 01/01/2027. O que a documentação não diz está anotado como suposição. */
import { centavos, dataIso, documento, mostraData, somaDias } from '../nucleo/basico.ts';
import { lidoVazio, Recusa, type Lido } from '../nucleo/tipos.ts';
import { lerHistorico } from '../ler/banco.ts';
import { formatoDoXml, lerFiscal } from '../ler/fiscal.ts';
import { lerXml } from '../ler/xml.ts';
import { b64, Cliente, type Conector, type Contexto } from './base.ts';

const HOJE = '2027-01-01', json = { 'content-type': 'application/json' }, um = (v: unknown) => (v === null || v === undefined ? '' : String(v)), lote = (o: Partial<Lido>): Lido => ({ ...lidoVazio('desconhecido'), ...o }), reais = (v: unknown) => (typeof v === 'number' ? Math.round(v * 100) : centavos(v, '.')) ?? 0;
const pago = (o: Partial<Lido['pagamentos'][number]>): Lido['pagamentos'][number] => ({ classe: 'pagamento', data: '', valor: 0, direcao: 'receber', forma: null, nome: null, doc: null, codigo: null, texto: '', conta: '', ids: {}, ...o });
const cobra = (o: Partial<Lido['cobrancas'][number]>): Lido['cobrancas'][number] => ({ classe: 'cobranca', numero: '', cliente: { nome: '', doc: null }, valor: 0, vencimento: '', forma: null, codigo: null, direcao: 'receber', ids: {}, ...o });
const limpo = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v));

/* ---------- Omie: tudo é POST, e a chave vai no corpo ---------- */
export const omie: Conector = {
  id: 'omie', nome: 'Omie', familia: 'gestao', doc: 'https://ajuda.omie.com.br/pt-BR/collections/3045828-apis-e-webhooks', consultadoEm: HOJE, producao: 'https://app.omie.com.br/api/v1', teste: null, ritmo: 250,
  credenciais: [{ id: 'app_key', rotulo: 'App Key', onde: 'Omie, em Configurações, Resumo do aplicativo', exemplo: '38333295000' }, { id: 'app_secret', rotulo: 'App Secret', onde: 'No mesmo lugar', segredo: true }], traz: ['Contas a receber', 'Clientes e documentos'], manda: ['Baixa da conta, com o número do registro na trilha'],
  async testar(x) { const j = await chamaOmie(new Cliente(omie, x), '/geral/clientes/', 'ListarClientes', { pagina: 1, registros_por_pagina: 1 }); return `${um(j.total_de_registros)} clientes encontrados`; },
  async *puxar(x, p) {
    const c = new Cliente(omie, x), cli = new Map<string, any>(); for (let n = 1, t = 1; n <= t; n++) { const j = await chamaOmie(c, '/geral/clientes/', 'ListarClientes', { pagina: n, registros_por_pagina: 100 }); t = j.total_de_paginas ?? 1; for (const k of j.clientes_cadastro ?? []) cli.set(um(k.codigo_cliente_omie), k); }
    for (let n = Number(p.marca ?? 1), t = n; n <= t; n++) {
      const j = await chamaOmie(c, '/financas/contareceber/', 'ListarContasReceber', { pagina: n, registros_por_pagina: 100, filtrar_por_data_de: mostraData(p.de), filtrar_por_data_ate: mostraData(p.ate) }); t = j.total_de_paginas ?? 1;
      yield { total: j.total_de_registros, marca: n < t ? String(n + 1) : null, lido: lote({ cobrancas: (j.conta_receber_cadastro ?? []).filter((k: any) => k.status_titulo !== 'CANCELADO').map((k: any) => { const e = cli.get(um(k.codigo_cliente_fornecedor)); return cobra({ numero: um(k.numero_documento_fiscal || k.codigo_lancamento_integracao), notaNumero: um(k.numero_documento_fiscal).replace(/^0+/, '') || undefined, cliente: { nome: e?.razao_social ?? `Cliente ${k.codigo_cliente_fornecedor}`, doc: documento(e?.cnpj_cpf) }, valor: reais(k.valor_documento), vencimento: dataIso(k.data_vencimento) ?? '', ids: limpo({ erp: um(k.codigo_lancamento_omie), integracao: um(k.codigo_lancamento_integracao) }) }); }) }) };
    }
  },
  async mandarBaixa(x, b) { const j = await chamaOmie(new Cliente(omie, x), '/financas/contareceber/', 'LancarRecebimento', { codigo_lancamento: Number(b.idErp), codigo_baixa_integracao: b.id, codigo_conta_corrente: Number(b.conta ?? 0), valor: b.valor / 100, data: mostraData(b.data), observacao: b.texto }); return um(j.codigo_baixa); },
};
async function chamaOmie(c: Cliente, caminho: string, call: string, param: unknown) {
  const { app_key, app_secret } = c.x.credencial, { j, r } = await c.json('POST', caminho, { corpo: JSON.stringify({ call, app_key, app_secret, param: [param] }), cabecalhos: () => json, aceita: [425, 406], recado: (t) => t.includes('faultstring') });
  if (r.status === 425) throw new Recusa('425', 'A Omie bloqueou esta chave por 30 minutos, depois de dez pedidos com erro.', 'Espere meia hora antes de tentar de novo.'); if (r.status === 406) throw new Recusa('406', 'O plano da Omie não inclui a API.', 'Contrate o adicional de API na Omie.');
  if (j?.faultstring) { const f = um(j.faultstring); if (/não existem registros/i.test(f)) return {}; if (/redundante/i.test(f)) { await c.x.dormir(60_000); return chamaOmie(c, caminho, call, param); } if (/app_key|chave/i.test(f)) throw new Recusa('401', 'A Omie não aceitou a App Key.', 'Confira as duas chaves no resumo do aplicativo.'); throw new Recusa('omie', `A Omie respondeu: ${f.slice(0, 160)}`, 'Confira o cadastro na Omie.'); } // faultstring: formato de uso conhecido, que a central de ajuda não descreve
  return j;
}

/* ---------- Olist Tiny v3 ---------- */
const TINY_AUTH = 'https://accounts.tiny.com.br/realms/tiny/protocol/openid-connect/token';
export const olist: Conector = {
  id: 'olist', nome: 'Olist Tiny', familia: 'gestao', doc: 'https://api-docs.erp.olist.com/documentacao/comecando/autenticacao', consultadoEm: HOJE, producao: 'https://api.tiny.com.br/public-api/v3', teste: null, ritmo: 500,
  credenciais: [{ id: 'client_id', rotulo: 'Client ID', onde: 'Olist, em Configurações, Aplicativos' }, { id: 'client_secret', rotulo: 'Client Secret', onde: 'No mesmo lugar', segredo: true }, { id: 'refresh_token', rotulo: 'Autorização', onde: 'Vem sozinha quando você autoriza na tela do Olist', segredo: true }], traz: ['Contas a receber, com cliente e documento'], manda: ['Baixa da conta'],
  async renovar(x) { const t = await new Cliente(olist, x).json('POST', x.credencial.token_url ?? TINY_AUTH, { livre: true, corpo: new URLSearchParams({ grant_type: 'refresh_token', client_id: x.credencial.client_id, client_secret: x.credencial.client_secret, refresh_token: x.credencial.refresh_token }), aceita: [400] }); if (!t.j?.access_token) throw new Recusa('401', 'A autorização do Olist venceu. Ela dura um dia sem uso.', 'Autorize de novo na tela do Olist.'); Object.assign(x.credencial, { access_token: t.j.access_token, refresh_token: t.j.refresh_token ?? x.credencial.refresh_token }); x.guardar?.(x.credencial); },
  async testar(x) { const { j } = await new Cliente(olist, x).json('GET', '/contas-receber?limit=1', { cabecalhos: () => portador(x) }); return `${j.paginacao?.total ?? 0} contas encontradas`; },
  async *puxar(x, p) {
    const c = new Cliente(olist, x); for (let o = Number(p.marca ?? 0); ; ) { const { j } = await c.json('GET', `/contas-receber?dataInicialVencimento=${p.de}&dataFinalVencimento=${p.ate}&limit=100&offset=${o}`, { cabecalhos: () => portador(x) }); const l = j.itens ?? [], fim = o + l.length >= (j.paginacao?.total ?? 0) || !l.length; o += l.length;
      yield { total: j.paginacao?.total, marca: fim ? null : String(o), lido: lote({ cobrancas: l.filter((k: any) => k.situacao !== 'cancelada').map((k: any) => cobra({ numero: um(k.numeroDocumento), notaNumero: um(k.numeroDocumento).replace(/\D.*$/, '').replace(/^0+/, '') || undefined, cliente: { nome: k.cliente?.nome ?? '', doc: documento(k.cliente?.cpfCnpj) }, valor: reais(k.valor), vencimento: dataIso(k.dataVencimento) ?? '', codigo: um(k.numeroBanco) || null, ids: limpo({ erp: um(k.id), nossoNumero: um(k.numeroBanco) }) })) }) }; if (fim) return; }
  },
  async mandarBaixa(x, b) { await new Cliente(olist, x).chamar('POST', `/contas-receber/${b.idErp}/baixar`, { corpo: JSON.stringify({ data: mostraData(b.data), valorPago: b.valor / 100, historico: `${b.texto} (${b.id})` }), cabecalhos: () => ({ ...json, ...portador(x) }) }); return b.idErp; },
};
const portador = (x: Contexto) => ({ authorization: `Bearer ${x.credencial.access_token ?? ''}` });

/* ---------- Focus NFe: notas que emitiram contra o seu CNPJ ---------- */
export const focus: Conector = {
  id: 'focus', nome: 'Focus NFe', familia: 'nota', doc: 'https://doc.focusnfe.com.br/reference/consultar_nfes_recebidas', consultadoEm: HOJE, producao: 'https://api.focusnfe.com.br', teste: 'https://homologacao.focusnfe.com.br', ritmo: 600,
  credenciais: [{ id: 'token', rotulo: 'Token da empresa', onde: 'Painel da Focus, na página da empresa', segredo: true }], traz: ['NF-e recebidas, com o XML inteiro', 'Cancelamentos e cartas de correção'], manda: [],
  async testar(x) { const r = await new Cliente(focus, x).chamar('GET', `/v2/nfes_recebidas?cnpj=${x.credencial.cnpj ?? ''}`, { cabecalhos: () => basico(x) }); return `${r.headers.get('x-total-count') ?? 0} notas recebidas`; },
  async *puxar(x, p) {
    const c = new Cliente(focus, x); let v = p.marca ?? '0'; for (;;) {
      const { j, r } = await c.json<any[]>('GET', `/v2/nfes_recebidas?cnpj=${p.empresa}&versao=${v}`, { cabecalhos: () => basico(x) }); if (!j?.length) return; const l = lote({ formato: 'nfe' });
      for (const n of j) { if (!n.nfe_completa) { l.avisos.push(`A nota ${um(n.chave_nfe).slice(25, 34).replace(/^0+/, '')} só tem resumo. Falta dar ciência para baixar o XML.`); continue; } const y = await c.chamar('GET', `/v2/nfes_recebidas/${n.chave_nfe}.xml`, { cabecalhos: () => basico(x), aceita: [404] }); if (y.status === 404) { l.avisos.push(`O XML da nota ${n.chave_nfe} ainda não está pronto.`); continue; } const z = lerXml(new Uint8Array(await y.arrayBuffer())), k = lerFiscal(z, formatoDoXml(z)); for (const q of k.notas) q.ids.focus = um(n.versao); l.notas.push(...k.notas);
        if (n.situacao === 'cancelada') l.eventos.push({ tipo: 'cancelamento', chave: n.chave_nfe, quando: um(n.data_cancelamento), seq: 1, texto: um(n.justificativa_cancelamento), aceito: true, codigo: '110111' }); if (n.carta_correcao) l.eventos.push({ tipo: 'carta', chave: n.chave_nfe, quando: um(n.data_carta_correcao), seq: Number(n.numero_carta_correcao) || 1, texto: n.carta_correcao, aceito: true, codigo: '110110' }); }
      v = r.headers.get('x-max-version') ?? um(Math.max(...j.map((n) => n.versao))); yield { lido: l, marca: v, total: Number(r.headers.get('x-total-count')) || undefined }; if (j.length < 100) return;
    }
  },
};
const basico = (x: Contexto) => ({ authorization: `Basic ${b64(`${x.credencial.token}:`)}` });

/* ---------- API Pix, padrão do Banco Central, versão 2.11.0. Ela não diz quem pagou: a ligação é pelo txid ---------- */
export const pix: Conector = {
  id: 'pix', nome: 'API Pix', familia: 'banco', doc: 'https://github.com/bacen/pix-api', consultadoEm: HOJE, producao: 'https://pix.example.com/api', teste: 'https://pix-h.example.com/api', ritmo: 200,
  credenciais: [{ id: 'client_id', rotulo: 'Client ID', onde: 'Painel de desenvolvedor do seu banco' }, { id: 'client_secret', rotulo: 'Client Secret', onde: 'No mesmo lugar', segredo: true }, { id: 'certificado', rotulo: 'Certificado do banco', onde: 'O banco gera. Ele fica no servidor, nunca no navegador', segredo: true }], traz: ['Cada Pix recebido, com identificador, código da cobrança e horário'], manda: [],
  async renovar(x) { const t = await new Cliente(pix, x).json('POST', x.credencial.token_url ?? `${x.base.replace(/\/api$/, '')}/oauth/token`, { livre: true, corpo: new URLSearchParams({ grant_type: 'client_credentials', scope: 'pix.read' }), cabecalhos: () => ({ authorization: `Basic ${b64(`${x.credencial.client_id}:${x.credencial.client_secret}`)}` }), aceita: [400, 401] }); if (!t.j?.access_token) throw new Recusa('401', 'O banco não aceitou a credencial do Pix.', 'Confira o Client ID, o Secret e se o certificado é o mesmo.'); x.credencial.access_token = t.j.access_token; },
  async testar(x) { const d = new Date(x.agora()).toISOString().slice(0, 10); const { j } = await new Cliente(pix, x).json('GET', `/pix?inicio=${somaDias(d, -1)}T00:00:00Z&fim=${d}T00:00:00Z`, { cabecalhos: () => portador(x) }); return `${j.parametros.paginacao.quantidadeTotalDeItens} Pix no último dia`; },
  async *puxar(x, p) {
    const c = new Cliente(pix, x); for (let n = Number(p.marca ?? 0), t = n + 1; n < t; n++) { const { j } = await c.json('GET', `/pix?inicio=${p.de}T00:00:00-03:00&fim=${p.ate}T23:59:59-03:00&paginacao.paginaAtual=${n}&paginacao.itensPorPagina=100`.replace(/-03:00/g, '-03%3A00'), { cabecalhos: () => portador(x) }); const g = j.parametros.paginacao; t = g.quantidadeDePaginas;
      yield { total: g.quantidadeTotalDeItens, marca: n + 1 < t ? String(n + 1) : null, lido: lote({ pagamentos: (j.pix ?? []).map((k: any) => pago({ data: diaBr(k.horario), valor: reais(k.valor), forma: 'pix', nome: k.pagador?.nome ?? null, doc: documento(k.pagador?.cnpj ?? k.pagador?.cpf), codigo: k.txid ?? null, texto: ['Pix recebido', k.pagador?.nome, k.infoPagador].filter(Boolean).join(' '), conta: 'pix', ids: limpo({ banco: um(k.endToEndId), txid: um(k.txid) }) })) }) }; }
  },
};
/** O banco manda em UTC. Um Pix das 22h do dia 31 não pode cair no mês seguinte. */
const diaBr = (iso: string) => new Date(Date.parse(iso) - 3 * 36e5).toISOString().slice(0, 10);

/* ---------- Pluggy: Open Finance ---------- */
export const pluggy: Conector = {
  id: 'pluggy', nome: 'Pluggy', familia: 'banco', doc: 'https://v2.docs.pluggy.ai/en/docs/reference/authentication', consultadoEm: HOJE, producao: 'https://api.pluggy.ai', teste: 'https://api.pluggy.ai', ritmo: 170,
  credenciais: [{ id: 'clientId', rotulo: 'Client ID', onde: 'Painel da Pluggy, em Aplicações' }, { id: 'clientSecret', rotulo: 'Client Secret', onde: 'No mesmo lugar. Vence em 180 dias', segredo: true }, { id: 'accountId', rotulo: 'Conta', onde: 'Você escolhe depois de autorizar o banco' }], traz: ['Extrato da conta, por Open Finance', 'Documento de quem pagou, quando o banco informa'], manda: [],
  async renovar(x) { const t = await new Cliente(pluggy, x).json('POST', '/auth', { livre: true, corpo: JSON.stringify({ clientId: x.credencial.clientId, clientSecret: x.credencial.clientSecret }), cabecalhos: () => json, aceita: [401, 403] }); if (!t.j?.apiKey) { const k = um(t.j?.code ?? t.j?.codeDescription); throw new Recusa('401', k.includes('EXPIRED') ? 'O Client Secret da Pluggy venceu. Ele dura 180 dias.' : 'A Pluggy não aceitou a credencial.', 'Gere outro no painel da Pluggy.'); } x.credencial.apiKey = t.j.apiKey; },
  async testar(x) { const { j } = await new Cliente(pluggy, x).json('GET', `/v2/transactions?accountId=${x.credencial.accountId}`, { cabecalhos: () => chaveP(x) }); return `${j.results.length} lançamentos na primeira página`; },
  async *puxar(x, p) {
    const c = new Cliente(pluggy, x); let q: string | null = p.marca ?? `?accountId=${x.credencial.accountId}&dateFrom=${p.de}&dateTo=${p.ate}`; while (q) { const { j }: { j: any } = await c.json('GET', `/v2/transactions${q}`, { cabecalhos: () => chaveP(x) }); q = j.next ?? null;
      yield { marca: q, lido: lote({ pagamentos: j.results.filter((k: any) => k.status !== 'PENDING' && k.amount).map((k: any) => { const h = lerHistorico(k.descriptionRaw ?? k.description ?? ''), o = k.amount > 0 ? k.paymentData?.payer : k.paymentData?.receiver; return pago({ data: um(k.date).slice(0, 10), valor: Math.round(Math.abs(k.amount) * 100), direcao: k.amount > 0 ? 'receber' : 'pagar', forma: k.paymentData?.paymentMethod === 'PIX' ? 'pix' : h.forma, nome: o?.name ?? h.nome, doc: documento(o?.documentNumber?.value) ?? h.doc, texto: k.descriptionRaw ?? k.description, conta: um(k.accountId), ids: limpo({ banco: um(k.id), origem: um(k.providerId ?? k.providerCode) }) }); }) }) }; }
  },
};
const chaveP = (x: Contexto) => ({ 'x-api-key': x.credencial.apiKey ?? '' });

/* ---------- Stripe ---------- */
export const stripe: Conector = {
  id: 'stripe', nome: 'Stripe', familia: 'mundo', doc: 'https://docs.stripe.com/api/balance_transactions/list', consultadoEm: HOJE, producao: 'https://api.stripe.com', teste: 'https://api.stripe.com', ritmo: 45,
  credenciais: [{ id: 'chave', rotulo: 'Chave restrita de leitura', onde: 'Stripe, em Developers, API keys. A de teste começa por rk_test_', segredo: true }], traz: ['Cada cobrança recebida, com a taxa e o líquido'], manda: ['Número do registro na trilha, guardado na cobrança'],
  async testar(x) { const { j } = await new Cliente(stripe, x).json('GET', '/v1/balance_transactions?limit=1', { cabecalhos: () => chaveS(x) }); return j.data.length ? 'Conta com movimento' : 'Conta sem movimento'; },
  async *puxar(x, p) {
    const c = new Cliente(stripe, x), u = (d: string) => Math.floor(Date.parse(`${d}T03:00:00Z`) / 1000); let de = p.marca ?? ''; for (;;) { const { j } = await c.json('GET', `/v1/balance_transactions?limit=100&created[gte]=${u(p.de)}&created[lt]=${u(somaDias(p.ate, 1))}${de ? `&starting_after=${de}` : ''}`, { cabecalhos: () => chaveS(x) }); de = j.data.at(-1)?.id ?? de;
      yield { marca: j.has_more ? de : null, lido: lote({ avisos: j.data.some((k: any) => k.currency !== 'brl') ? ['Há valores em outra moeda. Eles ficaram de fora até você dizer o câmbio.'] : [], pagamentos: j.data.filter((k: any) => ['charge', 'payment'].includes(k.type) && k.currency === 'brl').map((k: any) => pago({ data: diaBr(new Date(k.created * 1000).toISOString()), valor: k.net, bruto: k.amount, tarifa: k.fee, forma: 'cartao', codigo: /\b[A-Z]{2,4}\d{4,}\b/.exec(um(k.description))?.[0] ?? null, texto: um(k.description) || 'Cobrança Stripe', conta: 'stripe', ids: limpo({ banco: k.id, cobranca: um(k.source) }) })) }) }; if (!j.has_more) return; }
  },
  async mandarBaixa(x, b) { const { j } = await new Cliente(stripe, x).json('POST', `/v1/charges/${b.idErp}`, { corpo: new URLSearchParams({ 'metadata[fechamento]': b.id }), cabecalhos: () => ({ ...chaveS(x), 'idempotency-key': `fechamento-${b.id}` }) }); return j.id; },
};
const chaveS = (x: Contexto) => ({ authorization: `Bearer ${x.credencial.chave}` });
export const CONECTORES: Conector[] = [omie, olist, focus, pix, pluggy, stripe];
