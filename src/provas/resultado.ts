/** Números medidos, com a data e o comando. Os testes refazem os que cabem em poucos segundos. */
export const MEDIDO = {
  em: '2027-01-01',
  /** node provas/medir.ts 50001 50 */
  leitura: { arquivos: 850, certos: 850, campos: 19575, camposCertos: 19575, formatos: { 'NF-e': [350, 350], 'NFC-e': [300, 300], 'NFS-e nacional': [300, 300], 'NFS-e de prefeitura': [300, 300], 'CT-e': [250, 250], 'Evento de nota': [50, 50], 'DANFE em PDF': [250, 250], 'NFS-e em PDF': [300, 300], 'Boleto em PDF': [150, 150], OFX: [3200, 3200], 'CNAB 400': [1766, 1766], 'CNAB 240': [1766, 1766], CSV: [4627, 4627], XLSX: [5066, 5066], 'UBL (Peppol)': [300, 300], 'CFDI (México)': [300, 300], 'FatturaPA (Itália)': [300, 300] } as Record<string, [number, number]> },
  /** provas/terceiros.md: papéis gerados por outra biblioteca, comparados com o XML */
  terceiros: { papeis: 36, campos: 216, certos: 210 },
  /** node provas/pontaaponta.ts 200 */
  pontaAPonta: { meses: 200, arquivos: 6955, pagamentos: 6142, certas: 3541, erradas: 0 },
  /** node provas/pontaaponta.ts 1 480 */
  grande: { arquivos: 514, segundos: 4.2 },
};
