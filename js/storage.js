// Utilitários, armazenamento (localStorage + IndexedDB), toast e modal.
(function () {
  const H = (window.H = window.H || {});

  H.VERSION = 'v7';
  H.$ = (s, r = document) => r.querySelector(s);
  H.$$ = (s, r = document) => [...r.querySelectorAll(s)];
  H.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Normaliza para busca: minúsculas, sem acentos.
  H.norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  H.ico = (n, c = '') => `<svg class="ico ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;

  H.ls = {
    get(k, d) { try { const v = localStorage.getItem('hw_' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('hw_' + k, JSON.stringify(v)); } catch (e) { console.warn(e); } },
  };

  // Pequeno key-value em IndexedDB (suporta Blobs grandes).
  H.idb = (() => {
    let dbp;
    const db = () => (dbp ||= new Promise((res, rej) => {
      const r = indexedDB.open('holyrics-web', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    }));
    const tx = async (mode, fn) => {
      const d = await db();
      return new Promise((res, rej) => {
        const t = d.transaction('kv', mode);
        const rq = fn(t.objectStore('kv'));
        t.oncomplete = () => res(rq.result);
        t.onerror = () => rej(t.error);
      });
    };
    return {
      get: (k) => tx('readonly', (s) => s.get(k)).catch(() => undefined),
      set: (k, v) => tx('readwrite', (s) => s.put(v, k)).catch((e) => console.warn(e)),
      del: (k) => tx('readwrite', (s) => s.delete(k)).catch(() => {}),
    };
  })();

  let tt;
  H.toast = (msg) => {
    const t = H.$('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(tt);
    tt = setTimeout(() => t.classList.remove('on'), 1800);
  };

  H.modal = {
    open(html) {
      const m = H.$('#modal');
      m.innerHTML = `<div class="box">${html}</div>`;
      m.classList.add('on');
      m.onmousedown = (e) => { if (e.target === m) H.modal.close(); };
      return m.firstChild;
    },
    close() { const m = H.$('#modal'); m.classList.remove('on'); m.innerHTML = ''; },
    isOpen() { return H.$('#modal').classList.contains('on'); },
  };

  H.download = (name, text) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  H.pickFile = (accept, cb) => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept;
    i.onchange = () => i.files[0] && cb(i.files[0]);
    i.click();
  };
})();
