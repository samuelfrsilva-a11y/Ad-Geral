// Bíblia (estilo Holyrics): grade de livros coloridos, capítulos e versículos.
// 3 versões em português carregadas de JSON estático (jsDelivr) e guardadas em cache (IndexedDB).
(function () {
  const H = (window.H = window.H || {});

  const VERS = [
    ['acf', 'ACF', 'ACF – Almeida Corrigida Fiel'],
    ['aa', 'AA', 'AA – Almeida Revisada'],
    ['nvi', 'NVI', 'NVI – Nova Versão Internacional'],
  ];
  const URL_BASE = 'https://cdn.jsdelivr.net/gh/thiagobodruk/biblia@master/json/';

  // [nome, aliases, abreviação exibida]
  const BOOKS = [
    ['Gênesis', 'gn,gen', 'Gn'], ['Êxodo', 'ex,exo', 'Êx'], ['Levítico', 'lv,lev', 'Lv'], ['Números', 'nm,num', 'Nm'], ['Deuteronômio', 'dt,deu', 'Dt'],
    ['Josué', 'js,jos', 'Js'], ['Juízes', 'jz,jui', 'Jz'], ['Rute', 'rt,rut', 'Rt'], ['1 Samuel', '1sm,1sa', '1Sm'], ['2 Samuel', '2sm,2sa', '2Sm'],
    ['1 Reis', '1rs,1re', '1Rs'], ['2 Reis', '2rs,2re', '2Rs'], ['1 Crônicas', '1cr', '1Cr'], ['2 Crônicas', '2cr', '2Cr'], ['Esdras', 'ed,esd', 'Ed'],
    ['Neemias', 'ne', 'Ne'], ['Ester', 'et,est', 'Et'], ['Jó', 'job', 'Jó'], ['Salmos', 'sl,sal,salmo', 'Sl'], ['Provérbios', 'pv,pr,pro', 'Pv'],
    ['Eclesiastes', 'ec,ecl', 'Ec'], ['Cantares', 'ct,can,cantares', 'Ct'], ['Isaías', 'is,isa', 'Is'], ['Jeremias', 'jr,jer', 'Jr'], ['Lamentações', 'lm,lam', 'Lm'],
    ['Ezequiel', 'ez,eze', 'Ez'], ['Daniel', 'dn,dan', 'Dn'], ['Oseias', 'os,ose', 'Os'], ['Joel', 'jl,joe', 'Jl'], ['Amós', 'am', 'Am'],
    ['Obadias', 'ob', 'Ob'], ['Jonas', 'jn,jon', 'Jn'], ['Miqueias', 'mq,miq', 'Mq'], ['Naum', 'na,nau', 'Na'], ['Habacuque', 'hc,hab', 'Hc'],
    ['Sofonias', 'sf,sof', 'Sf'], ['Ageu', 'ag', 'Ag'], ['Zacarias', 'zc,zac', 'Zc'], ['Malaquias', 'ml,mal', 'Ml'],
    ['Mateus', 'mt,mat', 'Mt'], ['Marcos', 'mc,mar', 'Mc'], ['Lucas', 'lc,luc', 'Lc'], ['João', 'jo,joa', 'Jo'], ['Atos', 'at,atos', 'At'],
    ['Romanos', 'rm,rom', 'Rm'], ['1 Coríntios', '1co', '1Co'], ['2 Coríntios', '2co', '2Co'], ['Gálatas', 'gl,gal', 'Gl'], ['Efésios', 'ef,efe', 'Ef'],
    ['Filipenses', 'fp,fil', 'Fp'], ['Colossenses', 'cl,col', 'Cl'], ['1 Tessalonicenses', '1ts,1te', '1Ts'], ['2 Tessalonicenses', '2ts,2te', '2Ts'],
    ['1 Timóteo', '1tm,1ti', '1Tm'], ['2 Timóteo', '2tm,2ti', '2Tm'], ['Tito', 'tt,tit', 'Tt'], ['Filemom', 'fm,flm', 'Fm'], ['Hebreus', 'hb,heb', 'Hb'],
    ['Tiago', 'tg,tia', 'Tg'], ['1 Pedro', '1pe,1pd', '1Pe'], ['2 Pedro', '2pe,2pd', '2Pe'], ['1 João', '1jo,1jn', '1Jo'], ['2 João', '2jo,2jn', '2Jo'],
    ['3 João', '3jo,3jn', '3Jo'], ['Judas', 'jd,jud', 'Jd'], ['Apocalipse', 'ap,apo', 'Ap'],
  ];
  // Categorias e cores (tons escuros: texto branco com contraste mínimo de 4,5:1).
  const CATS = [
    { n: 'Pentateuco', c: '#7a4a22', to: 4 }, { n: 'Históricos', c: '#b45f06', to: 16 }, { n: 'Poéticos', c: '#c0392b', to: 21 },
    { n: 'Profetas maiores', c: '#7d3c98', to: 26 }, { n: 'Profetas menores', c: '#a23b8f', to: 38 }, { n: 'Evangelhos', c: '#2e4a9e', to: 42 },
    { n: 'Atos', c: '#0e7490', to: 43 }, { n: 'Epístolas', c: '#1a7f4b', to: 64 }, { n: 'Apocalipse', c: '#4f7a14', to: 65 },
  ];
  const cat = (i) => CATS.find((c) => i <= c.to);

  const keyOf = (s) => H.norm(s).replace(/[\s.]/g, '');
  const ALIAS = BOOKS.map(([n, a]) => [keyOf(n), ...a.split(',')]);
  function findBook(k) {
    // 1º abreviações (jo = João), 2º nome completo, 3º início do nome (3+ letras).
    let i = ALIAS.findIndex((a) => a.slice(1).includes(k));
    if (i < 0) i = ALIAS.findIndex((a) => a[0] === k);
    if (i < 0 && k.length >= 3) i = ALIAS.findIndex((a) => a[0].startsWith(k));
    return i;
  }
  // "1 co 13:4-7" -> { bi, ch, v1, v2 }
  H.parseRef = (q) => {
    const m = /^([1-3]?[a-z]+)(\d+)?(?:[:.,](\d+)(?:-(\d+))?)?$/.exec(keyOf(q));
    if (!m) return null;
    const bi = findBook(m[1]);
    if (bi < 0) return null;
    return { bi, ch: m[2] ? +m[2] : 1, v1: m[3] ? +m[3] : null, v2: m[4] ? +m[4] : null };
  };

  const cache = {};
  async function load(v) {
    if (cache[v]) return cache[v];
    let data = await H.idb.get('bible_' + v);
    if (!data) {
      H.toast('Baixando Bíblia (' + v.toUpperCase() + ')…');
      const r = await fetch(URL_BASE + v + '.json');
      if (!r.ok) throw new Error('HTTP ' + r.status);
      data = JSON.parse((await r.text()).replace(/^﻿/, ''));
      await H.idb.set('bible_' + v, data);
    }
    return (cache[v] = data);
  }

  const S = { ver: H.ls.get('bver', 'acf'), ver2: H.ls.get('bver2', 'nvi'), cmp: false, bi: 0, ci: 0, sel: [], data: null, data2: null };
  const verses = () => (S.data && S.data[S.bi] && S.data[S.bi].chapters[S.ci]) || [];
  const labelFor = (a, b) => `${BOOKS[S.bi][0]} ${S.ci + 1}:${a + 1}${b > a ? '-' + (b + 1) : ''}`;

  function slideFor(a, b) {
    const refTxt = (v) => `${labelFor(a, b)} – ${v.toUpperCase()}`;
    const text = (d) => d[S.bi].chapters[S.ci].slice(a, b + 1).map((t, i) => (b > a ? `${a + i + 1} ` : '') + t).join(' ');
    const blocks = [{ text: text(S.data), ref: refTxt(S.ver) }];
    if (S.cmp && S.data2) blocks.push({ text: text(S.data2), ref: refTxt(S.ver2) });
    return { label: labelFor(a, b), blocks };
  }

  // ----- Coluna lateral: versículos do capítulo atual -----
  function buildRail() {
    const slides = verses().map((_, i) => { const s = slideFor(i, i); s.rail = String(i + 1); return s; });
    const vl = VERS.find((v) => v[0] === S.ver)[1] + (S.cmp ? ' + ' + VERS.find((v) => v[0] === S.ver2)[1] : '');
    H.rail.show({
      title: `${BOOKS[S.bi][0]} ${S.ci + 1}`, sub: `${cat(S.bi).n} · ${vl}`, slides, kind: 'bible', id: 'bible',
      range: slideFor, edge: stepChapter,
      onGo: (a, b) => { S.sel = [a, b]; markVerses(); },
    });
    if (S.sel.length) H.rail.mark(S.sel[0], S.sel[1]);
  }

  function stepChapter(d) { // cruzar capítulo/livro com as setas
    if (d > 0) {
      if (S.ci + 1 < S.data[S.bi].chapters.length) S.ci++;
      else if (S.bi + 1 < S.data.length) { S.bi++; S.ci = 0; } else return;
      S.sel = [0, 0];
    } else {
      if (S.ci > 0) S.ci--;
      else if (S.bi > 0) { S.bi--; S.ci = S.data[S.bi].chapters.length - 1; } else return;
      const n = verses().length; S.sel = [n - 1, n - 1];
    }
    paintAll();
    H.rail.go(S.sel[0]);
  }

  // ----- Grades -----
  function paintBooks() {
    H.$$('#bBooks .bk').forEach((b) => b.classList.toggle('sel', +b.dataset.i === S.bi));
    H.$('#pane-biblia').style.setProperty('--bk', cat(S.bi).c);
  }
  function paintChaps() {
    const n = S.data ? S.data[S.bi].chapters.length : 0;
    H.$('#bChaps').innerHTML = Array.from({ length: n }, (_, i) => `<button class="num ${i === S.ci ? 'sel' : ''}" data-i="${i}">${i + 1}</button>`).join('');
    const s = H.$('#bChaps .sel'); if (s) s.scrollIntoView({ block: 'nearest' });
  }
  function paintVerses() {
    H.$('#bVerses').innerHTML = verses().map((_, i) => `<button class="num" data-i="${i}">${i + 1}</button>`).join('');
    markVerses();
  }
  function markVerses() {
    const [a, b] = S.sel.length ? S.sel : [-1, -1];
    H.$$('#bVerses .num').forEach((n, i) => n.classList.toggle('sel', i >= a && i <= b));
    const s = H.$('#bVerses .sel'); if (s) s.scrollIntoView({ block: 'nearest' });
  }
  function paintAll() { paintBooks(); paintChaps(); paintVerses(); buildRail(); }

  function paintVers() {
    const html = (cur) => VERS.map(([v, s, l]) => `<button data-v="${v}" title="${l}" class="${v === cur ? 'on' : ''}">${s}</button>`).join('');
    H.$('#bVers').innerHTML = html(S.ver);
    H.$('#bVers2').innerHTML = html(S.ver2);
    H.$('#bVers2').hidden = !S.cmp;
    H.$('#bCmp').classList.toggle('on', S.cmp);
  }

  async function setVersions() {
    try {
      S.data = await load(S.ver);
      S.data2 = S.cmp ? await load(S.ver2) : null;
      return true;
    } catch (e) {
      H.$('#bVerses').innerHTML = `<div class="empty"><p>Não foi possível carregar a Bíblia (${H.esc(e.message)}).<br>Verifique a internet.</p><button id="bRetry">Tentar de novo</button></div>`;
      H.$('#bRetry').onclick = refreshAll;
      return false;
    }
  }
  async function refreshAll() { if (await setVersions()) paintAll(); }

  const isLive = () => S.sel.length && H.state.slide && H.state.slide.label === labelFor(S.sel[0], S.sel[1]);
  async function changeVersions(fn) {
    const live = isLive();
    fn(); paintVers();
    await refreshAll();
    if (live && S.sel.length) { if (S.sel[0] === S.sel[1]) H.rail.go(S.sel[0]); else H.rail.goRange(S.sel[0], S.sel[1]); }
  }

  // Vai para uma referência; project=true já projeta.
  H.bible = {
    async goto(ref, project) {
      closeSearch();
      if (!(await setVersions())) return;
      S.bi = ref.bi;
      S.ci = Math.max(0, Math.min(S.data[S.bi].chapters.length - 1, ref.ch - 1));
      const n = verses().length;
      if (ref.v1) { const a = Math.min(n, ref.v1) - 1, b = Math.min(n, ref.v2 || ref.v1) - 1; S.sel = [a, Math.max(a, b)]; } else S.sel = [];
      paintAll();
      if (ref.v1 && project) { if (S.sel[0] === S.sel[1]) H.rail.go(S.sel[0]); else H.rail.goRange(S.sel[0], S.sel[1]); }
    },
  };

  // ----- Busca por palavra -----
  function closeSearch() { H.$('#bResults').hidden = true; H.$('#bBody').hidden = false; }
  function searchWords(term) {
    const words = H.norm(term).split(/\s+/).filter(Boolean);
    const out = [];
    for (let bi = 0; bi < S.data.length && out.length < 200; bi++) {
      S.data[bi].chapters.forEach((ch, ci) => ch.forEach((t, vi) => {
        if (out.length < 200 && words.every((w) => H.norm(t).includes(w))) out.push({ bi, ci, vi, t });
      }));
    }
    const box = H.$('#bResults');
    box.innerHTML = `<div class="res-head"><div><b>${out.length}${out.length >= 200 ? '+' : ''} resultado(s)</b> <small>em ${S.ver.toUpperCase()} para “${H.esc(term)}”</small></div><button id="bClose">${H.ico('x')}Fechar busca</button></div>
      <div class="res-list">${out.map((r, i) => `<div class="res-row" data-r="${i}"><small>${BOOKS[r.bi][0]} ${r.ci + 1}:${r.vi + 1}</small><span>${H.esc(r.t)}</span></div>`).join('') || '<div class="empty"><p>Nada encontrado.</p></div>'}</div>`;
    box.hidden = false; H.$('#bBody').hidden = true;
    H.$('#bClose').onclick = closeSearch;
    box.onclick = (e) => {
      const row = e.target.closest('[data-r]'); if (!row) return;
      const r = out[+row.dataset.r];
      H.bible.goto({ bi: r.bi, ch: r.ci + 1, v1: r.vi + 1 }, true);
    };
  }

  H.bible.init = async function () {
    H.$('#bBooks').innerHTML = BOOKS.map((b, i) => `<button class="bk" data-i="${i}" style="--c:${cat(i).c}" title="${b[0]} · ${cat(i).n}"><b>${b[2]}</b><small>${b[0]}</small></button>`).join('');
    paintVers(); paintBooks();

    H.$('#bBooks').onclick = (e) => { const b = e.target.closest('.bk'); if (b) { S.bi = +b.dataset.i; S.ci = 0; S.sel = []; if (S.data) paintAll(); } };
    H.$('#bChaps').onclick = (e) => { const b = e.target.closest('.num'); if (b) { S.ci = +b.dataset.i; S.sel = []; paintChaps(); paintVerses(); buildRail(); } };
    H.$('#bVerses').onclick = (e) => {
      const b = e.target.closest('.num'); if (!b) return;
      const i = +b.dataset.i;
      if (e.shiftKey && S.sel.length) H.rail.goRange(Math.min(S.sel[0], i), Math.max(S.sel[0], i)); else H.rail.go(i);
    };
    H.$('#bVers').onclick = (e) => { const b = e.target.closest('[data-v]'); if (b && b.dataset.v !== S.ver) changeVersions(() => { S.ver = b.dataset.v; if (S.ver2 === S.ver) S.ver2 = VERS.find((v) => v[0] !== S.ver)[0]; H.ls.set('bver', S.ver); }); };
    H.$('#bVers2').onclick = (e) => { const b = e.target.closest('[data-v]'); if (b && b.dataset.v !== S.ver2 && b.dataset.v !== S.ver) changeVersions(() => { S.ver2 = b.dataset.v; H.ls.set('bver2', S.ver2); }); };
    H.$('#bCmp').onclick = () => changeVersions(() => { S.cmp = !S.cmp; });
    H.$('#bRef').onkeydown = (e) => {
      if (e.key !== 'Enter') return;
      const ref = H.parseRef(e.target.value);
      if (!ref) { H.toast('Referência inválida. Ex.: jo 3:16'); return; }
      H.bible.goto(ref, true);
    };
    H.$('#bSearch').onkeydown = async (e) => {
      if (e.key !== 'Enter') return;
      const t = e.target.value.trim();
      if (!t) { closeSearch(); return; }
      if (await setVersions()) searchWords(t);
    };
    await refreshAll();
  };
})();
