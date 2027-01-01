/** O vocabulário do Fechamento. Dinheiro em centavos inteiros, data em AAAA-MM-DD. */
export type Formato =
  | 'nfe' | 'nfce' | 'nfse' | 'nfse-abrasf' | 'cte' | 'evento' | 'ubl' | 'cfdi' | 'fatturapa'
  | 'pdf' | 'imagem' | 'ofx' | 'cnab240' | 'cnab400' | 'csv' | 'xlsx' | 'zip' | 'sefaz-lote' | 'desconhecido';

export const NOME_FORMATO: Record<Formato, string> = {
  nfe: 'NF-e', nfce: 'NFC-e', nfse: 'NFS-e nacional', 'nfse-abrasf': 'NFS-e da prefeitura', cte: 'CT-e', evento: 'Evento de nota',
  ubl: 'UBL 2.1 (Peppol)', cfdi: 'CFDI (México)', fatturapa: 'FatturaPA (Itália)', pdf: 'PDF', imagem: 'Foto', ofx: 'Extrato OFX',
  cnab240: 'Retorno CNAB 240', cnab400: 'Retorno CNAB 400', csv: 'Planilha CSV', xlsx: 'Planilha XLSX', zip: 'ZIP',
  'sefaz-lote': 'Lote da SEFAZ', desconhecido: 'Não reconhecido',
};

export interface Parte { nome: string; doc: string | null; contato?: string; pais?: string }
export interface Item { nome: string; qtd: number; unit: number; total: number }
export interface Parcela { numero: string; venc: string; valor: number }
/** Uma conta que o próprio documento não fecha, ou um dado que não deu para ler. */
export interface Falha { campo: string; texto: string; grave: boolean }

/** O id do mesmo registro em cada sistema do cliente: { erp: '10422', banco: 'FITID…', emissor: '…' } */
export type IdsExternos = Record<string, string>;

export interface Nota {
  id: string; classe: 'nota'; formato: Formato; numero: string; serie?: string; chave?: string;
  emissao: string; emissor: Parte; tomador: Parte; moeda: string; total: number; liquido: number;
  itens: Item[]; parcelas: Parcela[]; impostos: Record<string, number>;
  situacao: 'valida' | 'cancelada' | 'sem-autorizacao' | 'denegada'; protocolo?: string;
  cartas: { seq: number; texto: string; quando: string }[]; cancelamento?: { quando: string; motivo: string };
  falhas: Falha[]; ids: IdsExternos; arquivo: string; teste?: boolean; credito?: boolean; lidaPorImagem?: boolean;
}
export interface Cobranca {
  id: string; classe: 'cobranca'; numero: string; notaNumero?: string; notaId?: string; cliente: Parte;
  valor: number; vencimento: string; forma: string | null; codigo: string | null; direcao: 'receber' | 'pagar';
  ids: IdsExternos; arquivo: string; responsavel?: string; cancelada?: boolean;
}
export interface Pagamento {
  id: string; classe: 'pagamento'; data: string; valor: number; direcao: 'receber' | 'pagar'; forma: string | null;
  nome: string | null; doc: string | null; codigo: string | null; texto: string; conta: string;
  ids: IdsExternos; arquivo: string; /** linha do extrato que só soma pagamentos já detalhados em outro arquivo */ resumoDe?: string[];
  bruto?: number; tarifa?: number;
}
export type Registro = Nota | Cobranca | Pagamento;

export interface EventoNota {
  tipo: 'cancelamento' | 'carta' | 'outro'; chave: string; quando: string; seq: number; texto: string; aceito: boolean; codigo: string;
}
export interface Lido {
  formato: Formato; notas: Omit<Nota, 'id' | 'arquivo'>[]; cobrancas: Omit<Cobranca, 'id' | 'arquivo'>[];
  pagamentos: Omit<Pagamento, 'id' | 'arquivo'>[]; eventos: EventoNota[]; avisos: string[];
  /** planilha: as colunas que o leitor supôs e a pessoa precisa confirmar */ planilha?: SuposicaoPlanilha;
}
export interface SuposicaoPlanilha {
  assinatura: string; tipo: 'cobrancas' | 'extrato' | 'notas'; colunas: string[]; papeis: Record<string, number>;
  certeza: number; amostra: string[][]; linhas: number; duvidas: string[];
}
export const lidoVazio = (formato: Formato): Lido => ({ formato, notas: [], cobrancas: [], pagamentos: [], eventos: [], avisos: [] });

/** Erro que a pessoa entende: o que houve e o que fazer. */
export class Recusa extends Error {
  acao: string; codigo: string;
  constructor(codigo: string, motivo: string, acao: string) { super(motivo); this.codigo = codigo; this.acao = acao; }
}
