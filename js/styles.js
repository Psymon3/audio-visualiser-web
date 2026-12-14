// Rendu d'une image : fond, visualiseur, lueur, post-effets, texte, paroles, fondus.
// Ce fichier tourne aussi dans le Worker d'export (OffscreenCanvas) : pas d'accès direct au DOM.
// Toutes les tailles sont exprimées en unités u = min(W, H) / 1080, si bien que
// le rendu est identique en prévisualisation et en 720p, 1080p ou 4K.
// Les styles « en largeur » (barres, ondes, lignes) bornent leur hauteur utile par la largeur,
// pour garder des proportions lisibles en vertical, carré ou panoramique.
window.AV = window.AV || {};
{
  const TAU = Math.PI * 2;
  const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const rgba = (h, a) => { const c = rgb(h); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; };
  const frac = x => x - Math.floor(x);
  const hash = (i, s) => frac(Math.sin(i * 127.1 + s * 311.7) * 43758.5453);
  let PAL = [[255, 255, 255], [255, 255, 255], [255, 255, 255]];
  const colorAt = (x, a = 1) => {
    x = Math.min(1, Math.max(0, x));
    const [p, q, f] = x < 0.5 ? [PAL[0], PAL[1], x * 2] : [PAL[1], PAL[2], (x - 0.5) * 2];
    return `rgba(${Math.round(p[0] + (q[0] - p[0]) * f)},${Math.round(p[1] + (q[1] - p[1]) * f)},${Math.round(p[2] + (q[2] - p[2]) * f)},${a})`;
  };
  const luminance = h => { const [r, g, b] = rgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
  const rr = (c, x, y, w, h, r) => { if (c.roundRect) c.roundRect(x, y, w, h, Math.min(r, w / 2, Math.abs(h) / 2)); else c.rect(x, y, w, h); };
  // Canvas de travail : OffscreenCanvas si disponible (indispensable dans le Worker), sinon <canvas>.
  const mkCanvas = (w = 1, h = 1) => {
    if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(w, h);
    const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
  };
  AV.canvas = mkCanvas;
  // Bruit lisse et déterministe (somme de sinus) : -1..1
  const wob = (t, s) => (Math.sin(t * 1.7 + s * 4.1) + Math.sin(t * 2.9 + s * 1.3) * 0.6 + Math.sin(t * 5.3 + s * 2.7) * 0.3) / 1.9;

  // Image centrale (pochette, logo) : disque ou carré arrondi, centré en (cx, cy), demi-côté r.
  function drawCoverImg(c, cx, cy, r, alpha = 1) {
    const img = AV.cover, P = AV.P;
    if (!img || alpha <= 0.01 || r <= 1) return;
    r *= +P.coverSize || 1;
    c.save();
    c.globalAlpha *= alpha;
    c.beginPath();
    if (P.coverShape === 'square') rr(c, cx - r, cy - r, 2 * r, 2 * r, r * 0.12); else c.arc(cx, cy, r, 0, TAU);
    c.clip();
    const s = Math.max(2 * r / img.width, 2 * r / img.height), w = img.width * s, h = img.height * s;
    c.imageSmoothingQuality = 'high';
    c.drawImage(img, cx - w / 2, cy - h / 2, w, h);
    c.restore();
  }

  function hGrad(c, W) {
    const P = AV.P, g = c.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, P.c1); g.addColorStop(0.5, P.c2); g.addColorStop(1, P.c3);
    return g;
  }

  function particles(c, W, H, u, A, R0, count) {
    const cx = W / 2, cy = H / 2, maxR = Math.hypot(W, H) / 2, P = AV.P;
    for (let i = 0; i < count; i++) {
      const h1 = hash(i, 1), h2 = hash(i, 2), h3 = hash(i, 3);
      const p = frac(h2 + A.travel * (0.25 + h3 * 0.5));
      const r = R0 + p * (maxR - R0), a = h1 * TAU + A.spin * 0.3;
      c.globalAlpha = (1 - p) * Math.min(1, 0.25 + A.high * 1.4);
      c.fillStyle = colorAt(h3);
      c.beginPath(); c.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, (1 + h3 * 2.5) * u * P.thick, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
  }


  // ---------- Forme SVG partagée par plusieurs styles ----------
  // Point de la forme au paramètre s ∈ [0, 1[ le long du tracé (départ en haut, sens horaire) :
  // out = [x, y, nx, ny] en unités de la forme (rayon ~1), normale vers l'extérieur. Renvoie l'indice.
  const tmpS = new Float32Array(4);
  function shapeAt(s, out) {
    const sh = AV.shape, m = sh.n, f0 = ((s % 1) + 1) % 1 * m;
    let i = Math.floor(f0) % m, j = (i + 1) % m, f = f0 - Math.floor(f0);
    if (sh.brk[j]) { j = i; f = 0; }
    const P_ = sh.pts, N_ = sh.nrm;
    out[0] = P_[i * 2] + (P_[j * 2] - P_[i * 2]) * f; out[1] = P_[i * 2 + 1] + (P_[j * 2 + 1] - P_[i * 2 + 1]) * f;
    out[2] = N_[i * 2] + (N_[j * 2] - N_[i * 2]) * f; out[3] = N_[i * 2 + 1] + (N_[j * 2 + 1] - N_[i * 2 + 1]) * f;
    return i;
  }
  // Cercle de rayon R ↔ forme de demi-taille SR, à l'angle a (0 = droite, sens horaire à l'écran), poids w.
  // out = [x, y, dx, dy] relatif au centre (direction unitaire vers l'extérieur) ; renvoie l'indice de la forme.
  function morphAt(a, w, R, SR, out) {
    const ca = Math.cos(a), sa = Math.sin(a);
    if (!AV.shape || w <= 0) { out[0] = ca * R; out[1] = sa * R; out[2] = ca; out[3] = sa; return -1; }
    const i = shapeAt((a + Math.PI / 2) / TAU, tmpS);
    let dx = (1 - w) * ca + w * tmpS[2], dy = (1 - w) * sa + w * tmpS[3];
    const dl = Math.hypot(dx, dy) || 1;
    out[0] = (1 - w) * ca * R + w * tmpS[0] * SR; out[1] = (1 - w) * sa * R + w * tmpS[1] * SR;
    out[2] = dx / dl; out[3] = dy / dl;
    return i;
  }
  // Faut-il couper le contour entre les indices i0 et i1 (un sous-tracé commence entre les deux) ?
  function shapeCut(i0, i1, w) {
    const sh = AV.shape;
    if (!sh || w <= 0.3 || i0 < 0 || i1 < 0 || i0 === i1) return false;
    if (sh.multi === undefined) sh.multi = sh.brk.indexOf(1, 1) > 0;
    if (!sh.multi) return false;
    for (let k = i0; k !== i1;) { k = (k + 1) % sh.n; if (sh.brk[k]) return true; }
    return false;
  }
  // Rayon de la forme selon l'angle géométrique (enveloppe radiale, 256 secteurs), mis en cache.
  function shapeRho(theta) {
    const sh = AV.shape, B = 256;
    if (!sh.rho) {
      const r = new Float32Array(B), has = new Uint8Array(B);
      for (let i = 0; i < sh.n; i++) {
        const x = sh.pts[i * 2], y = sh.pts[i * 2 + 1], b = Math.floor(((Math.atan2(y, x) / TAU) % 1 + 1) % 1 * B) % B, d = Math.hypot(x, y);
        if (d > r[b]) r[b] = d; has[b] = 1;
      }
      const idx = []; for (let b = 0; b < B; b++) if (has[b]) idx.push(b);
      for (let b = 0; b < B && idx.length; b++) if (!has[b]) {   // secteurs vides : interpolation circulaire
        let lo = idx[idx.length - 1] - B, hi = idx[0] + B;
        for (const k of idx) { if (k < b) lo = k; else { hi = k; break; } }
        const f = (b - lo) / (hi - lo); r[b] = r[(lo + B) % B] * (1 - f) + r[hi % B] * f;
      }
      sh.rho = new Float32Array(B);
      for (let b = 0; b < B; b++) sh.rho[b] = (r[(b + B - 1) % B] + 2 * r[b] + r[(b + 1) % B]) / 4;
    }
    const x = ((theta / TAU) % 1 + 1) % 1 * B, b = Math.floor(x) % B, f = x - Math.floor(x);
    return sh.rho[b] * (1 - f) + sh.rho[(b + 1) % B] * f;
  }
  // Contour brut de la forme (centre cx, cy, demi-taille SR), sous-tracés séparés.
  function shapePath(p, cx, cy, SR) {
    const sh = AV.shape;
    for (let i = 0; i < sh.n; i++) {
      const x = cx + sh.pts[i * 2] * SR, y = cy + sh.pts[i * 2 + 1] * SR;
      if (sh.brk[i]) p.moveTo(x, y); else p.lineTo(x, y);
    }
  }
  // Longueur du contour (unités de la forme), mise en cache.
  function shapePerim() {
    const sh = AV.shape;
    if (sh.perim === undefined) {
      let L = 0;
      for (let i = 1; i < sh.n; i++) if (!sh.brk[i]) L += Math.hypot(sh.pts[i * 2] - sh.pts[i * 2 - 2], sh.pts[i * 2 + 1] - sh.pts[i * 2 - 1]);
      sh.perim = L || TAU;
    }
    return sh.perim;
  }
  // Contour net de la forme, pour qu'elle reste lisible au milieu du visualiseur : un liseré
  // couleur du fond (sauf export transparent) sous un trait dans la couleur de la palette la plus
  // contrastée avec le fond. Son opacité suit le carré du poids de la forme et « Lisibilité de la forme ».
  let CLEAR = false;
  function shapeOutline(c, cx, cy, SR, A, u) {
    const P = AV.P, w = AV.shape ? A.shapeW || 0 : 0, k = A.shapeW ? (A.clar || 0) / A.shapeW : 0;
    const a = w * w * Math.min(1, 1.3 * k);
    if (a < 0.01) return;
    const p = new Path2D(); shapePath(p, cx, cy, SR);
    const lb = luminance(P.bg), ink = [P.c1, P.c2, P.c3].reduce((b, x) => Math.abs(luminance(x) - lb) > Math.abs(luminance(b) - lb) ? x : b);
    const lw = (1.5 + 2 * k) * u * P.thick;
    c.save(); c.lineJoin = 'round'; c.lineCap = 'round';
    if (!CLEAR) { c.globalAlpha = 0.55 * a; c.strokeStyle = P.bg; c.lineWidth = lw * 3.2; c.stroke(p); }
    c.globalAlpha = a; c.strokeStyle = ink; c.lineWidth = lw; c.stroke(p);
    c.restore();
  }
  // Trace un contour lissé (courbes par les milieux) en tronçons ; closed : boucle si aucun tronçon coupé.
  function smoothPath(p, pts, cuts, closed) {
    const runs = []; let cur = [];
    for (let j = 0; j < pts.length; j++) { if (cuts[j] && cur.length) { runs.push(cur); cur = []; } cur.push(pts[j]); }
    if (cur.length) runs.push(cur);
    if (closed && runs.length > 1 && !cuts[0]) { runs[0] = runs.pop().concat(runs[0]); }   // recoller la fin au début
    const loop = closed && runs.length === 1;
    for (const r of runs) {
      if (r.length < 2) continue;
      const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (loop) {
        const s0 = mid(r[r.length - 1], r[0]); p.moveTo(s0[0], s0[1]);
        for (let j = 0; j < r.length; j++) { const q = mid(r[j], r[(j + 1) % r.length]); p.quadraticCurveTo(r[j][0], r[j][1], q[0], q[1]); }
        p.closePath();
      } else {
        p.moveTo(r[0][0], r[0][1]);
        for (let j = 1; j < r.length - 1; j++) { const q = mid(r[j], r[j + 1]); p.quadraticCurveTo(r[j][0], r[j][1], q[0], q[1]); }
        p.lineTo(r[r.length - 1][0], r[r.length - 1][1]);
      }
    }
  }

  const DRAW = {
    // Barres de spectre, avec chapeaux de crête et reflet
    barres(c, W, H, u, A) {
      const P = AV.P, n = A.n, v = A.v, pk = A.peak;
      const m = W * 0.06, slot = (W - 2 * m) / n, bw = Math.max(1, slot * 0.72);
      const mir = P.mirror, maxH = mir ? Math.min(H * 0.36, W * 0.5) : Math.min(H * 0.54, W * 0.75);
      const base = mir ? H * 0.5 : H * 0.5 + maxH * 0.4;
      const r = 5 * u * P.thick, g = hGrad(c, W);
      const w = AV.shape ? A.shapeW || 0 : 0;
      if (w > 0) {
        // Forme SVG : la ligne de base s'enroule sur le contour, chaque barre pousse le long de la normale.
        const S = Math.min(W, H), SR = S * 0.3 * (+P.shapeSize || 1), q = new Float32Array(4);
        const sw = Math.max(1.5 * u, shapePerim() * SR / n * 0.6), lw = bw + (sw - bw) * w;
        const cl = A.clar || 0, hh = maxH * (1 - w) + S * 0.17 * w * (1 - 0.35 * cl), cap = 3 * u * P.thick, gap = 8 * u;
        const bars = new Path2D(), caps = new Path2D();
        for (let i = 0; i < n; i++) {
          shapeAt((i + 0.5) / n, q);
          const bx = m + i * slot + slot / 2, x0 = bx + (W / 2 + q[0] * SR - bx) * w, y0 = base + (H / 2 + q[1] * SR - base) * w;
          let dx = q[2] * w, dy = -(1 - w) + q[3] * w; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
          const h = Math.max(2 * u, v[i] * hh), pkh = pk[i] * hh + gap;
          bars.moveTo(x0 - (mir ? dx * h : 0), y0 - (mir ? dy * h : 0)); bars.lineTo(x0 + dx * h, y0 + dy * h);
          caps.moveTo(x0 + dx * pkh, y0 + dy * pkh); caps.lineTo(x0 + dx * (pkh + cap), y0 + dy * (pkh + cap));
          if (mir) { caps.moveTo(x0 - dx * pkh, y0 - dy * pkh); caps.lineTo(x0 - dx * (pkh + cap), y0 - dy * (pkh + cap)); }
        }
        c.strokeStyle = g; c.lineCap = 'round'; c.lineWidth = lw; c.stroke(bars);
        c.globalAlpha = Math.max(0, 1 - 1.4 * cl);    // les chapeaux volants brouillent la silhouette
        c.lineCap = 'butt'; c.stroke(caps); c.globalAlpha = 1;
        shapeOutline(c, W / 2, H / 2, SR, A, u);
        return;
      }
      c.fillStyle = g;
      c.beginPath();
      for (let i = 0; i < n; i++) {
        const h = Math.max(2 * u, v[i] * maxH), x = m + i * slot + (slot - bw) / 2;
        if (mir) rr(c, x, base - h, bw, 2 * h, r); else rr(c, x, base - h, bw, h, r);
      }
      c.fill();
      const cap = 3 * u * P.thick, gap = 8 * u;
      c.beginPath();
      for (let i = 0; i < n; i++) {
        const x = m + i * slot + (slot - bw) / 2, y = pk[i] * maxH + gap;
        c.rect(x, base - y - cap, bw, cap);
        if (mir) c.rect(x, base + y, bw, cap);
      }
      c.fill();
      if (!mir) {                                    // reflet au sol
        c.globalAlpha = 0.16; c.beginPath();
        for (let i = 0; i < n; i++) {
          const h = Math.max(2 * u, v[i] * maxH * 0.35), x = m + i * slot + (slot - bw) / 2;
          c.rect(x, base + 6 * u, bw, h);
        }
        c.fill(); c.globalAlpha = 1;
      }
    },

    // Oscilloscope (gauche/droite) sur une silhouette de spectre
    ondes(c, W, H, u, A, au) {
      const P = AV.P, n = A.n, v = A.v, cy = H / 2, mir = P.mirror, Hu = Math.min(H, W * 0.75);
      const w = AV.shape ? A.shapeW || 0 : 0;
      if (w > 0) {
        // Forme SVG : la silhouette du spectre et l'oscilloscope s'enroulent autour du contour.
        const S = Math.min(W, H), SR = S * 0.3 * (+P.shapeSize || 1), q = new Float32Array(4), cx = W / 2, calm = 1 - 0.4 * (A.clar || 0);
        const at = (s, xl, yl, e, out) => {            // mélange ligne (xl, yl) ↔ contour décalé de e le long de la normale
          const i = shapeAt(s, q);
          out[0] = xl + (cx + q[0] * SR + q[2] * e - xl) * w; out[1] = yl + (cy + q[1] * SR + q[3] * e - yl) * w;
          return i;
        };
        const o = [0, 0], outer = [], inner = [], cuts = [];
        let prevI = -1;
        for (let i = 0; i < n; i++) {
          const x = W * i / (n - 1), e = v[i] * S * 0.13 * calm, ii = at(i / n, x, cy - v[i] * Hu * 0.3, e, o);
          outer.push([o[0], o[1]]);
          at(i / n, x, mir ? cy + v[i] * Hu * 0.3 : cy, mir ? -e : 0, o); inner.push([o[0], o[1]]);
          cuts.push(shapeCut(prevI, ii, w)); prevI = ii;
        }
        const band = new Path2D();
        let st = 0;
        for (let i = 1; i <= n; i++) if (i === n || cuts[i]) {       // une bande par sous-tracé
          for (let k = st; k < i; k++) k === st ? band.moveTo(outer[k][0], outer[k][1]) : band.lineTo(outer[k][0], outer[k][1]);
          for (let k = i - 1; k >= st; k--) band.lineTo(inner[k][0], inner[k][1]);
          band.closePath(); st = i;
        }
        c.fillStyle = rgba(P.c3, 0.16); c.fill(band, 'evenodd');
        const chs = au.ch.length > 1 ? [au.ch[1], au.ch[0]] : [au.ch[0]];
        const len = Math.round(au.sr * 0.04), pts = Math.min(len, 900);
        c.lineJoin = 'round'; c.lineCap = 'round';
        chs.forEach((d, ci) => {
          const top = ci === chs.length - 1, line = new Path2D();
          let pi = -1;
          for (let p = 0; p < pts; p++) {
            const smp = (d[A.w0 + Math.floor(p * len / pts)] || 0) * au.gain * P.sens;
            const taper = Math.sqrt(Math.sin(Math.PI * p / (pts - 1))) * (1 - w) + w;
            const ii = at(p / pts, W * 0.04 + p / (pts - 1) * W * 0.92, cy - smp * Hu * 0.3 * taper, smp * S * 0.1 * calm, o);
            if (!p || shapeCut(pi, ii, w)) line.moveTo(o[0], o[1]); else line.lineTo(o[0], o[1]);
            pi = ii;
          }
          c.lineWidth = (top ? 3 : 2) * u * P.thick;
          c.strokeStyle = top ? hGrad(c, W) : rgba(P.c2, 0.6);
          c.stroke(line);
        });
        shapeOutline(c, cx, cy, SR, A, u);
        return;
      }
      c.beginPath(); c.moveTo(0, cy);
      for (let i = 0; i < n; i++) c.lineTo(W * i / (n - 1), cy - v[i] * Hu * 0.3);
      if (mir) for (let i = n - 1; i >= 0; i--) c.lineTo(W * i / (n - 1), cy + v[i] * Hu * 0.3);
      else c.lineTo(W, cy);
      c.closePath(); c.fillStyle = rgba(P.c3, 0.16); c.fill();

      const chs = au.ch.length > 1 ? [au.ch[1], au.ch[0]] : [au.ch[0]];
      const len = Math.round(au.sr * 0.04), pts = Math.min(len, 900);
      c.lineJoin = 'round'; c.lineCap = 'round';
      chs.forEach((d, ci) => {
        const top = ci === chs.length - 1;
        c.beginPath();
        for (let p = 0; p < pts; p++) {
          const s = d[A.w0 + Math.floor(p * len / pts)] || 0;
          const taper = Math.sqrt(Math.sin(Math.PI * p / (pts - 1)));
          const x = W * 0.04 + p / (pts - 1) * W * 0.92, y = cy - s * au.gain * Hu * 0.3 * P.sens * taper;
          p ? c.lineTo(x, y) : c.moveTo(x, y);
        }
        c.lineWidth = (top ? 3 : 2) * u * P.thick;
        c.strokeStyle = top ? hGrad(c, W) : rgba(P.c2, 0.6);
        c.stroke();
      });
    },

    // Rayons autour d'un disque qui pulse avec les basses. Avec une forme SVG importée,
    // le disque se transforme par moments en ce contour (A.shapeW : 0 = cercle, 1 = forme).
    cercles(c, W, H, u, A) {
      const P = AV.P, n = A.n, v = A.v, cx = W / 2, cy = H / 2, S = Math.min(W, H);
      const R0 = S * 0.19 * (1 + 0.22 * A.bass * P.react);
      const sh = AV.shape, w = sh ? A.shapeW || 0 : 0;
      const SR = S * 0.3 * (+P.shapeSize || 1) * (1 + 0.12 * A.bass * P.react);
      particles(c, W, H, u, A, R0, 90);

      // Contour (cercle ↔ forme) mis à l'échelle k autour du centre
      const outline = k => {
        c.beginPath();
        if (!w) { c.arc(cx, cy, R0 * k, 0, TAU); return; }
        const m = sh.n, pts = sh.pts, cut = w > 0.3;
        for (let j = 0; j <= m; j++) {
          const i = j % m, a = i / m * TAU - Math.PI / 2;
          const x = cx + ((1 - w) * Math.cos(a) * R0 + w * pts[i * 2] * SR) * k;
          const y = cy + ((1 - w) * Math.sin(a) * R0 + w * pts[i * 2 + 1] * SR) * k;
          if (j === 0 || (cut && sh.brk[i] && j < m)) c.moveTo(x, y);
          else if (cut && j === m && sh.brk[0] && sh.brk.indexOf(1, 1) > 0) break;
          else c.lineTo(x, y);
        }
      };
      // Point de base et direction d'un rayon d'angle a, décalé de off vers l'extérieur
      const base = (a, off) => {
        const ca = Math.cos(a), sa = Math.sin(a);
        if (!w) return [cx + ca * (R0 + off), cy + sa * (R0 + off), ca, sa];
        const m = sh.n, f0 = (((a + Math.PI / 2) / TAU) % 1 + 1) % 1 * m;
        let i = Math.floor(f0) % m, j = (i + 1) % m, f = f0 - Math.floor(f0);
        if (sh.brk[j]) { j = i; f = 0; }
        const P_ = sh.pts, N_ = sh.nrm;
        const px = P_[i * 2] + (P_[j * 2] - P_[i * 2]) * f, py = P_[i * 2 + 1] + (P_[j * 2 + 1] - P_[i * 2 + 1]) * f;
        const nx = N_[i * 2] + (N_[j * 2] - N_[i * 2]) * f, ny = N_[i * 2 + 1] + (N_[j * 2 + 1] - N_[i * 2 + 1]) * f;
        let dx = (1 - w) * ca + w * nx, dy = (1 - w) * sa + w * ny;
        const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
        const bx = (1 - w) * ca * R0 + w * px * SR, by = (1 - w) * sa * R0 + w * py * SR;
        return [cx + bx + dx * off, cy + by + dy * off, dx, dy];
      };

      for (let k = 1; k <= 2; k++) {
        outline((1.35 + k * 0.32) * (1 + A.mid * 0.25 * k) * (1 - w * 0.12 * k));
        c.strokeStyle = colorAt(k / 2, 0.22); c.lineWidth = 1.5 * u * P.thick; c.stroke();
      }
      const core = c.createRadialGradient(cx, cy, 0, cx, cy, R0);
      core.addColorStop(0, rgba(P.c1, (0.15 + 0.5 * A.bass) * (1 - 0.7 * w))); core.addColorStop(1, rgba(P.c1, 0));
      c.fillStyle = core; c.beginPath(); c.arc(cx, cy, R0, 0, TAU); c.fill();
      drawCoverImg(c, cx, cy, R0 * 0.94, 1 - w);
      c.lineJoin = 'round';
      outline(1); c.strokeStyle = P.c2; c.lineWidth = (4 + 2 * (A.clar || 0)) * u * P.thick; c.stroke();
      const lw = Math.max(2 * u, TAU * R0 / n * 0.5) * Math.min(1.6, P.thick / 1.5) * (1 - 0.3 * w);
      const len = S * 0.24 * (1 - 0.45 * w) * (1 - 0.3 * (A.clar || 0));
      c.lineCap = 'round'; c.lineWidth = lw;
      for (let i = 0; i < n; i++) {
        const b = i < n / 2 ? i * 2 : (n - 1 - i) * 2 + 1;      // spectre en miroir gauche/droite
        const val = v[Math.min(n - 1, b)], a = A.spin + i / n * TAU - Math.PI / 2;
        const [x1, y1, dx, dy] = base(a, 10 * u), r = 2 * u + val * len;
        c.strokeStyle = colorAt(val);
        c.beginPath(); c.moveTo(x1, y1); c.lineTo(x1 + dx * r, y1 + dy * r); c.stroke();
      }
    },

    // Paysage de lignes : l'historique du spectre défile vers l'horizon
    // Avec une forme SVG, chaque ligne s'enroule le long du contour : le paysage devient un tunnel
    // de formes emboîtées qui s'éloignent, le spectre poussant le contour vers l'extérieur.
    lignes(c, W, H, u, A) {
      const P = AV.P, hs = A.hist, n = A.n, cx = W / 2, S = Math.min(W, H);
      const w = AV.shape ? A.shapeW || 0 : 0, steps = w > 0 ? 240 : 96;
      const Hu = Math.min(H, W * 0.75), top = (H - Hu) * 0.55;      // bande utile, un peu sous le centre si l'image est haute
      const SR = S * 0.42 * (+P.shapeSize || 1), q = new Float32Array(4);
      for (let j = hs.length - 1; j >= 0; j--) {
        const d = j / 47, y0 = top + Hu * (0.86 - 0.6 * d), half = W * 0.44 * (1 - 0.42 * d), amp = Hu * 0.32 * (1 - 0.55 * d);
        const k = 1 - 0.82 * d, scy = H / 2 - S * 0.06 * d;
        const sp = hs[j], pts = [], cuts = [];
        let prevI = -1;
        for (let p = 0; p <= steps; p++) {
          const x = -1 + 2 * p / steps, fi = (1 - Math.abs(x)) * (n - 1), i0 = Math.floor(fi), f = fi - i0;
          const val = sp[i0] * (1 - f) + sp[Math.min(n - 1, i0 + 1)] * f;
          let X = cx + x * half, Y = y0 - val * amp * Math.pow(Math.sin(Math.PI * p / steps), 1.2);
          if (w > 0) {
            const i = shapeAt(p / steps, q), e = val * S * 0.12 * (1 - 0.5 * (A.clar || 0));
            X += w * (cx + (q[0] * SR + q[2] * e) * k - X); Y += w * (scy + (q[1] * SR + q[3] * e) * k - Y);
            cuts.push(shapeCut(prevI, i, w)); prevI = i;
          } else cuts.push(false);
          pts.push([X, Y]);
        }
        const line = new Path2D();
        pts.forEach((pt, i) => { if (!i || cuts[i]) line.moveTo(pt[0], pt[1]); else line.lineTo(pt[0], pt[1]); });
        if (w < 0.5) {                       // paysage : chaque ligne cache celles qui sont derrière elle
          const mask = new Path2D(line);
          mask.lineTo(cx + half, H); mask.lineTo(cx - half, H); mask.closePath();
          c.globalCompositeOperation = 'destination-out'; c.fill(mask);
        }
        c.globalCompositeOperation = 'source-over';
        c.globalAlpha = 0.12 + 0.88 * Math.pow(1 - d, 0.8);
        c.strokeStyle = colorAt(d); c.lineWidth = (1 + 1.4 * (1 - d)) * u * P.thick; c.lineJoin = 'round';
        c.stroke(line);
      }
      c.globalAlpha = 1;
      if (w > 0) shapeOutline(c, cx, H / 2, SR, A, u);
    },

    // Arbre fractal à symétrie radiale : basses = taille, médiums = ouverture, aigus = feuillage
    fractales(c, W, H, u, A) {
      const P = AV.P, D = 9, arms = Math.round(P.sym), cx = W / 2, cy = H / 2, S = Math.min(W, H);
      const base = S * 0.12 * (1 + 0.5 * A.bass * P.react);
      const spread = 0.3 + 0.6 * A.mid + 0.06 * Math.sin(A.travel * 1.3);
      const shrink = 0.66 + 0.1 * A.high, twist = 0.28 * Math.sin(A.travel * 0.7);
      const paths = Array.from({ length: D }, () => new Path2D()), leaves = new Path2D();
      const lr = (1 + A.high * 4) * u * P.thick;
      // Forme SVG : les arbres poussent depuis le contour, vers l'extérieur.
      const w = AV.shape ? A.shapeW || 0 : 0, SR = S * 0.24 * (+P.shapeSize || 1), q = new Float32Array(4), cl = A.clar || 0;
      const br = (x, y, a, l, d) => {
        const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l;
        paths[d].moveTo(x, y); paths[d].lineTo(x2, y2);
        if (d < D - 1) { br(x2, y2, a - spread + twist, l * shrink, d + 1); br(x2, y2, a + spread + twist, l * shrink, d + 1); }
        else { leaves.moveTo(x2 + lr, y2); leaves.arc(x2, y2, lr, 0, TAU); }
      };
      for (let k = 0; k < arms; k++) {
        const a = A.spin + k * TAU / arms;
        if (w > 0) { morphAt(a, w, 0, SR, q); br(cx + q[0], cy + q[1], Math.atan2(q[3], q[2]), base * (1 - 0.4 * w - 0.25 * cl), 0); }
        else br(cx, cy, a, base, 0);
      }
      c.lineCap = 'round';
      if (w > 0) { const o = new Path2D(); shapePath(o, cx, cy, SR * w); c.strokeStyle = colorAt(0, 0.6 * w); c.lineWidth = 2 * u * P.thick; c.stroke(o); }
      for (let d = 0; d < D; d++) {
        c.strokeStyle = colorAt(d / (D - 1), (0.5 + 0.5 * (1 - d / D)) * (1 - 0.35 * cl));
        c.lineWidth = Math.max(0.7 * u, (D - d) * 0.5 * u * P.thick);
        c.stroke(paths[d]);
      }
      c.fillStyle = colorAt(1, Math.min(1, 0.3 + A.high * 1.5) * (1 - 0.5 * cl)); c.fill(leaves);
      if (w > 0) shapeOutline(c, cx, cy, SR, A, u);
      const g = c.createRadialGradient(cx, cy, 0, cx, cy, base);
      g.addColorStop(0, rgba(P.c1, 0.6 * A.bass)); g.addColorStop(1, rgba(P.c1, 0));
      c.fillStyle = g; c.beginPath(); c.arc(cx, cy, base, 0, TAU); c.fill();
      drawCoverImg(c, cx, cy, base * 0.8);
    },
    // Psychédélique : kaléidoscope du spectre + tunnel de rétroaction (l'image précédente
    // est agrandie, tournée et décalée en teinte à chaque image). Teinte pilotée par le son.
    psyche(c, W, H, u, A, au, t, surf) {
      const P = AV.P, n = A.n, v = A.v, cx = W / 2, cy = H / 2, S = Math.min(W, H);
      const fb = surf.fb || (surf.fb = mkCanvas()), fc = surf.fc || (surf.fc = fb.getContext('2d'));
      // Rétroaction ramenée au pas de temps (référence 60 img/s) : même rendu quelle que soit la cadence.
      const k = Math.min(4, Math.max(0.05, (A.dt || 1 / 60) * 60));
      if (fb.width !== W || fb.height !== H || surf.fbStyle !== 'psyche') { fb.width = W; fb.height = H; fc.clearRect(0, 0, W, H); }
      surf.fbStyle = 'psyche';
      // 1. rétroaction
      c.save();
      const cl = A.clar || 0;                    // forme affichée : traînées plus courtes, tunnel plus calme
      c.globalAlpha = Math.pow(0.86 + 0.08 * Math.min(1, P.smooth), k) * (1 - 0.4 * cl);
      if (FILTER) c.filter = `hue-rotate(${((3 + A.high * 25) * k).toFixed(1)}deg)`;
      c.translate(cx, cy);
      c.rotate((0.006 + 0.02 * A.mid) * Math.sign(P.spin || 1) * k);
      const z = Math.pow(1.012 + 0.05 * A.bass * P.react * (1 - 0.6 * cl), k);
      c.scale(z, z);
      c.translate(-cx, -cy);
      c.drawImage(fb, 0, 0);
      c.restore();
      // 2. kaléidoscope
      const segs = Math.round(P.sym) * 2, hue = (A.travel * 70) % 360, R0 = S * (0.05 + 0.08 * A.bass * P.react);
      let stroke;
      if (c.createConicGradient) {
        stroke = c.createConicGradient(A.spin, cx, cy);
        for (let k = 0; k <= 6; k++) stroke.addColorStop(k / 6, `hsl(${(hue + k * 60) % 360},100%,62%)`);
      } else stroke = `hsl(${hue},100%,62%)`;
      c.strokeStyle = stroke; c.lineWidth = 2.2 * u * P.thick; c.lineJoin = 'round';
      c.globalAlpha = (1 - 0.65 * (AV.shape ? A.shapeW || 0 : 0)) * (1 - 0.5 * cl);
      const wedge = Math.PI * 2 / segs;
      for (let k = 0; k < segs; k++) {
        c.save(); c.translate(cx, cy); c.rotate(A.spin + k * wedge);
        if (k % 2) { c.rotate(wedge); c.scale(1, -1); }
        c.beginPath();
        for (let i = 0; i < n; i++) {
          const a = i / (n - 1) * wedge, r = R0 + v[i] * S * 0.42;
          i ? c.lineTo(Math.cos(a) * r, Math.sin(a) * r) : c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        c.stroke();
        c.restore();
      }
      c.globalAlpha = 1;
      const w = AV.shape ? A.shapeW || 0 : 0;
      if (w <= 0) {
        c.beginPath(); c.arc(cx, cy, R0 * (1 + A.bass), 0, TAU);
        c.strokeStyle = `hsl(${(hue + 180) % 360},100%,65%)`; c.lineWidth = 4 * u * P.thick; c.stroke();
      } else {
        // Forme SVG : l'anneau central devient le contour, entouré du spectre ; la rétroaction
        // en fait un tunnel de formes qui grandissent et tournent.
        const M = 360, SR = S * 0.2 * (+P.shapeSize || 1) * (1 + 0.25 * A.bass * P.react * (1 - 0.6 * cl)), o = new Float32Array(4);
        const ring = [], spec = [], cuts = [];
        let prevI = -1, firstI = -1;
        for (let j = 0; j < M; j++) {
          const a = j / M * TAU - Math.PI / 2, i = morphAt(a, w, R0 * (1 + A.bass), SR, o);
          const b = j < M / 2 ? j * 2 / M : (M - j) * 2 / M, fi = b * (n - 1), i0 = Math.floor(fi), f = fi - i0;
          const val = v[i0] * (1 - f) + v[Math.min(n - 1, i0 + 1)] * f, e = (6 * u + val * S * 0.14 * (1 - 0.4 * cl)) * w;
          ring.push([cx + o[0], cy + o[1]]); spec.push([cx + o[0] + o[2] * e, cy + o[1] + o[3] * e]);
          cuts.push(shapeCut(prevI, i, w)); prevI = i; if (j === 0) firstI = i;
        }
        cuts[0] = shapeCut(prevI, firstI, w);          // fermeture : coupure si on passe d'un sous-tracé à l'autre
        c.lineJoin = 'round';
        c.beginPath(); smoothPath(c, spec, cuts, true);
        c.strokeStyle = stroke; c.lineWidth = 2.6 * u * P.thick; c.stroke();
        c.beginPath(); smoothPath(c, ring, cuts, true);
        c.strokeStyle = `hsl(${(hue + 180) % 360},100%,65%)`; c.lineWidth = 4 * u * P.thick; c.stroke();
        shapeOutline(c, cx, cy, SR, A, u);
      }
      drawCoverImg(c, cx, cy, S * 0.13 * (1 + 0.15 * A.bass * P.react), 1 - w);
      // 3. mémoriser pour l'image suivante
      fc.clearRect(0, 0, W, H); fc.drawImage(c.canvas, 0, 0);
    },
  };

  const FILTER = (() => { try { return 'filter' in mkCanvas().getContext('2d'); } catch { return false; } })();
  AV.hasFilter = FILTER;
  AV.DRAW = DRAW;
  AV.gfx = { TAU, rgb, rgba, frac, hash, wob, rr, hGrad, particles, colorAt: (x, a) => colorAt(x, a), drawCoverImg, mkCanvas, luminance, shapeAt, morphAt, shapeCut, shapeRho, smoothPath, shapePath, shapePerim, shapeOutline };

  // Chaque cible (prévisualisation, export) a ses propres calques de travail.
  AV.makeSurface = () => {
    const layer = mkCanvas(), glow = mkCanvas();
    return { layer, lc: layer.getContext('2d'), glow, gc: glow.getContext('2d') };
  };

  // Image de fond « cover », avec mouvement lent façon Ken Burns (zoom et panoramique
  // calculés depuis t, donc identiques en prévisualisation et à l'export) et pulsation sur les basses.
  // iw, ih : taille de l'image (une vidéo ou une VideoFrame n'ont pas de width/height).
  function drawBg(c, img, W, H, t, A, iw = img.width, ih = img.height) {
    const P = AV.P, m = +P.bgMotion || 0;
    if (!iw || !ih) return;
    const z = 1 + m * (0.08 + 0.04 * Math.sin(t * 0.07)) + m * 0.05 * A.bass * P.react + m * 0.03 * A.beat;
    const s = Math.max(W / iw, H / ih) * z, w = iw * s, h = ih * s;
    const px = (w - W) / 2 * Math.sin(t * 0.045) * 0.9, py = (h - H) / 2 * Math.cos(t * 0.06) * 0.9;
    c.drawImage(img, (W - w) / 2 + px * (m > 0 ? 1 : 0), (H - h) / 2 + py * (m > 0 ? 1 : 0), w, h);
  }

  // ---------- Post-effets ----------
  function tinted(surf, W, H, color) {
    const key = 'tint' + color;
    const cv = surf[key] || (surf[key] = mkCanvas()), c = cv.getContext('2d');
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, W, H);
    c.drawImage(surf.layer, 0, 0);
    c.globalCompositeOperation = 'multiply'; c.fillStyle = color; c.fillRect(0, 0, W, H);
    c.globalCompositeOperation = 'destination-in'; c.drawImage(surf.layer, 0, 0);
    c.globalCompositeOperation = 'source-over';
    return cv;
  }
  function grainTile(surf) {
    if (surf.grain) return surf.grain;
    const n = 256, cv = mkCanvas(n, n), c = cv.getContext('2d'), id = c.createImageData(n, n);
    let seed = 12345;
    for (let i = 0; i < n * n; i++) {
      seed = (seed * 16807) % 2147483647;
      const v = seed % 256;
      id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255;
    }
    c.putImageData(id, 0, 0);
    return (surf.grain = cv);
  }
  function scanTile(surf, u) {
    const hgt = Math.max(2, Math.round(4 * u));
    if (surf.scan && surf.scan.height === hgt) return surf.scan;
    const cv = mkCanvas(2, hgt), c = cv.getContext('2d');
    c.fillStyle = '#000'; c.fillRect(0, 0, 2, Math.max(1, Math.round(hgt * 0.45)));
    return (surf.scan = cv);
  }

  // ---------- Texte ----------
  // Polices proposées pour le titre et les paroles (embarquées dans fonts/fonts.css, lue par la page et le Worker).
  AV.FONTS = ['Sora', 'Montserrat', 'Bebas Neue', 'Playfair Display', 'Space Mono', 'Permanent Marker'];
  AV.FONT_CSS = 'fonts/fonts.css';   // polices embarquées (data: URL), aucune requête externe
  const FONT = () => `"${AV.P.font || 'Sora'}", Sora, system-ui, sans-serif`;
  // Coupe une ligne trop longue en deux au plus.
  function wrap(c, text, maxW) {
    if (c.measureText(text).width <= maxW) return [text];
    const words = text.split(/\s+/);
    let a = '';
    for (let i = 0; i < words.length; i++) {
      const tryA = a ? a + ' ' + words[i] : words[i];
      if (c.measureText(tryA).width > maxW && a) return [a, words.slice(i).join(' ')];
      a = tryA;
    }
    return [a];
  }

  // Mots minutés d'une ligne : ceux du fichier, sinon une estimation d'après la longueur des mots
  // (le chant occupe au plus 85 % de la ligne, à environ 0,11 s par lettre).
  function lineWords(L) {
    if (L.w && L.w.length) {
      const end = Number.isFinite(L.we) ? L.we : Math.min(L.b, L.w[L.w.length - 1].t + Math.max(0.35, L.w[L.w.length - 1].s.trim().length * 0.11));
      return { w: L.w, end };
    }
    if (L._est) return L._est;
    const parts = L.text.match(/\S+\s*/g) || [L.text], chars = parts.reduce((n, p) => n + p.trim().length + 1, 0);
    const span = Math.min(0.85 * (L.b - L.a), chars * 0.11 + 0.6);
    let t = L.a;
    const w = parts.map(p => { const o = { t, s: p }; t += span * (p.trim().length + 1) / chars; return o; });
    return (L._est = { w, end: L.a + span });
  }
  // Karaoké : la ligne s'affiche en retrait, la partie chantée se remplit mot à mot (balayage continu
  // dans chaque mot) avec la couleur 1. Renvoie l'espace occupé sous le centre de la ligne.
  function karaoke(ctx, W, u, L, tt, y0, size, lh, m, ink, light, fa) {
    const P = AV.P, { w, end } = lineWords(L), maxW = W - 2 * m;
    // Rangées : les mots passent à la ligne suivante quand la largeur est dépassée.
    const rows = [[]];
    let cur = 0;
    for (const x of w) {
      const wd = ctx.measureText(x.s).width, row = rows[rows.length - 1];
      if (row.length && cur + ctx.measureText(x.s.trimEnd()).width > maxW && rows.length < 3) { rows.push([]); cur = 0; }
      rows[rows.length - 1].push(x); cur += wd;
    }
    const top = y0 - (rows.length - 1) * lh / 2, hi = P.c1;
    ctx.save();
    ctx.textAlign = 'left';
    rows.forEach((row, j) => {
      const str = row.map(x => x.s).join('').trimEnd(), rw = ctx.measureText(str).width, k = Math.min(1, maxW / Math.max(1, rw));
      const x0 = W / 2 - rw * k / 2, y = top + j * lh;
      // Position du balayage dans la rangée
      let wipe = 0, pre = '';
      for (let q = 0; q < row.length; q++) {
        const x = row[q], gi = w.indexOf(x), t1 = gi + 1 < w.length ? w[gi + 1].t : end;
        const a = ctx.measureText(pre).width, b = ctx.measureText((pre + x.s).trimEnd()).width;
        pre += x.s;
        if (tt >= t1) { wipe = b; continue; }
        if (tt > x.t) { const f = Math.min(1, (tt - x.t) / Math.max(0.05, t1 - x.t)); wipe = a + (b - a) * f; }
        break;
      }
      ctx.save();
      ctx.translate(x0, y); ctx.scale(k, 1);
      ctx.globalAlpha = fa * 0.42; ctx.fillStyle = ink; ctx.fillText(str, 0, 0);
      if (wipe > 0) {
        ctx.beginPath(); ctx.rect(-4 * u, -size, wipe + 4 * u, size * 2); ctx.clip();
        ctx.globalAlpha = fa; ctx.fillStyle = hi;
        if (!light) { ctx.shadowColor = hi; ctx.shadowBlur = 18 * u; }
        ctx.fillText(str, 0, 0);
      }
      ctx.restore();
    });
    ctx.restore();
    return (rows.length - 1) * lh / 2 + size * 1.2;
  }

  function drawLyrics(ctx, W, H, u, t, ink, light, story) {
    const L = AV.lyrics, P = AV.P;
    if (!L || !L.length || P.lyrPos === 'none') return;
    const tt = t - (+P.lyrOffset || 0);
    let i = -1;
    for (let k = 0; k < L.length; k++) { if (L[k].a <= tt) i = k; else break; }
    const size = 50 * u * (+P.lyrSize || 1), m = 64 * u;
    const y0 = P.lyrPos === 'top' ? H * (story ? 0.2 : 0.16) : P.lyrPos === 'center' ? H * 0.5 : H * (story ? 0.62 : 0.72);
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (!light) { ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 14 * u; }
    const cur = i >= 0 && tt < L[i].b ? L[i] : null;
    let below = size * 1.05;
    if (cur && cur.text) {
      const fa = Math.min(1, (tt - cur.a) / 0.18, (cur.b - tt) / 0.18);
      ctx.font = `700 ${size}px ${FONT()}`;
      const lh = size * 1.18;
      if (P.lyrMode === 'karaoke') below = karaoke(ctx, W, u, cur, tt, y0, size, lh, m, ink, light, Math.max(0, fa));
      else {
        const lines = wrap(ctx, cur.text, W - 2 * m);
        const top = y0 - (lines.length - 1) * lh / 2;
        ctx.globalAlpha = Math.max(0, fa); ctx.fillStyle = ink;
        lines.forEach((ln, j) => ctx.fillText(ln, W / 2, top + j * lh, W - 2 * m));
        below = (lines.length - 1) * lh / 2 + size * 1.2;
      }
    }
    const nx = L[i + 1];
    if (nx && nx.text && nx.a - tt < 6) {
      ctx.font = `400 ${size * 0.6}px ${FONT()}`;
      ctx.globalAlpha = 0.45 * Math.min(1, (6 - (nx.a - tt)) / 0.5); ctx.fillStyle = ink;
      ctx.fillText(nx.text, W / 2, y0 + below, W - 2 * m);
    }
    ctx.restore();
  }

  // ---------- Progression : barre, onde du morceau, minuteur ----------
  const clock = s => {
    s = Math.max(0, Math.floor(s + 1e-6));
    const h = Math.floor(s / 3600), mn = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0');
    return h ? `${h}:${String(mn).padStart(2, '0')}:${x}` : `${mn}:${x}`;
  };
  // Texte à chiffres de chasse fixe : le minuteur ne tremble pas d'une seconde à l'autre.
  function tabW(c, s) { const dw = c.measureText('0').width; let w = 0; for (const ch of s) w += /\d/.test(ch) ? dw : c.measureText(ch).width; return w; }
  function tabText(c, s, x, y, align) {
    const dw = c.measureText('0').width, tot = tabW(c, s);
    let px = align === 'right' ? x - tot : align === 'center' ? x - tot / 2 : x;
    c.textAlign = 'center';
    for (const ch of s) { const w = /\d/.test(ch) ? dw : c.measureText(ch).width; c.fillText(ch, px + w / 2, y); px += w; }
  }
  // Enveloppe du morceau (ou de l'extrait) en n colonnes, normalisée, mise en cache.
  function waveCols(surf, au, a, len, n) {
    const key = `${au.mono.length}|${a}|${len}|${n}`;
    if (surf.wave && surf.wave.key === key) return surf.wave.v;
    const d = au.mono, s0 = Math.floor(a * au.sr), span = len * au.sr / n, v = new Float32Array(n);
    let mx = 1e-6;
    for (let i = 0; i < n; i++) {
      const b0 = s0 + Math.floor(i * span), b1 = Math.min(d.length, s0 + Math.floor((i + 1) * span)), st = Math.max(1, Math.floor((b1 - b0) / 1500));
      let q = 0, k = 0;
      for (let j = b0; j < b1; j += st) { q += d[j] * d[j]; k++; }
      v[i] = k ? Math.sqrt(q / k) : 0; if (v[i] > mx) mx = v[i];
    }
    for (let i = 0; i < n; i++) v[i] = Math.sqrt(v[i] / mx);
    surf.wave = { key, v };
    return v;
  }
  // Dessine la ligne de progression contre le bord « edge » (bas ou haut) ; renvoie { top, bottom }.
  function drawProgress(ctx, W, H, u, t, dur, from, au, ink, light, edge, atTop, align, surf) {
    const P = AV.P, bar = P.progBar || 'none', tm = P.progTime || 'none';
    if ((bar === 'none' && tm === 'none') || !(dur > 0)) return null;
    const song = P.progRef === 'song' && au && P.range === 'cut';
    const a = song ? 0 : from, len = song ? au.dur || au.mono.length / au.sr : dur;   // (pas de .dur dans le Worker)
    const pos = Math.min(len, Math.max(0, t - a)), fr = len > 0 ? pos / len : 0;
    const k = +P.progSize || 1, m = 64 * u, fs = 26 * u * k;
    const rowH = bar === 'wave' ? 46 * u * k : bar === 'line' && tm === 'none' ? 6 * u * k : fs * 1.1;
    const top = atTop ? edge : edge - rowH, yc = top + rowH / 2;
    const L = clock(pos), tot = clock(len), R = tm === 'both' ? tot : tm === 'remain' ? '-' + clock(Math.floor(len) - Math.floor(pos)) : '';
    ctx.save();
    ctx.font = `600 ${fs}px ${FONT()}`; ctx.textBaseline = 'middle';
    if (!light) { ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 10 * u; }
    ctx.fillStyle = rgba(ink, 0.88);
    if (bar === 'none') {
      const s = tm === 'both' ? `${L} / ${R}` : tm === 'remain' ? R : L;
      tabText(ctx, s, align === 'center' ? W / 2 : align === 'right' ? W - m : m, yc, align);
      ctx.restore();
      return { top, bottom: top + rowH };
    }
    let x0 = m, x1 = W - m;
    if (tm !== 'none') {
      const wl = tabW(ctx, (tm === 'remain' ? '-' : '') + tot.replace(/\d/g, '0')), gap = 18 * u * k;
      tabText(ctx, L, x0, yc, 'left'); x0 += wl + gap;
      if (R) { tabText(ctx, R, x1, yc, 'right'); x1 -= wl + gap; }
    }
    ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
    const bw = Math.max(1, x1 - x0), px = x0 + bw * fr;
    if (bar === 'wave') {
      const step = 7 * u * k, n = Math.max(8, Math.floor(bw / step)), v = waveCols(surf, au, a, len, n), cw = Math.max(1, step * 0.58);
      for (let i = 0; i < n; i++) {
        const x = x0 + (i + 0.5) * bw / n, hh = Math.max(2 * u, v[i] * rowH);
        ctx.fillStyle = x <= px ? P.c1 : rgba(ink, 0.22);
        ctx.beginPath(); rr(ctx, x - cw / 2, yc - hh / 2, cw, hh, cw / 2); ctx.fill();
      }
    } else {
      const hb = 5 * u * k;
      ctx.fillStyle = rgba(ink, 0.2); ctx.beginPath(); rr(ctx, x0, yc - hb / 2, bw, hb, hb / 2); ctx.fill();
      ctx.fillStyle = P.c1; ctx.beginPath(); rr(ctx, x0, yc - hb / 2, Math.max(hb, px - x0), hb, hb / 2); ctx.fill();
      if (tm !== 'none') { ctx.beginPath(); ctx.arc(px, yc, hb * 1.5, 0, TAU); ctx.fill(); }
    }
    ctx.restore();
    return { top, bottom: top + rowH };
  }

  // ---------- Logo / filigrane dans un coin ----------
  function logoBox(W, H, u, story) {
    const img = AV.logo, P = AV.P, pos = P.logoPos || 'tr';
    if (!img || pos === 'none') return null;
    const box = Math.min(W, H) * (+P.logoSize || 0.12), sc = box / Math.max(img.width, img.height);
    const w = img.width * sc, h = img.height * sc, m = 48 * u;
    const x = pos[1] === 'l' ? m : W - m - w;
    const y = pos[0] === 't' ? (story ? H * 0.12 : m) : (story ? H * 0.8 : H - m) - h;
    return { x, y, w, h, pos };
  }
  function drawLogo(ctx, W, H, u, story) {
    const b = logoBox(W, H, u, story);
    if (!b) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, Math.max(0, +AV.P.logoOpacity || 0));
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(AV.logo, b.x, b.y, b.w, b.h);
    ctx.restore();
  }

  // Titre, sous-titre et progression. Les éléments d'un même bord s'empilent : le logo dans le coin,
  // puis la progression, puis le titre ; en Story, le haut (~12 %) et le bas (~20 %) sont laissés libres.
  function drawText(ctx, W, H, u, A, au, t, dur, from, ink, light, story, surf) {
    const P = AV.P, m = 64 * u;
    const pos = P.textPos || 'bl', hasText = pos !== 'none' && !!(P.title || P.sub);
    const h = pos[1] === 'c' ? 'center' : pos[1] === 'r' ? 'right' : 'left';
    let yb = story ? H * 0.78 : H - m, yt = story ? H * 0.14 : m;
    const lg = logoBox(W, H, u, story), lside = lg && (lg.pos[1] === 'l' ? 'left' : 'right');
    const lgB = lg && lg.pos[0] === 'b' ? lg : null, lgT = lg && lg.pos[0] === 't' ? lg : null;
    const atTop = P.progPos === 'top';
    const pal = hasText && (pos[0] === 't') === atTop && pos[0] !== 'c' ? h : 'left';
    const edge = atTop ? (lgT ? lgT.y + lgT.h + 20 * u : (story ? H * 0.12 : m)) : (lgB ? lgB.y - 20 * u : yb);
    const pr = drawProgress(ctx, W, H, u, t, dur, from, au, ink, light, edge, atTop, pal, surf);
    if (pr) { if (atTop) yt = pr.bottom + 28 * u; else yb = pr.top - 26 * u; }
    if (!hasText) return;
    // Titre du même côté que le logo : il passe au-dessus (en bas) ou en dessous (en haut) du logo.
    const over = lg && (h === 'center' || h === lside);
    if (over && lgB && pos[0] === 'b') yb = Math.min(yb, lgB.y - 24 * u);
    if (over && lgT && pos[0] === 't') yt = Math.max(yt, lgT.y + lgT.h + 24 * u);
    const col = P.textColor && P.textColor !== 'auto' ? P[P.textColor] : ink;
    const x = h === 'center' ? W / 2 : h === 'right' ? W - m : m;
    const ts = 56 * u, ss = 30 * u, gap = 14 * u;
    const blockH = (P.title ? ts : 0) + (P.sub ? ss + (P.title ? gap : 0) : 0);
    // y : ligne de base du titre
    let yTitle;
    if (pos[0] === 'b') yTitle = yb - (P.sub ? ss + gap : 0);
    else if (pos[0] === 't') yTitle = yt + ts * 0.9;
    else yTitle = H / 2 - blockH / 2 + ts * 0.9;
    const react = +P.textReact || 0, sc = 1 + 0.08 * A.beat * react + 0.03 * A.bass * react;
    ctx.save();
    // Mise à l'échelle autour du centre du bloc
    const ax = x, ay = yTitle - ts * 0.9 + blockH / 2;
    ctx.translate(ax, ay); ctx.scale(sc, sc); ctx.translate(-ax, -ay);
    if (react > 0) { ctx.shadowColor = P.c1; ctx.shadowBlur = 40 * u * react * A.beat; }
    ctx.textAlign = h; ctx.textBaseline = 'alphabetic';
    if (P.title) { ctx.fillStyle = col; ctx.font = `700 ${ts}px ${FONT()}`; ctx.fillText(P.title, x, yTitle, W - 2 * m); }
    if (P.sub) {
      ctx.fillStyle = rgba(col, 0.72); ctx.font = `400 ${ss}px ${FONT()}`;
      ctx.fillText(P.sub, x, P.title ? yTitle + gap + ss : yTitle, W - 2 * m);
    }
    ctx.restore();
  }

  // Facteur de fondu (0 = noir/transparent, 1 = image pleine) à l'instant t de la vidéo [from, from + dur].
  AV.fadeAt = (t, from, dur) => {
    const P = AV.P, fi = +P.fadeIn || 0, fo = +P.fadeOut || 0;
    let f = 1;
    if (fi > 0) f = Math.min(f, (t - from) / fi);
    if (fo > 0) f = Math.min(f, (from + dur - t) / fo);
    return Math.min(1, Math.max(0, f));
  };

  // Dessine une image complète. A : analyseur, au : audio, t : instant, dur : durée de la vidéo,
  // from : instant où commence la vidéo (extrait), pour que la barre de progression parte de zéro.
  // opt.transparent : pas de fond (export WebM avec couche alpha).
  AV.render = (ctx, W, H, A, au, t, dur, surf, from = 0, opt = {}) => {
    const P = AV.P, u = Math.min(W, H) / 1080, light = luminance(P.bg) > 0.55, clear = !!opt.transparent;
    PAL = [rgb(P.c1), rgb(P.c2), rgb(P.c3)]; CLEAR = clear;
    // Pendant le retour à la forme, secousse, zoom, éclair et aberration s'atténuent pour la laisser lisible.
    const calm = 1 - 0.85 * (A.clar || 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    if (clear) ctx.clearRect(0, 0, W, H);
    else {
      ctx.fillStyle = P.bg; ctx.fillRect(0, 0, W, H);
      const bgv = opt.bgVideo || AV.bgVideo, dim = P.bgDim === undefined ? 0.55 : +P.bgDim;
      if (P.bgMode === 'image' && AV.bgImage) {
        drawBg(ctx, AV.bgImage, W, H, t, A);
        ctx.fillStyle = rgba(P.bg, dim); ctx.fillRect(0, 0, W, H);
      } else if (P.bgMode === 'video' && bgv && bgv.frame) {
        drawBg(ctx, bgv.frame, W, H, t, A, bgv.w, bgv.h);
        ctx.fillStyle = rgba(P.bg, dim); ctx.fillRect(0, 0, W, H);
      } else if (P.bgMode === 'grad') {
        const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.7);
        g.addColorStop(0, rgba(P.c1, 0.08 + 0.22 * A.bass * P.react)); g.addColorStop(1, rgba(P.c1, 0));
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }
    }

    const { layer, lc, glow, gc } = surf;
    if (layer.width !== W || layer.height !== H) { layer.width = W; layer.height = H; }
    lc.setTransform(1, 0, 0, 1, 0, 0); lc.globalAlpha = 1; lc.globalCompositeOperation = 'source-over';
    lc.clearRect(0, 0, W, H);
    // Enchaînement automatique : pendant un fondu, les deux styles sont dessinés chacun sur son
    // calque puis mélangés (le sortant s'agrandit et s'efface, l'entrant arrive de légèrement plus petit).
    const seq = AV.seqAt ? AV.seqAt(t) : null;
    const sa = seq ? seq.a : P.style;
    if (!seq || !seq.b) (DRAW[sa] || DRAW.barres)(lc, W, H, u, A, au, t, surf);
    else {
      const two = [[seq.a, 'la', 1 - seq.k, 1 + 0.07 * seq.k], [seq.b, 'lb', seq.k, 0.94 + 0.06 * seq.k]];
      for (const [st, key, , ] of two) {
        const cv = surf[key] || (surf[key] = mkCanvas()), cc = cv.getContext('2d');
        if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
        cc.setTransform(1, 0, 0, 1, 0, 0); cc.globalAlpha = 1; cc.globalCompositeOperation = 'source-over';
        cc.clearRect(0, 0, W, H);
        (DRAW[st] || DRAW.barres)(cc, W, H, u, A, au, t, surf);
      }
      for (const [, key, alpha, sc] of two) {
        lc.save(); lc.globalAlpha = alpha;
        lc.translate(W / 2, H / 2); lc.scale(sc, sc); lc.translate(-W / 2, -H / 2);
        lc.drawImage(surf[key], 0, 0); lc.restore();
      }
    }
    const act = seq && seq.b ? [seq.a, seq.b] : [sa];
    AV.liveStyle = seq ? (seq.b && seq.k > 0.5 ? seq.b : seq.a) : P.style;
    if (!act.includes('psyche')) surf.fbStyle = null;
    if (!act.includes('flux')) surf.flux = null;

    // Caméra : secousse et zoom pulsé sur les temps forts
    const shake = (+P.fxShake || 0) * A.beat * calm, zoom = 1 + (+P.fxZoom || 0) * 0.08 * A.beat * calm;
    const sx = wob(t * 9, 1) * shake * 24 * u, sy = wob(t * 9, 2) * shake * 24 * u, rot = wob(t * 7, 3) * shake * 0.012;
    const cam = shake > 0.001 || zoom > 1.0005;
    ctx.save();
    if (cam) { ctx.translate(W / 2 + sx, H / 2 + sy); ctx.rotate(rot); ctx.scale(zoom, zoom); ctx.translate(-W / 2, -H / 2); }

    const chroma = (+P.fxChroma || 0) * calm;
    if (chroma > 0) {                     // aberration chromatique : copies rouge et cyan décalées
      const d = (3 + 10 * A.beat + 4 * A.bass) * u * chroma;
      ctx.globalCompositeOperation = light ? 'multiply' : 'lighter';
      ctx.globalAlpha = Math.min(1, 0.55 * chroma + 0.2);
      ctx.drawImage(tinted(surf, W, H, light ? '#00ffff' : '#ff0000'), -d, 0);
      ctx.drawImage(tinted(surf, W, H, light ? '#ff0000' : '#00ffff'), d, 0);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }

    if (P.glow > 0) {                     // lueur : calque réduit au quart, flouté, puis agrandi
      const gw = Math.max(1, Math.round(W / 4)), gh = Math.max(1, Math.round(H / 4));
      if (glow.width !== gw || glow.height !== gh) { glow.width = gw; glow.height = gh; }
      gc.clearRect(0, 0, gw, gh);
      if (FILTER) gc.filter = `blur(${Math.max(1, 5 * u)}px)`;
      gc.drawImage(layer, 0, 0, gw, gh);
      if (FILTER) gc.filter = 'none';
      ctx.save();
      ctx.globalCompositeOperation = light ? 'source-over' : 'lighter';
      ctx.imageSmoothingQuality = 'high';
      for (let g = P.glow * (light ? 0.5 : 1); g > 0; g -= 1) { ctx.globalAlpha = Math.min(1, g); ctx.drawImage(glow, 0, 0, W, H); }
      ctx.restore();
    }
    ctx.drawImage(layer, 0, 0);
    ctx.restore();

    const flash = (+P.fxFlash || 0) * A.beat * calm;
    if (flash > 0.01) {                   // éclair sur les temps forts
      ctx.save();
      ctx.globalCompositeOperation = light || clear ? 'source-atop' : 'lighter';
      ctx.globalAlpha = Math.min(1, flash * 0.45);
      ctx.fillStyle = light ? '#ffffff' : P.c3; ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (!clear) {
      const vig = +P.fxVignette || 0;
      if (vig > 0) {
        const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.hypot(W, H) / 2);
        g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${(0.9 * vig).toFixed(3)})`);
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }
      const scan = +P.fxScan || 0;
      if (scan > 0) {
        ctx.save(); ctx.globalAlpha = 0.5 * scan;
        ctx.fillStyle = ctx.createPattern(scanTile(surf, u), 'repeat'); ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
      const grain = +P.fxGrain || 0;
      if (grain > 0) {                    // grain : tuile de bruit décalée à chaque image (24 tirages/s)
        const f = Math.floor(t * 24), ox = hash(f, 5) * 256, oy = hash(f, 6) * 256, k = Math.max(1, u * 1.5);
        ctx.save();
        ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = 0.35 * grain;
        ctx.fillStyle = ctx.createPattern(grainTile(surf), 'repeat');
        ctx.scale(k, k); ctx.translate(-ox, -oy); ctx.fillRect(ox, oy, W / k, H / k);
        ctx.restore();
      }
    }

    const ink = light ? '#111111' : '#ffffff', story = P.fmt === 'story';
    drawLogo(ctx, W, H, u, story);
    drawLyrics(ctx, W, H, u, t, ink, light, story);
    drawText(ctx, W, H, u, A, au, t, dur, from, ink, light, story, surf);

    const f = AV.fadeAt(t, from, dur);
    if (f < 1) {
      ctx.save();
      if (clear) { ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = `rgba(0,0,0,${(1 - f).toFixed(4)})`; }
      else ctx.fillStyle = rgba(P.bg, (1 - f).toFixed(4));
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  };
}
