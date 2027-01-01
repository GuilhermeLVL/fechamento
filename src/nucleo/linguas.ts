/** As palavras que a busca entende além do português, que vale sempre. Tudo sem acento e em minúscula, como a busca compara. */
export type Lingua = 'pt' | 'en' | 'es' | 'zh';
type Sit = 'em aberto' | 'atrasada' | 'paga' | 'sem par' | 'cancelada' | 'com problema';
export interface Palavras {
  /** mil e seus parentes, colados ou não no número */ vezes: Record<string, number>; moeda: string;
  entre: (v: string) => string; acima: (v: string) => string; abaixo: (v: string) => string; /** ponto decimal, como 1,234.56 */ ponto: boolean;
  meses: [string, number][]; mes: (m: string) => string; dia: (m: string) => { re: string; d: number; m: number; a: number }[];
  dono: string; semDono: string; situacao: Record<Sit, string>; classe: Record<'nota' | 'cobranca' | 'pagamento', string>; forma: Record<'pix' | 'boleto' | 'cartao' | 'ted' | 'app', string>; vazias: string[];
}
const lista = (s: string): [string, number][] => s.split(' ').flatMap((x, i) => x.split('|').map((y): [string, number] => [y, i + 1]));
export const PALAVRAS: Record<Exclude<Lingua, 'pt'>, Palavras> = {
  en: {
    vezes: { thousand: 1000, k: 1000 }, moeda: '', ponto: true,
    entre: (v) => `(?:between|from) ${v} (?:and|to) ${v}`, acima: (v) => `(?:above|over|more than|greater than|at least|from|>) ?${v}`, abaixo: (v) => `(?:below|under|less than|up to|at most|<) ?${v}`,
    meses: lista('january|jan february|feb march|mar april|apr may june|jun july|jul august|aug september|sept|sep october|oct november|nov december|dec'), mes: (m) => `(?:in |of |from )?(${m})(?: (20\\d{2}))?`,
    dia: (m) => [{ re: `(\\d{1,2})(?:st|nd|rd|th)? (?:of )?(${m})(?:,? (20\\d{2}))?`, d: 1, m: 2, a: 3 }, { re: `(${m}) (\\d{1,2})(?:st|nd|rd|th)?(?:,? (20\\d{2}))?`, d: 2, m: 1, a: 3 }],
    dono: '(?:@|assigned to |owned by |with (?!an? |problems? |errors? |no ))([a-z]+)', semDono: '(?:unassigned|no owner|without owner)',
    situacao: { 'em aberto': 'open|unpaid|outstanding|receivable', atrasada: 'overdue|past due|late', paga: 'paid|settled|received|matched', 'sem par': 'unmatched|no match|without a match', cancelada: 'cancell?ed|void', 'com problema': '(?:with |has )?(?:an? )?(?:problems?|errors?)|pending|wrong' },
    classe: { nota: 'invoices?', cobranca: 'charges?|receivables|bills?', pagamento: 'payments?|bank statement|statement|transactions?' }, forma: { pix: 'pix', boleto: 'bank slips?|boletos?', cartao: 'cards?', ted: 'transfers?|wire', app: 'apps?' },
    vazias: ['of', 'the', 'in', 'from', 'with', 'and', 'to', 'for', 'an', 'on', 'by', 'at'],
  },
  es: {
    vezes: { mil: 1000 }, moeda: '', ponto: true,
    entre: (v) => `(?:entre|de) ${v} (?:y|a) ${v}`, acima: (v) => `(?:por encima de|encima de|arriba de|mas de|mayor(?:es)? (?:que|a)|a partir de|desde|>) ?${v}`, abaixo: (v) => `(?:por debajo de|debajo de|menos de|menor(?:es)? (?:que|a)|hasta|<) ?${v}`,
    meses: lista('enero|ene febrero|feb marzo|mar abril|abr mayo|may junio|jun julio|jul agosto|ago septiembre|setiembre|sep octubre|oct noviembre|nov diciembre|dic'), mes: (m) => `(?:de |en )?(${m})(?: (?:del? )?(20\\d{2}))?`,
    dia: (m) => [{ re: `(\\d{1,2}) (?:de )?(${m})(?: (?:del? )?(20\\d{2}))?`, d: 1, m: 2, a: 3 }],
    dono: '(?:@|responsable |a cargo de |con (?!problemas? |error(?:es)? |un ))([a-z]+)', semDono: 'sin responsable',
    situacao: { 'em aberto': 'abiert[ao]s?|sin pagar|por cobrar|por pagar', atrasada: 'atrasad[ao]s?|vencid[ao]s?', paga: 'pagad[ao]s?|cobrad[ao]s?|liquidad[ao]s?|recibid[ao]s?|conciliad[ao]s?', 'sem par': 'sin pareja|sin par|sin coincidencia', cancelada: 'cancelad[ao]s?|anulad[ao]s?', 'com problema': 'con problemas?|con error(?:es)?|pendientes?|errores?|equivocad[ao]s?' },
    classe: { nota: 'facturas?', cobranca: 'cobros?|cuentas?|cargos?', pagamento: 'pagos?|extracto|estado de cuenta|movimientos?' }, forma: { pix: 'pix', boleto: 'boletos?', cartao: 'tarjetas?', ted: 'transferencias?', app: 'aplicacion(?:es)?|apps?' },
    vazias: ['de', 'del', 'la', 'el', 'los', 'las', 'con', 'y', 'en', 'por', 'un', 'una', 'al', 'para'],
  },
  zh: {
    vezes: { 千: 1000, 万: 10000 }, moeda: '(?: ?(?:元|雷亚尔))?', ponto: true,
    entre: (v) => `(?:介于 ?|从 ?)?${v} ?(?:到|至|和|-|~) ?${v}(?: ?之间)?`, acima: (v) => `(?:(?:超过|大于|高于|多于|>) ?${v}|${v} ?以上)`, abaixo: (v) => `(?:(?:低于|少于|小于|不到|不超过|<) ?${v}|${v} ?(?:以下|以内))`,
    meses: lista('一 二 三 四 五 六 七 八 九 十 十一 十二').concat(Array.from({ length: 12 }, (_, i): [string, number] => [String(i + 1), i + 1])), mes: (m) => `(?:(20\\d{2}) ?年 ?)?0?(${m}) ?月(?:份)?`,
    dia: (m) => [{ re: `(?:(20\\d{2}) ?年 ?)?0?(${m}) ?月 ?(\\d{1,2}) ?[日号]`, d: 3, m: 2, a: 1 }],
    dono: '(?:@|负责人 ?|由 ?)([a-z]+)', semDono: '(?:未分配|无负责人|没有负责人)',
    situacao: { 'em aberto': '未付款|未付|未结清|未结|待收|待付', atrasada: '已逾期|逾期|过期', paga: '已付款|已付|已结清|已收款|已核销|已匹配', 'sem par': '未匹配|无匹配|没有匹配', cancelada: '已取消|已作废|取消|作废', 'com problema': '有问题|有误|有错误|待处理|出错' },
    classe: { nota: '发票', cobranca: '账单|应收款|应收', pagamento: '付款记录|付款|流水|到账|收款' }, forma: { pix: 'pix', boleto: '缴款单|boleto', cartao: '银行卡|信用卡|刷卡', ted: '转账|汇款', app: '平台|应用' },
    vazias: ['的', '和', '与', '在', '所有', '元', '笔', '张'],
  },
};
/** Chinês não separa palavras. Põe espaço em volta do que a busca conhece e na fronteira com letra e número. */
const CHINES = new RegExp(`(${(() => { const z = PALAVRAS.zh, l = [...Object.values(z.situacao), ...Object.values(z.classe), ...Object.values(z.forma), '未分配|无负责人|没有负责人|负责人', '介于|之间|不超过|超过|大于|高于|多于|以上|低于|少于|小于|不到|以下|以内|雷亚尔', '十二月|十一月|[一二三四五六七八九十]月', '的|和|与|在|元'].flatMap((x) => x.split('|')).filter((x) => /[\u4e00-\u9fff]/.test(x)); return l.sort((a, b) => b.length - a.length).join('|'); })()})`, 'g');
export const separaChines = (s: string) => s.replace(CHINES, ' $1 ').replace(/([\u4e00-\u9fff])(?=[a-z\d@$])/g, '$1 ').replace(/([a-z\d])(?=[\u4e00-\u9fff])/g, '$1 ').replace(/[，。、]/g, ' ').replace(/\s+/g, ' ');
