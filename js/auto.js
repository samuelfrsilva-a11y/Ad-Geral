// Projeção automática: avança os slides sozinho.
//  • Modo "Tempo": estima quanto cada slide leva (palavras por minuto na leitura da Bíblia,
//    sílabas por segundo no canto) e APRENDE o seu ritmo quando você avança manualmente.
//  • Modo "Voz" (experimental): ouve o microfone e troca o slide quando as últimas palavras
//    do slide são faladas (Web Speech API, Chrome/Edge, precisa de internet e microfone).
(function () {
  const H = (window.H = window.H || {});

  const DEF = {
    mode: 'time',        // 'time' | 'voice'
    speeds: { song: 1, bible: 1 }, // ritmo (>1 = mais rápido), separado para louvores e Bíblia
    wpm: 160,            // leitura da Bíblia: palavras por minuto
    sps: 2.2,            // canto: sílabas por segundo
    linePause: 0.7,      // canto: respiro por linha (s)
    endPause: 3.5,       // canto: pausa no fim de cada estrofe/coro (s)
    readPad: 0.4,        // leitura: pausa no fim de cada versículo (s)
    minSec: 3.5,         // tempo mínimo por slide (s)
    finishSong: 'wall',  // ao terminar um louvor: wall | stay | loop
    finishBible: 'stay', // ao terminar a leitura: wall | stay
    learn: true,         // aprender com meus avanços manuais
    keep: false,         // manter ligado ao projetar outro item
    voiceSens: 0.55,     // voz: cobertura mínima do slide (0 a 1)
    showHeard: true,     // voz: mostrar o texto reconhecido
    factors: { song: 1, bible: 1 }, // multiplicadores de tempo aprendidos
    itemF: {},                      // ritmo aprendido por hino/louvor
  };
  // Versão da calibração. 2 = Bíblia mais ágil, pausas maiores nos louvores, ritmo separado por tipo.
  const CFG_VER = 2;
  const stored = H.ls.get('auto', {});
  const cfg = Object.assign({}, DEF, stored);
  if ((stored.ver || 1) < CFG_VER) {
    // Ajustes salvos na calibração antiga: volta aos novos padrões e zera o aprendizado
    // (ele era relativo à calibração anterior e pode ter sido contaminado ao folhear slides).
    Object.assign(cfg, { wpm: DEF.wpm, sps: DEF.sps, linePause: DEF.linePause, endPause: DEF.endPause, readPad: DEF.readPad, minSec: DEF.minSec, speeds: {}, factors: {}, itemF: {} });
  }
  cfg.ver = CFG_VER;
  delete cfg.speed;
  cfg.speeds = Object.assign({}, DEF.speeds, cfg.speeds || {});
  cfg.factors = Object.assign({}, DEF.factors, cfg.factors || {});
  cfg.itemF = cfg.itemF || {};
  const save = () => H.ls.set('auto', cfg);
  const speedOf = (k) => (cfg.speeds && cfg.speeds[k]) || 1;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const now = () => performance.now();

  // ---------- Estimativa de tempo ----------
  const VOW = new Set('aeiouáéíóúâêôãõàü');
  const STRONG = new Set('aeoáéóâêôàãõ');
  // Contagem aproximada de sílabas em português (ditongos juntos, hiatos separados).
  function syll(w) {
    let n = 0, prev = '';
    for (const ch of w.toLowerCase().normalize('NFC')) {
      if (VOW.has(ch)) {
        if (!prev) n++;
        else if (ch === 'í' || ch === 'ú') n++;
        else if (STRONG.has(prev) && STRONG.has(ch) && !((prev === 'ã' || prev === 'õ') && (ch === 'o' || ch === 'e'))) n++;
        prev = ch;
      } else prev = '';
    }
    return Math.max(1, n);
  }
  const words = (text) => text.replace(/\d+/g, ' ').split(/\s+/).filter((w) => /\p{L}/u.test(w));
  const textOf = (slide) => String((slide && slide.blocks && slide.blocks[0] && slide.blocks[0].text) || '');

  // Tempo "natural" do slide, antes do ritmo aprendido e do ajuste de velocidade.
  function baseSeconds(slide, kind) {
    const text = textOf(slide);
    const ws = words(text);
    if (kind === 'bible') {
      const pauses = (text.match(/[,;:]/g) || []).length * 0.25 + (text.match(/[.!?…]/g) || []).length * 0.5;
      return ws.length / (cfg.wpm / 60) + pauses + cfg.readPad;
    }
    const lines = text.split('\n').filter((l) => l.trim()).length;
    const syl = ws.reduce((a, w) => a + syll(w), 0);
    return syl / cfg.sps + lines * cfg.linePause + cfg.endPause;
  }
  function estimate(slide, kind, id) {
    const f = (kind === 'song' && id && cfg.itemF[id]) || cfg.factors[kind] || 1;
    return clamp(baseSeconds(slide, kind) * f / speedOf(kind), cfg.minSec, 120);
  }
  const fx = (v) => v.toFixed(1).replace('.', ',') + '×';
  const fmt = (s) => {
    s = Math.round(s);
    if (s < 60) return s + ' s';
    const m = Math.floor(s / 60), r = s % 60;
    return r ? `${m} min ${r} s` : `${m} min`;
  };

  // ---------- Estado ----------
  const E = { on: false, paused: false, mode: cfg.mode, internal: false, acc: 0, dur: 0, last: 0, shownAt: 0, voiceErr: '' };
  let run = null;   // item em execução: { uid, id, kind, slides, idx }
  let track = null; // último slide projetado (base do aprendizado)
  let stopTicker = null;

  // Ticker em Web Worker: não é freado quando a janela do operador fica em segundo plano.
  function makeTicker(ms, fn) {
    let interval = null, worker = null, got = false;
    const fallback = () => { if (worker) { worker.terminate(); worker = null; } if (!interval) interval = setInterval(fn, ms); };
    try {
      const url = URL.createObjectURL(new Blob([`setInterval(function(){postMessage(0)},${ms})`], { type: 'text/javascript' }));
      worker = new Worker(url);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      worker.onmessage = () => { got = true; fn(); };
      worker.onerror = fallback;
      setTimeout(() => { if (!got && worker) fallback(); }, 800);
    } catch (_) { fallback(); }
    return () => { if (worker) worker.terminate(); if (interval) clearInterval(interval); worker = null; interval = null; };
  }

  // Mantém a tela do computador acordada enquanto o automático roda.
  let lock = null;
  async function wake(on) {
    try {
      if (on && 'wakeLock' in navigator && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); }
      else if (!on && lock) { await lock.release(); lock = null; }
    } catch (_) { /* sem suporte ou negado: segue sem */ }
  }
  document.addEventListener('visibilitychange', () => { if (E.on && document.visibilityState === 'visible') wake(true); });

  // ---------- Aprendizado do ritmo ----------
  // Aprendizado conservador: só considera avanços próximos do ritmo estimado (folhear slides, pausas
  // longas ou cliques acidentais ficam de fora) e limita o quanto o ritmo pode se afastar do padrão.
  const A_KIND = 0.12, A_ITEM = 0.35, F_MIN = 0.6, F_MAX = 1.6;
  function learn(t, actual) {
    if (!cfg.learn || !t || !t.slide) return;
    const base = baseSeconds(t.slide, t.kind);
    if (base <= 0) return;
    const r = actual / estimate(t.slide, t.kind, t.id);
    if (r < 0.6 || r > 1.7) return;
    const k = t.kind, target = clamp(actual * speedOf(k) / base, F_MIN, F_MAX);
    cfg.factors[k] = clamp((cfg.factors[k] || 1) * (1 - A_KIND) + target * A_KIND, F_MIN, F_MAX);
    if (k === 'song' && t.id) cfg.itemF[t.id] = clamp((cfg.itemF[t.id] ?? cfg.factors.song) * (1 - A_ITEM) + target * A_ITEM, F_MIN, F_MAX);
    save();
    H.rail.durations();
    learnedLabel();
  }

  // ---------- Motor por tempo ----------
  function startSlide() {
    E.acc = 0;
    E.dur = estimate(H.state.slide, run.kind, run.id);
    E.shownAt = now();
    voice.reset();
  }
  function go(i) {
    run.idx = i;
    E.internal = true;
    try {
      if (H.rail.meta().uid === run.uid) H.rail.go(i); else H.project(run.slides[i]);
    } finally { E.internal = false; }
    startSlide();
  }
  function next() {
    if (!run) return stop();
    if (run.idx < run.slides.length - 1) go(run.idx + 1); else finish();
  }
  function finish() {
    const act = run.kind === 'bible' ? cfg.finishBible : cfg.finishSong;
    if (act === 'loop' && run.kind !== 'bible') { go(0); return; }
    if (act === 'wall') {
      E.internal = true;
      try { H.clear(); } finally { E.internal = false; }
      H.toast('Automático concluído: papel de parede');
    } else H.toast('Automático concluído');
    stop();
  }

  function tick() {
    if (!E.on || E.paused) return;
    const t = now(), dt = Math.min(t - E.last, 1500);
    E.last = t;
    if (E.mode === 'time') {
      if (H.state.screen === 'normal' && H.state.slide) E.acc += dt / 1000; // tela preta/branca congela a contagem
      if (E.acc >= E.dur) next();
    }
    if (E.on) ui();
  }

  function start() {
    const m = H.rail.meta();
    if (!m.count) { H.toast('Escolha um hino, louvor ou versículo primeiro.'); return; }
    if (E.mode === 'voice' && !voice.supported()) {
      H.toast('Reconhecimento de voz indisponível neste navegador (use Chrome ou Edge). Usando o modo por tempo.');
      E.mode = cfg.mode = 'time'; save();
    }
    const continuing = !!H.state.slide && !!track && track.uid === m.uid && m.end >= 0;
    run = { uid: m.uid, id: m.id, kind: m.kind, slides: m.slides.slice(), idx: continuing ? m.end : -1 };
    E.on = true; E.paused = false; E.voiceErr = ''; E.last = now();
    if (stopTicker) stopTicker();
    stopTicker = makeTicker(100, tick);
    wake(true);
    if (continuing) startSlide();
    else go(m.kind === 'bible' && m.idx >= 0 && m.idx < m.count - 1 ? m.idx : 0);
    if (E.mode === 'voice') voice.start();
    ui();
  }
  function pause() { E.paused = true; voice.stop(); ui(); }
  function resume() { E.paused = false; E.last = now(); E.voiceErr = ''; if (E.mode === 'voice') voice.start(); ui(); }
  function stop() {
    E.on = false; E.paused = false; run = null;
    if (stopTicker) { stopTicker(); stopTicker = null; }
    voice.stop();
    wake(false);
    ui();
  }
  function toggle() { if (!E.on) start(); else if (E.paused) resume(); else pause(); }

  function setMode(m) {
    if (m === 'voice' && !voice.supported()) { H.toast('Reconhecimento de voz indisponível neste navegador (use Chrome ou Edge).'); m = 'time'; }
    cfg.mode = E.mode = m; save();
    if (E.on && !E.paused) { if (m === 'voice') { E.voiceErr = ''; voice.start(); } else { voice.stop(); if (run) startSlide(); } }
    syncSettings();
    ui();
  }
  // Ritmo separado por tipo de conteúdo: os botões + e − valem para o item atual (Bíblia ou louvor).
  const curKind = () => (E.on && run ? run.kind : H.rail.meta().kind);
  function bump(d) { const k = curKind(); setSpeed(k, speedOf(k) + d); }
  function setSpeed(kind, v) {
    const frac = E.dur ? E.acc / E.dur : 0;
    cfg.speeds[kind] = clamp(Math.round(v * 10) / 10, 0.5, 2);
    save();
    if (E.on && E.mode === 'time' && run && run.kind === kind && H.state.slide) { E.dur = estimate(H.state.slide, run.kind, run.id); E.acc = frac * E.dur; }
    H.rail.durations();
    syncSettings();
    ui();
  }

  // ---------- Reação ao que é projetado ----------
  H.on('slide', (slide) => {
    const m = H.rail.meta(), t = now();
    if (!E.internal) { // projeção manual (clique, setas, outro item)
      if (track && track.uid === m.uid && m.idx === track.end + 1) learn(track, (t - track.t) / 1000);
      if (E.on) {
        if (run && m.uid === run.uid) { run.idx = m.end; startSlide(); }
        else if (cfg.keep && m.count) { run = { uid: m.uid, id: m.id, kind: m.kind, slides: m.slides.slice(), idx: m.end }; startSlide(); }
        else stop();
      }
    }
    track = { uid: m.uid, id: m.id, kind: m.kind, idx: m.idx, end: m.end, t, slide };
  });
  H.on('clear', () => { track = null; if (E.on) stop(); });
  H.on('rail', () => ui());
  H.on('tick', () => tick());

  // ---------- Modo voz ----------
  const tokens = (s) => H.norm(s).split(/[^a-z]+/).filter(Boolean);
  function lev(a, b) {
    const m = a.length, n = b.length;
    if (Math.abs(m - n) > 2) return 3;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }
  // Palavras "iguais" para o reconhecimento de voz (tolera plural, pequenas trocas).
  function eq(a, b) {
    if (a === b) return true;
    const mn = Math.min(a.length, b.length);
    if (mn < 3) return false;
    if (mn >= 4 && (a.startsWith(b) || b.startsWith(a)) && Math.abs(a.length - b.length) <= 2) return true;
    if (mn >= 5 && lev(a, b) <= 1) return true;
    return mn >= 8 && lev(a, b) <= 2;
  }
  // As últimas palavras do slide aparecem, em ordem e coladas, no fim do que foi ouvido?
  function tailHit(tail, hay, allowMiss) {
    const last = tail[tail.length - 1];
    for (let q = hay.length - 1; q >= 0; q--) {
      if (!eq(last, hay[q])) continue;
      let pos = q, miss = 0, ok = true;
      for (let t = tail.length - 2; t >= 0; t--) {
        let f = -1;
        for (let d = 1; d <= 3 && pos - d >= 0; d++) if (eq(tail[t], hay[pos - d])) { f = pos - d; break; }
        if (f < 0) { if (++miss > allowMiss) { ok = false; break; } } else pos = f;
      }
      if (ok) return true;
    }
    return false;
  }
  // Fração das palavras do slide encontradas, em ordem, no que foi ouvido.
  function cover(exp, hay) {
    let p = 0, n = 0;
    for (const w of exp) for (let q = p; q < hay.length; q++) if (eq(w, hay[q])) { n++; p = q + 1; break; }
    return n / exp.length;
  }
  // Devolve o índice do slide que acabou de ser lido (ou -1). Também detecta pulos de até 2 slides.
  function findAdvance(slides, i, win, sens) {
    const cur = tokens(textOf(slides[i])).join(' ');
    for (let j = i; j <= Math.min(i + 2, slides.length - 1); j++) {
      const exp = tokens(textOf(slides[j]));
      if (!exp.length) continue;
      if (j > i && (exp.join(' ') === cur || win.length < exp.length * 0.5)) continue; // coro repetido não é "pulo"
      const k = exp.length <= 2 ? exp.length : clamp(Math.round(exp.length * 0.25), 2, 4);
      if (tailHit(exp.slice(-k), win, k >= 4 ? 1 : 0) && cover(exp, win) >= (j === i ? sens : Math.max(sens, 0.7))) return j;
    }
    return -1;
  }

  const voice = {
    rec: null, on: false, finals: [], cur: [], consumed: 0, last: '',
    supported() { return !!(window.SpeechRecognition || window.webkitSpeechRecognition); },
    reset() { this.consumed = this.cur.length; },
    start() {
      if (this.on) return;
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) return;
      const r = new SR();
      r.lang = 'pt-BR'; r.continuous = true; r.interimResults = true; r.maxAlternatives = 1;
      r.onresult = (e) => this.onResult(e);
      r.onerror = (e) => this.onError(e);
      r.onend = () => { // o Chrome encerra a escuta sozinho de tempos em tempos: reinicia
        if (this.on && E.on && !E.paused && E.mode === 'voice') setTimeout(() => { if (this.on && this.rec === r) { try { r.start(); } catch (_) { /* já ativo */ } } }, 300);
      };
      this.rec = r; this.on = true; this.finals = []; this.cur = []; this.consumed = 0; this.last = '';
      try { r.start(); } catch (_) { this.on = false; this.rec = null; E.voiceErr = 'Não foi possível iniciar o microfone.'; }
    },
    stop() {
      this.on = false;
      const r = this.rec; this.rec = null;
      if (r) { r.onend = r.onresult = r.onerror = null; try { r.abort(); } catch (_) { /* ok */ } }
    },
    onError(e) {
      const code = e && e.error;
      if (code === 'no-speech' || code === 'aborted') return;
      const msg = code === 'not-allowed' || code === 'service-not-allowed' ? 'Permissão do microfone negada. Libere o microfone para este site.'
        : code === 'audio-capture' ? 'Microfone não encontrado.'
          : code === 'network' ? 'O reconhecimento de voz precisa de internet.' : 'Erro no reconhecimento de voz: ' + code;
      E.voiceErr = msg; H.toast(msg);
      E.paused = true; this.stop(); ui();
    },
    onResult(e) {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i], t = res[0].transcript;
        if (res.isFinal) this.finals.push(...tokens(t)); else interim += ' ' + t;
      }
      if (this.finals.length > 400) { const drop = this.finals.length - 400; this.finals.splice(0, drop); this.consumed = Math.max(0, this.consumed - drop); }
      this.cur = this.finals.concat(tokens(interim));
      if (this.consumed > this.cur.length) this.consumed = this.cur.length;
      this.last = this.cur.slice(-7).join(' ');
      voiceCheck();
      ui();
    },
  };

  function voiceCheck() {
    if (!run || !E.on || E.paused || E.mode !== 'voice') return;
    const win = voice.cur.slice(voice.consumed);
    if (win.length < 2) return;
    const j = findAdvance(run.slides, run.idx, win, cfg.voiceSens);
    if (j < 0) return;
    // A fala do leitor calibra o modo por tempo (aprende o ritmo real).
    if (j === run.idx) learn({ uid: run.uid, id: run.id, kind: run.kind, slide: run.slides[j] }, (now() - E.shownAt) / 1000);
    voice.consumed = voice.cur.length;
    if (j + 1 < run.slides.length) go(j + 1); else finish();
  }

  // ---------- Interface (cartão na coluna lateral) ----------
  const cache = {};
  const setText = (el, t) => { if (el && cache[el.id] !== t) { cache[el.id] = t; el.textContent = t; } };
  function statusText() {
    if (E.on && run) {
      const n = run.slides.length, pos = `Slide ${Math.min(run.idx + 1, n)} de ${n}`;
      if (E.paused) return E.voiceErr || `Pausado · ${pos}`;
      if (E.mode === 'voice') return E.voiceErr || (cfg.showHeard && voice.last ? `Ouvindo: “${voice.last}”` : `Ouvindo… · ${pos}`);
      const left = Math.max(0, Math.ceil(E.dur - E.acc));
      const hold = H.state.screen !== 'normal' ? ' · em espera' : '';
      return run.idx >= n - 1 ? `${pos} · termina em ${left} s${hold}` : `${pos} · próximo em ${left} s${hold}`;
    }
    const m = H.rail.meta();
    if (!m.count) return 'Escolha um hino, louvor ou versículo';
    return `Pronto · ${m.count} slides · ~${fmt(m.slides.reduce((a, s) => a + estimate(s, m.kind, m.id), 0))}`;
  }
  function ui() {
    const btn = H.$('#autoBtn');
    if (!btn) return;
    const st = !E.on ? 'off' : E.paused ? 'paused' : 'on';
    if (cache.st !== st) {
      cache.st = st;
      btn.innerHTML = st === 'on' ? `${H.ico('pause')}Pausar` : st === 'paused' ? `${H.ico('play')}Continuar` : `${H.ico('play')}Automático`;
      btn.classList.toggle('primary', st !== 'on');
      H.$('#autoCard').classList.toggle('live', st === 'on');
    }
    H.$$('#autoMode button').forEach((b) => b.classList.toggle('on', b.dataset.m === E.mode));
    H.$('#autoCard').classList.toggle('voice', E.mode === 'voice');
    const ck = curKind();
    setText(H.$('#autoSpeed'), fx(speedOf(ck)));
    const title = `Ritmo ${ck === 'bible' ? 'da Bíblia' : 'dos louvores'} (teclas + e −)`;
    if (cache.stTitle !== title) { cache.stTitle = title; H.$('.stepper').title = title; }
    const bar = H.$('#autoBar');
    if (bar) bar.style.width = (E.on && E.mode === 'time' && E.dur ? clamp(E.acc / E.dur, 0, 1) * 100 : 0).toFixed(1) + '%';
    setText(H.$('#autoStatus'), statusText());
  }

  // ---------- Configurações (aba Configurações) ----------
  const pct = (f) => (Math.abs(f - 1) < 0.03 ? 'padrão' : f > 1 ? `${Math.round((f - 1) * 100)}% mais lento` : `${Math.round((1 - f) * 100)}% mais rápido`);
  function learnedLabel() {
    const el = H.$('#aLearned');
    if (el) el.textContent = `Louvores: ${pct(cfg.factors.song)} · Bíblia: ${pct(cfg.factors.bible)} · ${Object.keys(cfg.itemF).length} hino(s)/louvor(es) com ritmo próprio`;
    const ex = H.$('#aExample');
    if (ex) {
      const bible = { blocks: [{ text: 'palavra palavra palavra palavra palavra palavra palavra palavra, palavra palavra palavra palavra palavra palavra palavra palavra, palavra palavra palavra palavra.' }] };
      const song = { blocks: [{ text: Array(4).fill('la la la la la la la la').join('\n') }] };
      ex.textContent = `Exemplos com os ajustes atuais: versículo de 20 palavras ≈ ${fmt(estimate(bible, 'bible', ''))} · estrofe de 4 linhas (32 sílabas) ≈ ${fmt(estimate(song, 'song', ''))}`;
    }
  }
  function syncSettings() {
    if (!H.$('#aMode')) return;
    H.$('#aMode').value = cfg.mode;
    for (const [id, k] of [['aSpeedS', 'song'], ['aSpeedB', 'bible']]) {
      const el = H.$('#' + id);
      if (el) { el.value = speedOf(k); H.$('#' + id + 'V').textContent = fx(speedOf(k)); }
    }
    learnedLabel();
  }
  function mountSettings() {
    const box = H.$('#autoSettings');
    if (!box) return;
    const vs = voice.supported();
    box.innerHTML = `<h3>${H.ico('clock')}Projeção automática</h3>
      <p class="lead">Avança os slides sozinho (botão <b>Automático</b> na coluna esquerda ou tecla <kbd>A</kbd>). No modo por tempo, a Bíblia é medida em palavras por minuto (com pausa nas vírgulas e pontos) e o canto em sílabas por segundo (com respiro entre as linhas). Cada slide ainda ganha uma <b>pausa no final</b>, ajustável abaixo. Quando você avança um slide no ritmo do culto, o app <b>aprende o seu ritmo</b>.</p>
      <div class="fx">
        <label>Modo</label><select id="aMode"><option value="time">Por tempo estimado</option><option value="voice"${vs ? '' : ' disabled'}>Acompanhar a voz (experimental)${vs ? '' : ' – indisponível aqui'}</option></select>
        <label>Ritmo dos louvores: <b id="aSpeedSV"></b></label><input type="range" id="aSpeedS" min="0.5" max="2" step="0.1">
        <label>Ritmo da Bíblia: <b id="aSpeedBV"></b></label><input type="range" id="aSpeedB" min="0.5" max="2" step="0.1">
        <label>Leitura: <b id="aWpmV"></b> palavras/min</label><div class="row-actions"><input type="range" id="aWpm" min="80" max="240" step="5" style="flex:1;min-width:120px"><button data-wpm="140">Lenta</button><button data-wpm="160">Normal</button><button data-wpm="185">Rápida</button></div>
        <label>Pausa no fim de cada versículo: <b id="aPadV"></b> s</label><input type="range" id="aPad" min="0" max="3" step="0.1">
        <label>Canto: <b id="aSpsV"></b> sílabas/s</label><div class="row-actions"><input type="range" id="aSps" min="1.2" max="4" step="0.1" style="flex:1;min-width:120px"><button data-sps="1.7">Lento</button><button data-sps="2.2">Normal</button><button data-sps="3">Animado</button></div>
        <label>Respiro entre linhas: <b id="aLineV"></b> s</label><input type="range" id="aLine" min="0" max="1.5" step="0.1">
        <label>Pausa no fim de cada estrofe/coro: <b id="aEndV"></b> s</label><input type="range" id="aEnd" min="0" max="6" step="0.5">
        <label>Tempo mínimo por slide: <b id="aMinV"></b> s</label><input type="range" id="aMin" min="2" max="10" step="0.5">
        <label>Ao terminar um louvor</label><select id="aFinS"><option value="wall">Voltar ao papel de parede</option><option value="stay">Ficar no último slide</option><option value="loop">Repetir do início</option></select>
        <label>Ao terminar a leitura</label><select id="aFinB"><option value="stay">Ficar no último versículo</option><option value="wall">Voltar ao papel de parede</option></select>
        <label>Sensibilidade da voz</label><select id="aSens"><option value="0.4">Alta (troca com menos palavras reconhecidas)</option><option value="0.55">Normal</option><option value="0.7">Rígida (exige mais do slide)</option></select>
      </div>
      <label class="ck"><input type="checkbox" id="aLearn"> Aprender meu ritmo quando eu avançar manualmente</label>
      <label class="ck"><input type="checkbox" id="aKeep"> Manter o automático ligado ao projetar outro item</label>
      <label class="ck"><input type="checkbox" id="aHeard"> Mostrar o texto reconhecido no modo voz</label>
      <div class="learned"><b>Ritmo aprendido</b><span id="aLearned"></span><button id="aReset" class="danger">Zerar aprendizado</button></div>
      <small id="aExample"></small>
      <small>Modo voz: funciona no Chrome/Edge, com internet e microfone (o ideal é abrir pelo GitHub Pages ou localhost). Serve melhor para a leitura da Palavra; em louvores com instrumentos a precisão cai. Cada troca por voz também calibra o modo por tempo.</small>`;

    const changed = (key) => {
      save();
      if (key === 'mode') { setMode(cfg.mode); return; }
      // Mudou um parâmetro de tempo: recalcula o slide em andamento sem perder o progresso.
      if (E.on && E.mode === 'time' && run && H.state.slide) { const frac = E.dur ? E.acc / E.dur : 0; E.dur = estimate(H.state.slide, run.kind, run.id); E.acc = frac * E.dur; }
      H.rail.durations(); learnedLabel(); ui();
    };
    const bind = (id, key, o = {}) => {
      const el = H.$('#' + id), v = H.$('#' + id + 'V');
      if (el.type === 'checkbox') el.checked = !!cfg[key]; else el.value = cfg[key];
      const show = () => { if (v) v.textContent = o.fmt ? o.fmt(cfg[key]) : cfg[key]; };
      show();
      el.oninput = el.onchange = () => { cfg[key] = el.type === 'checkbox' ? el.checked : o.str ? el.value : +el.value; show(); changed(key); };
    };
    bind('aMode', 'mode', { str: true });
    const dec = (v) => v.toFixed(1).replace('.', ',');
    H.$('#aSpeedS').oninput = (e) => setSpeed('song', +e.target.value);
    H.$('#aSpeedB').oninput = (e) => setSpeed('bible', +e.target.value);
    bind('aWpm', 'wpm'); bind('aPad', 'readPad', { fmt: dec }); bind('aSps', 'sps', { fmt: dec });
    bind('aLine', 'linePause', { fmt: dec }); bind('aEnd', 'endPause', { fmt: dec }); bind('aMin', 'minSec', { fmt: dec });
    bind('aFinS', 'finishSong', { str: true }); bind('aFinB', 'finishBible', { str: true }); bind('aSens', 'voiceSens');
    bind('aLearn', 'learn'); bind('aKeep', 'keep'); bind('aHeard', 'showHeard');
    box.onclick = (e) => {
      const p = e.target.closest('[data-sps]'), w = e.target.closest('[data-wpm]');
      if (p) { cfg.sps = +p.dataset.sps; H.$('#aSps').value = cfg.sps; H.$('#aSpsV').textContent = dec(cfg.sps); changed('sps'); }
      else if (w) { cfg.wpm = +w.dataset.wpm; H.$('#aWpm').value = cfg.wpm; H.$('#aWpmV').textContent = cfg.wpm; changed('wpm'); }
      else if (e.target.closest('#aReset')) { cfg.factors = { song: 1, bible: 1 }; cfg.itemF = {}; save(); H.rail.durations(); learnedLabel(); ui(); H.toast('Aprendizado zerado.'); }
    };
    syncSettings();
  }

  function init() {
    H.$('#autoBtn').onclick = toggle;
    H.$('#autoMode').onclick = (e) => { const b = e.target.closest('[data-m]'); if (b && !b.disabled) setMode(b.dataset.m); };
    H.$('#autoSlow').onclick = () => bump(-0.1);
    H.$('#autoFast').onclick = () => bump(0.1);
    if (!voice.supported()) {
      const vb = H.$('#autoMode [data-m=voice]');
      vb.disabled = true; vb.title = 'Indisponível neste navegador (use Chrome ou Edge)';
      if (E.mode === 'voice') E.mode = cfg.mode = 'time';
    }
    ui();
  }

  H.auto = {
    cfg, estimate, fmt, init, mountSettings, toggle, stop,
    faster: () => bump(0.1), slower: () => bump(-0.1),
    get running() { return E.on; },
    _t: { syll, tokens, findAdvance, tailHit, cover, baseSeconds, E, voice }, // usado nos testes
  };
})();
