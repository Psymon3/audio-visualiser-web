// Images importées : palette extraite d'une image de référence (k-means)
// et forme cible lue dans un fichier SVG (points échantillonnés le long des tracés).
window.AV = window.AV || {};
{
  // ---------- Couleurs ----------
  const toHex = c => '#' + c.map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
  const fromHex = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const lum = c => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;

  function rgb2hsl([r, g, b]) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (!d) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1));
    const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, s, l];
  }
  function hsl2rgb([h, s, l]) {
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
    const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
  }

  // k-means sur les pixels d'une version réduite de l'image. Graine fixe : résultat reproductible.
  function kmeans(px, k) {
    const n = px.length / 3;
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const cent = [];
    const d2 = (i, c) => { const a = px[i * 3] - c[0], b = px[i * 3 + 1] - c[1], e = px[i * 3 + 2] - c[2]; return a * a + b * b + e * e; };
    cent.push([px[0], px[1], px[2]].map((_, j) => px[Math.floor(rnd() * n) * 3 + j]));
    const best = new Float64Array(n).fill(Infinity);
    while (cent.length < k) {                        // initialisation k-means++
      let sum = 0;
      for (let i = 0; i < n; i++) { best[i] = Math.min(best[i], d2(i, cent[cent.length - 1])); sum += best[i]; }
      if (!sum) break;
      let r = rnd() * sum, i = 0;
      for (; i < n - 1; i++) { r -= best[i]; if (r <= 0) break; }
      cent.push([px[i * 3], px[i * 3 + 1], px[i * 3 + 2]]);
    }
    const lab = new Uint8Array(n);
    for (let it = 0; it < 12; it++) {
      const acc = cent.map(() => [0, 0, 0, 0]);
      for (let i = 0; i < n; i++) {
        let bi = 0, bd = Infinity;
        for (let c = 0; c < cent.length; c++) { const d = d2(i, cent[c]); if (d < bd) { bd = d; bi = c; } }
        lab[i] = bi; const a = acc[bi]; a[0] += px[i * 3]; a[1] += px[i * 3 + 1]; a[2] += px[i * 3 + 2]; a[3]++;
      }
      acc.forEach((a, c) => { if (a[3]) cent[c] = [a[0] / a[3], a[1] / a[3], a[2] / a[3]]; });
    }
    const count = cent.map(() => 0);
    for (let i = 0; i < n; i++) count[lab[i]]++;
    return cent.map((c, i) => ({ c, w: count[i] / n })).filter(o => o.w > 0.004).sort((a, b) => b.w - a.w);
  }

  // Renvoie les couleurs dominantes de l'image (hexadécimal, de la plus présente à la moins présente).
  AV.extractColors = (img, k = 8) => {
    const s = Math.min(1, 96 / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * s)), h = Math.max(1, Math.round(img.height * s));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.drawImage(img, 0, 0, w, h);
    const d = c.getImageData(0, 0, w, h).data, px = [];
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 127) px.push(d[i], d[i + 1], d[i + 2]);
    if (!px.length) throw new Error('image vide');
    return kmeans(Float32Array.from(px), k).map(o => ({ hex: toHex(o.c), w: o.w }));
  };

  // Construit une palette du visualiseur (3 couleurs + fond) à partir des couleurs extraites.
  // combo choisit une autre combinaison parmi les meilleures candidates.
  AV.paletteFrom = (cols, combo = 0) => {
    const C = cols.map(o => ({ rgb: fromHex(o.hex), w: o.w, hsl: rgb2hsl(fromHex(o.hex)) }));
    const avgL = C.reduce((s, o) => s + lum(o.rgb) * o.w, 0) / C.reduce((s, o) => s + o.w, 0);
    const light = avgL > 0.62;
    // Fond : couleur la plus sombre (ou la plus claire sur une image claire), poussée vers le noir / blanc
    const base = C.slice().sort((a, b) => light ? lum(b.rgb) - lum(a.rgb) : lum(a.rgb) - lum(b.rgb))[0];
    const bh = base.hsl, bg = toHex(hsl2rgb([bh[0], Math.min(bh[1], light ? 0.25 : 0.55), light ? Math.max(0.9, bh[2]) : Math.min(0.07, bh[2] * 0.5 + 0.02)]));
    // Couleurs : présence × saturation × contraste avec le fond, en évitant les doublons
    const bgL = lum(fromHex(bg));
    const cand = C.map(o => {
      const [hh, ss, ll] = o.hsl;
      const nl = light ? Math.min(0.55, Math.max(0.2, ll)) : Math.min(0.85, Math.max(0.5, ll));
      const rgb = hsl2rgb([hh, Math.min(1, ss * 1.15 + 0.05), nl]);
      return { rgb, score: Math.sqrt(o.w) * (0.25 + ss) * (0.3 + Math.abs(lum(o.rgb) - bgL)) };
    }).sort((a, b) => b.score - a.score);
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const uniq = [];
    for (const o of cand) if (uniq.every(u => dist(u.rgb, o.rgb) > 38)) uniq.push(o);
    while (uniq.length < 3) {                         // image presque monochrome : on dérive des teintes
      const src = uniq[uniq.length - 1] || { rgb: [255, 255, 255], score: 0 }, h = rgb2hsl(src.rgb);
      uniq.push({ rgb: hsl2rgb([(h[0] + 25) % 360, h[1], Math.min(0.92, h[2] + (light ? -0.15 : 0.15))]), score: 0 });
    }
    const top = uniq.slice(0, 6), combos = [];
    for (let a = 0; a < top.length; a++) for (let b = a + 1; b < top.length; b++) for (let c = b + 1; c < top.length; c++)
      combos.push({ set: [top[a], top[b], top[c]], score: top[a].score + top[b].score + top[c].score });
    combos.sort((x, y) => y.score - x.score);
    const pick = combos[combo % combos.length].set.map(o => o.rgb);
    pick.sort((x, y) => light ? lum(y) - lum(x) : lum(x) - lum(y));   // c3 = la plus contrastée
    return { c: pick.map(toHex), bg, combos: combos.length };
  };

  // ---------- Forme SVG ----------
  const M = 720;                                     // nombre de points de la forme

  // Lit un fichier SVG et renvoie { pts: Float32Array [x,y,…] normalisés (rayon ~1), brk: début de sous-tracé }.
  AV.parseSvg = text => {
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    const root = doc.documentElement;
    if (!root || root.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) throw new Error('SVG illisible');
    root.querySelectorAll('script, foreignObject').forEach(n => n.remove());
    const host = document.createElement('div');
    host.style.cssText = 'position:absolute;left:-9999px;top:0;width:1000px;height:1000px;visibility:hidden;pointer-events:none';
    const svg = document.importNode(root, true);
    svg.setAttribute('width', '1000'); svg.setAttribute('height', '1000');
    host.appendChild(svg); document.body.appendChild(host);
    try {
      const els = svg.querySelectorAll('path, polygon, polyline, rect, circle, ellipse, line');
      const inv = svg.getScreenCTM().inverse(), lines = [];
      els.forEach(el => {
        if (el.closest('defs, clipPath, mask, symbol, marker, pattern')) return;
        let len = 0; try { len = el.getTotalLength(); } catch { return; }
        if (!(len > 0)) return;
        const m = inv.multiply(el.getScreenCTM()), steps = Math.min(4000, Math.max(16, Math.ceil(len / 1.5)));
        let cur = [], prev = null;
        for (let s = 0; s <= steps; s++) {
          const p = el.getPointAtLength(len * s / steps), x = m.a * p.x + m.c * p.y + m.e, y = m.b * p.x + m.d * p.y + m.f;
          if (prev && Math.hypot(x - prev[0], y - prev[1]) > (len / steps) * 4 * Math.max(1, Math.hypot(m.a, m.b))) { lines.push(cur); cur = []; }
          cur.push([x, y]); prev = [x, y];
        }
        lines.push(cur);
      });
      return normalise(lines.filter(l => l.length > 2));
    } finally { host.remove(); }
  };

  function normalise(lines) {
    if (!lines.length) throw new Error('aucun tracé trouvé dans le SVG');
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const l of lines) for (const [x, y] of l) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, sc = 2 / Math.max(x1 - x0, y1 - y0, 1e-6);
    const len = l => { let s = 0; for (let i = 1; i < l.length; i++) s += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); return s; };
    lines = lines.map(l => l.map(([x, y]) => [(x - cx) * sc, (y - cy) * sc])).filter(l => len(l) > 0.02);
    if (!lines.length) throw new Error('tracés trop petits');
    // Sens horaire à l'écran, départ au point le plus proche du haut, tracés rangés dans le sens horaire
    const ang = (x, y) => { const a = Math.atan2(y, x) + Math.PI / 2; return a < 0 ? a + Math.PI * 2 : a; };
    lines = lines.map(l => {
      const closed = Math.hypot(l[0][0] - l[l.length - 1][0], l[0][1] - l[l.length - 1][1]) < 0.02;
      let area = 0;
      for (let i = 0; i < l.length; i++) { const a = l[i], b = l[(i + 1) % l.length]; area += a[0] * b[1] - b[0] * a[1]; }
      if (area < 0) l = l.slice().reverse();
      if (closed) {
        if (Math.hypot(l[0][0] - l[l.length - 1][0], l[0][1] - l[l.length - 1][1]) < 1e-9) l = l.slice(0, -1);
        let bi = 0, bd = Infinity;
        l.forEach(([x, y], i) => { const a = ang(x, y), d = Math.min(a, Math.PI * 2 - a) + (Math.hypot(x, y) < 0.05 ? 9 : 0); if (d < bd) { bd = d; bi = i; } });
        l = l.slice(bi).concat(l.slice(0, bi)); l.push(l[0]);
      }
      const mx = l.reduce((s, p) => s + p[0], 0) / l.length, my = l.reduce((s, p) => s + p[1], 0) / l.length;
      return { l, len: len(l), a: Math.hypot(mx, my) < 0.08 ? -1 : ang(mx, my) };
    }).sort((p, q) => p.a - q.a);
    // Rééchantillonnage régulier sur la longueur totale
    const total = lines.reduce((s, o) => s + o.len, 0), pts = new Float32Array(M * 2), brk = new Uint8Array(M);
    let k = 0;
    lines.forEach((o, li) => {
      const cnt = li === lines.length - 1 ? M - k : Math.max(2, Math.round(o.len / total * M));
      const l = o.l, step = o.len / Math.max(1, cnt - 1);
      let seg = 1, acc = 0;
      for (let j = 0; j < cnt && k < M; j++, k++) {
        const target = j * step;
        while (seg < l.length - 1 && acc + Math.hypot(l[seg][0] - l[seg - 1][0], l[seg][1] - l[seg - 1][1]) < target) {
          acc += Math.hypot(l[seg][0] - l[seg - 1][0], l[seg][1] - l[seg - 1][1]); seg++;
        }
        const a = l[seg - 1], b = l[seg], sl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, f = Math.min(1, Math.max(0, (target - acc) / sl));
        pts[k * 2] = a[0] + (b[0] - a[0]) * f; pts[k * 2 + 1] = a[1] + (b[1] - a[1]) * f;
        brk[k] = j === 0 ? 1 : 0;
      }
    });
    return { pts, brk };
  }

  // Prépare les normales (vers l'extérieur) d'une forme { pts, brk }.
  AV.prepShape = sh => {
    const { pts, brk } = sh, n = pts.length / 2, nrm = new Float32Array(n * 2);
    let start = 0;
    for (let i = 0; i <= n; i++) {
      if (i < n && !(brk[i] && i > 0)) continue;
      const end = i, cnt = end - start;                // sous-tracé [start, end)
      for (let j = start; j < end; j++) {
        const a = Math.max(start, j - 3), b = Math.min(end - 1, j + 3);
        let tx = pts[b * 2] - pts[a * 2], ty = pts[b * 2 + 1] - pts[a * 2 + 1];
        const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
        let nx = ty, ny = -tx;                           // sens horaire (y vers le bas) : normale extérieure
        if (cnt < 3) { nx = pts[j * 2]; ny = pts[j * 2 + 1]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l; }
        nrm[j * 2] = nx; nrm[j * 2 + 1] = ny;
      }
      start = end;
    }
    return { pts, brk, nrm, n };
  };

  AV.shapeToJSON = sh => ({ pts: Array.from(sh.pts, v => Math.round(v * 1e4) / 1e4), brk: Array.from(sh.brk) });
  AV.shapeFromJSON = o => AV.prepShape({ pts: Float32Array.from(o.pts), brk: Uint8Array.from(o.brk) });

  // Poids de la forme (0 = cercle, 1 = forme SVG) pour le mode « périodique », calculé depuis le temps :
  // identique en prévisualisation et à l'export.
  AV.cycleWeight = (t, every, hold, trans) => {
    const L = Math.min(every, hold + 2 * trans), tr = Math.min(trans, L / 2), ph = ((t % every) + every) % every, x = ph - (every - L);
    if (x < 0) return 0;
    const e = v => v * v * (3 - 2 * v);
    return x < tr ? e(x / tr) : x < L - tr ? 1 : e(Math.max(0, (L - x) / tr));
  };

  // ---------- Paroles synchronisées ----------
  // LRC : « [01:23.45] texte » (plusieurs balises par ligne acceptées, mots minutés <00:01.00> ignorés).
  // SRT / VTT : blocs « 00:01:23,450 --> 00:01:25,000 » suivis du texte.
  // Renvoie une liste triée [{ a, b, text }] en secondes.
  // Paroles minutées. Renvoie [{ a, b, text, w }] : début et fin de la ligne (s), texte, et pour le karaoké
  // w = [{ t, s }] (instant absolu de chaque mot ou syllabe, et son texte) quand le fichier le précise :
  // LRC « enrichi » (<mm:ss.xx> devant chaque mot) ou WebVTT (<hh:mm:ss.mmm> dans le texte). we : fin du dernier mot.
  AV.parseLyrics = (text) => {
    const out = [], src = String(text).replace(/^﻿/, '').replace(/\r/g, '');
    const ts = str => {
      const m = str.trim().match(/^(?:(\d+):)?(\d+):(\d+(?:[.,]\d+)?)$/);
      return m ? (+(m[1] || 0)) * 3600 + +m[2] * 60 + +m[3].replace(',', '.') : NaN;
    };
    // Découpe un texte contenant des repères <temps> en mots minutés (temps relatifs à base).
    const words = (txt, base, leadT) => {
      const parts = txt.split(/<((?:\d+:)?\d+:\d+(?:[.,]\d+)?)>/);
      if (parts.length < 3) return null;
      const w = [];
      let we = NaN;
      for (let i = 1; i < parts.length; i += 2) {
        const t = ts(parts[i]) - base, s = parts[i + 1].replace(/<[^>]*>/g, '');
        if (!Number.isFinite(t)) continue;
        if (s.trim()) w.push({ t, s }); else if (i + 2 >= parts.length) we = t;   // repère final : fin du chant
        else if (w.length) w[w.length - 1].s += s;
      }
      const lead = parts[0].replace(/<[^>]*>/g, '');
      if (lead.trim() && w.length) w.unshift({ t: leadT, s: lead });   // texte avant le premier repère : début de ligne
      return w.length ? { w, we } : null;
    };
    if (/-->/.test(src)) {
      for (const block of src.split(/\n{2,}/)) {
        const lines = block.split('\n').filter(l => l.trim());
        const k = lines.findIndex(l => l.includes('-->'));
        if (k < 0) continue;
        const [l, r] = lines[k].split('-->');
        const a = ts(l), b = ts(r.trim().split(/\s+/)[0]);
        if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
        const raw = lines.slice(k + 1).join(' ').replace(/\{[^}]*\}/g, '');
        const wd = words(raw, 0, a);
        const txt = raw.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
        out.push(wd ? { a, b, text: txt, w: wd.w, we: Number.isFinite(wd.we) ? wd.we : NaN } : { a, b, text: txt });
      }
    } else {
      let offset = 0;
      const om = src.match(/\[offset:\s*([+-]?\d+)\]/i);
      if (om) offset = +om[1] / 1000;
      for (const line of src.split('\n')) {
        const tags = [...line.matchAll(/\[(\d+:\d+(?:[.,]\d+)?)\]/g)];
        if (!tags.length) continue;
        const body = line.replace(/\[[^\]]*\]/g, '');
        const txt = body.replace(/<\d+:\d+(?:[.,]\d+)?>/g, '').replace(/\s+/g, ' ').trim();
        const first = ts(tags[0][1]), wd = words(body, first, 0);   // mots relatifs à la 1re occurrence (refrains répétés)
        for (const m of tags) {
          const a = ts(m[1]); if (!Number.isFinite(a)) continue;
          const a0 = Math.max(0, a - offset), L = { a: a0, b: NaN, text: txt };
          if (wd) { L.w = wd.w.map(x => ({ t: a0 + x.t, s: x.s })); L.we = Number.isFinite(wd.we) ? a0 + wd.we : NaN; }
          out.push(L);
        }
      }
      out.sort((x, y) => x.a - y.a);
      for (let i = 0; i < out.length; i++) {
        const nx = out[i + 1];
        out[i].b = Math.min(nx ? nx.a : out[i].a + 6, out[i].a + 8);
        if (out[i].w && Number.isFinite(out[i].we)) out[i].b = Math.max(out[i].b, Math.min(out[i].we + 0.4, nx ? nx.a : Infinity));
      }
    }
    out.sort((x, y) => x.a - y.a);
    if (!out.some(l => l.text)) throw new Error('aucune ligne minutée trouvée');
    return out;
  };
}
