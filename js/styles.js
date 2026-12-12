// Rendu d'une image : fond, visualiseur (5 styles), lueur, texte.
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

  const DRAW = {
    // Barres de spectre, avec chapeaux de crête et reflet
    barres(c, W, H, u, A) {
      const P = AV.P, n = A.n, v = A.v, pk = A.peak;
      const m = W * 0.06, slot = (W - 2 * m) / n, bw = Math.max(1, slot * 0.72);
      const mir = P.mirror, maxH = mir ? Math.min(H * 0.36, W * 0.5) : Math.min(H * 0.54, W * 0.75);
      const base = mir ? H * 0.5 : H * 0.5 + maxH * 0.4;
      const r = 5 * u * P.thick, g = hGrad(c, W);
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
      c.lineJoin = 'round';
      outline(1); c.strokeStyle = P.c2; c.lineWidth = 4 * u * P.thick; c.stroke();
      const lw = Math.max(2 * u, TAU * R0 / n * 0.5) * Math.min(1.6, P.thick / 1.5) * (1 - 0.3 * w);
      const len = S * 0.24 * (1 - 0.45 * w);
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
    lignes(c, W, H, u, A) {
      const P = AV.P, hs = A.hist, n = A.n, cx = W / 2, steps = 96;
      const Hu = Math.min(H, W * 0.75), top = (H - Hu) * 0.55;      // bande utile, un peu sous le centre si l'image est haute
      for (let j = hs.length - 1; j >= 0; j--) {
        const d = j / 47, y0 = top + Hu * (0.86 - 0.6 * d), half = W * 0.44 * (1 - 0.42 * d), amp = Hu * 0.32 * (1 - 0.55 * d);
        const sp = hs[j], line = new Path2D();
        for (let p = 0; p <= steps; p++) {
          const x = -1 + 2 * p / steps, fi = (1 - Math.abs(x)) * (n - 1), i0 = Math.floor(fi), f = fi - i0;
          const val = sp[i0] * (1 - f) + sp[Math.min(n - 1, i0 + 1)] * f;
          const y = y0 - val * amp * Math.pow(Math.sin(Math.PI * p / steps), 1.2);
          p ? line.lineTo(cx + x * half, y) : line.moveTo(cx + x * half, y);
        }
        const mask = new Path2D(line);
        mask.lineTo(cx + half, H); mask.lineTo(cx - half, H); mask.closePath();
        c.globalCompositeOperation = 'destination-out'; c.fill(mask);
        c.globalCompositeOperation = 'source-over';
        c.globalAlpha = 0.12 + 0.88 * Math.pow(1 - d, 0.8);
        c.strokeStyle = colorAt(d); c.lineWidth = (1 + 1.4 * (1 - d)) * u * P.thick; c.lineJoin = 'round';
        c.stroke(line);
      }
      c.globalAlpha = 1;
    },

    // Arbre fractal à symétrie radiale : basses = taille, médiums = ouverture, aigus = feuillage
    fractales(c, W, H, u, A) {
      const P = AV.P, D = 9, arms = Math.round(P.sym), cx = W / 2, cy = H / 2, S = Math.min(W, H);
      const base = S * 0.12 * (1 + 0.5 * A.bass * P.react);
      const spread = 0.3 + 0.6 * A.mid + 0.06 * Math.sin(A.travel * 1.3);
      const shrink = 0.66 + 0.1 * A.high, twist = 0.28 * Math.sin(A.travel * 0.7);
      const paths = Array.from({ length: D }, () => new Path2D()), leaves = new Path2D();
      const lr = (1 + A.high * 4) * u * P.thick;
      const br = (x, y, a, l, d) => {
        const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l;
        paths[d].moveTo(x, y); paths[d].lineTo(x2, y2);
        if (d < D - 1) { br(x2, y2, a - spread + twist, l * shrink, d + 1); br(x2, y2, a + spread + twist, l * shrink, d + 1); }
        else { leaves.moveTo(x2 + lr, y2); leaves.arc(x2, y2, lr, 0, TAU); }
      };
      for (let k = 0; k < arms; k++) br(cx, cy, A.spin + k * TAU / arms, base, 0);
      c.lineCap = 'round';
      for (let d = 0; d < D; d++) {
        c.strokeStyle = colorAt(d / (D - 1), 0.5 + 0.5 * (1 - d / D));
        c.lineWidth = Math.max(0.7 * u, (D - d) * 0.5 * u * P.thick);
        c.stroke(paths[d]);
      }
      c.fillStyle = colorAt(1, Math.min(1, 0.3 + A.high * 1.5)); c.fill(leaves);
      const g = c.createRadialGradient(cx, cy, 0, cx, cy, base);
      g.addColorStop(0, rgba(P.c1, 0.6 * A.bass)); g.addColorStop(1, rgba(P.c1, 0));
      c.fillStyle = g; c.beginPath(); c.arc(cx, cy, base, 0, TAU); c.fill();
    },
    // Psychédélique : kaléidoscope du spectre + tunnel de rétroaction (l'image précédente
    // est agrandie, tournée et décalée en teinte à chaque image). Teinte pilotée par le son.
    psyche(c, W, H, u, A, au, t, surf) {
      const P = AV.P, n = A.n, v = A.v, cx = W / 2, cy = H / 2, S = Math.min(W, H);
      const fb = surf.fb || (surf.fb = document.createElement('canvas')), fc = surf.fc || (surf.fc = fb.getContext('2d'));
      if (fb.width !== W || fb.height !== H || surf.fbStyle !== 'psyche') { fb.width = W; fb.height = H; fc.clearRect(0, 0, W, H); }
      surf.fbStyle = 'psyche';
      // 1. rétroaction
      c.save();
      c.globalAlpha = 0.86 + 0.08 * Math.min(1, P.smooth);
      if (FILTER) c.filter = `hue-rotate(${(3 + A.high * 25).toFixed(1)}deg)`;
      c.translate(cx, cy);
      c.rotate((0.006 + 0.02 * A.mid) * Math.sign(P.spin || 1));
      const z = 1.012 + 0.05 * A.bass * P.react;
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
      c.beginPath(); c.arc(cx, cy, R0 * (1 + A.bass), 0, TAU);
      c.strokeStyle = `hsl(${(hue + 180) % 360},100%,65%)`; c.lineWidth = 4 * u * P.thick; c.stroke();
      // 3. mémoriser pour l'image suivante
      fc.clearRect(0, 0, W, H); fc.drawImage(c.canvas, 0, 0);
    },
  };

  const FILTER = (() => { try { const c = document.createElement('canvas').getContext('2d'); return 'filter' in c; } catch { return false; } })();

  // Chaque cible (prévisualisation, export) a ses propres calques de travail.
  AV.makeSurface = () => {
    const layer = document.createElement('canvas'), glow = document.createElement('canvas');
    return { layer, lc: layer.getContext('2d'), glow, gc: glow.getContext('2d') };
  };

  function drawCover(c, img, W, H) {
    const s = Math.max(W / img.width, H / img.height), w = img.width * s, h = img.height * s;
    c.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
  }

  // Dessine une image complète. A : analyseur, au : audio, t : instant, dur : durée de la vidéo,
  // from : instant où commence la vidéo (extrait), pour que la barre de progression parte de zéro.
  AV.render = (ctx, W, H, A, au, t, dur, surf, from = 0) => {
    const P = AV.P, u = Math.min(W, H) / 1080, light = luminance(P.bg) > 0.55;
    PAL = [rgb(P.c1), rgb(P.c2), rgb(P.c3)];
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.bg; ctx.fillRect(0, 0, W, H);
    if (P.bgMode === 'image' && AV.bgImage) {
      drawCover(ctx, AV.bgImage, W, H);
      ctx.fillStyle = rgba(P.bg, 0.55); ctx.fillRect(0, 0, W, H);
    } else if (P.bgMode === 'grad') {
      const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.7);
      g.addColorStop(0, rgba(P.c1, 0.08 + 0.22 * A.bass * P.react)); g.addColorStop(1, rgba(P.c1, 0));
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }

    const { layer, lc, glow, gc } = surf;
    if (layer.width !== W || layer.height !== H) { layer.width = W; layer.height = H; }
    lc.setTransform(1, 0, 0, 1, 0, 0); lc.globalAlpha = 1; lc.globalCompositeOperation = 'source-over';
    lc.clearRect(0, 0, W, H);
    (DRAW[P.style] || DRAW.barres)(lc, W, H, u, A, au, t, surf);
    if (P.style !== 'psyche') surf.fbStyle = null;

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

    // Story : le bas (~20 %) et le haut sont couverts par l'interface des réseaux, on remonte le texte.
    const ink = light ? '#111111' : '#ffffff', m = 64 * u, story = P.fmt === 'story';
    let yb = story ? H * 0.78 : H - m;
    if (P.progress && dur > 0) {
      ctx.fillStyle = rgba(ink, 0.18); ctx.fillRect(m, yb, W - 2 * m, 4 * u);
      ctx.fillStyle = P.c1; ctx.fillRect(m, yb, (W - 2 * m) * Math.min(1, Math.max(0, (t - from) / dur)), 4 * u);
      yb -= 28 * u;
    }
    if (P.textPos !== 'none' && (P.title || P.sub)) {
      ctx.textAlign = P.textPos === 'bc' ? 'center' : 'left'; ctx.textBaseline = 'alphabetic';
      const x = P.textPos === 'bc' ? W / 2 : m;
      if (P.sub) { ctx.fillStyle = rgba(ink, 0.72); ctx.font = `400 ${30 * u}px Sora, sans-serif`; ctx.fillText(P.sub, x, yb, W - 2 * m); yb -= 44 * u; }
      if (P.title) { ctx.fillStyle = ink; ctx.font = `700 ${56 * u}px Sora, sans-serif`; ctx.fillText(P.title, x, yb, W - 2 * m); }
    }
  };
}
