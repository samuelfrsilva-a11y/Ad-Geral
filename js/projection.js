// Estado da projeção, canal entre painel e janela de projeção, abrir no 2º monitor.
(function () {
  const H = (window.H = window.H || {});

  H.state = {
    screen: 'normal', // normal | black | white
    slide: null,      // { label, blocks:[{text, ref}] } ou null (= só papel de parede)
    wallpaper: H.WALLS[0], // fundo atrás dos textos
    idle: null,            // papel de parede (logo da igreja) mostrado quando não há texto
    dim: 35,
    blur: 0,
    style: { ...H.DEFAULT_STYLE, ...H.ls.get('style', {}) },
  };
  const fx = H.ls.get('wpfx', null);
  if (fx) { H.state.dim = fx.dim; H.state.blur = fx.blur; }

  H.ctx = null; // contexto de navegação: { step(d) }
  H.setContext = (c) => { H.ctx = c; };
  H.step = (d) => { if (H.ctx && H.ctx.step) H.ctx.step(d); };

  const ch = (H.channel = new BroadcastChannel('holyrics-web'));
  let preview;

  H.send = () => {
    if (!preview) { preview = H.$('#preview'); if (preview) H.buildStage(preview); }
    if (preview) H.renderStage(preview, H.state);
    ch.postMessage({ type: 'state', state: H.state });
    const l = H.$('#nowLabel');
    if (l) l.textContent = H.state.screen !== 'normal' ? (H.state.screen === 'black' ? 'Tela preta' : 'Tela branca') : H.state.slide ? H.state.slide.label || 'Projetando' : 'Papel de parede';
  };

  // Eventos simples entre módulos: 'slide' (algo foi projetado), 'clear' (voltou ao papel de parede), 'rail' (lista lateral trocou).
  const hooks = {};
  H.on = (ev, fn) => { (hooks[ev] ||= []).push(fn); };
  H.emit = (ev, ...a) => (hooks[ev] || []).forEach((f) => { try { f(...a); } catch (e) { console.error(e); } });

  H.project = (slide) => { H.state.slide = slide; H.state.screen = 'normal'; H.send(); H.emit('slide', slide); };
  // ESC: sai do hino/versículo e volta ao papel de parede.
  H.clear = () => { H.state.slide = null; H.state.screen = 'normal'; H.send(); H.emit('clear'); };
  H.toggleScreen = (kind) => { H.state.screen = H.state.screen === kind ? 'normal' : kind; H.send(); };

  H.projWin = null;
  const setStatus = (on) => {
    const d = H.$('#projStatus');
    if (d) {
      d.classList.toggle('on', on);
      d.title = on ? 'Projeção aberta' : 'Projeção fechada';
      d.querySelector('span').textContent = on ? 'Projeção aberta' : 'Projeção fechada';
    }
  };
  setInterval(() => { if (H.projWin && H.projWin.closed) { H.projWin = null; setStatus(false); } }, 1000);

  ch.onmessage = (e) => {
    const m = e.data;
    if (m.type === 'hello') { setStatus(true); H.send(); }
    else if (m.type === 'bye') setStatus(false);
    else if (m.type === 'key') H.remoteKey(m.key);
    else if (m.type === 'tick') H.emit('tick'); // a janela de projeção (sempre visível) também "bate o relógio" do automático
  };

  // Abre a projeção no 2º monitor (modo Estender) usando a Window Management API.
  H.openProjection = async () => {
    if (H.projWin && !H.projWin.closed) { H.projWin.focus(); return; }
    let feat = 'popup,width=1280,height=720,left=80,top=80';
    let placed = false;
    try {
      if ('getScreenDetails' in window) {
        const d = await window.getScreenDetails();
        const s = d.screens.find((x) => x !== d.currentScreen) || d.currentScreen;
        feat = `popup,left=${s.availLeft},top=${s.availTop},width=${s.availWidth},height=${s.availHeight}`;
        placed = s !== d.currentScreen;
      }
    } catch (err) { console.warn('Window Management indisponível:', err); }
    const w = window.open('projetor.html', 'holyrics-projecao', feat);
    if (!w) { H.toast('Popup bloqueado. Permita popups e clique de novo.'); return; }
    H.projWin = w;
    setStatus(true);
    H.toast(placed ? 'Projeção aberta no 2º monitor. Clique duas vezes nela para tela cheia.' : 'Projeção aberta. Arraste para o 2º monitor e tecle F11 ou F.');
  };
})();
