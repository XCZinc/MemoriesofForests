// 背景動態管理
// 1) 背景影片：只播放「看得見」的影片；降低動態時暫停（保留該畫面的靜止影格）。
// 2) 第一章雲霧：以小尺寸 canvas 即時繪製白色霧團，只在山間緩慢飄移（高度由 CSS 遮罩限制，不到水面）。
(function () {
  var stage = document.getElementById('stage');
  var root = document.documentElement;
  function reduced() { return root.classList.contains('reduce-motion'); }

  // ---------- 背景影片 ----------
  function syncVideos() {
    document.querySelectorAll('video.bgvideo').forEach(function (v) {
      var visible = v.offsetParent !== null;
      if (visible && !reduced()) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
      else v.pause();
    });
  }
  document.querySelectorAll('video.bgvideo').forEach(function (v) {
    v.muted = true;
    v.addEventListener('error', function () { v.style.display = 'none'; }); // 影片失敗時露出底下的海報／照片
  });

  // ---------- 雲霧 ----------
  var cv = document.getElementById('fog-valley');
  var ctx = cv && cv.getContext('2d');
  var blobs = [];
  if (ctx) {
    var seed = 11;
    var rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    // 大團：形成層次；小團：增加絲縷感。x、rx 以畫面寬度為單位，y、ry 以畫面高度為單位
    for (var i = 0; i < 11; i++) blobs.push({ x: rnd(), y: 0.34 + rnd() * 0.18, rx: 0.15 + rnd() * 0.14, ry: 0.045 + rnd() * 0.04, sp: 0.006 + rnd() * 0.008, a: 0.30 + rnd() * 0.22, ph: rnd() * 6.28, dy: 0.008 + rnd() * 0.012 });
    for (var j = 0; j < 8; j++) blobs.push({ x: rnd(), y: 0.30 + rnd() * 0.26, rx: 0.07 + rnd() * 0.07, ry: 0.018 + rnd() * 0.018, sp: 0.010 + rnd() * 0.012, a: 0.22 + rnd() * 0.18, ph: rnd() * 6.28, dy: 0.006 + rnd() * 0.010 });
  }
  function drawFog(t) {
    var W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    blobs.forEach(function (b) {
      var span = 1 + 2 * b.rx;
      var fx = ((b.x + t * b.sp) % span) - b.rx;            // 由左向右緩慢飄過
      var fy = b.y + Math.sin(t * 0.12 + b.ph) * b.dy;       // 輕微上下起伏
      var cx = fx * W, cy = fy * H, r = b.rx * W;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, (b.ry * H) / r);
      var g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, 'rgba(255,255,255,' + b.a + ')');
      g.addColorStop(0.55, 'rgba(255,255,255,' + (b.a * 0.45) + ')');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    });
  }
  var last = 0, t0 = performance.now(), offset = 40; // offset：一開始就已有霧在山間
  function loop(ts) {
    requestAnimationFrame(loop);
    if (!ctx || cv.offsetParent === null || reduced()) return;
    if (ts - last < 33) return;                          // 約 30 fps，省電
    last = ts;
    drawFog(offset + (ts - t0) / 1000);
  }
  function syncFog() { if (ctx && cv.offsetParent !== null && reduced()) drawFog(offset); }

  function sync() { syncVideos(); syncFog(); }
  new MutationObserver(sync).observe(stage, { attributes: true, attributeFilter: ['hidden'], subtree: true });
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['class'] });
  sync();
  if (ctx) requestAnimationFrame(loop);
})();
