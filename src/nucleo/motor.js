/**
 * FECHAMENTO: o motor. Puro, sem tela e sem rede. Dinheiro sempre em centavos inteiros.
 *
 * gerarMes  monta um mês com erros plantados e a verdade de cada pagamento (só a medição lê a verdade)
 * conciliar  1) confere as notas  2) regra exata dá baixa  3) semelhança com custo ótimo sugere  4) o resto é da pessoa
 */
import { PESOS, LIMIAR } from './pesos.js';

/* ---------- sorteio ---------- */
export function sorteio(s) {
  let a = s >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.de = (l) => l[Math.floor(r() * l.length)];
  r.entre = (x, y) => x + Math.floor(r() * (y - x + 1));
  r.pct = (p) => r() < p;
  r.embaralha = (l) => {
    const v = [...l];
    for (let i = v.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [v[i], v[j]] = [v[j], v[i]];
    }
    return v;
  };
  return r;
}

/* ---------- CNPJ, inclusive o alfanumérico ----------
   Regra da Receita e do Serpro: cada caractere vale o código ASCII menos 48 (0 a 9 valem 0 a 9, A vale 17, Z vale 42),
   pesos de 2 a 9 da direita para a esquerda, módulo 11. Resto 0 ou 1 dá dígito 0. Os dois dígitos finais são sempre números. */
export const limpaCnpj = (s) =>
  String(s ?? '')
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '');
export function digitosCnpj(base) {
  let b = limpaCnpj(base).slice(0, 12),
    fim = '';
  for (let k = 0; k < 2; k++) {
    let soma = 0,
      peso = 2;
    for (let i = b.length - 1; i >= 0; i--) {
      soma += (b.charCodeAt(i) - 48) * peso;
      peso = peso === 9 ? 2 : peso + 1;
    }
    const r = soma % 11,
      d = r < 2 ? 0 : 11 - r;
    b += d;
    fim += d;
  }
  return fim;
}
export function cnpjValido(s) {
  const c = limpaCnpj(s);
  return /^[0-9A-Z]{12}[0-9]{2}$/.test(c) && !/^(.)\1+$/.test(c) && digitosCnpj(c) === c.slice(12);
}
export const mostraCnpj = (s) => {
  const c = limpaCnpj(s);
  return c.length === 14 ? `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}/${c.slice(8, 12)}-${c.slice(12)}` : c;
};
const fazCnpj = (raiz) => {
  const b = `${raiz}0001`;
  return b + digitosCnpj(b);
};
export const reais = (c) => `R$\u00a0${(c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const MES = { nome: 'dezembro', num: 12, ano: 2026, dias: 31 };
export const data = (d) => (d > MES.dias ? `${String(d - MES.dias).padStart(2, '0')}/01` : `${String(d).padStart(2, '0')}/${MES.num}`);

/* ---------- elenco, tudo inventado. Raízes 98 e ZZ não pertencem a empresas conhecidas ---------- */
export const EMPRESA = { nome: 'Chave de Fenda Serviços', cnpj: fazCnpj('98100200') };
const C = (id, razao, contato, raiz, grupo) => ({ id, razao, contato, cnpj: fazCnpj(raiz), grupo });
export const CLIENTES = [
  C('c1', 'Padaria Trigo Manso', 'Rosana Meireles Duarte', '98214077'),
  C('c2', 'Clínica Passo Leve', 'Otávio Brandt Lemos', 'ZZ4K7B21'),
  C('c3', 'Escola Pé de Moleque', 'Ivone Sardinha Prado', '98330512'),
  C('c4', 'Hotel Serra Mansa', 'Júlio Cesário Pontes', '98471036', 'serra'),
  C('c5', 'Pousada Serra Mansa', 'Júlio Cesário Pontes', '98471999', 'serra'),
  C('c6', 'Livraria Página Torta', 'Benedita Alencastro', '98502248'),
  C('c7', 'Academia Fôlego Novo', 'Wagner Tibúrcio Reis', 'ZZ9M3H80'),
  C('c8', 'Pet Shop Focinho Molhado', 'Carina Lobato Neves', '98618853'),
  C('c9', 'Restaurante Panela Funda', 'Agenor Vilhena Costa', '98725510'),
  C('c10', 'Gráfica Tinta Seca', 'Dalva Quintão Moraes', '98733904'),
  C('c11', 'Ótica Olho Torto', 'Renato Bittar Salles', 'ZZB2X6T5'),
  C('c12', 'Lavanderia Bolha Azul', 'Noêmia Falcão Rocha', '98840127'),
  C('c13', 'Construtora Prumo Certo', 'Hélio Tavares Brum', '98851476', 'prumo'),
  C('c14', 'Locadora Prumo Certo', 'Hélio Tavares Brum', '98851999', 'prumo'),
  C('c15', 'Sorveteria Duas Bolas', 'Marli Peçanha Couto', '98902315'),
  C('c16', 'Auto Peças Parafuso Solto', 'Ednaldo Furtado Maia', '98914460'),
  C('c17', 'Móveis Quina Viva', 'Sueli Arantes Pires', 'ZZ7P1R34'),
  C('c18', 'Transportes Volta Curta', 'Clóvis Andrade Nery', '98967702'),
  C('c19', 'Café Coador de Pano', 'Lúcia Portela Simas', '98970881'),
  C('c20', 'Ateliê Linha Solta', 'Teresa Gouveia Aguiar', '98983329'),
  C('c21', 'Imobiliária Porta Amarela', 'Sérgio Camargo Vidal', 'ZZ5D8W62'),
  C('c22', 'Floricultura Vaso Cheio', 'Regina Salgado Motta', '98990054'),
  C('c23', 'Farmácia Gota Certa', 'Paulo Drummond Eiras', '98995571'),
  C('c24', 'Teatro Cortina Curta', 'Amélia Rangel Torres', '98997716'),
];
export const cliente = (id) => CLIENTES.find((c) => c.id === id);
const SERVICOS = [
  ['Troca de lâmpadas', 4200],
  ['Visita técnica', 18000],
  ['Limpeza de calha', 27500],
  ['Pintura de parede', 36000],
  ['Conserto de porta', 21000],
  ['Instalação de tomada', 9500],
  ['Revisão elétrica', 42000],
  ['Vedação de janela', 13000],
  ['Montagem de estante', 16500],
];
const PLANOS = [49000, 89000, 129000];
export const ISS = 5;
export const TAXA = { cartao: 299, app: 1200 }; // em centésimos de por cento
export const FORMAS = { pix: 'Pix', boleto: 'Boleto', cartao: 'Cartão', app: 'Aplicativo' };
export const taxaDe = (v, forma) => (TAXA[forma] ? Math.round((v * TAXA[forma]) / 10000) : 0);
/** Contrato: multa de 2% mais 1% ao mês, proporcional aos dias. */
export const jurosDe = (v, dias) => (dias > 0 ? Math.round(v * 0.02) + Math.round((v * 0.01 * dias) / 30) : 0);

/* ---------- gerador ---------- */
const SIMPLES = (s) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
function nomeNoBanco(r, cli, jeito) {
  const t = SIMPLES(cli.razao).split(' '),
    g = SIMPLES(cli.contato).split(' ');
  if (jeito === 'cheio') return t.join(' ').slice(0, 24);
  if (jeito === 'abrev')
    return t
      .map((p, i) => (i === t.length - 1 ? p : p.slice(0, r.entre(3, 4))))
      .join(' ')
      .slice(0, 20);
  if (jeito === 'dono') return g.map((p, i) => (i === 0 || i === g.length - 1 ? p : p[0])).join(' ');
  if (jeito === 'donoAbrev') return `${g[0][0]} ${g[1].slice(0, 5)} ${g.at(-1)[0]}`;
  return r.de(['MARCELO A PINTO', 'JOANA R SILVEIRA', 'F CARDOSO NETO', 'ANTONIA BELMIRO', 'IGOR S PACHECO']);
}
const mascara = (c) => `***${c.slice(3, 9)}***`;
/** Situações que o sorteio planta, com a chance de cada uma por cobrança. */
const CHANCES = [
  ['parcial', 0.045],
  ['dobro', 0.035],
  ['repetida', 0.03],
  ['cnpjTrocado', 0.025],
  ['soma', 0.015],
  ['imposto', 0.012],
  ['juros', 0.07],
  ['jurosTorto', 0.025],
  ['taxaTorta', 0.025],
  ['grupo', 0.03],
  ['agrupado', 0.035],
  ['codigoVelho', 0.02],
  ['semPagar', 0.05],
  ['terceiro', 0.02],
];
export function gerarMes(semente, plano) {
  const r = sorteio(semente * 7919 + 13);
  const n = plano ? plano.length : r.entre(18, 40);
  const cob = [],
    nota = [],
    pag = [],
    erros = [];
  let num = 1030 + r.entre(0, 9);
  const idDe = (f, k) => `${{ pix: 'TX', boleto: 'NN', cartao: 'NSU', app: 'PED' }[f]}${k}${r.entre(10, 99)}`;
  const novaCob = (o = {}) => {
    const cli = o.cli ?? r.de(CLIENTES);
    const forma = o.forma ?? (r.pct(0.45) ? 'pix' : r.pct(0.45) ? 'boleto' : r.pct(0.5) ? 'cartao' : 'app');
    let itens;
    if (o.itens) itens = o.itens.map((i) => ({ ...i }));
    else if (o.valor || r.pct(0.4)) itens = [{ nome: 'Plano mensal', qtd: 1, unit: o.valor ?? r.de(PLANOS) }];
    else
      itens = r
        .embaralha(SERVICOS)
        .slice(0, r.entre(1, 3))
        .map(([nome, p]) => ({ nome, qtd: r.entre(1, 6), unit: p + r.entre(0, 30) * 50 }));
    const valor = itens.reduce((s, i) => s + i.qtd * i.unit, 0);
    num++;
    const venc = o.venc ?? r.entre(4, 27);
    const c = { id: `cob${cob.length + 1}`, cli: cli.id, cnpj: cli.cnpj, valor, venc, forma, codigo: idDe(forma, num), num };
    cob.push(c);
    nota.push({
      id: `nota${nota.length + 1}`,
      num,
      emissao: Math.max(1, venc - r.entre(3, 9)),
      cliente: cli.razao,
      cnpj: cli.cnpj,
      itens,
      aliq: ISS,
      iss: Math.round((valor * ISS) / 100),
      total: valor,
      venc,
    });
    return c;
  };
  const novoPag = (c, o = {}) => {
    const cli = o.pagador ?? cliente(c.cli),
      forma = c.forma;
    const dia = Math.min(MES.dias, Math.max(2, o.dia ?? c.venc + r.entre(-4, 1)));
    const jeito = o.jeito ?? (r.pct(0.4) ? 'cheio' : r.pct(0.55) ? 'abrev' : r.pct(0.6) ? 'dono' : 'donoAbrev');
    const comCodigo = o.codigo === undefined ? r.pct({ pix: 0.55, boleto: 0.93, cartao: 0.8, app: 0.85 }[forma]) : o.codigo;
    const codigo = comCodigo === true ? c.codigo : comCodigo || null;
    let nome = null,
      doc = null;
    if (forma === 'pix') {
      nome = nomeNoBanco(r, cli, jeito);
      const d = o.doc ?? (jeito === 'outro' ? 'nada' : r.pct(0.5) ? 'cheio' : r.pct(0.5) ? 'parte' : 'nada');
      doc = d === 'cheio' ? cli.cnpj : d === 'parte' ? mascara(cli.cnpj) : null;
    } else if (forma === 'boleto' && !codigo) nome = nomeNoBanco(r, cli, 'abrev');
    const valor = o.valor ?? c.valor - taxaDe(c.valor, forma);
    const p = {
      id: '',
      dia,
      valor,
      forma,
      nome,
      doc,
      codigo,
      texto: [{ pix: 'PIX', boleto: 'BOLETO', cartao: 'CARTAO', app: 'REPASSE CONSERTAI' }[forma], nome, codigo].filter(Boolean).join(' '),
      verdade: { cobs: [c.id], tipo: o.tipo ?? 'normal' },
    };
    pag.push(p);
    return p;
  };
  const planta = (tipo, ref) => erros.push({ tipo, ...ref });
  for (let i = 0; i < n; i++) {
    let s = plano?.[i];
    if (!s) {
      let x = r();
      s = { s: 'normal' };
      for (const [k, p] of CHANCES) {
        if ((x -= p) < 0) {
          s = { s: k };
          break;
        }
      }
    }
    const o = s.o ?? {},
      po = s.p ?? {};
    if (o.c) o.cli = cliente(o.c);
    if (s.s === 'grupo' && !o.cli) o.cli = r.de(CLIENTES.filter((c) => c.grupo));
    if (['grupo', 'terceiro', 'agrupado', 'codigoVelho'].includes(s.s)) o.forma ??= 'pix';
    if (s.s === 'taxaTorta') o.forma ??= r.de(['cartao', 'app']);
    if (s.s === 'juros' || s.s === 'jurosTorto') {
      o.forma ??= r.de(['pix', 'boleto']);
      o.venc ??= r.entre(4, 20);
    }
    const c = novaCob(o),
      nt = nota.at(-1),
      cli = cliente(c.cli);
    if (s.s === 'normal') novoPag(c, po);
    if (s.s === 'parcial') {
      const p = novoPag(c, {
        ...po,
        tipo: 'parcial',
        valor: po.valor ?? Math.max(5000, Math.round((c.valor * r.entre(30, 80)) / 100 / 5000) * 5000),
      });
      if (p.valor >= c.valor) {
        p.valor = Math.round(c.valor / 2);
      }
      planta('parcial', { pag: p, cob: c.id });
    }
    if (s.s === 'dobro') {
      const p = novoPag(c, po);
      const q = { ...p, dia: Math.min(MES.dias, p.dia + r.entre(0, 3)), verdade: { cobs: [], tipo: 'dobro' } };
      pag.push(q);
      planta('dobro', { pag: q });
    }
    if (s.s === 'repetida') {
      novoPag(c, po);
      num++;
      nota.push({ ...nt, id: `nota${nota.length + 1}`, num, itens: nt.itens.map((x) => ({ ...x })), emissao: nt.emissao + r.entre(0, 2) });
      planta('repetida', { nota: nota.at(-1).id });
    }
    if (s.s === 'cnpjTrocado') {
      novoPag(c, po);
      const outro = po.outro ? cliente(po.outro) : r.de(CLIENTES.filter((x) => x.id !== cli.id));
      nt.cnpj = outro.cnpj;
      planta('cnpjTrocado', { nota: nt.id });
    }
    if (s.s === 'soma') {
      novoPag(c, po);
      const k = nt.itens[0];
      k.linha = k.qtd * k.unit + r.de([-1, 1]) * r.entre(1, 9) * 1000;
      if (k.linha <= 0) k.linha = k.qtd * k.unit + 3000;
      planta('soma', { nota: nt.id });
    }
    if (s.s === 'imposto') {
      novoPag(c, po);
      nt.iss = Math.round((nt.total * r.de([2, 3])) / 100);
      planta('imposto', { nota: nt.id });
    }
    if (s.s === 'juros' || s.s === 'jurosTorto') {
      const at = po.atraso ?? r.entre(2, 11),
        j = jurosDe(c.valor, at);
      const torto = s.s === 'jurosTorto';
      const p = novoPag(c, {
        ...po,
        dia: c.venc + at,
        tipo: s.s,
        valor:
          c.valor +
          (torto ? (po.semMulta || r.pct(0.5) ? Math.max(1, Math.round((c.valor * 0.01 * at) / 30)) : Math.round(c.valor * 0.02)) : j),
      });
      planta(s.s, { pag: p, cob: c.id });
    }
    if (s.s === 'taxaTorta') {
      const real = Math.round((c.valor * (TAXA[c.forma] + (po.a ?? r.de([60, 90, 150, 300])))) / 10000);
      const p = novoPag(c, { ...po, tipo: 'taxaTorta', valor: c.valor - real });
      planta('taxaTorta', { pag: p, cob: c.id });
    }
    if (s.s === 'grupo') {
      const irmao = CLIENTES.find((x) => x.grupo === cli.grupo && x.id !== cli.id);
      const p = novoPag(c, { codigo: false, ...po, pagador: irmao, tipo: 'grupo' });
      planta('grupo', { pag: p, cob: c.id });
    }
    if (s.s === 'terceiro') {
      const p = novoPag(c, { codigo: false, ...po, jeito: 'outro', tipo: 'terceiro' });
      planta('terceiro', { pag: p, cob: c.id });
    }
    if (s.s === 'agrupado') {
      const d = novaCob({ cli, forma: 'pix', venc: Math.min(27, c.venc + r.entre(0, 3)), ...(s.o2 ?? {}) });
      const p = novoPag(c, { codigo: false, jeito: 'cheio', ...po, valor: c.valor + d.valor, tipo: 'agrupado' });
      p.verdade.cobs.push(d.id);
      planta('agrupado', { pag: p, cob: c.id });
    }
    if (s.s === 'codigoVelho') {
      const d = novaCob({ cli, forma: 'pix', itens: nt.itens, venc: Math.min(27, c.venc + r.entre(1, 5)) });
      novoPag(c, { ...po, codigo: true, dia: c.venc });
      const q = novoPag(d, { codigo: c.codigo, tipo: 'codigoVelho' });
      planta('codigoVelho', { pag: q, cob: d.id });
    }
    if (s.s === 'semPagar') planta('semPagar', { cob: c.id });
  }
  for (let k = plano ? (plano.soltos ?? 0) : r.entre(0, 2); k > 0; k--) {
    const [t, a, b] = r.de([
      ['RENDIMENTO APLICACAO', 1200, 9000],
      ['ESTORNO TARIFA', 500, 4000],
      ['PIX MARIA E FONTES', 5000, 90000],
      ['TED DEVOLVIDA', 20000, 130000],
    ]);
    const p = {
      id: '',
      dia: r.entre(3, 30),
      valor: r.entre(a, b),
      forma: t.startsWith('PIX') ? 'pix' : 'outro',
      nome: t.startsWith('PIX') ? t.slice(4) : null,
      doc: null,
      codigo: null,
      texto: t,
      verdade: { cobs: [], tipo: 'semDono' },
    };
    pag.push(p);
    planta('semDono', { pag: p });
  }
  pag.sort((a, b) => a.dia - b.dia);
  pag.forEach((p, i) => {
    p.id = `pag${i + 1}`;
  });
  for (const e of erros) if (e.pag) e.pag = e.pag.id;
  return { semente, cob, nota, pag, erros };
}

/* ---------- leitura simulada (só nos meses de prova): troca caracteres parecidos, como um leitor de imagem troca ---------- */
const PARECIDOS = { 0: 'O8', 1: '7I', 2: 'Z7', 3: '8', 5: 'S6', 6: '58', 7: '1', 8: '3B', 9: '4', B: '8', D: '0', Z: '2', S: '5' };
export function lerComRuido(mes, chance, semente = mes.semente) {
  const r = sorteio(semente * 31 + 5);
  const suja = (s) => {
    const i = [...s].map((c, k) => (PARECIDOS[c] ? k : -1)).filter((k) => k >= 0);
    if (!i.length) return s;
    const k = r.de(i);
    return s.slice(0, k) + r.de([...PARECIDOS[s[k]]]) + s.slice(k + 1);
  };
  const num = (v) => {
    const s = suja(String(v)).replace(/[OD]/g, '0').replace(/I/g, '1').replace(/Z/g, '2').replace(/B/g, '8').replace(/S/g, '5');
    return Number(s);
  };
  const erradas = [];
  const nota = mes.nota.map((n) => {
    const m = { ...n, itens: n.itens.map((x) => ({ ...x })) };
    if (r.pct(chance)) m.cnpj = suja(m.cnpj);
    if (r.pct(chance)) m.total = num(m.total);
    if (r.pct(chance)) m.iss = num(m.iss);
    if (r.pct(chance)) m.itens[0].unit = num(m.itens[0].unit);
    if (m.cnpj !== n.cnpj || m.total !== n.total || m.iss !== n.iss || m.itens[0].unit !== n.itens[0].unit) erradas.push(n.id);
    return m;
  });
  return { ...mes, nota, erradas };
}

/* ---------- 1. a nota ---------- */
export const linhaDe = (i) => i.linha ?? i.qtd * i.unit;
/** Contas que a própria nota precisa fechar. Devolve a lista do que não fecha. */
export function conferirNota(n) {
  const f = [],
    falta = (campo, q) => f.push({ tipo: 'leitura', campo, texto: `Não deu para ler ${q}.` });
  const ruim = !n.itens.length || n.itens.some((i) => i.ilegivel || !i.unit || (!i.linha && i.linha !== undefined));
  if (ruim) falta('itens', 'todos os serviços');
  else
    for (const i of n.itens)
      if (linhaDe(i) !== i.qtd * i.unit)
        f.push({
          tipo: 'soma',
          campo: 'itens',
          texto: `${i.qtd} × ${reais(i.unit)} dá ${reais(i.qtd * i.unit)}, e a linha diz ${reais(linhaDe(i))}.`,
        });
  if (n.total === null) falta('total', 'o total');
  else if (!f.length) {
    const s = n.itens.reduce((t, i) => t + linhaDe(i), 0);
    if (s !== n.total) f.push({ tipo: 'soma', campo: 'total', texto: `Os itens somam ${reais(s)}, e o total diz ${reais(n.total)}.` });
  }
  if (n.iss === null) falta('iss', 'o imposto');
  else if (n.total !== null) {
    const t = Math.round((n.total * n.aliq) / 100);
    if (t !== n.iss)
      f.push({ tipo: 'imposto', campo: 'iss', texto: `${n.aliq}% de ${reais(n.total)} dá ${reais(t)}, e a nota diz ${reais(n.iss)}.` });
  }
  if (!cnpjValido(n.cnpj)) f.push({ tipo: 'cnpjInvalido', campo: 'cnpj', texto: 'O dígito do CNPJ não fecha.' });
  return f;
}
/** Um caractere trocado por outro parecido: testa as trocas e devolve as que fazem o dígito fechar. */
export function consertosCnpj(s) {
  const c = limpaCnpj(s),
    out = new Set();
  if (c.length !== 14) return [];
  for (let i = 0; i < 14; i++)
    for (const o in PARECIDOS)
      if ((o === c[i] ? PARECIDOS[o] : PARECIDOS[o].includes(c[i]) ? o : '') !== '')
        for (const x of o === c[i] ? PARECIDOS[o] : o) {
          const t = c.slice(0, i) + x + c.slice(i + 1);
          if (cnpjValido(t)) out.add(t);
        }
  return [...out];
}
const mesmaNota = (a, b) =>
  a.cnpj === b.cnpj &&
  a.total === b.total &&
  a.itens.length === b.itens.length &&
  a.itens.every((x, i) => x.nome === b.itens[i].nome && x.qtd === b.itens[i].qtd && x.unit === b.itens[i].unit);

/* ---------- 3. semelhança ---------- */
const FORA = new Set(['LTDA', 'ME', 'SA', 'DE', 'DA', 'DO', 'E', 'EIRELI']);
/** Os mesmos nomes se repetem aos milhares num mês grande. Cada um é quebrado em palavras uma vez só. */
const palavras = new Map();
const pal = (s) => {
  let l = palavras.get(s);
  if (!l) {
    if (palavras.size > 20000) palavras.clear();
    l = SIMPLES(s)
      .split(' ')
      .filter((t) => t && !FORA.has(t));
    palavras.set(s, l);
  }
  return l;
};
function jaro(a, b) {
  if (a === b) return 1;
  const w = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1),
    ua = [],
    ub = [];
  let m = 0;
  for (let i = 0; i < a.length; i++)
    for (let j = Math.max(0, i - w); j < Math.min(b.length, i + w + 1); j++)
      if (!ub[j] && a[i] === b[j]) {
        ua[i] = ub[j] = 1;
        m++;
        break;
      }
  if (!m) return 0;
  let t = 0,
    k = 0;
  for (let i = 0; i < a.length; i++)
    if (ua[i]) {
      while (!ub[k]) k++;
      if (a[i] !== b[k]) t++;
      k++;
    }
  return (m / a.length + m / b.length + (m - t / 2) / m) / 3;
}
/** 0 a 1. Aceita abreviação ("PAD TRIG MANSO"), inicial ("R MEIRE D") e letra trocada. */
export function nomeParecido(banco, certo) {
  const a = pal(banco),
    b = pal(certo);
  if (!a.length || !b.length) return 0;
  let s = 0,
    peso = 0;
  const uso = new Set();
  for (const x of a) {
    let m = 0,
      q = -1;
    b.forEach((y, j) => {
      if (uso.has(j)) return;
      const v =
        x === y ? 1 : y.startsWith(x) ? (x.length >= 3 ? 0.92 : x.length === 2 ? 0.7 : 0.45) : x.length > 3 && jaro(x, y) > 0.9 ? 0.8 : 0;
      if (v > m) {
        m = v;
        q = j;
      }
    });
    if (q >= 0) uso.add(q);
    const p = Math.min(x.length, 6);
    s += m * p;
    peso += p;
  }
  return (s / peso) * (a.length === 1 && b.length > 1 ? 0.7 : 1);
}
/** O que se vê ao pôr um pagamento ao lado de uma cobrança. Cada sinal cai num nível, e cada nível tem um peso aprendido. */
export function sinais(p, c) {
  const cli = c.razao ? c : cliente(c.cli),
    at = p.dia - c.venc,
    dif = p.valor - c.valor,
    liq = c.valor - taxaDe(c.valor, c.forma),
    cartao = !!TAXA[c.forma];
  const s = {};
  s.valor =
    cartao && p.valor === liq
      ? 'liquido'
      : dif === 0
        ? 'igual'
        : at > 0 && dif === jurosDe(c.valor, at)
          ? 'juros'
          : at > 0 && dif > 0 && dif <= c.valor * 0.05
            ? 'jurosTorto'
            : cartao && dif < 0 && -dif <= c.valor * 0.17
              ? 'taxaTorta'
              : dif < 0 && p.valor >= c.valor * 0.25
                ? 'parcial'
                : 'outro';
  s.nome = !p.nome
    ? 'ausente'
    : ((v) => (v >= 0.9 ? 'igual' : v >= 0.68 ? 'abreviado' : v >= 0.4 ? 'fraco' : 'outro'))(
        Math.max(nomeParecido(p.nome, cli.razao), nomeParecido(p.nome, cli.contato ?? '')),
      );
  s.doc = !p.doc
    ? 'ausente'
    : p.doc === c.cnpj
      ? 'igual'
      : p.doc.startsWith('***')
        ? c.cnpj.slice(3, 9) === p.doc.slice(3, 9)
          ? 'parte'
          : 'outro'
        : 'outro';
  s.codigo = !p.codigo ? 'ausente' : p.codigo === c.codigo ? 'igual' : 'outro';
  s.data = at >= -5 && at <= 1 ? 'perto' : at > 1 && at <= 12 ? 'atrasado' : 'longe';
  s.forma = !p.forma || !c.forma ? 'ausente' : p.forma === c.forma ? 'igual' : 'outra';
  return s;
}
export function pontuar(p, c, pesos = PESOS) {
  const s = sinais(p, c),
    partes = Object.entries(s).map(([k, n]) => ({ k, n, v: pesos[k]?.[n] ?? 0 }));
  return { s, partes, total: partes.reduce((t, x) => t + x.v, 0) };
}
/** Atribuição de custo mínimo (húngaro, O(n³)). Linhas ≤ colunas. Devolve a coluna de cada linha. */
export function hungaro(M) {
  const n = M.length;
  if (!n) return [];
  const m = M[0].length,
    u = Array(n + 1).fill(0),
    v = Array(m + 1).fill(0),
    p = Array(m + 1).fill(0),
    cam = Array(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const min = Array(m + 1).fill(Infinity),
      uso = Array(m + 1).fill(false);
    do {
      uso[j0] = true;
      const i0 = p[j0];
      let d = Infinity,
        j1 = 0;
      for (let j = 1; j <= m; j++)
        if (!uso[j]) {
          const k = M[i0 - 1][j - 1] - u[i0] - v[j];
          if (k < min[j]) {
            min[j] = k;
            cam[j] = j0;
          }
          if (min[j] < d) {
            d = min[j];
            j1 = j;
          }
        }
      for (let j = 0; j <= m; j++)
        if (uso[j]) {
          u[p[j]] += d;
          v[j] -= d;
        } else min[j] -= d;
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = cam[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0);
  }
  const r = Array(n).fill(-1);
  for (let j = 1; j <= m; j++) if (p[j]) r[p[j] - 1] = j - 1;
  return r;
}

/**
 * Só para mês grande: descarta sem ler o nome o par que não passa do limiar nem com todo o resto a favor.
 * Sem o código, valor fora da faixa tira 11,58 e data longe tira 12,74, mais do que documento, nome e forma conseguem somar.
 */
const semChance = (p, c) => {
  if (p.codigo && p.codigo === c.codigo) return false;
  const at = p.dia - c.venc;
  return (
    p.valor < c.valor * 0.25 ||
    p.valor > c.valor * 1.06 ||
    ((at < -5 || at > 12) && !(at > 0 && p.valor === c.valor + jurosDe(c.valor, at)))
  );
};
/**
 * O melhor par para todos de uma vez. Par abaixo do limiar nunca ganha de ficar sozinho, então a grade se parte em grupos que não se tocam,
 * e o método húngaro roda em cada grupo. O resultado é o mesmo da grade inteira, e mil pagamentos deixam de custar um minuto.
 */
export function casarTodos(totais, limiar) {
  const n = totais.length,
    m = totais[0]?.length ?? 0;
  if (n * m < 4000) return hungaro(totais.map((l) => [...l.map((t) => -t), ...totais.map(() => -limiar)]));
  const r = Array(n).fill(m),
    pai = Array.from({ length: n + m }, (_, i) => i);
  const dono = (i) => {
    while (pai[i] !== i) i = pai[i] = pai[pai[i]];
    return i;
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) if (totais[i][j] > limiar) pai[dono(i)] = dono(n + j);
  const grupos = new Map();
  for (let i = 0; i < n + m; i++) {
    const d = dono(i);
    if (!grupos.has(d)) grupos.set(d, [[], []]);
    grupos.get(d)[i < n ? 0 : 1].push(i < n ? i : i - n);
  }
  for (const [L, C] of grupos.values()) {
    if (!L.length || !C.length) continue;
    const q = hungaro(L.map((i) => [...C.map((j) => -totais[i][j]), ...L.map(() => -limiar)]));
    L.forEach((i, k) => {
      if (q[k] < C.length) r[i] = C[q[k]];
    });
  }
  return r;
}

/* ---------- o mês inteiro ---------- */
/** O valor que fecha até o centavo, e por qual conta. null se não fecha. */
export function valorExato(p, c) {
  const at = p.dia - c.venc;
  if (TAXA[c.forma])
    return p.valor === c.valor - taxaDe(c.valor, c.forma) ? { conta: 'taxa', taxa: taxaDe(c.valor, c.forma), juros: 0 } : null;
  if (p.valor === c.valor) return { conta: 'igual', taxa: 0, juros: 0 };
  if (at > 0 && p.valor === c.valor + jurosDe(c.valor, at)) return { conta: 'juros', taxa: 0, juros: p.valor - c.valor };
  return null;
}
/** presas e recusas são opcionais e vêm de quem já conferiu as notas por fora, como o nucleo/base.ts. */
export function conciliar(mes, pesos = PESOS, limiar = LIMIAR) {
  const notas = [],
    baixas = [],
    casos = [],
    deNota = { ...mes.deNota },
    presa = { ...mes.presas },
    nega = (p, c) => !!mes.recusas?.has(`${p.id}|${c.id}`);
  const caso = (tipo, o) => casos.push({ id: `${tipo}-${o.pag ?? o.nota ?? o.cobs?.[0]}`, tipo, cobs: [], ...o });
  // 1. notas: acham a cobrança pelo número e por mais um dado, e precisam fechar as próprias contas
  const vistas = [];
  for (const n of mes.nota) {
    const c = mes.cob.find((x) => x.num === n.num && !deNota[x.id]);
    const igual = vistas.find((v) => mesmaNota(v, n));
    if (!c) {
      caso('repetida', { nota: n.id, igual: igual?.id ?? null, cobs: [] });
      continue;
    }
    vistas.push(n);
    deNota[c.id] = n.id;
    const f = conferirNota(n);
    if (!f.some((x) => x.tipo === 'cnpjInvalido') && n.cnpj !== c.cnpj)
      f.push({
        tipo: 'cnpjTrocado',
        campo: 'cnpj',
        texto: `O CNPJ da nota é de ${CLIENTES.find((x) => x.cnpj === n.cnpj)?.razao ?? 'outra empresa'}.`,
      });
    if (!f.length && n.total !== c.valor)
      f.push({ tipo: 'valorNota', campo: 'total', texto: `A nota diz ${reais(n.total)}, e a cobrança é de ${reais(c.valor)}.` });
    notas.push({ nota: n.id, cob: c.id, falhas: f });
    if (f.length) presa[c.id] = f;
  }
  // 2. regra exata. Código e valor; ou CNPJ e valor, só quando não existe segunda resposta possível
  const aberta = new Map(mes.cob.map((c) => [c.id, c])),
    solto = new Map(mes.pag.map((p) => [p.id, p])),
    espera = [];
  const baixar = (p, c, regra, x) => {
    solto.delete(p.id);
    aberta.delete(c.id);
    if (presa[c.id]) espera.push({ p, c, regra, x });
    else baixas.push({ pag: p.id, cobs: [c.id], regra, ...x });
  };
  const codigos = {};
  for (const p of mes.pag) if (p.codigo) codigos[p.codigo] = (codigos[p.codigo] ?? 0) + 1;
  for (const p of mes.pag) {
    if (!p.codigo) continue;
    const c = [...aberta.values()].find((x) => x.codigo === p.codigo);
    if (!c) continue;
    if (nega(p, c)) continue;
    const x = valorExato(p, c);
    if (!x) continue;
    const gemea = codigos[p.codigo] > 1 && [...aberta.values()].some((y) => y.id !== c.id && y.cnpj === c.cnpj && y.valor === c.valor);
    if (!gemea) baixar(p, c, 'codigo', x);
  }
  const quem = (p, c) =>
    p.doc === c.cnpj
      ? 'cnpj'
      : p.doc?.startsWith('***') && p.doc.slice(3, 9) === c.cnpj.slice(3, 9)
        ? 'cnpj'
        : !p.doc && p.nome && sinais(p, c).nome === 'igual'
          ? 'nome'
          : null;
  for (const regra of ['cnpj', 'nome'])
    for (const p of mes.pag) {
      if (!solto.has(p.id) || p.codigo) continue;
      const serve = [...aberta.values()]
        .map((c) => ({ c, x: valorExato(p, c) }))
        .filter((q) => q.x && !nega(p, q.c) && p.dia >= q.c.venc - 20);
      if (serve.length !== 1 || quem(p, serve[0].c) !== regra) continue;
      if (mes.pag.some((q) => q.id !== p.id && q.valor === p.valor && ((p.doc && q.doc === p.doc) || q.nome === p.nome))) continue;
      baixar(p, serve[0].c, regra, serve[0].x);
    }
  for (const e of espera)
    caso('nota', { pag: e.p.id, cobs: [e.c.id], nota: deNota[e.c.id], falhas: presa[e.c.id], regra: e.regra, ...e.x });
  // pagamento repetido: já existe baixa igual do mesmo pagador, e nenhuma outra cobrança igual dele em aberto
  for (const p of [...solto.values()]) {
    const g = mes.pag.find(
      (q) =>
        q.id !== p.id &&
        !solto.has(q.id) &&
        q.valor === p.valor &&
        ((p.codigo && q.codigo === p.codigo) || (p.doc && q.doc === p.doc) || (p.nome && q.nome === p.nome)),
    );
    if (!g) continue;
    const b = baixas.find((x) => x.pag === g.id) ?? casos.find((x) => x.pag === g.id);
    const c0 = mes.cob.find((c) => c.id === b.cobs[0]);
    if ([...aberta.values()].some((c) => c.cli === c0.cli && valorExato(p, c))) continue;
    solto.delete(p.id);
    caso('dobro', { pag: p.id, gemeo: g.id, ja: c0.id });
  }
  // um pagamento para várias cobranças do mesmo cliente
  for (const p of [...solto.values()]) {
    if (!p.nome && !p.doc) continue;
    if ([...aberta.values()].some((c) => valorExato(p, c) && pontuar(p, c, pesos).total >= limiar)) continue;
    const seu = [...aberta.values()].filter((c) => {
      const s = sinais(p, c);
      return s.doc === 'igual' || s.doc === 'parte' || (s.doc === 'ausente' && (s.nome === 'igual' || s.nome === 'abreviado'));
    });
    const ach = [];
    for (let i = 0; i < seu.length; i++)
      for (let j = i + 1; j < seu.length; j++) {
        if (seu[i].valor + seu[j].valor === p.valor) ach.push([seu[i], seu[j]]);
        for (let k = j + 1; k < seu.length; k++)
          if (seu[i].valor + seu[j].valor + seu[k].valor === p.valor) ach.push([seu[i], seu[j], seu[k]]);
      }
    if (ach.length === 1) {
      solto.delete(p.id);
      ach[0].forEach((c) => aberta.delete(c.id));
      caso('agrupado', { pag: p.id, cobs: ach[0].map((c) => c.id) });
    }
  }
  // 3. semelhança: todos os que sobraram de uma vez, pelo menor custo somado. Ficar sem par custa o limiar
  const P = [...solto.values()],
    K = [...aberta.values()];
  const grande = P.length * K.length >= 4000;
  const grade = P.map((p) =>
    K.map((c) => (nega(p, c) || (grande && semChance(p, c)) ? { s: {}, partes: [], total: -999 } : pontuar(p, c, pesos))),
  );
  const r = casarTodos(
    grade.map((l) => l.map((g) => g.total)),
    limiar,
  );
  P.forEach((p, i) => {
    const j = r[i];
    if (j < K.length && grade[i][j].total > limiar) {
      const g = grade[i][j],
        c = K[j];
      const outros = grade[i]
        .map((x, k) => ({ cob: K[k].id, total: x.total }))
        .filter((x) => x.cob !== c.id)
        .sort((a, b) => b.total - a.total);
      aberta.delete(c.id);
      const v = g.s.valor;
      const tipo = presa[c.id] ? 'nota' : ['parcial', 'jurosTorto', 'taxaTorta'].includes(v) ? v : 'parecido';
      caso(tipo, {
        pag: p.id,
        cobs: [c.id],
        partes: g.partes,
        pontos: g.total,
        segundo: outros[0] ?? null,
        sinais: g.s,
        falhas: presa[c.id],
        nota: deNota[c.id],
        ...(valorExato(p, c) ?? { juros: Math.max(0, p.valor - c.valor), taxa: v === 'taxaTorta' ? c.valor - p.valor : 0 }),
      });
    } else
      caso('semDono', {
        pag: p.id,
        perto: K.length ? grade[i].map((x, k) => ({ cob: K[k].id, total: x.total })).sort((a, b) => b.total - a.total)[0] : null,
      });
  });
  // o segundo de dois pagamentos iguais, quando o primeiro também precisou de semelhança
  for (const k of casos)
    if (k.tipo === 'semDono') {
      const p = mes.pag.find((x) => x.id === k.pag);
      const g = mes.pag.find(
        (q) =>
          q.id !== p.id &&
          q.valor === p.valor &&
          q.texto === p.texto &&
          Math.abs(q.dia - p.dia) <= 5 &&
          (p.nome || p.codigo) &&
          casos.some((x) => x.pag === q.id && x.cobs.length),
      );
      if (g) Object.assign(k, { tipo: 'dobro', id: `dobro-${p.id}`, gemeo: g.id, ja: casos.find((x) => x.pag === g.id).cobs[0] });
    }
  for (const c of aberta.values())
    if (presa[c.id]) caso('nota', { cobs: [c.id], nota: deNota[c.id], falhas: presa[c.id] });
    else caso('semPagar', { cobs: [c.id] });
  return {
    notas,
    deNota,
    baixas,
    casos,
    linhas: P.map((p, i) => ({
      pag: p.id,
      cands: grade[i]
        .map((g, k) => ({ cob: K[k].id, total: g.total }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 4),
      fica: r[i] < K.length && grade[i][r[i]].total > limiar ? K[r[i]].id : null,
    })),
  };
}

/* ---------- réguas ---------- */
export function porValor(mes) {
  const livre = [...mes.cob],
    baixas = [];
  for (const p of mes.pag) {
    const i = livre.findIndex((c) => c.valor === p.valor);
    if (i >= 0) baixas.push({ pag: p.id, cobs: [livre.splice(i, 1)[0].id] });
  }
  return { baixas };
}
export function porValorEData(mes, janela = 5) {
  const livre = [...mes.cob],
    baixas = [];
  for (const p of mes.pag) {
    const s = livre
      .filter((c) => c.valor === p.valor && Math.abs(p.dia - c.venc) <= janela)
      .sort((a, b) => Math.abs(p.dia - a.venc) - Math.abs(p.dia - b.venc))[0];
    if (s) {
      livre.splice(livre.indexOf(s), 1);
      baixas.push({ pag: p.id, cobs: [s.id] });
    }
  }
  return { baixas };
}
const mesmas = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
/** Confere baixas contra a verdade plantada. */
export function corrigir(mes, baixas) {
  const por = Object.fromEntries(mes.pag.map((p) => [p.id, p.verdade.cobs]));
  let certas = 0,
    valorErrado = 0;
  const erradas = [];
  for (const b of baixas)
    if (mesmas(b.cobs, por[b.pag])) certas++;
    else {
      erradas.push(b);
      valorErrado += mes.pag.find((p) => p.id === b.pag).valor;
    }
  return { pagamentos: mes.pag.length, certas, erradas, valorErrado };
}
const DETECTA = {
  parcial: 'parcial',
  dobro: 'dobro',
  repetida: 'repetida',
  cnpjTrocado: 'nota',
  soma: 'nota',
  imposto: 'nota',
  jurosTorto: 'jurosTorto',
  taxaTorta: 'taxaTorta',
  agrupado: 'agrupado',
  semDono: 'semDono',
  semPagar: 'semPagar',
};
/** Um mês de prova: o motor e as duas réguas sobre os mesmos dados. */
export function provarMes(semente, ruido = 0.01) {
  const v = gerarMes(semente),
    lido = lerComRuido(v, ruido),
    r = conciliar(lido);
  const m = corrigir(v, r.baixas),
    a = corrigir(v, porValor(v).baixas),
    b = corrigir(v, porValorEData(v).baixas);
  const erros = {};
  for (const e of v.erros) {
    const t = DETECTA[e.tipo];
    if (!t) continue;
    erros[e.tipo] ??= [0, 0];
    erros[e.tipo][1]++;
    if (
      r.casos.some(
        (c) =>
          c.tipo === t &&
          (e.pag ? c.pag === e.pag : e.nota ? c.nota === e.nota : c.cobs.includes(e.cob)) &&
          (t !== 'nota' || c.falhas.some((f) => f.tipo === e.tipo || (e.tipo === 'cnpjTrocado' && f.tipo === 'cnpjInvalido'))),
      )
    )
      erros[e.tipo][0]++;
  }
  const sug = r.casos.filter((c) => c.pag && c.cobs.length);
  const certasSug = sug.filter((c) => mesmas(c.cobs, v.pag.find((p) => p.id === c.pag).verdade.cobs)).length;
  const lidas = lido.erradas.length,
    pegas = lido.erradas.filter((id) => !r.baixas.some((x) => r.deNota[x.cobs[0]] === id)).length;
  return {
    motor: m,
    valor: a,
    data: b,
    erros,
    sug: [certasSug, sug.length],
    decisoes: r.casos.length,
    leitura: [pegas, lidas],
    cobs: v.cob.length,
  };
}
export function somarProva(l) {
  const z = () => ({ pagamentos: 0, certas: 0, erradas: 0, valorErrado: 0 }),
    t = {
      meses: l.length,
      motor: z(),
      valor: z(),
      data: z(),
      erros: {},
      sug: [0, 0],
      leitura: [0, 0],
      decisoes: 0,
      cobs: 0,
      mesesComErro: { motor: 0, valor: 0, data: 0 },
    };
  for (const m of l) {
    for (const k of ['motor', 'valor', 'data']) {
      t[k].pagamentos += m[k].pagamentos;
      t[k].certas += m[k].certas;
      t[k].erradas += m[k].erradas.length;
      t[k].valorErrado += m[k].valorErrado;
      if (m[k].erradas.length) t.mesesComErro[k]++;
    }
    for (const e in m.erros) {
      t.erros[e] ??= [0, 0];
      t.erros[e][0] += m.erros[e][0];
      t.erros[e][1] += m.erros[e][1];
    }
    for (const k of ['sug', 'leitura']) {
      t[k][0] += m[k][0];
      t[k][1] += m[k][1];
    }
    t.decisoes += m.decisoes;
    t.cobs += m.cobs;
  }
  return t;
}
/** Meses de ajuste: 1 a 300. Meses de prova: 10001 em diante. Nunca se misturam. */
export const AJUSTE = [1, 300],
  PROVA = 10001;
