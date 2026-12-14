// Enchaînement automatique des styles au fil du morceau, avec fondu enchaîné.
// Les instants de changement sont une fonction du temps (et de l'audio, analysé une fois),
// donc l'aperçu et l'export (page ou Worker) montrent exactement les mêmes transitions.
window.AV = window.AV || {};
{
  const smooth = x => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  const hash = (i, s) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };

  // Changements de la musique : on compare, à chaque instant, le niveau (dB) et la brillance
  // (taux de passage par zéro) des 3 s qui suivent aux 3 s qui précèdent. Les pics de cette
  // « nouveauté » marquent les changements de partie (couplet, refrain, drop, pont…).
  // Chaque changement est ensuite recalé sur l'attaque la plus proche, pour tomber sur un temps.
  AV.musicCuts = (mono, sr, minGap) => {
    const hop = Math.max(1, Math.round(sr * 0.05)), F = Math.floor(mono.length / hop);
    if (F < 40) return [];
    const db = new Float32Array(F), zc = new Float32Array(F);
    for (let f = 0; f < F; f++) {
      let e = 0, z = 0; const a = f * hop, b = Math.min(mono.length, a + hop);
      for (let i = a; i < b; i++) { const x = mono[i]; e += x * x; if (i > a && (x >= 0) !== (mono[i - 1] >= 0)) z++; }
      db[f] = 10 * Math.log10(e / (b - a) + 1e-10); zc[f] = z / (b - a);
    }
    // Sommes cumulées pour des moyennes glissantes en O(1)
    const cum = arr => { const c = new Float64Array(F + 1); for (let i = 0; i < F; i++) c[i + 1] = c[i] + arr[i]; return c; };
    const cd = cum(db), cz = cum(zc), mean = (c, a, b) => (c[b] - c[a]) / Math.max(1, b - a);
    let zs = 0; for (let i = 0; i < F; i++) zs += zc[i]; const zMean = zs / F || 1e-3;
    const W = Math.round(3 / 0.05), nov = new Float32Array(F);
    for (let f = W; f < F - W; f++) {
      nov[f] = Math.abs(mean(cd, f, f + W) - mean(cd, f - W, f)) + 8 * Math.abs(mean(cz, f, f + W) - mean(cz, f - W, f)) / zMean;
    }
    let s = 0, s2 = 0, cnt = 0;
    for (let f = W; f < F - W; f++) { s += nov[f]; s2 += nov[f] * nov[f]; cnt++; }
    const m = s / Math.max(1, cnt), sd = Math.sqrt(Math.max(0, s2 / Math.max(1, cnt) - m * m)), thr = m + 0.5 * sd;
    // Pics locaux au-dessus du seuil, retenus du plus fort au plus faible avec un écart minimal
    const peaks = [];
    for (let f = W + 1; f < F - W - 1; f++) if (nov[f] > thr && nov[f] >= nov[f - 1] && nov[f] >= nov[f + 1]) peaks.push(f);
    peaks.sort((a, b) => nov[b] - nov[a]);
    const gap = Math.max(2, minGap) / 0.05, kept = [];
    for (const f of peaks) if (kept.every(k => Math.abs(k - f) >= gap)) kept.push(f);
    // Longues plages sans changement : on en ajoute au milieu, pour que l'image vive quand même
    kept.sort((a, b) => a - b);
    const filled = [], edges = [0, ...kept, F];
    for (let i = 0; i < edges.length - 1; i++) {
      if (i > 0) filled.push(edges[i]);
      const len = edges[i + 1] - edges[i], extra = Math.floor(len / (gap * 2.5));
      for (let k = 1; k <= extra; k++) filled.push(edges[i] + Math.round(len * k / (extra + 1)));
    }
    // Recalage sur l'attaque la plus forte à ±0,6 s
    const R = Math.round(0.6 / 0.05);
    return filled.map(f => {
      let best = f, bv = -Infinity;
      for (let g = Math.max(1, f - R); g <= Math.min(F - 1, f + R); g++) { const d = db[g] - db[g - 1]; if (d > bv) { bv = d; best = g; } }
      return best * hop / sr;
    }).filter(t => t > 2 && t < mono.length / sr - 2);
  };

  // Style du segment i (le segment 0 garde le style choisi dans le panneau).
  function styleOf(i) {
    const P = AV.P, list = (P.seqStyles || []).filter(k => AV.DRAW && AV.DRAW[k]);
    if (!i || !list.length) return P.style;
    if (P.seqOrder === 'random') {
      let s = P.style;
      for (let j = 1; j <= i; j++) {
        const cand = list.length > 1 ? list.filter(k => k !== s) : list;
        s = cand[Math.floor(hash(j, 7) * cand.length) % cand.length];
      }
      return s;
    }
    const start = list.indexOf(P.style);
    return start < 0 ? list[(i - 1) % list.length] : list[(start + i) % list.length];
  }

  // Instants de changement sur le morceau (pour les repères de la barre de lecture).
  AV.seqTimes = dur => {
    const P = AV.P;
    if (P.seqMode === 'timed') { const e = Math.max(1, +P.seqEvery || 16), out = []; for (let t = e; t < dur - 0.5; t += e) out.push(t); return out; }
    if (P.seqMode === 'music') return (AV.seqCuts || []).filter(t => t < dur);
    return [];
  };

  // Style(s) à l'instant t : { a, b, k } — b et k pendant un fondu (k de 0 à 1), sinon b = null.
  AV.seqAt = t => {
    const P = AV.P;
    if (P.seqMode !== 'timed' && P.seqMode !== 'music') return null;
    let idx, prev, next;
    if (P.seqMode === 'timed') {
      const e = Math.max(1, +P.seqEvery || 16);
      idx = Math.max(0, Math.floor(t / e)); prev = idx ? idx * e : -Infinity; next = (idx + 1) * e;
    } else {
      const c = AV.seqCuts || [];
      let lo = 0, hi = c.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (c[mid] <= t) lo = mid + 1; else hi = mid; }
      idx = lo; prev = idx ? c[idx - 1] : -Infinity; next = idx < c.length ? c[idx] : Infinity;
    }
    // Le fondu ne peut pas dépasser l'écart entre deux changements
    const span = P.seqMode === 'timed' ? Math.max(1, +P.seqEvery || 16) : Math.max(1, (+P.seqEvery || 16) - 1.2);
    const fade = Math.min(span * 0.9, Math.max(0.05, +P.seqFade || 2)), half = fade / 2;
    if (next - t < half) {
      const a = styleOf(idx), b = styleOf(idx + 1);
      return a === b ? { a, b: null, k: 0 } : { a, b, k: smooth((t - (next - half)) / fade) };
    }
    if (t - prev < half) {
      const a = styleOf(idx - 1), b = styleOf(idx);
      return a === b ? { a: b, b: null, k: 0 } : { a, b, k: smooth((t - (prev - half)) / fade) };
    }
    return { a: styleOf(idx), b: null, k: 0 };
  };
}
