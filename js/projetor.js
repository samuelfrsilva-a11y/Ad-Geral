// Janela de projeção: só mostra o conteúdo recebido do painel.
(function () {
  const H = window.H;
  const stage = H.$('#stage');
  const ch = new BroadcastChannel('holyrics-web');
  let state = { screen: 'normal', slide: null, wallpaper: H.WALLS[0], dim: 35, blur: 0, style: { ...H.DEFAULT_STYLE, ...H.ls.get('style', {}) } };
  const fx = H.ls.get('wpfx', null);
  if (fx) { state.dim = fx.dim; state.blur = fx.blur; }

  const draw = () => H.renderStage(stage, state);
  draw();
  // Estado inicial local (caso o painel ainda não tenha respondido).
  H.idb.get('wp_current').then((w) => { if (w && !state._fromPanel) { state.wallpaper = w; draw(); } });
  H.idb.get('idle_current').then((w) => { if (w && !state._fromPanel) { state.idle = w; draw(); } });

  ch.onmessage = (e) => {
    if (e.data.type === 'state') { state = { ...e.data.state, _fromPanel: true }; draw(); }
  };
  ch.postMessage({ type: 'hello' });
  // Relógio de reserva para a projeção automática: esta janela fica sempre visível (não é freada pelo navegador).
  setInterval(() => ch.postMessage({ type: 'tick' }), 250);
  addEventListener('beforeunload', () => ch.postMessage({ type: 'bye' }));
  addEventListener('resize', draw);

  const toggleFs = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => {});
  };
  addEventListener('dblclick', toggleFs);

  addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === 'f' || k === 'F') { toggleFs(); return; }
    if (k === 'Escape') { state.slide = null; state.screen = 'normal'; draw(); } // volta ao papel de parede já
    if (['Escape', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'b', 'B', 'w', 'W', 'a', 'A', '+', '-'].includes(k)) {
      e.preventDefault();
      ch.postMessage({ type: 'key', key: k });
    }
  });

  // Esconde o cursor após 2s parado; some a dica ao entrar em tela cheia ou após 8s.
  let t;
  const wake = () => { document.body.classList.remove('nocursor'); clearTimeout(t); t = setTimeout(() => document.body.classList.add('nocursor'), 2000); };
  addEventListener('mousemove', wake); wake();
  const hint = H.$('#hint');
  setTimeout(() => hint.classList.add('off'), 8000);
  document.addEventListener('fullscreenchange', () => hint.classList.add('off'));
})();
