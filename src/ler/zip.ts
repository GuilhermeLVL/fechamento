/** ZIP aberto com medo: limite de arquivos, de tamanho e de quanto cresce ao abrir. Caminho de dentro nunca vira caminho de fora. */
import { unzipSync } from 'fflate';
import { Recusa } from '../nucleo/tipos.ts';

export const LIMITES_ZIP = { arquivos: 3000, total: 300 * 1024 * 1024, um: 60 * 1024 * 1024, vezes: 200 };
export interface Solto { nome: string; bytes: Uint8Array }
const BOMBA = 'Confirme com quem enviou. Se for legítimo, abra no seu computador e solte os arquivos em partes.';
export function abrirZip(b: Uint8Array): Solto[] {
  let n = 0, soma = 0, cifrado = false; const v = new DataView(b.buffer, b.byteOffset, b.byteLength); if (b.length > 8 && v.getUint32(0, true) === 0x04034b50 && v.getUint16(6, true) & 1) cifrado = true;
  if (cifrado) throw new Recusa('senha', 'O ZIP tem senha.', 'Abra no seu computador e solte os arquivos de dentro.');
  let r: Record<string, Uint8Array>;
  try {
    r = unzipSync(b, { filter: (f) => {
      if (f.name.endsWith('/') || /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db|\._)/.test(f.name)) return false;
      if (++n > LIMITES_ZIP.arquivos) throw new Recusa('bomba', `O ZIP traz mais de ${LIMITES_ZIP.arquivos.toLocaleString('pt-BR')} arquivos.`, BOMBA);
      if (f.size > 0 && f.originalSize > 1e6 && f.originalSize / f.size > LIMITES_ZIP.vezes) throw new Recusa('bomba', `Um arquivo de dentro cresce ${Math.round(f.originalSize / f.size).toLocaleString('pt-BR')} vezes ao abrir. Isso é um ZIP bomba.`, BOMBA);
      soma += f.originalSize; if (f.originalSize > LIMITES_ZIP.um || soma > LIMITES_ZIP.total) throw new Recusa('bomba', `Aberto, o ZIP passaria de ${Math.round(LIMITES_ZIP.total / 1048576)} MB.`, BOMBA); return true;
    } });
  } catch (e) { if (e instanceof Recusa) throw e; throw new Recusa('zip-quebrado', 'O ZIP está quebrado ou veio pela metade.', 'Baixe de novo ou peça outro envio.'); }
  return Object.entries(r).map(([nome, bytes]) => ({ nome: nome.split(/[\\/]/).filter((p) => p && p !== '..' && p !== '.').join('/'), bytes }));
}
