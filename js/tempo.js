// Tempo et grille des temps, calculés une fois sur tout le morceau (dans la page).
// 1. Enveloppe d'attaques à 100 Hz : flux positif de l'énergie (en dB) de 5 bandes de fréquence.
// 2. Tempo : autocorrélation de l'enveloppe, pondérée autour de 120 BPM pour limiter les erreurs d'octave.
// 3. Temps : programmation dynamique (Ellis, 2007), qui suit les petites variations de tempo.
// 4. Premier temps de la mesure : la position (sur 4) où les attaques des graves sont les plus fortes.
window.AV = window.AV || {};
{
  const FPS = 100;

  function onsetEnvelope(x, sr) {
    const hop = Math.round(sr / FPS), n = Math.floor(x.length / hop);
    const cuts = [120, 400, 1500, 5000], B = cuts.length + 1;
    const k = cuts.map(f => 1 - Math.exp(-2 * Math.PI * f / sr));
    const lp = new Float64Array(cuts.length), en = Array.from({ length: B }, () => new Float32Array(n)), rms = new Float32Array(n);
    for (let f = 0; f < n; f++) {
      const e = new Float64Array(B);
      let tot = 0;
      for (let j = f * hop, end = j + hop; j < end; j++) {
        const v = x[j];
        let prev = 0;
        for (let b = 0; b < cuts.length; b++) {           // filtres passe-bas en cascade : bandes = différences
          lp[b] += k[b] * (v - lp[b]);
          const band = lp[b] - prev; prev = lp[b];
          e[b] += band * band;
        }
        const hi = v - prev; e[B - 1] += hi * hi; tot += v * v;
      }
      for (let b = 0; b < B; b++) en[b][f] = 10 * Math.log10(e[b] / hop + 1e-10);
      rms[f] = 10 * Math.log10(tot / hop + 1e-10);
    }
    const env = new Float32Array(n), low = new Float32Array(n), w = [1.2, 1, 0.8, 0.7, 0.6];
    for (let f = 1; f < n; f++) {
      let s = 0;
      for (let b = 0; b < B; b++) s += w[b] * Math.max(0, en[b][f] - en[b][f - 1]);
      env[f] = s; low[f] = Math.max(0, en[0][f] - en[0][f - 1]);
    }
    // On retire la moyenne locale (≈ 1 s) et on normalise.
    const out = new Float32Array(n), W = 50;
    let acc = 0;
    for (let f = 0; f < n; f++) {
      acc += env[f] - (f >= 2 * W ? env[f - 2 * W] : 0);
      const c = f - W;
      if (c >= 0) out[c] = Math.max(0, env[c] - acc / Math.min(f + 1, 2 * W));
    }
    for (let c = Math.max(0, n - W); c < n; c++) out[c] = env[c];
    let m = 0, q = 0;
    for (let f = 0; f < n; f++) { m += out[f]; q += out[f] * out[f]; }
    m /= n || 1; const sd = Math.sqrt(Math.max(1e-9, q / (n || 1) - m * m));
    for (let f = 0; f < n; f++) out[f] /= sd;
    return { env: out, low, rms, n };
  }

  // Période (en images de 10 ms) : autocorrélation pondérée par une gaussienne en log autour de 120 BPM.
  function period(env, n) {
    const lo = Math.round(FPS * 60 / 200), hi = Math.round(FPS * 60 / 55), N = Math.min(n, 120 * FPS);
    const o = Math.max(0, Math.floor((n - N) / 2));          // au plus 2 min, prises au milieu du morceau
    const ac = new Float64Array(hi + 2);
    for (let L = lo - 1; L <= hi + 1; L++) {
      let s = 0;
      for (let i = o; i + L < o + N; i++) s += env[i] * env[i + L];
      ac[L] = s / (N - L);
    }
    let best = lo, bv = -Infinity, sum = 0;
    for (let L = lo; L <= hi; L++) {
      const bpm = 60 * FPS / L, wgt = Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.9) ** 2);
      const v = ac[L] * wgt; sum += Math.max(0, ac[L]);
      if (v > bv) { bv = v; best = L; }
    }
    // Interpolation parabolique de la position du pic
    const a = ac[best - 1], b = ac[best], c = ac[best + 1], d = a - 2 * b + c;
    const p = best + (d < 0 ? 0.5 * (a - c) / d : 0);
    return { p, conf: sum > 0 ? Math.max(0, ac[best]) / (sum / (hi - lo + 1)) : 0 };
  }

  // Suivi des temps par programmation dynamique.
  function track(env, n, p) {
    const score = new Float64Array(n), back = new Int32Array(n).fill(-1), tight = 100;
    const lo = Math.round(2 * p), hi = Math.round(p / 2);
    const txw = []; for (let d = hi; d <= lo; d++) txw[d] = -tight * Math.log(d / p) ** 2;
    // Score local : enveloppe lissée par une petite gaussienne
    const loc = new Float64Array(n), g = [0.25, 0.5, 1, 0.5, 0.25];
    for (let i = 0; i < n; i++) { let s = 0; for (let j = -2; j <= 2; j++) { const k = i + j; if (k >= 0 && k < n) s += env[k] * g[j + 2]; } loc[i] = s / 2.5; }
    for (let i = 0; i < n; i++) {
      let bv = -Infinity, bi = -1;
      for (let d = hi; d <= lo; d++) { const j = i - d; if (j < 0) break; const v = score[j] + txw[d]; if (v > bv) { bv = v; bi = j; } }
      score[i] = loc[i] + (bi >= 0 ? Math.max(0, bv) : 0); back[i] = bv > 0 ? bi : -1;
    }
    let i = n - 1, bv = -Infinity;
    for (let j = Math.max(0, n - Math.round(p)); j < n; j++) if (score[j] > bv) { bv = score[j]; i = j; }
    const beats = [];
    while (i >= 0) { beats.push(i); i = back[i]; }
    return beats.reverse();
  }

  // Renvoie { bpm, conf, beats: Float64Array (s), bar: indice (0-3) du premier temps des mesures }.
  AV.detectTempo = (mono, sr) => {
    const { env, low, rms, n } = onsetEnvelope(mono, sr);
    if (n < FPS * 4) return null;
    const { p, conf } = period(env, n);
    let fr = track(env, n, p);
    // Pas de temps dans les silences (début, fin, breaks)
    let peak = -200; for (let f = 0; f < n; f++) if (rms[f] > peak) peak = rms[f];
    const quiet = f => { let s = -200; for (let j = Math.max(0, f - 25); j < Math.min(n, f + 25); j++) if (rms[j] > s) s = rms[j]; return s < peak - 45; };
    fr = fr.filter(f => !quiet(f));
    if (fr.length < 4) return null;
    const ints = []; for (let i = 1; i < fr.length; i++) ints.push(fr[i] - fr[i - 1]);
    ints.sort((a, b) => a - b);
    const bpm = 60 * FPS / ints[ints.length >> 1];
    const sums = [0, 0, 0, 0];
    fr.forEach((f, i) => { let s = 0; for (let j = Math.max(0, f - 3); j <= Math.min(n - 1, f + 3); j++) s = Math.max(s, low[j]); sums[i % 4] += s; });
    const bar = sums.indexOf(Math.max(...sums));
    return { bpm, conf, beats: Float64Array.from(fr, f => f / FPS), bar };
  };

  // Grille selon la cadence choisie : 0.5 = deux fois par temps, 1 = chaque temps,
  // 2 = un temps sur deux (sur les premiers et troisièmes temps), 4 = premier temps de chaque mesure.
  AV.tempoGrid = (T, div) => {
    if (!T) return null;
    const key = 'g' + div;
    if (T[key]) return T[key];
    const b = T.beats, out = [];
    if (div === 0.5) for (let i = 0; i < b.length; i++) { out.push(b[i]); if (i + 1 < b.length) out.push((b[i] + b[i + 1]) / 2); }
    else if (div === 2 || div === 4) for (let i = 0; i < b.length; i++) { if (((i - T.bar) % div + div) % div === 0) out.push(b[i]); }
    else out.push(...b);
    return (T[key] = Float64Array.from(out));
  };
}
