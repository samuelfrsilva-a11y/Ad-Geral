// Buscar louvores na internet: API gratuita Lyrics.ovh (sem chave).
(function () {
  const H = (window.H = window.H || {});
  const API = 'https://api.lyrics.ovh/';
  let results = [], cur = null;

  async function getJson(url) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 15000);
    try {
      const r = await fetch(url, { signal: ctl.signal });
      if (r.status === 429) throw new Error('limite da API atingido, tente em instantes');
      if (!r.ok && r.status !== 404) throw new Error('erro ' + r.status);
      return await r.json();
    } catch (e) {
      throw new Error(e.name === 'AbortError' ? 'tempo esgotado' : e.message === 'Failed to fetch' ? 'sem conexão com a internet' : e.message);
    } finally { clearTimeout(t); }
  }

  async function search() {
    const q = H.$('#iQuery').value.trim();
    if (!q) return;
    const list = H.$('#iList');
    list.innerHTML = '<div class="empty"><p>Buscando…</p></div>';
    try {
      const j = await getJson(API + 'suggest/' + encodeURIComponent(q));
      results = (j.data || []).map((d) => ({ title: d.title, artist: d.artist && d.artist.name }));
      list.innerHTML = results.map((r, i) => `<button class="tile" data-i="${i}" style="--tc:#2b3a55"><strong>${H.esc(r.title)}</strong><small>${H.esc(r.artist || '')}</small></button>`).join('') ||
        `<div class="empty">${H.ico('search')}<p>Nenhum resultado.</p></div>`;
    } catch (e) { list.innerHTML = `<div class="empty"><p>Falha na busca: ${H.esc(e.message)}.</p></div>`; }
  }

  async function openResult(i) {
    const r = results[i];
    if (!r) return;
    H.$$('#iList .tile').forEach((x, j) => x.classList.toggle('sel', j === i));
    H.rail.show({ title: r.title, sub: 'Carregando letra…', slides: [] });
    try {
      const j = await getJson(`${API}v1/${encodeURIComponent(r.artist)}/${encodeURIComponent(r.title)}`);
      if (!j.lyrics) throw new Error('letra não encontrada');
      const lyrics = j.lyrics.replace(/\r/g, '').replace(/^Paroles de la chanson[^\n]*\n+/i, '').replace(/\n{3,}/g, '\n\n').trim();
      cur = { title: r.title, author: r.artist, category: 'Louvor', key: '', lyrics };
      H.rail.show({
        title: r.title, sub: r.artist, kind: 'song', id: `net:${r.artist}|${r.title}`,
        slides: H.buildSlides(H.parseLyrics(lyrics), `${r.title} – ${r.artist}`, H.state.style.repeatChorus),
        actions: `<button data-a="save">${H.ico('save')}Salvar na biblioteca</button>`,
        onAction: (a) => { if (a === 'save' && cur) { H.songs.add(cur); H.toast('Salvo em Louvores.'); } },
      });
    } catch (e) { cur = null; H.rail.show({ title: r.title, sub: 'Não foi possível carregar a letra: ' + e.message, slides: [] }); }
  }

  H.internet = {
    init() {
      H.$('#iGo').onclick = search;
      H.$('#iQuery').onkeydown = (e) => { if (e.key === 'Enter') search(); };
      H.$('#iList').onclick = (e) => { const r = e.target.closest('[data-i]'); if (r) openResult(+r.dataset.i); };
    },
  };
})();
