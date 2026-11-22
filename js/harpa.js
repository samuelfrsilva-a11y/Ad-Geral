// Harpa Cristã (estilo Holyrics): grade numerada de hinos + estrofes na coluna lateral.
(function () {
  const H = (window.H = window.H || {});
  let data = window.HARPA || [];
  let lib;

  // Uma cor por centena (mesmos tons escuros da Bíblia, com bom contraste com texto branco).
  const HUES = ['#7a4a22', '#b45f06', '#c0392b', '#7d3c98', '#2e4a9e', '#1a7f4b', '#0e7490'];
  const hue = (n) => HUES[Math.min(HUES.length - 1, Math.floor((n - 1) / 100))];

  const favs = () => H.ls.get('harpaFav', []);
  const hist = () => H.ls.get('harpaHist', []);

  function toStanzas(h) {
    const out = [];
    (h.estrofes || []).forEach((e, i) => {
      out.push({ text: e });
      if (i === 0 && h.coro) out.push({ text: h.coro, coro: true });
    });
    if (!out.length && h.coro) out.push({ text: h.coro, coro: true });
    return out;
  }

  const chips = [
    ...Array.from({ length: 7 }, (_, i) => ({
      id: 'r' + i, label: `${i * 100 + 1}–${Math.min(640, (i + 1) * 100)}`,
      pick: (items) => items.filter((h) => h.key >= i * 100 + 1 && h.key <= (i + 1) * 100),
    })),
    { id: 'fav', label: `${H.ico('star')}Favoritos`, pick: (items) => items.filter((h) => favs().includes(h.key)) },
    { id: 'rec', label: 'Recentes', pick: (items) => hist().map((n) => items.find((h) => h.key === n)).filter(Boolean) },
  ];

  H.harpa = {
    async init() {
      const imp = await H.idb.get('harpa_import');
      // A base importada só vale se não for menor que a embutida (evita cache antigo sobrepor os 640 hinos).
      if (imp && imp.length >= data.length) data = imp;
      const b = H.$('#verBadge');
      if (b) b.textContent = `${H.VERSION} · ${data.length} hinos`;
      if (data.length < 640) H.toast(`Atenção: só ${data.length} hinos carregados. Recarregue com Ctrl+F5.`);

      lib = H.library(H.$('#pane-harpa'), {
        placeholder: 'Digite o número ou o título do hino e tecle Enter para projetar',
        min: 128, kind: 'song', idPrefix: 'harpa',
        chips,
        items: () => data.map((h) => ({ key: h.numero, label: `${h.numero}. ${h.titulo}`, search: `${h.numero} ${h.titulo}`, sub: `Harpa Cristã${favs().includes(h.numero) ? ' · ★ favorito' : ''}`, color: hue(h.numero), data: h })),
        tile: (i) => `<b>${i.data.numero}${favs().includes(i.key) ? ' ★' : ''}</b><small>${H.esc(i.data.titulo)}</small>`,
        toSlides: (h) => H.buildSlides(toStanzas(h), `Harpa Cristã ${h.numero} – ${h.titulo}`, H.state.style.repeatChorus),
        actions: (it) => `<button data-a="fav">${H.ico('star')}${favs().includes(it.data.numero) ? 'Desfavoritar' : 'Favoritar'}</button>`,
        onAction: (a, it) => {
          if (a === 'fav' && it) {
            const f = favs(), n = it.data.numero;
            H.ls.set('harpaFav', f.includes(n) ? f.filter((x) => x !== n) : [...f, n]);
            lib.refresh(); lib.reselect();
          }
        },
        onSelect: (it) => H.ls.set('harpaHist', [it.data.numero, ...hist().filter((x) => x !== it.data.numero)].slice(0, 12)),
        tools: (t) => {
          t.innerHTML = `<button data-t="imp" title="Trocar a base de hinos por um arquivo harpa.json">${H.ico('upload')}Importar harpa.json</button>`;
          t.onclick = (e) => { if (e.target.closest('[data-t=imp]')) H.harpa.importFile(); };
        },
      });
    },
    importFile() {
      H.pickFile('.json,application/json', async (f) => {
        try {
          const j = JSON.parse((await f.text()).replace(/^﻿/, ''));
          if (!Array.isArray(j) || !j.every((h) => h && h.numero != null && h.titulo)) throw new Error('formato inválido');
          data = j.map((h) => ({ numero: +h.numero || h.numero, titulo: h.titulo, estrofes: h.estrofes || [], coro: h.coro || '' }));
          await H.idb.set('harpa_import', data);
          lib.refresh();
          H.toast(`${data.length} hinos importados.`);
        } catch (e) { H.toast('Falha ao importar: ' + e.message); }
      });
    },
    find: (n) => data.find((h) => String(h.numero) === String(n)),
    all: () => data,
    get lib() { return lib; },
  };
})();
