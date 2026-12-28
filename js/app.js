/* 山林的記憶 主程式
 * 單頁靜態網頁，可直接雙擊 index.html 執行（不需伺服器）。
 * 規則依企劃書：單一音源、依序播放、不提供上一曲／下一曲、自然播完才算完成。
 */
(function () {
  'use strict';
  const D = window.DEMO_DATA;
  const $ = (id) => document.getElementById(id);
  const stage = $('stage');

  // ---------- 狀態 ----------
  const state = {
    scene: 'home',
    chapter: null,
    idx: 0,
    playback: 'idle', // idle | loading | playing | paused | blocked | error | transition
    token: 0,
    retried: {},      // 每段只能重試一次
    run: {},          // 本輪：none | inProgress | complete | incomplete
    lastFloat: null
  };
  const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const settings = loadSettings();
  const timers = { load1: 0, load10: 0, hint: 0, trans: [] , ended: 0};

  function loadSettings() {
    const def = { volume: 30, exhibit: true, reducedMotion: !!prefersReduced, completed: [] };
    try { return Object.assign(def, JSON.parse(localStorage.getItem(D.storageKey) || '{}')); }
    catch (e) { return def; }
  }
  function saveSettings() {
    try { localStorage.setItem(D.storageKey, JSON.stringify(settings)); } catch (e) { /* 記憶體模式 */ }
  }

  // ---------- 音訊 ----------
  const player = new Audio();
  player.preload = 'auto';
  const preloader = new Audio();
  preloader.preload = 'auto';
  const ambient = new Audio(D.ambient.src);
  ambient.loop = true;
  ambient.preload = 'auto';
  // 疊加層（同一音段內的自然聲音，例如風聲上疊收割聲）
  const layer = new Audio();
  layer.preload = 'auto';
  let layerStarted = false;
  let segOffset = 0; // 循環音段已播完的累計秒數
  let fadeFactor = 1;

  function applyVolume() {
    const v = settings.volume / 100;
    const vol = Math.max(0, Math.min(1, v * fadeFactor));
    player.volume = vol;
    layer.volume = vol;
    ambient.volume = v;
  }

  function elapsed() { return segOffset + (player.currentTime || 0); }

  function stopLayer() {
    layerStarted = false;
    layer.pause();
    layer.removeAttribute('src');
    layer.load();
  }

  function stopPlayer() {
    state.token++;
    clearLoadTimers();
    player.pause();
    player.removeAttribute('src');
    player.load();
    stopLayer();
    segOffset = 0;
    fadeFactor = 1;
  }

  function layerPlaying() { return layerStarted && !layer.ended && layer.getAttribute('src'); }
  function stopAmbient() { ambient.pause(); }

  // ---------- 縮放 ----------
  // 舞台依螢幕比例決定設計尺寸：橫向高 1080、直向寬 1080，並填滿整個視窗（不留黑邊）
  const layout = { land: true, W: 1920, H: 1080, u: 1, m: 96, mt: 54 };
  function fit() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const land = vw / vh >= 1.2;
    const s = land ? vh / 1080 : vw / 1080;                  // 設計像素 → 螢幕像素
    const W = land ? vw / s : 1080, H = land ? 1080 : vh / s;
    const u = Math.max(1, Math.min(1.7, 0.6 / s));           // 小螢幕放大介面，維持可讀、可點
    const m = (land ? 96 : 48) * (1 + (u - 1) * 0.35), mt = m * 0.56;
    Object.assign(layout, { land: land, W: W, H: H, u: u, m: m, mt: mt });
    stage.classList.toggle('port', !land);
    stage.classList.toggle('land', land);
    stage.classList.toggle('tight', land && u > 1.2);
    const st = stage.style;
    st.setProperty('--W', W.toFixed(2)); st.setProperty('--H', H.toFixed(2)); st.setProperty('--u', u.toFixed(3));
    st.setProperty('--m', m.toFixed(1) + 'px'); st.setProperty('--mt', mt.toFixed(1) + 'px');
    st.transform = 'scale(' + s + ')';
    layoutNodes();
  }
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', () => setTimeout(fit, 120));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', fit);

  // 地圖節點位置：橫向為環形，直向為上下蛇行；路線依節點即時繪製
  function nodePositions() {
    const L = layout, n = D.nodes.length;
    if (L.land) {
      // 小螢幕（介面放大）時把節點的垂直範圍略為壓縮，避免標籤落到畫面底部
      const ybot = Math.min(815, L.H - L.mt - 170 * L.u - (L.u > 1.2 ? 40 * L.u : 0)), k = (ybot - 300) / 515;
      return D.nodes.map((p) => [p[0] * L.W / 1920, 300 + (p[1] - 300) * k]);
    }
    const y0 = L.mt + 246 * L.u, y1 = L.H - L.mt - 260 * L.u, out = [];
    for (let i = 0; i < n; i++) out.push([(i % 2 ? 0.73 : 0.27) * L.W, y0 + (y1 - y0) * i / (n - 1)]);
    return out;
  }
  function smoothPath(pts, closed) {
    const n = pts.length, P = (i) => closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
    let d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
    const segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
      d += ' C' + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + ' ' + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) + ' ' +
        (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + ' ' + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) + ' ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
    }
    return d;
  }
  function layoutNodes() {
    const pos = nodePositions();
    document.querySelectorAll('#map-nodes .node').forEach((b, i) => {
      if (!pos[i]) return;
      b.style.left = pos[i][0].toFixed(1) + 'px';
      b.style.top = pos[i][1].toFixed(1) + 'px';
    });
    const svg = $('map-svg');
    svg.setAttribute('viewBox', '0 0 ' + layout.W.toFixed(1) + ' ' + layout.H.toFixed(1));
    $('map-route').setAttribute('d', smoothPath(pos, layout.land));
  }

  // ---------- 場景切換 ----------
  function showScene(name) {
    state.scene = name;
    document.querySelectorAll('.scene').forEach((el) => { el.hidden = el.dataset.scene !== name; });
    $('btn-reset').disabled = name !== 'home';
    closeFloats();
  }

  // 首頁與地圖播放森林環境音；從章節回來時從頭播放，首頁→地圖之間不中斷
  function startAmbient(onFail) {
    if (ambient.paused) ambient.currentTime = 0;
    applyVolume();
    ambient.play().catch(() => { if (onFail) onFail(); });
  }

  function goHome(ended) {
    stopPlayer();
    // 首次開啟時瀏覽器會擋自動播放，使用者點擊進入地圖後才開始
    startAmbient();
    clearTransTimers();
    state.playback = 'idle';
    state.chapter = null;
    showScene('home');
    const dn = document.querySelector('.daynight');
    dn.style.animation = 'none'; void dn.offsetWidth; dn.style.animation = '';
    const msg = $('home-ended');
    msg.hidden = !ended;
    if (ended) setTimeout(() => { msg.hidden = true; }, 3000);
    $('btn-enter').focus();
  }

  function enterFromHome() {
    state.run = {};
    goMap();
  }

  function goMap(fromChapterId) {
    stopPlayer();
    clearTransTimers();
    hideHint();
    state.playback = 'idle';
    if (state.chapter && state.run[state.chapter.id] === 'inProgress') state.run[state.chapter.id] = 'incomplete';
    state.chapter = null;
    showScene('map');
    renderNodes();
    const note = document.querySelector('.map-note');
    note.textContent = '選擇一段山林的記憶。此為故事地圖，非實際地理位置。';
    startAmbient(() => { note.textContent += '（環境音無法播放，仍可選章）'; });
    const focusId = fromChapterId || 'CH01';
    const btn = document.querySelector('.node[data-id="' + focusId + '"]');
    if (btn) btn.focus();
  }

  // ---------- 地圖節點 ----------
  // 節點圖示：取材自內容本身（山谷呼喊、小米），不使用任何族群紋樣
  const SVG_OPEN = '<svg viewBox="0 0 48 48" width="60" height="60" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">';
  const NODE_ICONS = {
    CH01: SVG_OPEN + '<path d="M4 40 L17 21 L25 31 L33 17 L44 40Z"/><path d="M28 9 q6 -4 12 0"/><path d="M31.5 4.5 q2.5 -2 5 0"/></svg>',
    CH02: SVG_OPEN + '<path d="M16 45 C15 31 19 19 30 11"/><ellipse cx="33.5" cy="12.5" rx="3.6" ry="2.6" transform="rotate(25 33.5 12.5)"/><ellipse cx="38" cy="17" rx="3.6" ry="2.6" transform="rotate(55 38 17)"/><ellipse cx="40.5" cy="22.5" rx="3.6" ry="2.6" transform="rotate(80 40.5 22.5)"/><ellipse cx="41" cy="28.5" rx="3.6" ry="2.6" transform="rotate(100 41 28.5)"/><ellipse cx="39.5" cy="34" rx="3.4" ry="2.5" transform="rotate(115 39.5 34)"/><path d="M16 37 C8 36 5 31 5 27 C11 27 16 31 16 37Z"/></svg>'
  };
  function renderNodes() {
    const wrap = $('map-nodes');
    wrap.innerHTML = '';
    D.chapters.forEach((ch, i) => {
      const b = document.createElement('button');
      b.className = 'node ' + (ch.locked ? 'locked' : 'available');
      b.dataset.id = ch.id;
      let html = '<span class="dot" aria-hidden="true">' + (ch.locked ? ch.no : (NODE_ICONS[ch.id] || ch.no)) + '</span>';
      if (ch.locked) {
        html += '<span class="label">未開放</span>';
        b.tabIndex = -1;
        b.setAttribute('aria-disabled', 'true');
        b.setAttribute('aria-label', '第 ' + ch.no + ' 章，未開放');
      } else {
        const done = settings.completed.includes(ch.id);
        const run = state.run[ch.id];
        html += '<span class="label">' + ch.title + '</span>';
        if (done) html += '<span class="check" aria-hidden="true">✓</span>';
        let st = '';
        if (run === 'incomplete') st = '未聽完';
        else if (done) st = '曾完成';
        if (st) html += '<span class="state">' + st + '</span>';
        b.setAttribute('aria-label', '第 ' + ch.no + ' 章 ' + ch.title + (st ? '，' + st : ''));
        b.addEventListener('click', () => startChapter(ch.id));
      }
      b.innerHTML = html;
      wrap.appendChild(b);
    });
    layoutNodes();
  }

  // ---------- 章節 ----------
  function chapterById(id) { return D.chapters.find((c) => c.id === id); }

  function startChapter(id) {
    stopAmbient();
    stopPlayer();
    const ch = chapterById(id);
    state.chapter = ch;
    state.idx = 0;
    state.retried = {};
    state.run[id] = 'inProgress';
    showScene('chapter');
    document.querySelectorAll('.chapter-bg').forEach((el) => { el.hidden = el.dataset.bg !== ch.scene; });
    $('chapter-title').textContent = ch.no + '｜' + ch.title;
    setPanel(false);
    $('panel-body').scrollTop = 0;
    playTrack(0);
    $('btn-play').focus();
  }

  function currentTrack() { return state.chapter.tracks[state.idx]; }

  function playTrack(i) {
    stopPlayer();
    const t = state.token;
    const ch = state.chapter;
    const tr = ch.tracks[i];
    state.idx = i;
    state.playback = 'loading';
    fadeFactor = 1;
    hideOverlay();
    updateTrackUI();
    renderPanel();
    showHint(tr.hint);
    player.src = tr.src;
    if (tr.layers && tr.layers[0]) { layer.src = tr.layers[0].src; layer.load(); }
    applyVolume();
    startLoadTimers(t);
    player.play().then(() => {
      if (t !== state.token) return;
      setPlaying();
    }).catch((err) => {
      if (t !== state.token) return;
      clearLoadTimers();
      if (err && err.name === 'NotAllowedError') showBlocked();
      else if (state.playback !== 'error') showError();
    });
    // 預載下一段
    const next = ch.tracks[i + 1];
    if (next) { preloader.src = next.src; preloader.load(); }
  }

  function setPlaying() {
    clearLoadTimers();
    state.playback = 'playing';
    stage.classList.remove('paused');
    $('player-status').textContent = '';
    const b = $('btn-play');
    b.textContent = '❚❚';
    b.setAttribute('aria-label', '暫停');
    b.disabled = false;
  }

  function setPaused() {
    clearLoadTimers();
    state.playback = 'paused';
    stage.classList.add('paused');
    $('player-status').textContent = '已暫停';
    const b = $('btn-play');
    b.textContent = '▶';
    b.setAttribute('aria-label', '播放');
  }

  function togglePlay() {
    if (state.scene !== 'chapter') return;
    if (state.playback === 'playing' || state.playback === 'loading') {
      player.pause();
      if (layerPlaying()) layer.pause();
      setPaused();
    } else if (state.playback === 'paused') {
      const t = state.token;
      startLoadTimers(t);
      if (layerPlaying()) layer.play().catch(() => {});
      player.play().then(() => { if (t === state.token) setPlaying(); })
        .catch((err) => { if (t !== state.token) return; clearLoadTimers(); if (err && err.name === 'NotAllowedError') showBlocked(); else showError(); });
    }
  }

  function onTrackEnded() {
    if (state.scene !== 'chapter' || !state.chapter) return;
    const ch = state.chapter;
    if (state.idx < ch.tracks.length - 1) {
      playTrack(state.idx + 1);
      return;
    }
    // 章節完成
    state.run[ch.id] = 'complete';
    if (!settings.completed.includes(ch.id)) { settings.completed.push(ch.id); saveSettings(); }
    beginTransition(ch);
  }

  function beginTransition(ch) {
    stopPlayer();
    state.playback = 'transition';
    setPanel(false);
    hideHint();
    $('btn-play').disabled = true;
    $('player-status').textContent = '';
    const fade = $('fade');
    if (ch.next) {
      showHintText('從山谷的交流，走向田間的共作。');
      fade.classList.add('on');
      timers.trans.push(setTimeout(() => {
        const nextId = ch.next;
        startChapter(nextId);
        fade.classList.remove('on');
      }, 600));
    } else {
      showHintText('本章聆聽完成。');
      timers.trans.push(setTimeout(() => { fade.classList.add('on'); }, 1000));
      timers.trans.push(setTimeout(() => { fade.classList.remove('on'); goHome(true); }, 2000));
    }
  }

  // ---------- 載入、錯誤、擋播 ----------
  function startLoadTimers(t) {
    clearLoadTimers();
    timers.load1 = setTimeout(() => { if (t === state.token) $('player-status').textContent = '音訊載入中…'; }, 1000);
    timers.load10 = setTimeout(() => { if (t === state.token && state.playback !== 'paused') showError(); }, 10000);
  }
  function clearLoadTimers() { clearTimeout(timers.load1); clearTimeout(timers.load10); }
  function clearTransTimers() { timers.trans.forEach(clearTimeout); timers.trans = []; $('fade').classList.remove('on'); }

  function showBlocked() {
    state.playback = 'blocked';
    showOverlay('瀏覽器暫停了自動播放。', '點擊繼續播放', false, () => {
      hideOverlay();
      const t = state.token;
      player.play().then(() => { if (t === state.token) setPlaying(); })
        .catch(() => { if (t === state.token) showBlocked(); });
    });
  }

  function showError() {
    const t = state.token;
    state.playback = 'error';
    clearLoadTimers();
    player.pause();
    layer.pause();
    stage.classList.add('paused');
    $('player-status').textContent = '';
    const canRetry = !state.retried[state.idx];
    showOverlay(canRetry ? '這段聲音無法播放。' : '這段聲音仍無法播放，請回到地圖。',
      canRetry ? '重試這一段' : null, true, () => {
        if (t !== state.token) return;
        state.retried[state.idx] = true;
        const keep = state.retried;
        playTrack(state.idx);
        state.retried = keep;
      });
  }

  function showOverlay(msg, mainLabel, isError, onMain) {
    const ov = $('overlay');
    ov.classList.toggle('error', !!isError);
    $('overlay-msg').textContent = msg;
    const main = $('btn-overlay-main');
    main.hidden = !mainLabel;
    main.textContent = mainLabel || '';
    main.onclick = onMain;
    ov.hidden = false;
    (mainLabel ? main : $('btn-overlay-map')).focus();
  }
  function hideOverlay() { $('overlay').hidden = true; }

  // ---------- 播放器 UI ----------
  function fmt(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    sec = Math.floor(sec);
    return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
  }
  function trackLength() {
    const tr = currentTrack();
    const d = player.duration;
    if (tr.loop && tr.end) return tr.end;
    if (!isFinite(d)) return tr.end || 0;
    return tr.end ? Math.min(d, tr.end) : d;
  }
  function updateTrackUI() {
    const ch = state.chapter;
    const tr = currentTrack();
    $('track-index').textContent = (state.idx + 1) + ' / ' + ch.tracks.length;
    $('track-title').textContent = tr.title;
    $('progress-bar').style.width = '0%';
    $('time-cur').textContent = '0:00';
    $('time-total').textContent = tr.end ? fmt(tr.end) : '–:––';
    const b = $('btn-play');
    b.disabled = false;
    b.textContent = '❚❚';
    b.setAttribute('aria-label', '暫停');
    $('player-status').textContent = '';
  }

  player.addEventListener('loadedmetadata', () => {
    if (state.scene === 'chapter' && state.chapter) $('time-total').textContent = fmt(trackLength());
  });
  player.addEventListener('timeupdate', () => {
    if (state.scene !== 'chapter' || !state.chapter || !player.src) return;
    const tr = currentTrack();
    const len = trackLength();
    const cur = elapsed();
    $('time-cur').textContent = fmt(Math.min(cur, len));
    $('progress-bar').style.width = (len ? Math.min(100, cur / len * 100) : 0) + '%';
    // 疊加層：到指定秒數開始播放
    if (tr.layers && tr.layers[0] && !layerStarted && state.playback === 'playing' && cur >= tr.layers[0].at) {
      layerStarted = true;
      layer.currentTime = 0;
      layer.play().catch(() => {});
    }
    if (tr.end) {
      // 自然聲音裁切：開頭淡入、最後 1.5 秒淡出
      const fin = tr.fadeIn ? Math.min(1, cur / tr.fadeIn) : 1;
      fadeFactor = Math.max(0, Math.min(1, (tr.end - cur) / 1.5, fin));
      applyVolume();
      if (cur >= tr.end && state.playback === 'playing') {
        const t = state.token;
        player.pause();
        if (t === state.token) onTrackEnded();
      }
    }
  });
  player.addEventListener('playing', () => { if (state.scene === 'chapter' && state.playback !== 'paused') setPlaying(); });
  player.addEventListener('waiting', () => { if (state.playback === 'playing') startLoadTimers(state.token); });
  player.addEventListener('ended', () => {
    if (state.playback !== 'playing' && state.playback !== 'loading') return;
    const tr = state.chapter && currentTrack();
    // 循環音段：未滿指定長度就從頭再播
    if (tr && tr.loop && tr.end && elapsed() < tr.end - 0.05) {
      segOffset += player.duration || 0;
      player.currentTime = 0;
      player.play().catch(() => {});
      return;
    }
    onTrackEnded();
  });
  player.addEventListener('error', () => {
    if (state.scene === 'chapter' && player.getAttribute('src') && state.playback !== 'error') showError();
  });

  // ---------- 引導文字 ----------
  function showHint(text) {
    clearTimeout(timers.hint);
    const h = $('hint');
    h.textContent = text;
    h.classList.add('show');
    timers.hint = setTimeout(() => h.classList.remove('show'), 8000);
  }
  function showHintText(text) { showHint(text); }
  function hideHint() { clearTimeout(timers.hint); $('hint').classList.remove('show'); }

  // ---------- 文化解說側欄 ----------
  function setPanel(open) {
    $('panel').hidden = !open;
    $('btn-panel').hidden = open;
    $('btn-panel').setAttribute('aria-expanded', String(open));
    if (open) { closeFloats(); $('panel-body').focus(); }
  }
  function renderPanel() {
    const body = $('panel-body');
    const tr = currentTrack();
    let html = '<h4>' + tr.title + '</h4>';
    if (tr.culture) {
      const c = D.culture[tr.culture];
      html += '<p class="meta">演出：' + c.performers + '</p>';
      html += '<p class="meta">錄音年份：' + c.year + '</p>';
      html += '<p>' + c.text + '</p>';
      html += '<p class="meta">出處：' + c.source + '</p>';
    } else {
      html += '<p>自然聲音，用來營造山林的空間感。這一章的重點是接下來的賽德克族人聲與樂器。</p>';
    }
    body.innerHTML = html;
    body.scrollTop = 0;
  }

  // ---------- 浮層：設定、作品資訊 ----------
  function closeFloats() {
    ['settings', 'info'].forEach((id) => { $(id).hidden = true; $('btn-' + id).setAttribute('aria-expanded', 'false'); });
    state.lastFloat = null;
  }
  function toggleFloat(id) {
    const wasOpen = !$(id).hidden;
    closeFloats();
    if (wasOpen) { $('btn-' + id).focus(); return; }
    if (state.scene === 'chapter') setPanel(false);
    $(id).hidden = false;
    $('btn-' + id).setAttribute('aria-expanded', 'true');
    state.lastFloat = id;
    $(id).querySelector('h3').focus();
  }

  function syncSettingsUI() {
    $('volume').value = settings.volume;
    $('opt-motion').checked = settings.reducedMotion;
    $('opt-exhibit').checked = settings.exhibit;
    document.documentElement.classList.toggle('reduce-motion', settings.reducedMotion);
    applyVolume();
  }

  // ---------- 事件 ----------
  $('scene-home').addEventListener('click', (e) => {
    if (state.scene === 'home') enterFromHome();
  });
  $('btn-enter').addEventListener('click', (e) => { e.stopPropagation(); enterFromHome(); });
  $('btn-map-home').addEventListener('click', () => goHome(false));
  $('btn-back').addEventListener('click', () => {
    const id = state.chapter ? state.chapter.id : null;
    goMap(id);
  });
  $('btn-play').addEventListener('click', togglePlay);
  $('btn-overlay-map').addEventListener('click', () => { hideOverlay(); goMap(state.chapter && state.chapter.id); });
  $('btn-panel').addEventListener('click', () => setPanel(true));
  $('btn-panel-close').addEventListener('click', () => { setPanel(false); $('btn-panel').focus(); });
  $('btn-settings').addEventListener('click', () => toggleFloat('settings'));
  $('btn-info').addEventListener('click', () => toggleFloat('info'));

  $('volume').addEventListener('input', (e) => { settings.volume = Number(e.target.value); applyVolume(); saveSettings(); });
  $('opt-motion').addEventListener('change', (e) => { settings.reducedMotion = e.target.checked; syncSettingsUI(); saveSettings(); });
  $('opt-exhibit').addEventListener('change', (e) => {
    settings.exhibit = e.target.checked;
    settings.volume = settings.exhibit ? 30 : 50;
    syncSettingsUI(); saveSettings();
  });
  $('btn-reset').addEventListener('click', () => {
    if (state.scene !== 'home') return;
    if (!window.confirm('確定要重置本輪？完成紀錄會清除，音量恢復展場預設 30%。')) return;
    settings.completed = [];
    settings.exhibit = true;
    settings.volume = 30;
    settings.reducedMotion = !!prefersReduced;
    state.run = {};
    saveSettings();
    syncSettingsUI();
    closeFloats();
  });

  function isInteractive(el) {
    return el && el !== document.body && /^(BUTTON|INPUT|SELECT|TEXTAREA|A)$/.test(el.tagName);
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (state.lastFloat) { const id = state.lastFloat; closeFloats(); $('btn-' + id).focus(); return; }
      if (state.scene === 'chapter' && !$('panel').hidden) { setPanel(false); $('btn-panel').focus(); }
      return;
    }
    if ((e.code === 'Space' || e.key === ' ') && !e.repeat && !isInteractive(document.activeElement)) {
      if (state.scene === 'home') { e.preventDefault(); enterFromHome(); }
      else if (state.scene === 'chapter') { e.preventDefault(); togglePlay(); }
    }
  });

  // ---------- 啟動 ----------
  fit();
  syncSettingsUI();
  goHome(false);
})();
