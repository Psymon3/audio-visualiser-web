// Analyse audio hors ligne : FFT maison calculée directement sur l'AudioBuffer.
// La prévisualisation et l'export utilisent exactement le même calcul, image par image,
// donc la vidéo exportée correspond à ce que l'on voit à l'écran.
window.AV = window.AV || {};
{
  const N = 4096;                       // taille de la FFT (≈ 93 ms à 44,1 kHz)
  const rev = new Uint16Array(N);
  const bits = Math.log2(N);
  for (let i = 0; i < N; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
    rev[i] = r;
  }
  const cosT = new Float32Array(N / 2), sinT = new Float32Array(N / 2);
  for (let k = 0; k < N / 2; k++) { cosT[k] = Math.cos(2 * Math.PI * k / N); sinT[k] = -Math.sin(2 * Math.PI * k / N); }
  const hann = new Float32Array(N);
  for (let i = 0; i < N; i++) hann[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1));
  const re = new Float32Array(N), im = new Float32Array(N), mag = new Float32Array(N / 2 + 1);

  // Spectre d'amplitude d'une fenêtre centrée sur l'instant t (secondes).
  function spectrum(data, sr, t) {
    const c = Math.round(t * sr) - N / 2, len = data.length;
    for (let i = 0; i < N; i++) {
      const s = c + i;
      re[rev[i]] = (s >= 0 && s < len ? data[s] : 0) * hann[i];
      im[i] = 0;
    }
    for (let size = 2; size <= N; size <<= 1) {
      const half = size >> 1, step = N / size;
      for (let i = 0; i < N; i += size) {
        for (let j = 0; j < half; j++) {
          const k = j * step, a = i + j, b = a + half;
          const tr = re[b] * cosT[k] - im[b] * sinT[k];
          const ti = re[b] * sinT[k] + im[b] * cosT[k];
          re[b] = re[a] - tr; im[b] = im[a] - ti;
          re[a] += tr; im[a] += ti;
        }
      }
    }
    for (let k = 0; k <= N / 2; k++) mag[k] = Math.hypot(re[k % N], im[k % N]) * 4 / N;
  }

  class Analyzer {
    constructor() { this.n = 0; this.sr = 0; }

    setup(n, sr) {
      this.n = n; this.sr = sr;
      this.lo = new Uint16Array(n); this.hi = new Uint16Array(n); this.fc = new Float32Array(n);
      const fmin = 32, fmax = Math.min(16000, sr / 2 * 0.95), k = N / sr;
      for (let i = 0; i < n; i++) {
        const f0 = fmin * (fmax / fmin) ** (i / n), f1 = fmin * (fmax / fmin) ** ((i + 1) / n);
        this.fc[i] = Math.sqrt(f0 * f1);
        this.lo[i] = Math.floor(f0 * k);
        this.hi[i] = Math.max(this.lo[i] + 1, Math.floor(f1 * k));
      }
      this.v = new Float32Array(n); this.peak = new Float32Array(n);
      this.reset();
    }

    reset() {
      if (this.v) { this.v.fill(0); this.peak.fill(0); }
      this.hist = []; this.spin = 0; this.travel = 0; this.acc = 0;
      this.bass = this.mid = this.high = this.level = 0;
      this.shapeW = 0; this.clar = 0; this.shapeLin = 0; this.shapeT = 0; this.shapeIdle = 1e9; this.bassAvg = 0;
      // Temps forts : énergie brute des basses, moyenne et écart type glissants (~1 s)
      this.lowE = 0; this.lowMean = 0; this.lowVar = 0; this.sinceBeat = 1e9;
      this.beat = 0; this.onset = false; this.beats = 0; this.dt = 1 / 60; this.lastT = NaN;
      this.long = []; this.longAcc = 0;
    }

    // Détection des temps forts : on compare l'énergie brute (non lissée) des basses
    // à sa moyenne glissante + 1,4 écart type. Les constantes de temps dépendent de dt,
    // si bien que la détection est la même à 24, 30 ou 60 img/s et en prévisualisation.
    beatStep(e, dt, adv) {
      this.onset = false;
      if (!adv) return;
      const prev = this.lowE; this.lowE = e;
      const k = Math.min(1, dt / 1.2), d = e - this.lowMean;
      this.lowMean += d * k; this.lowVar += (d * d - this.lowVar) * k;
      this.sinceBeat += dt;
      const thr = this.lowMean + 1.4 * Math.sqrt(this.lowVar) + 0.02;
      if (e > thr && e > 0.22 && e >= prev && this.sinceBeat > 0.18) {
        this.onset = true; this.beats++; this.sinceBeat = 0;
        this.beat = 1;
      } else this.beat *= Math.exp(-dt / 0.16);
    }

    // Variante « grille du tempo » : les temps forts tombent sur la grille calculée sur tout le morceau
    // (AV.tempo). L'enveloppe ne dépend que de t, donc l'aperçu et l'export sont identiques.
    gridStep(t, adv) {
      const P = AV.P, g = P.beatSrc === 'tempo' && AV.tempoGrid ? AV.tempoGrid(AV.tempo, +P.beatDiv || 1) : null;
      if (!g || !g.length) return;
      let lo = 0, hi = g.length - 1, k = -1;
      while (lo <= hi) { const m = (lo + hi) >> 1; if (g[m] <= t) { k = m; lo = m + 1; } else hi = m - 1; }
      this.beat = k >= 0 ? Math.exp(-(t - g[k]) / 0.16) : 0;
      this.onset = !!adv && k >= 0 && g[k] > this.lastT && g[k] <= t;
      this.lastT = t;
    }

    // Poids de la forme SVG : 0 = cercle, 1 = forme importée.
    shapeStep(t, dt, adv) {
      const P = AV.P, mode = AV.shape ? P.shapeMode : 'off';
      if (mode === 'always') { this.shapeW = 1; return; }
      if (mode === 'cycle') { this.shapeW = AV.cycleWeight(t, +P.shapeEvery, +P.shapeHold, +P.shapeTrans); return; }
      if (mode !== 'bass') { this.shapeW = 0; this.shapeLin = 0; return; }
      if (adv) {
        // Déclenchée par un temps fort détecté sur les basses, au plus une fois par intervalle
        this.shapeIdle += dt;
        if (this.shapeT <= 0 && this.shapeIdle >= +P.shapeEvery && this.onset && this.lowE > 0.3) {
          this.shapeT = +P.shapeHold + +P.shapeTrans; this.shapeIdle = -this.shapeT;
        }
        this.shapeT -= dt;
        const target = this.shapeT > 0 ? 1 : 0, sp = dt / Math.max(0.05, +P.shapeTrans);
        this.shapeLin = target > this.shapeLin ? Math.min(1, this.shapeLin + sp) : Math.max(0, this.shapeLin - sp);
      }
      const x = this.shapeLin; this.shapeW = x * x * (3 - 2 * x);
    }

    // t : instant analysé ; dt : pas de temps pour le lissage ; adv : faire avancer
    // les états animés (rotation, historique) — faux quand la lecture est en pause.
    step(au, t, dt, adv) {
      const P = AV.P;
      if (this.n !== P.count || this.sr !== au.sr) this.setup(P.count, au.sr);
      spectrum(au.mono, au.sr, t);
      const k = N / au.sr, rel = Math.pow(P.smooth, dt * 60), dec = dt * 0.55;
      let sb = 0, nb = 0, sm = 0, nm = 0, sh = 0, nh = 0, sa = 0, eb = 0;
      this.dt = dt; this.adv = adv;
      for (let i = 0; i < this.n; i++) {
        let m = 0;
        if (this.hi[i] - this.lo[i] <= 1) {
          const x = this.fc[i] * k, a = Math.floor(x), f = x - a;
          m = mag[a] * (1 - f) + mag[a + 1] * f;
        } else {
          for (let b = this.lo[i]; b < this.hi[i]; b++) if (mag[b] > m) m = mag[b];
        }
        // dB avec une pente de +3 dB/octave pour compenser le spectre naturellement « rose » de la musique
        const db = 20 * Math.log10(m + 1e-9) + 3 * Math.log2(this.fc[i] / 1000);
        let x = Math.min(1, Math.max(0, (db + 68) / 60 * P.sens));
        x = Math.pow(x, 1.35);
        const o = this.v[i];
        this.v[i] = x > o ? o + (x - o) * (1 - rel * 0.4) : x + (o - x) * rel;
        this.peak[i] = Math.max(this.v[i], this.peak[i] - dec);
        const v = this.v[i], f = this.fc[i];
        sa += v;
        if (f < 160) { sb += v; nb++; eb += x; } else if (f < 2000) { sm += v; nm++; } else { sh += v; nh++; }
      }
      this.bass = nb ? sb / nb : 0; this.mid = nm ? sm / nm : 0; this.high = nh ? sh / nh : 0;
      this.level = sa / this.n;
      this.beatStep(nb ? eb / nb : 0, dt, adv);
      this.gridStep(t, adv);
      this.shapeStep(t, dt, adv);
      // Lisibilité de la forme : 0 sans forme, jusqu'à « Lisibilité de la forme » quand elle est
      // entièrement affichée. Les styles et les effets s'en servent pour se calmer autour du contour.
      const cq = P.shapeClarity === undefined ? 0.7 : +P.shapeClarity || 0;
      this.clar = this.shapeW * Math.min(1, Math.max(0, cq));

      if (adv) {
        this.spin += dt * P.spin * (0.6 + this.level * 1.6) * (1 - 0.8 * this.clar);
        this.travel += dt * (0.12 + this.level * 1.3);
        this.acc += dt;
        while (this.acc >= 1 / 30) {                 // historique à cadence fixe : 30 instantanés/s
          this.acc -= 1 / 30;
          this.hist.unshift(Float32Array.from(this.v));
          if (this.hist.length > 48) this.hist.pop();
          this.long.unshift(this.hist[0]);           // historique long (12 s) pour le spectrogramme
          if (this.long.length > 360) this.long.pop();
        }
      }
      if (!this.hist.length) { this.hist.push(Float32Array.from(this.v)); this.long.unshift(this.hist[0]); }
      else if (!adv) { this.hist[0] = Float32Array.from(this.v); this.long[0] = this.hist[0]; }

      // Point de départ stable de l'oscilloscope : premier passage par zéro montant
      const d = au.mono, s0 = Math.max(1, Math.round(t * au.sr) - 1024);
      this.w0 = s0;
      for (let j = 0; j < 1024 && s0 + j < d.length; j++) {
        if (d[s0 + j - 1] <= 0 && d[s0 + j] > 0) { this.w0 = s0 + j; break; }
      }
    }
  }

  AV.Analyzer = Analyzer;
}
