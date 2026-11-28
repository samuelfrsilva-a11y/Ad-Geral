// Buscar louvores na internet: LRCLIB + Karalyr, com fallback para Lyrics.ovh.
(function () {
  const H = (window.H = window.H || {});
  const LRCLIB = 'https://lrclib.net/api/';
  const KARALYR = 'https://karalyr.com/api/';
  const LYRICS_OVH = 'https://api.lyrics.ovh/';
  const CLIENT_VERSION = 'AD Kasper/9';
  const SEARCH_STOP_WORDS = new Set([
    'a', 'o', 'as', 'os', 'de', 'da', 'do', 'das', 'dos', 'e', 'em',
    'no', 'na', 'nos', 'nas', 'um', 'uma', 'uns', 'umas', 'ao', 'aos',
    'por', 'para', 'pra', 'pro', 'com', 'que'
  ]);

  let results = [];
  let cur = null;
  let searchSeq = 0;
  let openSeq = 0;
  let activeSearchCtl = null;
  let activeOpenCtl = null;

  const searchCache = new Map();
  const lyricsCache = new Map();

  function stripAccents(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function normalizeText(str) {
    return H.norm(stripAccents(str))
      .replace(/[’'`]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function cleanTrackTitle(title) {
    return String(title || '')
      .replace(/\s*[\[(][^\])]*(?:ao vivo|live|ac[uú]stico|acoustic|remaster(?:ed)?|vers[aã]o|version|playback|feat\.?|ft\.?|part\.?)[^\])]*[\])]/gi, ' ')
      .replace(/\s*[-–—]\s*(?:ao vivo|live|ac[uú]stico|acoustic|playback|remaster(?:ed)?|single).*$/gi, '')
      .replace(/\s+(?:feat\.?|ft\.?|part\.?)\s+.+$/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function cleanArtistName(artist) {
    return String(artist || '')
      .replace(/\s+(?:feat\.?|ft\.?|part\.?|&|,)\s*.+$/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function sanitizeQuery(q) {
    return stripAccents(q)
      .replace(/[-–—\_/|]+/g, ' ')
      .replace(/[^\p{L}\p{N}\s']/gu, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function requestHeaders(baseUrl) {
    if (baseUrl.startsWith(LRCLIB)) {
      // Identificação solicitada pelo LRCLIB; o navegador não permite definir User-Agent.
      return { 'Lrclib-Client': CLIENT_VERSION };
    }
    if (baseUrl.startsWith(KARALYR)) {
      // Cabeçalho opcional documentado pelo Karalyr para identificar clientes.
      return { 'X-Karalyr-Client': CLIENT_VERSION };
    }
    return {};
  }

  async function getJson(url, timeoutMs = 10000, externalSignal = null, headers = {}) {
    const ctl = new AbortController();
    const onExternalAbort = () => ctl.abort();

    if (externalSignal) {
      if (externalSignal.aborted) {
        const err = new Error('busca cancelada');
        err.isAbort = true;
        throw err;
      }
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }

    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        signal: ctl.signal,
        headers: { Accept: 'application/json', ...headers },
      });

      if (response.status === 404) return null;
      if (response.status === 429) {
        const retry = response.headers.get('Retry-After');
        throw new Error(retry
          ? `limite da API atingido; tente novamente em ${retry}s`
          : 'limite da API atingido; tente novamente em instantes');
      }
      if ([502, 503, 504].includes(response.status)) {
        throw new Error('serviço temporariamente indisponível');
      }
      if (!response.ok) {
        let detail = '';
        try {
          const body = await response.json();
          detail = body.message || body.error || '';
        } catch (_) { /* algumas respostas de erro não são JSON */ }
        throw new Error(detail ? `erro ${response.status}: ${detail}` : `erro HTTP ${response.status}`);
      }

      const raw = await response.text();
      if (!raw || !raw.trim()) return null;
      try {
        return JSON.parse(raw);
      } catch (_) {
        throw new Error('resposta inválida do servidor');
      }
    } catch (e) {
      if (externalSignal && externalSignal.aborted) {
        const err = new Error('busca cancelada');
        err.isAbort = true;
        throw err;
      }
      if (e.name === 'AbortError') throw new Error('tempo esgotado');
      if (e.message === 'Failed to fetch' || e.name === 'TypeError') {
        throw new Error('falha de conexão ou bloqueio de rede');
      }
      throw e;
    } finally {
      clearTimeout(timer);
      if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }

  function stripLrc(synced) {
    return String(synced || '')
      .replace(/^\[(?:ar|ti|al|au|by|re|ve|length|offset):[^\]]*\]\s*$/gim, '')
      .replace(/\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/g, '')
      .replace(/<\d{1,3}:\d{2}(?:[.:]\d{1,3})?>/g, '');
  }

  function cleanLyrics(raw) {
    return String(raw || '')
      .replace(/\r/g, '')
      .replace(/^Paroles de la chanson[^\n]*\n+/i, '')
      .split('\n')
      .map((line) => line.trimEnd())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function extractLyrics(item) {
    if (!item || item.instrumental) return '';
    if (item.plainLyrics && item.plainLyrics.trim()) return cleanLyrics(item.plainLyrics);
    if (item.syncedLyrics && item.syncedLyrics.trim()) return cleanLyrics(stripLrc(item.syncedLyrics));
    return '';
  }

  function mapLrcItems(data, source) {
    if (!Array.isArray(data)) return [];
    const out = [];
    for (const item of data) {
      if (!item || item.instrumental) continue;
      const title = String(item.trackName || item.name || '').trim();
      const artist = String(item.artistName || '').trim();
      if (!title) continue;
      const lyrics = extractLyrics(item);
      out.push({
        source,
        id: item.id ?? null,
        title,
        artist,
        album: String(item.albumName || '').trim(),
        lyrics: lyrics || null,
        _score: (item.plainLyrics ? 100000 : 0) + (lyrics ? lyrics.length : 0),
      });
    }
    return out;
  }

  async function searchLrcCompatible(baseUrl, source, query, signal) {
    const q = String(query || '').trim();
    if (!q) return [];

    const headers = requestHeaders(baseUrl);
    const titleUrl = (value) => baseUrl + 'search?' + new URLSearchParams({ track_name: value }).toString();
    const broadUrl = (value) => baseUrl + 'search?' + new URLSearchParams({ q: value }).toString();

    // PRIMEIRO: busca pelo campo de título. Não usa `q` como primeira opção,
    // pois no LRCLIB `q` procura em título, artista E álbum. Isso fazia todos
    // os registros de um álbum/cantor entrarem numa pesquisa pelo nome de uma música.
    let data = await getJson(titleUrl(q), 10000, signal, headers);
    let items = rankTitleResults(mapLrcItems(data, source), q);
    if (items.length) return items;

    // Se o usuário digitou título + cantor, a busca só pelo título pode não
    // encontrar. Nesse caso, tenta a busca ampla, mas valida cada palavra apenas
    // contra título e artista — o nome do álbum nunca decide a relevância.
    const broadQuery = sanitizeQuery(q);
    const queries = [q];
    if (broadQuery && normalizeText(broadQuery) !== normalizeText(q)) queries.push(broadQuery);

    for (const term of queries) {
      data = await getJson(broadUrl(term), 10000, signal, headers);
      items = rankResults(mapLrcItems(data, source), q);
      if (items.length) return items;
    }

    return [];
  }

  async function searchLyricsOvh(q, signal) {
    const data = await getJson(LYRICS_OVH + 'suggest/' + encodeURIComponent(q), 10000, signal);
    const out = [];
    for (const item of (data && data.data) || []) {
      const title = String(item.title || '').trim();
      const artist = String(item.artist && item.artist.name ? item.artist.name : '').trim();
      if (!title) continue;
      out.push({
        source: 'ovh',
        id: item.id ?? null,
        title,
        artist,
        album: String(item.album && item.album.title ? item.album.title : '').trim(),
        lyrics: null,
        _score: 0,
      });
    }
    return out;
  }

  function mergeResults(lists) {
    const byKey = new Map();
    for (const list of lists) {
      for (const item of list || []) {
        const key = normalizeText(`${item.artist}|${item.title}`);
        if (!key) continue;
        const previous = byKey.get(key);
        if (!previous || (item._score || 0) > (previous._score || 0) || (!previous.lyrics && item.lyrics)) {
          byKey.set(key, item);
        }
      }
    }
    return Array.from(byKey.values());
  }

  function queryTokens(value) {
    return [...new Set(normalizeText(value)
      .split(' ')
      .filter((word) => word.length > 1 && !SEARCH_STOP_WORDS.has(word)))];
  }

  function tokenSet(value) {
    return new Set(queryTokens(value));
  }

  function sortRanked(items) {
    return items.sort((a, b) =>
      (b._match || 0) - (a._match || 0) ||
      (b._score || 0) - (a._score || 0) ||
      a.title.localeCompare(b.title, 'pt-BR')
    );
  }

  // Busca estrita: todas as palavras relevantes precisam estar no TÍTULO.
  // É o filtro principal para consultas como "Aos pés da cruz".
  function rankTitleResults(items, query) {
    const tokens = queryTokens(query);
    if (!tokens.length) return [];

    const ranked = [];
    for (const item of items || []) {
      const title = tokenSet(cleanTrackTitle(item.title));
      const hits = tokens.filter((word) => title.has(word));
      if (hits.length !== tokens.length) continue;

      const normalizedTitle = normalizeText(cleanTrackTitle(item.title));
      const normalizedQuery = normalizeText(query);
      const exact = normalizedTitle === normalizedQuery;
      ranked.push({
        ...item,
        _match: exact ? 120 : 100 + Math.round((hits.length / tokens.length) * 10),
        _matchType: 'title',
      });
    }
    return sortRanked(ranked);
  }

  // Busca mista: permite "Aline Barros Ressuscitou", desde que pelo menos
  // uma palavra esteja no título, uma no artista e TODAS sejam explicadas.
  // Dados de álbum são deliberadamente ignorados.
  function rankCombinedResults(items, query) {
    const tokens = queryTokens(query);
    if (tokens.length < 2) return [];

    const ranked = [];
    for (const item of items || []) {
      const title = tokenSet(cleanTrackTitle(item.title));
      const artist = tokenSet(cleanArtistName(item.artist));
      const titleHits = tokens.filter((word) => title.has(word));
      const artistHits = tokens.filter((word) => artist.has(word));
      const covered = new Set([...titleHits, ...artistHits]);

      if (!titleHits.length || !artistHits.length || covered.size !== tokens.length) continue;

      const normalizedTitle = normalizeText(cleanTrackTitle(item.title));
      const normalizedQuery = normalizeText(query);
      const score = 80 + Math.round((titleHits.length / tokens.length) * 20);
      ranked.push({
        ...item,
        _match: normalizedTitle === normalizedQuery ? 120 : score,
        _matchType: 'title+artist',
      });
    }
    return sortRanked(ranked);
  }

  // Pesquisa pelo nome do cantor continua possível. Só é usada quando não há
  // nenhuma correspondência de título nem de título+artista.
  function rankArtistResults(items, query) {
    const tokens = queryTokens(query);
    if (!tokens.length) return [];

    const ranked = [];
    for (const item of items || []) {
      const artist = tokenSet(cleanArtistName(item.artist));
      if (!tokens.every((word) => artist.has(word))) continue;
      ranked.push({ ...item, _match: 50, _matchType: 'artist' });
    }
    return sortRanked(ranked);
  }

  function rankResults(items, query) {
    const titleMatches = rankTitleResults(items, query);
    if (titleMatches.length) return titleMatches;

    const combinedMatches = rankCombinedResults(items, query);
    if (combinedMatches.length) return combinedMatches;

    return rankArtistResults(items, query);
  }

  function pickBestMatch(items, targetTitle, targetArtist) {
    if (!items || !items.length) return null;
    const targetT = normalizeText(cleanTrackTitle(targetTitle));
    const targetA = normalizeText(cleanArtistName(targetArtist));

    for (const item of items) {
      if (!item || !item.lyrics) continue;
      const title = normalizeText(cleanTrackTitle(item.title));
      const artist = normalizeText(cleanArtistName(item.artist));

      // Para carregar uma letra, a identidade precisa ser precisa. Não aceitamos
      // apenas 60–75% de semelhança: isso pode devolver outro hino do mesmo cantor.
      if (!targetT || title !== targetT) continue;
      if (targetA && artist !== targetA) continue;
      return item;
    }
    return null;
  }

  async function fetchLrcByTrack(baseUrl, source, title, artist, signal) {
    const params = new URLSearchParams({ track_name: title });
    if (artist) params.set('artist_name', artist);
    const data = await getJson(`${baseUrl}search?${params.toString()}`, 9000, signal, requestHeaders(baseUrl));
    const matches = mapLrcItems(data, source);
    return pickBestMatch(matches, title, artist);
  }

  async function fetchFallbackLyrics(result, signal) {
    const cacheKey = normalizeText(`${result.artist}|${result.title}`);
    if (lyricsCache.has(cacheKey)) return lyricsCache.get(cacheKey);

    const title = cleanTrackTitle(result.title) || result.title;
    const artist = cleanArtistName(result.artist) || result.artist;

    // 1) Se a pesquisa trouxe um ID do LRCLIB, busca exatamente esse registro.
    if (result.source === 'lrclib' && result.id != null) {
      try {
        const item = await getJson(`${LRCLIB}get/${encodeURIComponent(result.id)}`, 8000, signal, requestHeaders(LRCLIB));
        const fetchedTitle = normalizeText(cleanTrackTitle(item && (item.trackName || item.name) || ''));
        const fetchedArtist = normalizeText(cleanArtistName(item && item.artistName || ''));
        const expectedTitle = normalizeText(cleanTrackTitle(result.title));
        const expectedArtist = normalizeText(cleanArtistName(result.artist));
        const sameTitle = fetchedTitle && fetchedTitle === expectedTitle;
        const sameArtist = !expectedArtist || fetchedArtist === expectedArtist;
        const lyrics = sameTitle && sameArtist ? extractLyrics(item) : '';
        if (lyrics) {
          lyricsCache.set(cacheKey, lyrics);
          return lyrics;
        }
      } catch (e) {
        if (e.isAbort) throw e;
      }
    }

    // 2) Consulta precisa por título e artista nos dois serviços compatíveis.
    const directChecks = await Promise.allSettled([
      fetchLrcByTrack(LRCLIB, 'lrclib', title, artist, signal),
      fetchLrcByTrack(KARALYR, 'karalyr', title, artist, signal),
    ]);
    const directMatches = directChecks
      .filter((entry) => entry.status === 'fulfilled' && entry.value)
      .map((entry) => entry.value);
    const directBest = pickBestMatch(directMatches, title, artist);
    if (directBest && directBest.lyrics) {
      lyricsCache.set(cacheKey, directBest.lyrics);
      return directBest.lyrics;
    }

    // 3) Lyrics.ovh: tenta o título/artista original e depois a versão sem complementos.
    const pairs = [[result.artist, result.title]];
    if (title !== result.title || artist !== result.artist) pairs.push([artist, title]);
    for (const [rawArtist, rawTitle] of pairs) {
      if (!rawArtist || !rawTitle) continue;
      try {
        const safeArtist = encodeURIComponent(String(rawArtist).replace(/\//g, ' '));
        const safeTitle = encodeURIComponent(String(rawTitle).replace(/\//g, ' '));
        const data = await getJson(`${LYRICS_OVH}v1/${safeArtist}/${safeTitle}`, 9000, signal);
        if (data && data.lyrics && data.lyrics.trim()) {
          const lyrics = cleanLyrics(data.lyrics);
          lyricsCache.set(cacheKey, lyrics);
          return lyrics;
        }
      } catch (e) {
        if (e.isAbort) throw e;
      }
    }

    // 4) Última tentativa: busca textual ampla e valida título/artista antes de aceitar.
    const broadQuery = sanitizeQuery(`${title} ${artist}`);
    if (broadQuery) {
      const broadChecks = await Promise.allSettled([
        searchLrcCompatible(LRCLIB, 'lrclib', broadQuery, signal),
        searchLrcCompatible(KARALYR, 'karalyr', broadQuery, signal),
      ]);
      const combined = mergeResults(broadChecks
        .filter((entry) => entry.status === 'fulfilled')
        .map((entry) => entry.value));
      const best = pickBestMatch(combined, result.title, result.artist);
      if (best && best.lyrics) {
        lyricsCache.set(cacheKey, best.lyrics);
        return best.lyrics;
      }
    }

    throw new Error('não encontrei uma letra suficientemente correspondente nas fontes online');
  }

  function renderResults(items, sourceLabel) {
    const list = H.$('#iList');
    const lead = H.$('#iLead');
    if (!list) return;
    if (lead && sourceLabel) lead.textContent = sourceLabel;

    if (!items.length) {
      list.innerHTML = `<div class="empty">${H.ico('search')}<p>Nenhum resultado confiável encontrado. Tente pesquisar pelo título e pelo cantor.</p></div>`;
      return;
    }

    list.innerHTML = items.map((item, index) => {
      const sub = [item.artist, item.album].filter(Boolean).join(' · ');
      const color = item.source === 'lrclib'
        ? '#244061'
        : item.source === 'karalyr'
          ? '#24524a'
          : '#2b3a55';
      const status = item.lyrics ? 'Letra disponível' : 'Carregar letra ao selecionar';
      return `<button type="button" class="tile" data-i="${index}" style="--tc:${color}">
        <strong>${H.esc(item.title)}</strong>
        <small>${H.esc(sub || 'Artista desconhecido')}</small>
        <small>${status}</small>
      </button>`;
    }).join('');
  }

  function showSearchError(messages) {
    const list = H.$('#iList');
    const lead = H.$('#iLead');
    const unique = [...new Set(messages.filter(Boolean))].slice(0, 3);
    if (lead) lead.textContent = 'As fontes online não responderam corretamente.';
    if (list) {
      list.innerHTML = `<div class="empty"><p>Falha na busca: ${H.esc(unique.join(' · ') || 'erro de conexão')}.</p><p>Confira a internet e tente novamente.</p></div>`;
    }
  }

  async function search() {
    const input = H.$('#iQuery');
    const button = H.$('#iGo');
    const list = H.$('#iList');
    const query = input ? input.value.trim() : '';

    // Cada nova ação invalida as respostas anteriores, inclusive uma busca que esteja no cache.
    if (activeSearchCtl) activeSearchCtl.abort();
    if (activeOpenCtl) activeOpenCtl.abort();
    activeSearchCtl = null;
    activeOpenCtl = null;
    const seq = ++searchSeq;
    openSeq++;

    if (!query) {
      results = [];
      if (button) button.disabled = false;
      if (list) list.innerHTML = `<div class="empty"><p>Digite o nome do louvor e, de preferência, o cantor.</p></div>`;
      const lead = H.$('#iLead');
      if (lead) lead.textContent = 'Busca gratuita de letras online.';
      return;
    }

    const cacheKey = normalizeText(query);
    if (searchCache.has(cacheKey)) {
      const cached = searchCache.get(cacheKey);
      results = cached.items;
      renderResults(results, cached.label);
      if (button) button.disabled = false;
      return;
    }

    const controller = new AbortController();
    activeSearchCtl = controller;
    const signal = controller.signal;
    if (button) button.disabled = true;
    if (list) list.innerHTML = `<div class="empty"><p>Buscando em LRCLIB, Karalyr e Lyrics.ovh…</p></div>`;
    const lead = H.$('#iLead');
    if (lead) lead.textContent = 'Busca pelo título primeiro; título e artista são conferidos. O nome do álbum não pode incluir músicas sem relação.';

    try {
      // Consulta as três fontes. A relevância é recalculada depois de unir os
      // resultados, para impedir que um provedor acrescente faixas só porque
      // compartilham o álbum ou o artista com a música procurada.
      const checks = await Promise.allSettled([
        searchLrcCompatible(LRCLIB, 'lrclib', query, signal),
        searchLrcCompatible(KARALYR, 'karalyr', query, signal),
        searchLyricsOvh(query, signal),
      ]);
      if (seq !== searchSeq || signal.aborted) return;

      const lrcItems = checks[0].status === 'fulfilled' ? checks[0].value : [];
      const karItems = checks[1].status === 'fulfilled' ? checks[1].value : [];
      const ovhItems = checks[2].status === 'fulfilled' ? checks[2].value : [];
      const errors = checks
        .filter((entry) => entry.status === 'rejected' && !entry.reason.isAbort)
        .map((entry) => entry.reason.message);

      // `rankResults` prioriza correspondência integral no título; depois aceita
      // título+artista (consulta combinada) e, por último, pesquisa só por artista.
      // O álbum nunca entra no cálculo de relevância.
      results = rankResults(mergeResults([lrcItems, karItems, ovhItems]), query);
      const items = results;
      const usedSources = [];
      if (items.some((item) => item.source === 'lrclib')) usedSources.push('LRCLIB');
      if (items.some((item) => item.source === 'karalyr')) usedSources.push('Karalyr');
      if (items.some((item) => item.source === 'ovh')) usedSources.push('Lyrics.ovh');

      if (seq !== searchSeq || signal.aborted) return;

      if (items.length) {
        const label = usedSources.length
          ? `Resultados encontrados em ${[...new Set(usedSources)].join(' + ')}. Se a letra não estiver pronta, selecione a música para carregá-la.`
          : 'Resultados encontrados. Selecione uma música para carregar a letra.';
        searchCache.set(cacheKey, { items, label });
        renderResults(items, label);
      } else if (errors.length >= 2) {
        showSearchError(errors);
      } else {
        renderResults([], 'Nenhuma correspondência encontrada nas fontes consultadas.');
      }
    } catch (e) {
      if (seq !== searchSeq || e.isAbort) return;
      showSearchError([e.message]);
    } finally {
      if (seq === searchSeq) {
        activeSearchCtl = null;
        if (button) button.disabled = false;
      }
    }
  }

  function showInRail(item, lyrics) {
    cur = {
      title: item.title,
      author: item.artist,
      category: 'Louvor',
      key: '',
      lyrics,
    };
    let saved = false;
    H.rail.show({
      title: item.title,
      sub: item.artist || 'Internet',
      kind: 'song',
      id: `net:${item.artist}|${item.title}`,
      slides: H.buildSlides(
        H.parseLyrics(lyrics),
        `${item.title}${item.artist ? ' – ' + item.artist : ''}`,
        H.state.style.repeatChorus
      ),
      actions: `<button type="button" data-a="save">${H.ico('save')}Salvar na biblioteca</button>`,
      onAction: (action) => {
        if (action !== 'save' || !cur) return;
        if (saved) {
          H.toast('Este louvor já foi salvo em Louvores.');
          return;
        }
        H.songs.add(cur);
        saved = true;
        H.toast('Salvo em Louvores.');
      },
    });
  }

  async function openResult(index) {
    const item = results[index];
    if (!item) return;

    if (activeOpenCtl) activeOpenCtl.abort();
    const controller = new AbortController();
    activeOpenCtl = controller;
    const signal = controller.signal;
    const seq = ++openSeq;

    H.$$('#iList .tile').forEach((tile, position) => tile.classList.toggle('sel', position === index));

    if (item.lyrics) {
      showInRail(item, item.lyrics);
      activeOpenCtl = null;
      return;
    }

    H.rail.show({ title: item.title, sub: 'Carregando e conferindo a letra…', slides: [] });
    try {
      const lyrics = await fetchFallbackLyrics(item, signal);
      if (seq !== openSeq || signal.aborted) return;
      item.lyrics = lyrics;
      lyricsCache.set(normalizeText(`${item.artist}|${item.title}`), lyrics);
      showInRail(item, lyrics);
    } catch (e) {
      if (seq !== openSeq || e.isAbort) return;
      cur = null;
      H.rail.show({
        title: item.title,
        sub: 'Não foi possível carregar uma letra correspondente: ' + e.message,
        slides: [],
      });
    } finally {
      if (seq === openSeq) activeOpenCtl = null;
    }
  }

  H.internet = {
    init() {
      const button = H.$('#iGo');
      const input = H.$('#iQuery');
      const list = H.$('#iList');
      if (button) button.onclick = search;
      if (input) input.onkeydown = (e) => { if (e.key === 'Enter') search(); };
      if (list) list.onclick = (e) => {
        const row = e.target.closest('[data-i]');
        if (row) openResult(+row.dataset.i);
      };
    },
  };
})();
