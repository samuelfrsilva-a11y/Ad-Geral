// Painel do operador: abas, atalhos, busca global, configurações e inicialização.
(function () {
  const H = window.H;

  // ---------- Painel lateral (mobile) ----------
  const rail = H.$('#sideRail');
  const railBackdrop = H.$('#railBackdrop');
  const btnRailToggle = H.$('#btnRailToggle');
  const btnRailClose = H.$('#btnRailClose');

  function setRailOpen(open) {
    if (!rail) return;
    rail.classList.toggle('open', !!open);
    if (railBackdrop) railBackdrop.hidden = !open;
  }
  if (btnRailToggle) btnRailToggle.onclick = () => setRailOpen(!rail.classList.contains('open'));
  if (btnRailClose) btnRailClose.onclick = () => setRailOpen(false);
  if (railBackdrop) railBackdrop.onclick = () => setRailOpen(false);

  // ---------- Abas ----------
  function tab(name) {
    H.$$('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
    H.$$('.pane').forEach((p) => p.classList.toggle('active', p.id === 'pane-' + name));
    setRailOpen(false);
  }
  H.tab = tab;
  H.$('#tabs').onclick = (e) => { const b = e.target.closest('button'); if (b) tab(b.dataset.tab); };

  // ---------- Pesquisa rápida da Bíblia ----------
  function openBibleQuick(initial = '') {
    tab('biblia');
    if (H.bible && typeof H.bible.openQuick === 'function') {
      H.bible.openQuick(initial);
    } else {
      const btn = H.$('#bQuickOpen');
      if (btn) btn.click();
    }
  }

  // ---------- Teclado ----------
  H.remoteKey = (k) => {
    if (k === 'Escape') H.clear();
    else keyAction(k);
  };
  function keyAction(k) {
    if (k === 'ArrowRight' || k === 'PageDown') H.step(1);
    else if (k === 'ArrowLeft' || k === 'PageUp') H.step(-1);
    else if (k === 'b' || k === 'B') H.toggleScreen('black');
    else if (k === 'w' || k === 'W') H.toggleScreen('white');
    else if (k === 'a' || k === 'A') H.auto.toggle();
    else if (k === '+' || k === '=') H.auto.faster();
    else if (k === '-' || k === '_') H.auto.slower();
  }
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented) return;
    const tg = e.target;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName) && !['checkbox', 'range', 'button'].includes(tg.type);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); return; }
    if (e.key === 'F2') {
      e.preventDefault();
      if (!H.modal.isOpen()) openBibleQuick('');
      return;
    }
    if (e.key === 'Escape') {
      if (H.bible && typeof H.bible.isQuickOpen === 'function' && H.bible.isQuickOpen()) {
        H.bible.closeQuick();
        return;
      }
      if (H.modal.isOpen()) { H.modal.close(); return; }
      if (rail && rail.classList.contains('open')) { setRailOpen(false); return; }
      H.clear(); // ESC: sai do hino/versículo e volta ao papel de parede
      H.toast('Voltou ao papel de parede');
      return;
    }
    if (typing || H.modal.isOpen()) return;
    if (H.bible && typeof H.bible.isQuickOpen === 'function' && H.bible.isQuickOpen()) return;
    if (e.key === '?') { help(); return; }
    if (['ArrowRight', 'ArrowLeft', 'PageDown', 'PageUp', 'b', 'B', 'w', 'W', 'a', 'A', '+', '=', '-', '_'].includes(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      keyAction(e.key);
      return;
    }
    const inBible = H.$('#pane-biblia') && H.$('#pane-biblia').classList.contains('active');
    if (inBible && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1 && /^[a-zA-Z0-9À-ÿ]$/.test(e.key)) {
      e.preventDefault();
      openBibleQuick(e.key);
    }
  });

  // ---------- Barra lateral / cabeçalho ----------
  H.$('#cPrev').onclick = () => H.step(-1);
  H.$('#cNext').onclick = () => H.step(1);
  H.$('#cBlack').onclick = () => H.toggleScreen('black');
  H.$('#cWhite').onclick = () => H.toggleScreen('white');
  H.$('#cClear').onclick = () => { H.clear(); H.toast('Voltou ao papel de parede'); };
  H.$('#btnProj').onclick = () => H.openProjection();
  H.$('#btnHelp').onclick = help;
  H.$('#btnSearch').onclick = openSearch;

  // ---------- Ajuda ----------
  function help() {
    H.modal.open(`<h3>Atalhos de teclado</h3><div class="kbd">
      <kbd>ESC</kbd><span>Sai do hino/versículo e mostra o papel de parede (também na janela de projeção)</span>
      <kbd>← →</kbd><span>Slide / versículo anterior e próximo (também PageUp / PageDown)</span>
      <kbd>F2</kbd><span>Pesquisa rápida de versículos na Bíblia (ou digite diretamente na aba Bíblia)</span>
      <kbd>A</kbd><span>Projeção automática: iniciar / pausar (por tempo ou acompanhando a voz)</span>
      <kbd>+ / −</kbd><span>Deixa o automático mais rápido / mais lento</span>
      <kbd>B</kbd><span>Tela preta</span><kbd>W</kbd><span>Tela branca</span>
      <kbd>F</kbd><span>Tela cheia (na janela de projeção; ou clique duas vezes)</span>
      <kbd>Ctrl + K</kbd><span>Busca rápida (Bíblia, Harpa, Louvores)</span>
      <kbd>Enter</kbd><span>Nas buscas de hino/louvor/referência: projeta o primeiro resultado</span>
      <kbd>Shift + clique</kbd><span>Na Bíblia: seleciona um intervalo de versículos</span>
      <kbd>Duplo clique</kbd><span>Em um hino ou louvor: projeta a primeira estrofe</span>
      <kbd>?</kbd><span>Esta ajuda</span></div>
      <div class="actions"><button class="primary" onclick="H.modal.close()">Fechar</button></div>`);
  }

  // ---------- Busca global (Ctrl+K) ----------
  function openSearch() {
    H.modal.open(`<h3>Busca rápida</h3><label class="field">${H.ico('search')}<input id="gq" placeholder="jo 3:16 · número/título de hino · louvor" autocomplete="off"></label><div class="gr-list" id="gr"></div>`);
    const q = H.$('#gq'), gr = H.$('#gr');
    let acts = [];
    const run = () => {
      const t = q.value.trim(), n = H.norm(t);
      acts = [];
      const ref = t && H.parseRef(t);
      if (ref) acts.push({ k: 'Bíblia', l: t, go: () => { tab('biblia'); H.bible.goto(ref, !!ref.v1); } });
      if (n) {
        H.harpa.all().filter((h) => H.norm(h.numero + ' ' + h.titulo).includes(n)).slice(0, 8)
          .forEach((h) => acts.push({ k: 'Harpa Cristã', l: `${h.numero}. ${h.titulo}`, go: () => { tab('harpa'); H.harpa.lib.select(h.numero, true); } }));
        H.songs.all().filter((s) => H.norm(s.title + ' ' + s.author).includes(n)).slice(0, 8)
          .forEach((s) => acts.push({ k: 'Louvor', l: s.title, go: () => { tab('louvores'); H.songs.lib.select(s.id, true); } }));
      }
      gr.innerHTML = acts.map((a, i) => `<div class="row" data-i="${i}"><small>${a.k}</small><b>${H.esc(a.l)}</b></div>`).join('') || '<div class="empty"><p>Digite para buscar.</p></div>';
    };
    const fire = (i) => { const a = acts[i]; if (a) { H.modal.close(); a.go(); } };
    q.oninput = run;
    q.onkeydown = (e) => { if (e.key === 'Enter') fire(0); };
    gr.onclick = (e) => { const r = e.target.closest('[data-i]'); if (r) fire(+r.dataset.i); };
    run(); q.focus();
  }

  // ---------- Configurações ----------
  function settings() {
    const s = H.state.style;
    const root = H.$('#pane-config');
    root.innerHTML = `<div class="cards">
      <section class="card"><h3>Aparência da projeção</h3>
        <div class="fx">
          <label>Fonte</label><select id="cFont">
            <option value="Arial, Helvetica, sans-serif">Arial</option>
            <option value="'Segoe UI', Tahoma, sans-serif">Segoe UI</option>
            <option value="Georgia, serif">Georgia (serifada)</option>
            <option value="'Trebuchet MS', sans-serif">Trebuchet</option>
            <option value="Impact, Haettenschweiler, sans-serif">Impact</option></select>
          <label>Tamanho: <b id="cSizeV">${s.size}</b></label><input type="range" id="cSize" min="2" max="9" step="0.1" value="${s.size}">
          <label>Cor do texto</label><input type="color" id="cColor" value="${s.color}">
          <label>Alinhamento</label><select id="cAlign"><option value="center">Centro</option><option value="left">Esquerda</option><option value="right">Direita</option></select>
        </div>
        <label class="ck"><input type="checkbox" id="cShadow"> Sombra no texto</label>
        <label class="ck"><input type="checkbox" id="cUpper"> Caixa alta</label>
        <small>O texto se ajusta sozinho para caber na tela, sem rolagem.</small>
      </section>
      <section class="card"><h3>Comportamento</h3>
        <label class="ck"><input type="checkbox" id="cFade"> Transição suave (fade) entre slides</label>
        <label class="ck"><input type="checkbox" id="cRef"> Mostrar referência / título no rodapé</label>
        <label class="ck"><input type="checkbox" id="cCoro"> Repetir o coro depois de cada estrofe</label>
        <small>"Repetir coro" vale na próxima vez que você abrir o hino.</small>
        <div class="row-actions"><button id="cTest">${H.ico('play')}Projetar texto de teste</button><button id="cReset" class="danger">Restaurar padrão</button></div>
      </section>
      <section class="card" id="autoSettings"></section></div>`;
    H.$('#cFont').value = s.font; H.$('#cAlign').value = s.align;
    H.$('#cShadow').checked = s.shadow; H.$('#cUpper').checked = s.upper; H.$('#cFade').checked = s.fade; H.$('#cRef').checked = s.showRef; H.$('#cCoro').checked = s.repeatChorus;
    const upd = () => {
      Object.assign(H.state.style, {
        font: H.$('#cFont').value, size: +H.$('#cSize').value, color: H.$('#cColor').value, align: H.$('#cAlign').value,
        shadow: H.$('#cShadow').checked, upper: H.$('#cUpper').checked, fade: H.$('#cFade').checked, showRef: H.$('#cRef').checked, repeatChorus: H.$('#cCoro').checked,
      });
      H.$('#cSizeV').textContent = H.state.style.size;
      H.ls.set('style', H.state.style);
      H.send();
    };
    H.$$('#pane-config select,#pane-config input').forEach((i) => { i.oninput = upd; i.onchange = upd; });
    H.$('#cTest').onclick = () => H.project({ label: 'Teste', blocks: [{ text: 'Senhor, tu és a minha luz\ne a minha salvação', ref: 'Texto de teste' }] });
    H.$('#cReset').onclick = () => { H.state.style = { ...H.DEFAULT_STYLE }; H.ls.set('style', H.state.style); settings(); H.send(); };
    H.auto.mountSettings(); // monta depois, para não receber o handler genérico acima
  }

  // ---------- Inicialização ----------
  (async () => {
    H.auto.init();
    settings();
    H.songs.init();
    H.internet.init();
    await H.harpa.init();
    await H.wallpaper.init();
    H.send();
    H.bible.init();
  })();
})();
