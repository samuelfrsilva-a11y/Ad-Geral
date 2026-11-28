// AD Kasper — repertórios locais, sem alterar a projeção ao adicionar.
(function () {
  'use strict';
  const H = window.H;
  const root = document.getElementById('pane-departamentos');
  if (!root || !H || !H.rail || typeof H.rail.show !== 'function') return;
  const groups = [
    ['criancas','Departamento de Crianças','Crianças','#bf7417'],
    ['jovens','Departamento de Jovens','Jovens','#5e41c5'],
    ['adolescentes','Departamento de Adolescentes','Adolescentes','#2679b9'],
    ['oracao','Departamento do Círculo de Oração','Círculo de oração','#b24575'],
    ['louvor','Departamento do Louvor','Louvor','#168263']
  ];
  const types = {bible:['Versículo','book'],harpa:['Harpa Cristã','music'],internet:['Louvor da internet','globe'],song:['Louvor da biblioteca','music']};
  const key = 'ad-kasper:departamentos:v1';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const ico = n => `<svg class="ico" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const notify = s => typeof H.toast === 'function' ? H.toast(s) : window.alert(s);
  const blank = () => Object.fromEntries(groups.map(([id])=>[id,[]]));
  let db = blank(), storageError = '', active = groups[0][0], pending = null, selected = null, filter = 'all', modal = null;
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw Error('Formato inválido');
      for (const [id] of groups) {
        if (parsed[id] !== undefined && !Array.isArray(parsed[id])) throw Error('Formato inválido');
        db[id] = (parsed[id] || []).filter(x=>x && types[x.type] && typeof x.title==='string' && Array.isArray(x.slides) && x.slides.length);
      }
    }
  } catch(e) { storageError = 'Não foi possível ler os repertórios salvos. Nenhum dado será sobrescrito.'; }
  const save = next => {
    if (storageError) { notify(storageError); return false; }
    try { localStorage.setItem(key,JSON.stringify(next)); db=next; return true; }
    catch(e) { notify('Não foi possível salvar. Verifique o espaço ou as permissões do navegador.'); return false; }
  };
  const group = id => groups.find(g=>g[0]===id);
  const uid = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  const activePane = () => document.querySelector('.pane.active')?.id;
  function tab(name) { if(typeof H.tab==='function') H.tab(name); else document.querySelector(`#tabs [data-tab="${name}"]`)?.click(); }
  function add(id, content) {
    if (!group(id) || !types[content.type] || !Array.isArray(content.slides) || !content.slides.length) { notify('Selecione um conteúdo com texto disponível.'); return false; }
    const item = JSON.parse(JSON.stringify({...content,id:uid()}));
    if (db[id].some(x=>x.type===item.type && x.sourceId && x.sourceId===item.sourceId)) { notify('Este conteúdo já está neste departamento.'); return false; }
    if (!save({...db,[id]:[...db[id],item]})) return false;
    active=id; filter='all'; selected=item.id; render(); notify('Adicionado ao departamento.'); return true;
  }
  function showItem(item, project=false) {
    if (!item) return;
    selected=item.id; render();
    const slides=JSON.parse(JSON.stringify(item.slides));
    const opts={title:item.title,sub:item.sub || types[item.type][0],slides,kind:item.type==='bible'?'bible':'song',id:'dep:'+item.id};
    if(item.type==='bible') opts.range=(a,b)=>{if(a===b)return slides[a]; const chosen=slides.slice(a,b+1);return {label:slides[a].label+' – '+slides[b].label,blocks:slides[a].blocks.map((block,i)=>({text:chosen.map(s=>s.blocks[i]?.text||'').join(' '),ref:block.ref+' – '+slides[b].blocks[i]?.ref}))};};
    H.rail.show(opts); if(project) H.rail.go(0);
  }
  function render() {
    const g=group(active), items=db[active], shown=items.filter(x=>filter==='all'||x.type===filter);
    root.innerHTML=`<div class="dep-heading"><div><h1>Departamentos</h1><p>Organize os versículos e louvores de cada culto.</p></div><span class="dep-local">${ico('save')} Salvo neste navegador</span></div>
      ${storageError?`<p class="dep-error">${esc(storageError)}</p>`:''}
      <div class="dep-groups" role="group" aria-label="Departamentos">${groups.map(([id,name,short,color])=>`<button type="button" data-group="${id}" class="dep-group ${id===active?'is-active':''}" aria-pressed="${id===active}" style="--dep-color:${color}"><span class="dep-group-mark">${ico(id==='louvor'?'music':id==='oracao'?'book':'list')}</span><span><strong>${esc(short)}</strong><small>${db[id].length} ${db[id].length===1?'item':'itens'}</small></span></button>`).join('')}</div>
      <section class="dep-panel"><header class="dep-panel-head"><div><h2>${esc(g[1])}</h2><p>${items.length} ${items.length===1?'conteúdo preparado':'conteúdos preparados'} para o culto</p></div></header>
      <div class="dep-adds"><button type="button" class="primary" data-add="bible">${ico('plus')} Versículo</button><button type="button" data-add="harpa">${ico('plus')} Hino da Harpa</button><button type="button" data-add="internet">${ico('plus')} Louvor da internet</button><button type="button" data-add="song">${ico('plus')} Louvor salvo</button></div>
      <div class="dep-filter"><span>Repertório</span><select aria-label="Filtrar repertório" id="depFilter"><option value="all">Todos os conteúdos</option>${Object.entries(types).map(([id,t])=>`<option value="${id}" ${filter===id?'selected':''}>${t[0]}</option>`).join('')}</select></div>
      <div class="dep-items">${shown.length?shown.map(x=>{const i=items.indexOf(x),t=types[x.type];return `<div class="dep-item ${selected===x.id?'is-selected':''}" data-item="${esc(x.id)}"><button class="dep-select" type="button" data-act="select"><span class="dep-order">${String(i+1).padStart(2,'0')}</span><span class="dep-item-icon dep-${x.type}">${ico(t[1])}</span><span class="dep-item-label"><strong>${esc(x.title)}</strong><small>${esc(t[0])}${x.sub?' · '+esc(x.sub):''} · ${x.slides.length} ${x.slides.length===1?'slide':'slides'}</small></span></button><div class="dep-actions"><button type="button" data-act="up" title="Mover para cima" aria-label="Mover para cima" ${i===0?'disabled':''}>↑</button><button type="button" data-act="down" title="Mover para baixo" aria-label="Mover para baixo" ${i===items.length-1?'disabled':''}>↓</button><button type="button" class="primary" data-act="project">${ico('play')} Projetar</button><button type="button" class="dep-remove" data-act="remove" title="Remover do repertório" aria-label="Remover do repertório">${ico('trash')}</button></div></div>`;}).join(''):`<div class="dep-empty">${ico('list')}<strong>${items.length?'Nenhum resultado neste filtro':'Seu repertório está vazio'}</strong><p>${items.length?'Escolha outro tipo de conteúdo.':'Adicione um versículo ou louvor para preparar o culto.'}</p></div>`}</div></section>`;
  }
  function closeDialog(){ if(modal){modal.remove();modal=null;} }
  function dialog(title,html){closeDialog();const el=document.createElement('dialog');el.className='dep-dialog';el.innerHTML=`<div class="dep-dialog-head"><h3>${esc(title)}</h3><button type="button" data-close aria-label="Fechar">${ico('x')}</button></div>${html}`;document.body.append(el);modal=el;el.querySelector('[data-close]').onclick=closeDialog;el.addEventListener('cancel',e=>{e.preventDefault();closeDialog();});el.addEventListener('click',e=>{if(e.target===el)closeDialog();});el.showModal();return el;}
  function askGroup(content){const el=dialog('Adicionar ao departamento',`<p class="dep-dialog-note">${esc(content.title)}</p><div class="dep-group-choices">${groups.map(([id,name])=>`<button type="button" data-dest="${id}">${ico('list')} ${esc(name)} <small>${db[id].length} itens</small></button>`).join('')}</div>`);el.onclick=e=>{const b=e.target.closest('[data-dest]');if(b&&add(b.dataset.dest,content))closeDialog();};}
  function bibleDialog(){const destination=active;const el=dialog('Adicionar versículo',`<form id="depBibleForm"><label>Referência bíblica<input id="depRef" placeholder="Ex.: João 3:16-18" autocomplete="off" required></label><label>Versão<select id="depVersion"><option value="acf">ACF</option><option value="aa">AA</option><option value="nvi">NVI</option></select></label><p class="dep-dialog-note">O texto será salvo no repertório sem alterar a projeção.</p><p class="dep-error" role="alert" hidden></p><div class="dep-dialog-foot"><button type="button" data-cancel>Cancelar</button><button type="submit" class="primary">${ico('plus')} Adicionar</button></div></form>`);el.querySelector('[data-cancel]').onclick=closeDialog;el.querySelector('#depBibleForm').onsubmit=async e=>{e.preventDefault();const button=el.querySelector('[type=submit]'),err=el.querySelector('.dep-error');button.disabled=true;err.hidden=true;try{const entry=await H.bible.departmentReference(el.querySelector('#depRef').value,el.querySelector('#depVersion').value);if(modal===el&&add(destination,entry))closeDialog();}catch(error){err.textContent=error.message||'Não foi possível consultar a Bíblia.';err.hidden=false;}finally{button.disabled=false;}};try { const v=H.ls?.get('bver','acf'); if(['acf','aa','nvi'].includes(v)) el.querySelector('#depVersion').value=v; } catch(_) {} el.querySelector('#depRef').focus();}
  function clearGuide(){document.getElementById('depGuide')?.remove();pending=null;}
  function source(type){clearGuide();const target={harpa:'harpa',internet:'internet',song:'louvores'}[type];pending={id:active,type};tab(target);const pane=document.getElementById('pane-'+target);if(!pane){clearGuide();return;}const guide=document.createElement('div');guide.id='depGuide';guide.className='dep-guide';guide.innerHTML=`<div><strong>Adicionar a ${esc(group(active)[2])}</strong><span>Selecione um hino com letra disponível e clique em “Adicionar ao departamento” no painel lateral.</span></div><button type="button" data-back>Voltar</button>`;guide.querySelector('[data-back]').onclick=()=>{clearGuide();tab('departamentos');};pane.prepend(guide);}
  root.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.group){active=b.dataset.group;selected=null;filter='all';render();return;}if(b.dataset.add){b.dataset.add==='bible'?bibleDialog():source(b.dataset.add);return;}const row=b.closest('[data-item]');if(!row)return;const items=db[active],i=items.findIndex(x=>x.id===row.dataset.item);if(i<0)return;const x=items[i],act=b.dataset.act;if(act==='select'||act==='project'){showItem(x,act==='project');return;}if(act==='remove'){if(!window.confirm('Remover “'+x.title+'” deste departamento?'))return;if(save({...db,[active]:items.filter(y=>y.id!==x.id)})){if(selected===x.id)selected=null;render();}return;}const j=i+(act==='up'?-1:act==='down'?1:0);if(j===i||j<0||j>=items.length)return;const reordered=items.slice();[reordered[i],reordered[j]]=[reordered[j],reordered[i]];if(save({...db,[active]:reordered}))render();});
  root.addEventListener('change',e=>{if(e.target.id==='depFilter'){filter=e.target.value;render();}});
  document.getElementById('tabs')?.addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(!b)return;const target={harpa:'harpa',internet:'internet',song:'louvores'}[pending?.type];if(pending&&b.dataset.tab!==target)clearGuide();if(b.dataset.tab==='departamentos')render();});
  // A ação é incorporada ao painel original, preservando os outros botões e callbacks.
  const originalShow=H.rail.show;
  H.rail.show=function(opts,...rest){
    if(!opts||!Array.isArray(opts.slides)||!opts.slides.length||String(opts.id||'').startsWith('dep:'))return originalShow.call(this,opts,...rest);
    const pane=activePane(), id=String(opts.id||'');
    const type=opts.kind==='bible'?'bible':id.startsWith('net:')?'internet':/^(harpa|hymn):/i.test(id)||opts.kind==='harpa'?'harpa':id.startsWith('song:')?'song':pane==='pane-harpa'?'harpa':pane==='pane-internet'?'internet':pane==='pane-louvores'?'song':null;
    if(!type)return originalShow.call(this,opts,...rest);
    const oldAction=opts.onAction;
    const action='dep-add';
    return originalShow.call(this,{...opts,actions:(opts.actions||'')+`<button type="button" data-a="${action}" title="Salvar no repertório de um departamento">${ico('plus')} Adicionar ao departamento</button>`,onAction:function(a,...args){if(a!==action){if(typeof oldAction==='function')return oldAction.call(this,a,...args);return;}try{const content=type==='bible'?H.bible.departmentSelection():{type,title:String(opts.title||'Sem título'),sub:String(opts.sub||''),slides:opts.slides,sourceId:id||String(opts.title)+'|'+String(opts.sub||'')};if(pending&&pending.type===type){const dest=pending.id;if(add(dest,content)){clearGuide();tab('departamentos');}}else askGroup(content);}catch(error){notify(error.message||'Não foi possível adicionar.');}}},...rest);
  };
  // Os atalhos globais (inclusive ESC) não podem mudar a saída enquanto o formulário está aberto.
  document.addEventListener('keydown',e=>{if(!modal)return;e.stopImmediatePropagation();if(e.key==='Escape'){e.preventDefault();closeDialog();}},true);
  render();
  H.departamentos={render,add};
})();
