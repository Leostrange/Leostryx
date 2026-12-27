/* Android: один диалог вместо FastPick. Возвращает путь в addWorkspace. */
(() => {
  'use strict';
  if (!window.HTMLDialogElement?.prototype.showModal) return;
  let active = false;
  const text = (ru, en) => /^ru\b/i.test(window.__agyI18n?.getLanguage?.() || window.__APP_CONFIG__?.locale || navigator.language) ? ru : en;

  async function prepare(options, dir, name) {
    let path = dir;
    const invalid = () => new Error(text('Проверьте название папки', 'Check the folder name'));
    if (name !== null) {
      name = name.trim();
      if (!name || name === '.' || name === '..' || /[\/\\\x00-\x1f]/.test(name)) throw invalid();
      path = (dir === '/' ? '' : dir) + '/' + name;
      const existing = await options.statPath(path);
      if (!existing.exists) await options.createDirectory(path);
      else if (!existing.isDirectory) throw invalid();
    }
    const info = await options.statPath(path);
    if (!info.exists || !info.isDirectory) {
      throw new Error(text('Папка недоступна. Проверьте путь и права.', 'Folder unavailable. Check the path and permissions.'));
    }
    return path;
  }

  function readThemeVar(name, fallback) {
    try {
      const bVal = document.body && getComputedStyle(document.body).getPropertyValue(name).trim();
      if (bVal) return bVal;
      const dVal = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      if (dVal) return dVal;
    } catch (_) {}
    return fallback;
  }

  function openDialog(options) {
    if (active) return Promise.resolve(undefined);
    const host = document.createElement('div');
    host.id = 'agy-project-picker';
    host.dataset.agyNoTranslate = '';
    // Shadow DOM изолирует от внешних селекторов (agy_ru.css), но CSS-переменные темы передаём внутрь.
    const root = host.attachShadow({mode:'open'});
    const light = document.body.matches('.light,.theme-light') || document.documentElement.matches('.light');
    const themeBg = readThemeVar('--agy-glass-surface-opaque', readThemeVar('--card', readThemeVar('--background', light ? '#f5f6fa' : '#1f2336')));
    const themeFg = readThemeVar('--foreground', light ? '#152036' : '#e4e8f5');
    const themeMuted = readThemeVar('--muted-foreground', light ? '#5a6478' : '#94a0b8');
    const themePrimary = readThemeVar('--primary', '#0b84ff');
    const themePrimaryFg = readThemeVar('--primary-foreground', '#ffffff');
    const themeBorder = readThemeVar('--agy-glass-border', readThemeVar('--border', light ? 'rgba(15,23,42,.14)' : 'rgba(255,255,255,.12)'));
    const themeShadow = readThemeVar('--agy-glass-shadow-dense', readThemeVar('--agy-glass-shadow', '0 14px 36px rgba(0,0,0,.44)'));
    const themeHover = readThemeVar('--agy-glass-item-hover', light ? 'rgba(15,23,42,.06)' : 'rgba(255,255,255,.07)');
    const themeActive = readThemeVar('--agy-glass-item-active', 'color-mix(in srgb, ' + themePrimary + ' 18%, transparent)');
    const themeFont = readThemeVar('--font-family', 'system-ui,-apple-system,sans-serif');

    root.innerHTML = `<style>
      :host {
        color-scheme:${light ? 'light' : 'dark'};
        --np-bg:${themeBg};
        --np-fg:${themeFg};
        --np-muted:${themeMuted};
        --np-primary:${themePrimary};
        --np-primary-fg:${themePrimaryFg};
        --np-border:${themeBorder};
        --np-shadow:${themeShadow};
        --np-hover:${themeHover};
        --np-active:${themeActive};
        --np-font:${themeFont};
      }
      * {box-sizing:border-box; min-width:0}
      dialog {
        position:fixed; inset:0; margin:auto; padding:10px;
        width:min(368px,calc(100% - 24px)); max-width:none; max-height:none;
        border:1px solid color-mix(in srgb,var(--np-fg) 12%,transparent);
        border-radius:14px; overflow:hidden;
        font:13px/1.3 var(--np-font);
        color:var(--np-fg);
        background:color-mix(in srgb,var(--np-bg) 96%,transparent);
        box-shadow:var(--np-shadow);
        overscroll-behavior:contain; pointer-events:auto;
      }
      dialog::backdrop {background:transparent; overscroll-behavior:contain}
      dialog[open] {display:grid; grid-template-rows:30px 28px minmax(0,1fr) auto auto 36px; gap:6px}
      header,.loc,footer {display:flex; align-items:center; gap:6px}
      header {justify-content:space-between; font-size:14.5px; font-weight:650; padding:0 2px}
      button,input {
        font:inherit; border:1px solid color-mix(in srgb,var(--np-fg) 14%,transparent);
        border-radius:10px; background:color-mix(in srgb,var(--np-fg) 6%,transparent);
        color:var(--np-fg); padding:0 10px;
      }
      button {cursor:pointer; touch-action:manipulation}
      button:active,button[aria-pressed=true] {background:var(--np-active); border-color:color-mix(in srgb,var(--np-primary) 55%,transparent)}
      button:disabled {opacity:.5}
      :focus-visible {outline:1.5px solid var(--np-primary); outline-offset:-1.5px}
      header button {
        width:28px; height:28px; padding:0; font-size:17px; line-height:1;
        border-radius:50%; border-color:transparent; background:var(--np-hover);
        display:inline-flex; align-items:center; justify-content:center;
      }
      .loc {gap:6px; min-height:28px}
      .chip {
        height:26px; padding:0 10px; font-size:11.5px; font-weight:600;
        flex:none; border-radius:999px;
      }
      .path {
        flex:1; overflow-x:auto; white-space:nowrap; scrollbar-width:none;
        overscroll-behavior:contain; font:11px/26px 'JetBrains Mono',ui-monospace,monospace;
        color:var(--np-muted); padding:0 2px;
      }
      .folders {
        min-height:0; overflow:auto; overscroll-behavior:contain; touch-action:pan-y;
        border:1px solid color-mix(in srgb,var(--np-fg) 11%,transparent);
        background:color-mix(in srgb,var(--np-bg) 72%,${light ? '#00000008' : '#00000028'});
        border-radius:10px; padding:3px;
      }
      .folders button {
        display:block; width:100%; height:34px; padding:0 8px;
        overflow:hidden; white-space:nowrap; text-overflow:ellipsis; text-align:left;
        border:0; border-radius:7px; touch-action:pan-y; font-size:13px;
      }
      .folders button:not(:active) {background:transparent}
      .folders button:hover {background:var(--np-hover)}
      .folders button::before {content:'📁'; margin-right:8px}
      .folders button.up::before {content:'↑'; opacity:.75}
      .folders p {margin:8px; font-size:12px; color:var(--np-muted)}
      label {display:flex; flex-direction:column; gap:3px; font-size:11.5px; color:var(--np-muted)}
      input {
        display:block; height:36px; width:100%; font-size:14px;
        background:color-mix(in srgb,var(--np-bg) 65%,${light ? '#00000008' : '#00000033'});
        color:var(--np-fg); user-select:text; -webkit-user-select:text;
      }
      input:focus {border-color:var(--np-primary); outline:none}
      input::placeholder {color:var(--np-muted); opacity:.72}
      output {font-size:11.5px; line-height:1.25; color:${light ? '#b91c1c' : '#fca5a5'}; min-height:0}
      output:empty {display:none}
      footer {align-items:stretch}
      footer button {flex:1; height:36px; font-size:12.5px; font-weight:600; padding:0 8px}
      #create {background:var(--np-primary); color:var(--np-primary-fg); border-color:transparent}
      dialog.compact {padding:8px; grid-template-rows:28px 26px minmax(0,1fr) 34px auto 34px; gap:4px}
      .compact input {height:34px}
      .compact label span {display:none}
      dialog.short {grid-template-rows:28px minmax(36px,1fr) 34px auto 34px; overflow-y:auto}
      .short .loc {display:none}
    </style>
    <dialog aria-labelledby="title">
      <header><span id="title">${text('Новый проект','New project')}</span><button id="close" aria-label="${text('Закрыть','Close')}" autofocus>×</button></header>
      <div class="loc"><button type="button" class="chip" id="home-chip">${text('Внутреннее','Internal')}</button><div class="path"></div></div>
      <div class="folders"></div>
      <label><span>${text('Название проекта','Project name')}</span><input aria-label="${text('Название проекта','Project name')}" placeholder="${text('Например: Мистер Комик','Example: Mister Comic')}" autocomplete="off" maxlength="255" enterkeyhint="done"></label>
      <output aria-live="polite"></output>
      <footer><button type="button" id="choose">${text('Выбрать папку','Select folder')}</button><button type="button" id="create">${text('Создать проект','Create project')}</button></footer>
    </dialog>`;
    const get = selector => root.querySelector(selector);
    const dialog = get('dialog'), input = get('input'), homeChip = get('#home-chip'), folders = get('.folders');
    const path = get('.path'), status = get('output'), create = get('#create'), choose = get('#choose');
    const home = options.initialPath.replace(/\/+$/, '') || '/';
    let dir, generation = 0, busy = false;
    function size() {
      const view = window.visualViewport;
      const height = Math.min(368, Math.floor((view?.height || innerHeight) - 20));
      dialog.style.height = height + 'px';
      dialog.style.top = Math.round((view?.offsetTop || 0) + ((view?.height || innerHeight) - height) / 2) + 'px';
      dialog.style.bottom = 'auto';
      dialog.classList.toggle('compact', height < 310);
      dialog.classList.toggle('short', height < 240);
    }
    function button(parent, label, target) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.dataset.path = target;
      b.onclick = () => load(target);
      parent.append(b);
      return b;
    }
    homeChip.dataset.path = home;
    homeChip.onclick = () => load(home);
    async function load(target) {
      if (busy) return;
      dir = target;
      const request = ++generation;
      status.textContent = '';
      path.textContent = dir;
      path.scrollLeft = path.scrollWidth;
      homeChip.setAttribute('aria-pressed', String(dir === home));
      folders.replaceChildren();
      folders.scrollTop = 0;
      if (dir !== '/') button(folders, '..', dir.slice(0,dir.lastIndexOf('/')) || '/').className = 'up';
      const message = document.createElement('p');
      message.textContent = text('Загрузка…','Loading…');
      folders.append(message);
      try {
        const items = await options.fetchDirectoryContents(dir);
        if (request !== generation || !dialog.open) return;
        const rows = document.createDocumentFragment();
        for (const item of items) if (item.isDir && item.id !== dir) button(rows, item.label, item.id);
        if (rows.childElementCount) message.replaceWith(rows);
        else message.textContent = text('Нет подпапок','No subfolders');
      } catch (error) {
        message.textContent = text('Не удалось прочитать папку','Cannot read directory');
      }
    }
    document.body.append(host);
    try { dialog.showModal(); } catch (error) { host.remove(); throw error; }
    active = true;
    size();
    window.addEventListener('resize', size);
    window.visualViewport?.addEventListener('resize', size);
    window.visualViewport?.addEventListener('scroll', size);
    return new Promise(resolve => {
      function finish(result) {
        if (!host.isConnected) return;
        generation++;
        window.removeEventListener('resize', size);
        window.visualViewport?.removeEventListener('resize', size);
        window.visualViewport?.removeEventListener('scroll', size);
        dialog.close();
        host.remove();
        active = false;
        resolve(result);
      }
      async function submit(name) {
        if (busy) return;
        busy = input.readOnly = choose.disabled = create.disabled = true;
        status.textContent = text('Проверяю папку…','Checking folder…');
        try {
          finish(await prepare(options, dir, name));
        } catch (error) {
          status.textContent = error.message || String(error);
          busy = input.readOnly = choose.disabled = create.disabled = false;
        }
      }
      dialog.oncancel = e => { e.preventDefault(); finish(); };
      dialog.onclose = () => finish();
      get('#close').onclick = () => finish();
      choose.onclick = () => submit(null);
      create.onclick = () => submit(input.value);
      dialog.onkeydown = e => {
        e.stopPropagation();
        if (e.target === input && e.key === 'Enter' && !e.isComposing) {
          e.preventDefault();
          submit(input.value);
        }
      };
      load(home);
    });
  }
  window.agyPickProject = options => {
    if (!options.initialPath?.startsWith('/') || !options.createDirectory || !options.statPath || !options.fetchDirectoryContents) return null;
    try { return openDialog(options); }
    catch (error) { console.error('[project-picker]', error); return null; }
  };
})();
