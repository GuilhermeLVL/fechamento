import { AVISO, type NfseEx } from './emitir.ts'; import { boleto, danfse } from './papeis.ts';
export { AVISO }; export const danfseDe = (o: NfseEx, j: number) => danfse(o, j as 0 | 1 | 2); export const boletoDe = boleto;
