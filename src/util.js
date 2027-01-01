export const $ = (q) => document.querySelector(q);
export const el = (t, p = {}, ...f) => { const e = Object.assign(document.createElement(t), p); e.append(...f.filter((x) => x !== null && x !== undefined && x !== false && x !== '')); return e; };
