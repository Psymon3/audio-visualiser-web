// Styles supplémentaires : Spectrogramme, Lissajous, Blob, Particules, Anneau.
// Ils s'ajoutent à AV.DRAW (défini dans styles.js) et utilisent les mêmes aides (AV.gfx).
window.AV = window.AV || {};
{
  const { TAU, rgb, rgba, hash, wob, drawCoverImg, mkCanvas, morphAt, shapeAt, shapeCut, shapeRho, smoothPath, shapePath, shapeOutline, particles } = AV.gfx;
  const colorAt = (x, a) => AV.gfx.colorAt(x, a);
  const DRAW = AV.DRAW;

  // Rampe de couleurs (fond transparent → couleur 1 → 2 → 3), 256 entrées RGBA.
  function ramp() {
    const P = AV.P, c = [rgb(P.c1), rgb(P.c2), rgb(P.c3)], lut = new Uint8ClampedArray(256 * 4);
    for (let i = 0; i < 256; i++) {
      const x = i / 255, [p, q, f] = x < 0.5 ? [c[0], c[1], x * 2] : [c[1], c[2], (x - 0.5) * 2];
      lut[i * 4] = p[0] + (q[0] - p[0]) * f; lut[i * 4 + 1] = p[1] + (q[1] - p[1]) * f; lut[i * 4 + 2] = p[2] + (q[2] - p[2]) * f;
      lut[i * 4 + 3] = 255 * Math.min(1, Math.pow(x, 0.8) * 1.6);
    }
    return lut;
  }

  // Spectrogramme défilant : 12 s d'historique, le temps va de gauche à droite (présent à droite),
  // les graves en bas. Avec « Miroir », les graves sont au centre et le spectre est symétrique.
  DRAW.spectro = (c, W, H, u, A, au, t, surf) => {
    const P = AV.P, n = A.n, L = A.long, cols = 360, mir = P.mirror;
    const rows = mir ? n * 2 : n;
    const cv = surf.spec || (surf.spec = mkCanvas()), sc = surf.specCtx || (surf.specCtx = cv.getContext('2d'));
    if (cv.width !== cols || cv.height !== rows) { cv.width = cols; cv.height = rows; surf.specImg = null; }
    const img = surf.specImg || (surf.specImg = sc.createImageData(cols, rows)), d = img.data, lut = ramp();
    d.fill(0);
    for (let k = 0; k < Math.min(cols, L.length); k++) {
      const sp = L[k], x = cols - 1 - k;
      if (!sp || sp.length !== n) continue;
      for (let i = 0; i < n; i++) {
        const li = Math.min(255, Math.max(0, Math.round(sp[i] * 255))) * 4;
        const ys = mir ? [n - 1 - i, n + i] : [n - 1 - i];
        for (const y of ys) {
          const o = (y * cols + x) * 4;
          d[o] = lut[li]; d[o + 1] = lut[li + 1]; d[o + 2] = lut[li + 2]; d[o + 3] = lut[li + 3];
        }
      }
    }
    sc.putImageData(img, 0, 0);
    const m = W * 0.05, Hu = Math.min(H * 0.8, W * 0.62), top = (H - Hu) / 2;
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.drawImage(cv, m, top, W - 2 * m, Hu);
    // Tête de lecture : spectre courant en relief à droite
    const x0 = W - m;
    c.beginPath();
    for (let i = 0; i < n; i++) {
      const y = mir ? top + Hu / 2 - (i + 0.5) / n * Hu / 2 : top + Hu - (i + 0.5) / n * Hu;
      const xx = x0 + A.v[i] * 40 * u * P.thick;
      i ? c.lineTo(xx, y) : c.moveTo(xx, y);
    }
    if (mir) for (let i = n - 1; i >= 0; i--) c.lineTo(x0 + A.v[i] * 40 * u * P.thick, top + Hu / 2 + (i + 0.5) / n * Hu / 2);
    c.strokeStyle = P.c3; c.lineWidth = 2 * u * P.thick; c.lineJoin = 'round'; c.stroke();
    c.fillStyle = rgba(P.c3, 0.5); c.fillRect(x0 - u, top, 2 * u, Hu);
    // Forme SVG : elle sert de pochoir, le spectrogramme n'apparaît qu'à l'intérieur du contour.
    const w = AV.shape ? A.shapeW || 0 : 0;
    if (w > 0) {
      const SR = Math.min(Hu, W - 2 * m) / 2 * 0.95 * (+P.shapeSize || 1), scx = W / 2, scy = top + Hu / 2;
      const mk = surf.specMask || (surf.specMask = mkCanvas()), mc = mk.getContext('2d');
      if (mk.width !== W || mk.height !== H) { mk.width = W; mk.height = H; }
      mc.clearRect(0, 0, W, H);
      mc.fillStyle = `rgba(0,0,0,${(1 - w).toFixed(3)})`; mc.fillRect(0, 0, W, H);
      const sp = new Path2D(); shapePath(sp, scx, scy, SR);
      mc.fillStyle = '#000'; mc.fill(sp, 'evenodd');
      c.globalCompositeOperation = 'destination-in'; c.drawImage(mk, 0, 0);
      // Lisibilité : un voile léger remplit la forme derrière le spectrogramme (visible même au calme)
      const cl = A.clar || 0;
      if (cl > 0) { c.globalCompositeOperation = 'destination-over'; c.fillStyle = colorAt(0, 0.16 * cl * w); c.fill(sp, 'evenodd'); }
      c.globalCompositeOperation = 'source-over';
      c.strokeStyle = rgba(P.c3, 0.55 * w); c.lineWidth = 2 * u * P.thick; c.stroke(sp);
      shapeOutline(c, scx, scy, SR, A, u);
    }
  };

  // Lissajous (goniomètre) : gauche contre droite. Mono = trait vertical, stéréo large = nuage.
  DRAW.lissajous = (c, W, H, u, A, au, t) => {
    const P = AV.P, cx = W / 2, cy = H / 2, S = Math.min(W, H);
    const Lc = au.ch[0], Rc = au.ch[1] || au.ch[0], len = 2048, end = Math.max(len, Math.round(t * au.sr) + len / 2);
    const R = S * 0.36, g = au.gain * P.sens;
    // Forme SVG : le cercle de repère devient le contour, et la figure est étirée radialement
    // pour que son enveloppe épouse la silhouette de la forme.
    const w = AV.shape ? A.shapeW || 0 : 0, k = +P.shapeSize || 1;
    c.save(); c.translate(cx, cy); c.rotate(A.spin * 0.25 * (1 - w));
    // Repères
    c.strokeStyle = rgba(P.c2, 0.18 + 0.25 * w); c.lineWidth = 1.5 * u * P.thick;
    const Rr = R * (1 + 0.08 * A.bass * P.react);
    if (w > 0) {
      const o = new Float32Array(4), pts = [], cuts = [];
      let prevI = -1, firstI = -1;
      for (let j = 0; j < 360; j++) { const i = morphAt(j / 360 * TAU - Math.PI / 2, w, Rr, Rr * k, o); pts.push([o[0], o[1]]); cuts.push(shapeCut(prevI, i, w)); prevI = i; if (j === 0) firstI = i; }
      cuts[0] = shapeCut(prevI, firstI, w);
      c.beginPath(); smoothPath(c, pts, cuts, true); c.stroke();
    } else { c.beginPath(); c.arc(0, 0, Rr, 0, TAU); c.stroke(); }
    c.globalAlpha = 1 - w;
    c.beginPath(); c.moveTo(-R, 0); c.lineTo(R, 0); c.moveTo(0, -R); c.lineTo(0, R); c.stroke();
    c.globalAlpha = 1;
    const tail = 1 - 0.5 * (A.clar || 0);          // forme affichée : traînée plus discrète
    // Trace en 8 tronçons, du plus ancien (pâle) au plus récent
    const segs = 8, step = 2, per = len / segs;
    c.lineJoin = 'round'; c.lineCap = 'round';
    for (let s = 0; s < segs; s++) {
      c.beginPath();
      for (let j = 0; j <= per; j += step) {
        const idx = end - len + s * per + j, l = Lc[idx] || 0, r = Rc[idx] || 0;
        // Compression en racine carrée : les passages calmes restent lisibles, les forts tiennent dans le cercle
        let x = (l - r) * 0.7071, y = -(l + r) * 0.7071;
        const m = Math.hypot(x, y), sc = m > 1e-6 ? R * Math.sqrt(Math.min(1.3, m * g)) / m : 0;
        x *= sc; y *= sc;
        if (w > 0) { const f = 1 - w + w * shapeRho(Math.atan2(y, x)) * k; x *= f; y *= f; }
        j ? c.lineTo(x, y) : c.moveTo(x, y);
      }
      c.globalAlpha = (0.15 + 0.85 * (s + 1) / segs) * (s < segs - 2 ? tail : 1);
      c.strokeStyle = colorAt(s / (segs - 1));
      c.lineWidth = (1 + s / segs * 1.5) * u * P.thick;
      c.stroke();
    }
    c.globalAlpha = 1;
    if (w > 0) shapeOutline(c, 0, 0, Rr * k, A, u);
    c.restore();
    c.globalAlpha = 1;
  };

  // Blob liquide : trois contours lisses déformés par le spectre, emboîtés.
  DRAW.blob = (c, W, H, u, A) => {
    const P = AV.P, n = A.n, v = A.v, cx = W / 2, cy = H / 2, S = Math.min(W, H), M = 120;
    const val = j => {                      // spectre en miroir, lissé sur les voisins
      const x = j / M, b = (x < 0.5 ? x * 2 : (1 - x) * 2) * (n - 1), i = Math.floor(b), f = b - i;
      const a0 = v[Math.max(0, i - 1)], a1 = v[i], a2 = v[Math.min(n - 1, i + 1)], a3 = v[Math.min(n - 1, i + 2)];
      return ((a0 + a1 * 2 + a2) / 4) * (1 - f) + ((a1 + a2 * 2 + a3) / 4) * f;
    };
    // Forme SVG : les trois contours se posent sur la forme (emboîtés), le spectre les pousse vers l'extérieur.
    const w = AV.shape ? A.shapeW || 0 : 0, Mm = w > 0 ? 360 : M, o = new Float32Array(4);
    let inner = 0;
    for (let L = 2; L >= 0; L--) {
      const R = S * (0.13 + 0.055 * L) * (1 + 0.22 * A.bass * P.react + 0.06 * A.beat);
      const SR = S * 0.27 * (+P.shapeSize || 1) * (1 + 0.14 * L) * (1 + 0.12 * A.bass * P.react + 0.04 * A.beat);
      const cl = A.clar || 0, amp = S * (0.13 - L * 0.025) * (1 - 0.45 * w) * (1 - 0.35 * cl), rotS = A.spin * (L % 2 ? -1 : 1) * (1 + L * 0.35) * (1 - w);
      const pts = [], cuts = [];
      let prevI = -1, firstI = -1;
      for (let j = 0; j < Mm; j++) {
        const a = rotS + j / Mm * TAU - Math.PI / 2, i = morphAt(a, w, R, SR, o);
        const e = val(j * M / Mm) * amp + wob(A.travel * 2 + j * M / Mm * 0.21, L) * S * 0.012 * (1 + A.mid * 2) * (1 - 0.6 * cl);
        pts.push([cx + o[0] + o[2] * e, cy + o[1] + o[3] * e]);
        cuts.push(shapeCut(prevI, i, w)); prevI = i; if (j === 0) firstI = i;
      }
      cuts[0] = shapeCut(prevI, firstI, w);
      c.beginPath(); smoothPath(c, pts, cuts, true);
      const g = c.createRadialGradient(cx, cy, R * 0.2, cx, cy, Math.max(R, SR * w) + amp);
      g.addColorStop(0, colorAt(L / 2, 0.05)); g.addColorStop(1, colorAt(L / 2, L === 0 ? 0.85 : 0.35));
      c.fillStyle = g; c.fill('evenodd');
      c.strokeStyle = colorAt(L / 2, 0.9); c.lineWidth = (L === 0 ? 3 : 1.5) * u * P.thick; c.stroke();
      if (L === 0) inner = R;
    }
    drawCoverImg(c, cx, cy, inner * 0.82, 1 - w);
  };

  // Particules dans un champ de flux : chaque particule suit un courant lisse ; sa vitesse,
  // son épaisseur et son éclat dépendent de la bande de fréquence qui lui est attribuée.
  // L'état est simulé pas à pas (dt de l'analyseur), donc identique quelle que soit la cadence.
  DRAW.flux = (c, W, H, u, A, au, t, surf) => {
    const P = AV.P, n = A.n, v = A.v, S = Math.min(W, H), cx = W / 2, cy = H / 2;
    const N = Math.min(6000, Math.round(P.count * 25));
    let F = surf.flux;
    if (!F || F.N !== N || F.W !== W || F.H !== H) {
      F = surf.flux = { N, W, H, x: new Float32Array(N), y: new Float32Array(N), vx: new Float32Array(N), vy: new Float32Array(N), age: new Float32Array(N), life: new Float32Array(N), gen: new Uint32Array(N), time: 0 };
      for (let i = 0; i < N; i++) { F.x[i] = hash(i, 11) * W; F.y[i] = hash(i, 12) * H; F.life[i] = 1.5 + hash(i, 13) * 3; F.age[i] = hash(i, 14) * F.life[i]; }
    }
    const dt = A.adv === false ? 0 : Math.min(0.1, A.dt || 1 / 60);
    F.time += dt * (0.25 + A.level * 0.8);
    const tau = F.time, f = 2.2 / S, base = S * (0.06 + 0.12 * A.level);
    const groups = 6, paths = Array.from({ length: groups }, () => new Path2D()), energy = new Float32Array(groups), cnt = new Float32Array(groups);
    for (let i = 0; i < n; i++) { const g = Math.min(groups - 1, Math.floor(i / n * groups)); energy[g] += v[i]; cnt[g]++; }
    for (let g = 0; g < groups; g++) energy[g] /= cnt[g] || 1;
    // Forme SVG : chaque particule est attirée vers son point du contour (qui glisse lentement),
    // poussée vers l'extérieur par sa bande de fréquence : le logo se dessine en particules.
    const w = AV.shape ? A.shapeW || 0 : 0, SR = S * 0.36 * (+P.shapeSize || 1), q = new Float32Array(4), cl = A.clar || 0;
    for (let i = 0; i < N; i++) {
      const b = i % n, e = v[b], g = Math.min(groups - 1, Math.floor(b / n * groups));
      let x = F.x[i], y = F.y[i];
      const ang = (Math.sin(x * f + tau) + Math.cos(y * f * 1.3 - tau * 0.7) + Math.sin((x + y) * f * 0.6 + tau * 0.4)) * Math.PI * 0.75;
      const sp = base + S * (0.35 * e + 0.5 * A.beat * P.react * e);
      let vx = Math.cos(ang) * sp, vy = Math.sin(ang) * sp;
      const dx = x - cx, dy = y - cy, dl = Math.hypot(dx, dy) || 1, push = S * 0.6 * A.beat * P.react * e;
      vx += dx / dl * push; vy += dy / dl * push;
      if (w > 0) {
        shapeAt(hash(i, 21) + tau * 0.02, q);
        const off = (e * 0.16 + (hash(i, 22) - 0.5) * 0.04) * S * (1 - 0.5 * cl), tx = cx + q[0] * SR + q[2] * off, ty = cy + q[1] * SR + q[3] * off;
        let sx = (tx - x) * 5, sy = (ty - y) * 5;
        const sl = Math.hypot(sx, sy), smax = S * 1.2;     // vitesse d'attraction plafonnée
        if (sl > smax) { sx *= smax / sl; sy *= smax / sl; }
        const keep = 1 - w * (0.8 + 0.15 * cl);
        vx = vx * keep + sx * w; vy = vy * keep + sy * w;
      }
      F.vx[i] = vx; F.vy[i] = vy;
      x += vx * dt; y += vy * dt; F.age[i] += dt;
      if (F.age[i] > F.life[i] || x < -20 || y < -20 || x > W + 20 || y > H + 20) {
        const k = ++F.gen[i];
        x = hash(i, k * 3 + 1) * W; y = hash(i, k * 3 + 2) * H; F.age[i] = 0; F.life[i] = 1.5 + hash(i, k * 3 + 3) * 3;
        if (w > 0.5) {                      // renaissance près du contour
          shapeAt(hash(i, 21) + tau * 0.02, q);
          x = cx + q[0] * SR + (hash(i, k * 3 + 4) - 0.5) * S * 0.08; y = cy + q[1] * SR + (hash(i, k * 3 + 5) - 0.5) * S * 0.08;
        }
      }
      F.x[i] = x; F.y[i] = y;
      const tl = 0.12 + 0.1 * e, fade = Math.min(1, F.age[i] * 3, (F.life[i] - F.age[i]) * 2);
      if (fade <= 0.05) continue;
      const tlen = Math.hypot(vx, vy) * tl, tk = tlen > S * 0.05 ? S * 0.05 / tlen : 1;   // traînée bornée
      paths[g].moveTo(x - vx * tl * tk, y - vy * tl * tk); paths[g].lineTo(x, y);
    }
    c.lineCap = 'round';
    for (let g = 0; g < groups; g++) {
      c.strokeStyle = colorAt(g / (groups - 1), Math.min(1, 0.45 + energy[g] * 1.2));
      c.lineWidth = (1.2 + energy[g] * 3) * u * P.thick;
      c.stroke(paths[g]);
    }
    if (w > 0) shapeOutline(c, cx, cy, SR, A, u);
    drawCoverImg(c, cx, cy, S * 0.15 * (1 + 0.15 * A.bass * P.react));
  };

  // Anneau autour de la pochette : le spectre, en miroir gauche/droite (graves en haut), forme
  // trois contours lisses (couleurs 1, 2, 3) décalés dans le temps comme un écho, autour de
  // l'image centrale. Sans image, un disque vinyle tourne au centre.
  DRAW.anneau = (c, W, H, u, A) => {
    const P = AV.P, n = A.n, cx = W / 2, cy = H / 2, S = Math.min(W, H), M = 200;
    const cs = +P.coverSize || 1, react = +P.react || 0;
    const R0 = S * 0.17 * cs * (1 + 0.07 * A.bass * react + 0.05 * A.beat);
    const w = AV.shape ? A.shapeW || 0 : 0, o = new Float32Array(4);
    const SR = S * 0.27 * (+P.shapeSize || 1) * (1 + 0.08 * A.bass * react + 0.04 * A.beat);
    particles(c, W, H, u, A, R0 * 1.25, 70);
    // Valeur du spectre lissée sur les voisins ; x : 0 = graves, 1 = aigus (le haut du spectre, souvent vide, est écarté).
    const spec = (v, x) => {
      const b = Math.min(1, Math.max(0, x)) * (n - 1) * 0.72, i = Math.floor(b), f = b - i;
      const g = k => v[Math.max(0, Math.min(n - 1, k))];
      return ((g(i - 1) + 4 * g(i) + g(i + 1)) / 6) * (1 - f) + ((g(i) + 4 * g(i + 1) + g(i + 2)) / 6) * f;
    };
    const cl = A.clar || 0, amp = S * 0.16 * (1 - 0.35 * w) * (1 - 0.3 * cl), rot = 0;
    c.lineJoin = 'round';
    for (let L = 2; L >= 0; L--) {
      const v = (A.hist && A.hist[Math.min(A.hist.length - 1, L * 2)]) || A.v;
      const pts = [], cuts = [];
      let prevI = -1, firstI = -1;
      for (let j = 0; j < M; j++) {
        const x = j / M, a = rot + x * TAU - Math.PI / 2, side = x < 0.5 ? x * 2 : (1 - x) * 2;
        const i = morphAt(a, w, R0, SR, o);
        const e = (3 * u + Math.pow(spec(v, side), 1.7) * amp) * (1 + L * 0.22);
        pts.push([cx + o[0] + o[2] * e, cy + o[1] + o[3] * e]);
        cuts.push(shapeCut(prevI, i, w)); prevI = i; if (j === 0) firstI = i;
      }
      cuts[0] = shapeCut(prevI, firstI, w);
      c.beginPath(); smoothPath(c, pts, cuts, true);
      c.fillStyle = colorAt(L / 2, [0.92, 0.6, 0.42][L]); c.fill('evenodd');
      if (L === 0) { c.strokeStyle = colorAt(0.15, 1); c.lineWidth = 2 * u * P.thick; c.stroke(); }
    }
    // Bord de l'anneau (cercle ↔ forme)
    const ring = [], rcuts = [];
    let pI = -1, fI = -1;
    for (let j = 0; j < M; j++) {
      const i = morphAt(rot + j / M * TAU - Math.PI / 2, w, R0, SR, o);
      ring.push([cx + o[0], cy + o[1]]); rcuts.push(shapeCut(pI, i, w)); pI = i; if (j === 0) fI = i;
    }
    rcuts[0] = shapeCut(pI, fI, w);
    c.beginPath(); smoothPath(c, ring, rcuts, true);
    c.save(); c.globalCompositeOperation = 'destination-out'; c.fill('evenodd'); c.restore();   // trou au centre
    c.strokeStyle = colorAt(1, 0.9); c.lineWidth = (3 + 1.5 * cl) * u * P.thick; c.stroke();
    const k = 1 - w;
    if (k <= 0.01) return;
    if (AV.cover) { drawCoverImg(c, cx, cy, R0 * 0.96 / cs, k); return; }
    // Disque vinyle : sillons, reflet qui tourne, étiquette aux couleurs de la palette
    const r = R0 * 0.96, ang = A.travel * 1.2 + A.spin;
    c.save(); c.globalAlpha *= k;
    c.fillStyle = '#0c0c0e'; c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.06)'; c.lineWidth = Math.max(1, u);
    for (let g = 0.42; g < 0.97; g += 0.045) { c.beginPath(); c.arc(cx, cy, r * g, 0, TAU); c.stroke(); }
    for (const d of [0, Math.PI]) {
      const sh = c.createRadialGradient(cx, cy, r * 0.4, cx, cy, r);
      sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.7, `rgba(255,255,255,${0.06 + 0.06 * A.bass})`); sh.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = sh; c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, r, ang + d, ang + d + 0.5); c.closePath(); c.fill();
    }
    const lab = c.createRadialGradient(cx, cy, 0, cx, cy, r * 0.36);
    lab.addColorStop(0, P.c2); lab.addColorStop(1, P.c1);
    c.fillStyle = lab; c.beginPath(); c.arc(cx, cy, r * 0.36, 0, TAU); c.fill();
    c.fillStyle = '#0c0c0e'; c.beginPath(); c.arc(cx, cy, r * 0.035, 0, TAU); c.fill();
    c.restore();
  };
}
