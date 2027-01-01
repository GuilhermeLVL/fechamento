/** SHA-256 e HMAC síncronos (FIPS 180-4 e RFC 2104). A corrente da trilha precisa selar na hora, e o crypto.subtle só responde depois. */
const K = new Uint32Array(64), H0 = new Uint32Array(8);
{ // as constantes são as partes fracionárias das raízes dos primeiros primos
  let n = 2, k = 0;
  const frac = (x: number) => Math.floor((x - Math.floor(x)) * 4294967296);
  while (k < 64) { let primo = true; for (let i = 2; i * i <= n; i++) if (n % i === 0) { primo = false; break; } if (primo) { if (k < 8) H0[k] = frac(Math.sqrt(n)); K[k++] = frac(Math.cbrt(n)); } n++; }
}
export function sha256(dado: Uint8Array): Uint8Array {
  const n = dado.length, blocos = ((n + 8) >> 6) + 1, b = new Uint8Array(blocos * 64), v = new DataView(b.buffer), w = new Uint32Array(64), h = H0.slice();
  b.set(dado); b[n] = 0x80; v.setUint32(b.length - 8, Math.floor(n / 536870912)); v.setUint32(b.length - 4, n << 3);
  for (let o = 0; o < b.length; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = v.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) { const x = w[i - 15], y = w[i - 2]; w[i] = (w[i - 16] + w[i - 7] + (((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3)) + (((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10))) | 0; }
    let [A, B, C, D, E, F, G, I] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (I + (((E >>> 6) | (E << 26)) ^ ((E >>> 11) | (E << 21)) ^ ((E >>> 25) | (E << 7))) + ((E & F) ^ (~E & G)) + K[i] + w[i]) | 0;
      const t2 = ((((A >>> 2) | (A << 30)) ^ ((A >>> 13) | (A << 19)) ^ ((A >>> 22) | (A << 10))) + ((A & B) ^ (A & C) ^ (B & C))) | 0;
      I = G; G = F; F = E; E = (D + t1) | 0; D = C; C = B; B = A; A = (t1 + t2) | 0;
    }
    h[0] += A; h[1] += B; h[2] += C; h[3] += D; h[4] += E; h[5] += F; h[6] += G; h[7] += I;
  }
  const r = new Uint8Array(32), rv = new DataView(r.buffer); h.forEach((x, i) => rv.setUint32(i * 4, x)); return r;
}
export const hex = (b: Uint8Array) => { let s = ''; for (const x of b) s += x.toString(16).padStart(2, '0'); return s; };
const utf8 = new TextEncoder();
export const sha256Hex = (d: string | Uint8Array) => hex(sha256(typeof d === 'string' ? utf8.encode(d) : d));
export function hmacHex(chave: string, texto: string) {
  let k = utf8.encode(chave); if (k.length > 64) k = new Uint8Array(sha256(k));
  const i = new Uint8Array(64).fill(0x36), o = new Uint8Array(64).fill(0x5c); k.forEach((x, n) => { i[n] ^= x; o[n] ^= x; });
  const t = utf8.encode(texto), a = new Uint8Array(64 + t.length); a.set(i); a.set(t, 64);
  const b = new Uint8Array(96); b.set(o); b.set(sha256(a), 64); return hex(sha256(b));
}
/** Compara em tempo constante. */
export const iguais = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
/** JSON com as chaves em ordem, para o mesmo conteúdo dar sempre o mesmo selo. */
export function canonico(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map((x) => canonico(x === undefined ? null : x)).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => `${JSON.stringify(k)}:${canonico(x)}`).join(',')}}`;
  return JSON.stringify(v);
}
