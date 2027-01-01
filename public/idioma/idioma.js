// Idioma das demonstrações. O texto original é o português, escrito no próprio código.
//
// Como usar: no <head>, antes de qualquer outro script:
//   <script src="../_idioma/idioma.js" data-dic="idioma/"></script>
// e um dicionário por língua em idioma/en.js, idioma/es.js e idioma/zh.js:
//   Idioma.dic({ 'Conciliação': 'Matching', '{n} casos para decidir': '{n} cases to decide' });
//
// - A língua vem de ?lang=, depois da escolha feita no site (localStorage i18nextLng), depois do navegador.
// - Todo texto que aparece na tela (nós de texto, placeholder, title, aria-label, alt, <title> e texto
//   desenhado em canvas) é trocado antes de ser pintado. O app não precisa saber disso.
// - {nome} casa com um trecho variável. O trecho também é procurado no dicionário.
// - Números e datas fixos dentro de uma tradução são escritos já no formato da língua: 'até 1.000' vira 'up to 1,000'.
// - Números (1.234,56) e datas (27/12/2026) que vêm do português seguem a língua sozinhos. CNPJ, CPF, versões e códigos ficam como estão.
// - Para frase montada em pedaços, chame Idioma.t('texto {x}', { x }) no código.
// - data-sem-traducao num elemento: nada dentro dele muda (contrato real, fala original, código).
// - Idioma.faltam(): o que apareceu na tela e não está no dicionário.
(() => {
  'use strict';
  const LINGUAS = ['pt', 'en', 'es', 'zh'];
  const HTML = { pt: 'pt-BR', en: 'en', es: 'es', zh: 'zh-CN' };
  const so = (x) => (x || '').toLowerCase().split('-')[0];
  const acha = () => {
    const c = [new URLSearchParams(location.search).get('lang')];
    try { c.push(localStorage.getItem('i18nextLng')); } catch { /* armazenamento bloqueado */ }
    for (const x of [...c, ...(navigator.languages || [navigator.language])]) if (LINGUAS.includes(so(x))) return so(x);
    return 'en';
  };
  const lang = acha();
  const exatas = new Map(), moldes = [], cache = new Map(), faltas = new Set();
  const prontas = new Set(); // o que t() já entregou traduzido: não passa de novo por aqui quando chega à tela
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const letra = /\p{L}{2,}/u;

  const MES = { en: 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ') };
  const NUM = /(?<![\d.,/:-])(?:\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+,\d+)(?![\d/]|[.,:-]\d)/g;
  const DATA = /(?<![\d/.-])(0[1-9]|[12]\d|3[01])\/(0[1-9]|1[0-2])(?:\/(\d{4}|\d{2}))?(?![\d/]|[.-]\d)/g;
  const formato = (s) => {
    if (lang === 'pt' || lang === 'es' || !/\d/.test(s)) return s;
    return s
      .replace(DATA, (_, d, m, a) => {
        const ano = a && (a.length === 2 ? '20' + a : a);
        return lang === 'zh' ? `${ano ? ano + '年' : ''}${+m}月${+d}日` : `${+d} ${MES.en[m - 1]}${ano ? ' ' + ano : ''}`;
      })
      .replace(NUM, (n) => n.replace(/[.,]/g, (c) => (c === ',' ? '.' : ',')));
  };

  const busca = (s) => {
    const e = exatas.get(s);
    if (e !== undefined) return e;
    for (const m of moldes) {
      if (!s.includes(m.fixo)) continue;
      const r = m.re.exec(s);
      if (!r) continue;
      const v = {};
      m.nomes.forEach((n, i) => { v[n] = traduz(r[i + 1], true); });
      return m.para.replace(/\{(\w+)\}/g, (x, n) => (n in v ? v[n] : x));
    }
    return undefined;
  };
  /** Troca um texto inteiro, preservando os espaços das pontas. */
  function traduz(s, parte) {
    if (lang === 'pt' || !s) return s;
    const k = cache.get(s);
    if (k !== undefined) return k;
    const ini = s.match(/^\s*/)[0], fim = s.slice(ini.length).match(/\s*$/)[0];
    const miolo = s.slice(ini.length, s.length - fim.length).replace(/\s+/g, ' ');
    if (prontas.has(miolo)) return s;
    let r = busca(miolo);
    if (r === undefined) { if (!parte && letra.test(miolo)) faltas.add(miolo); r = formato(s.slice(ini.length, s.length - fim.length)); }
    // O que veio do dicionário já está no formato da língua, e os trechos variáveis também: não formatar de novo.
    else if (s.includes('\u00a0')) r = r.replace(/(R\$|€|US\$) (?=[\d-])/g, '$1\u00a0');
    r = ini + r + fim;
    if (cache.size > 6000) cache.clear();
    cache.set(s, r);
    return r;
  }
  /** Para o código: t('Faltam {n}', { n: 3 }). Em português, só preenche. */
  const t = (s, v) => {
    const alvo = lang === 'pt' ? s : exatas.get(s) ?? moldes.find((m) => m.de === s)?.para ?? (faltas.add(s), s);
    const r = v ? alvo.replace(/\{(\w+)\}/g, (x, n) => (n in v ? traduz(String(v[n]), true) : x)) : alvo;
    if (lang !== 'pt') {
      // Sem isto, "1,234 orders" voltaria a ser lido como número em português e viraria "1.234 orders".
      const limpo = r.trim().replace(/\s+/g, ' ');
      if (letra.test(limpo) && !exatas.has(limpo)) { if (prontas.size > 20000) prontas.clear(); prontas.add(limpo); cache.delete(r); }
    }
    return r;
  };
  const dic = (o) => {
    for (const [de, para] of Object.entries(o)) {
      if (!/\{\w+\}/.test(de)) { exatas.set(de, para); continue; }
      const nomes = [], partes = de.split(/\{(\w+)\}/);
      const re = partes.map((p, i) => (i % 2 ? (nomes.push(p), '(.+?)') : esc(p))).join('');
      const fixos = partes.filter((_, i) => i % 2 === 0);
      moldes.push({ de, para, nomes, re: new RegExp(`^${re}$`, 's'), fixo: fixos.reduce((a, b) => (b.length > a.length ? b : a), ''), peso: fixos.join('').length });
    }
    moldes.sort((a, b) => b.peso - a.peso); // o molde com mais texto fixo ganha
    cache.clear();
  };

  window.Idioma = { lang, t, dic, traduz, formato, faltam: () => [...faltas] };
  document.documentElement.lang = HTML[lang];
  if (lang === 'pt') return;
  const aqui = document.currentScript;
  document.write(`<script src="${new URL(`${aqui.dataset.dic || 'idioma/'}${lang}.js`, document.baseURI).href}"><\/script>`);

  // ---- tela
  const ATR = ['placeholder', 'title', 'aria-label', 'aria-description', 'aria-valuetext', 'aria-roledescription', 'alt', 'label'];
  const FORA = 'script,style,noscript,textarea,code,pre,[contenteditable=""],[contenteditable="true"],[data-sem-traducao]';
  const feito = new WeakMap(); // nó -> último texto que nós escrevemos
  const fora = (el) => !!el && !!el.closest(FORA);
  const texto = (n) => {
    const s = n.nodeValue;
    if (!s || feito.get(n) === s || fora(n.parentElement)) return;
    const r = traduz(s);
    feito.set(n, r);
    if (r !== s) n.nodeValue = r;
  };
  const atributo = (el, a) => {
    const s = el.getAttribute(a);
    if (!s || el.closest('[data-sem-traducao]')) return;
    let m = feito.get(el);
    if (!m) feito.set(el, (m = {}));
    if (m[a] === s) return;
    const r = traduz(s);
    m[a] = r;
    if (r !== s) el.setAttribute(a, r);
  };
  const SEL = ATR.map((a) => `[${a}]`).join(',');
  const atributos = (el) => { for (const a of ATR) if (el.hasAttribute(a)) atributo(el, a); };
  const varre = (raiz) => {
    if (raiz.nodeType === 3) return texto(raiz);
    if (raiz.nodeType !== 1 && raiz.nodeType !== 9 && raiz.nodeType !== 11) return;
    if (raiz.nodeType === 1) { if (fora(raiz)) { if (!raiz.closest('[data-sem-traducao]')) atributos(raiz); return; } atributos(raiz); }
    raiz.querySelectorAll(SEL).forEach(atributos);
    const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) texto(w.currentNode);
  };
  const olho = new MutationObserver((l) => {
    for (const m of l) {
      if (m.type === 'childList') m.addedNodes.forEach(varre);
      else if (m.type === 'characterData') texto(m.target);
      else atributo(m.target, m.attributeName);
    }
  });
  const liga = (raiz) => { varre(raiz); olho.observe(raiz, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATR }); };
  olho.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATR });
  document.addEventListener('DOMContentLoaded', () => varre(document.documentElement));
  const sombra = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (o) { const r = sombra.call(this, o); liga(r); return r; };

  // ---- canvas
  for (const P of [window.CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D]) {
    if (!P) continue;
    for (const f of ['fillText', 'strokeText', 'measureText']) {
      const o = P.prototype[f];
      P.prototype[f] = function (s, ...r) { return o.call(this, typeof s === 'string' ? traduz(s) : s, ...r); };
    }
  }
})();
