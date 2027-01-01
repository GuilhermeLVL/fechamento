/** Do gesto para a lista de arquivos. Pasta é aberta até o fim. */
export type Solto = { nome: string; ler: () => Promise<Uint8Array>; origem?: string };
const deArquivo = (f: File, origem?: string): Solto => ({ nome: f.name, ler: async () => new Uint8Array(await f.arrayBuffer()), origem });
export const daLista = (l: FileList | null) => [...(l ?? [])].filter((f) => !/^\.|^Thumbs\.db$/.test(f.name)).map((f) => deArquivo(f, f.webkitRelativePath ? `pasta ${f.webkitRelativePath.split('/')[0]}` : undefined));
export async function doArrasto(e: DragEvent): Promise<Solto[]> {
  const itens = [...(e.dataTransfer?.items ?? [])].map((i) => i.webkitGetAsEntry?.()).filter((x): x is FileSystemEntry => !!x); if (!itens.length) return daLista(e.dataTransfer?.files ?? null); const out: Solto[] = [];
  const anda = async (x: FileSystemEntry, pasta?: string): Promise<void> => { if (x.name.startsWith('.')) return; if (x.isFile) out.push(deArquivo(await new Promise<File>((ok, mal) => (x as FileSystemFileEntry).file(ok, mal)), pasta && `pasta ${pasta}`)); else { const r = (x as FileSystemDirectoryEntry).createReader(); for (;;) { const l = await new Promise<FileSystemEntry[]>((ok, mal) => r.readEntries(ok, mal)); if (!l.length) break; for (const y of l) await anda(y, pasta ?? x.name); } } };
  for (const x of itens) await anda(x); return out;
}
