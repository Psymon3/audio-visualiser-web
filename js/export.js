// Export vidéo hors ligne : chaque image est dessinée puis encodée par WebCodecs,
// l'audio est encodé en AAC (ou Opus), et le tout est multiplexé en MP4 (mp4-muxer)
// ou en WebM avec couche alpha (js/webm.js). Aucun serveur.
// Le cœur (AV.exportVideo) tourne indifféremment dans un Worker (OffscreenCanvas) ou dans la page ;
// AV.runExport, côté page, prépare l'audio, lance le Worker et se replie sur la page si besoin.
window.AV = window.AV || {};
{
  const QUALITY = { std: 0.08, high: 0.16, max: 0.3 };   // bits par pixel et par image (H.264)

  // Codecs proposés. bpp : facteur de débit par rapport au H.264 à qualité perçue comparable.
  AV.CODECS = {
    avc: { label: 'H.264 (MP4)', ext: 'mp4', mime: 'video/mp4', mux: 'avc', bpp: 1, extra: { avc: { format: 'avc' } },
      strings: ['avc1.640034', 'avc1.640033', 'avc1.64002a', 'avc1.640028', 'avc1.4d0034', 'avc1.4d0028', 'avc1.42e034', 'avc1.42e028', 'avc1.42001f'] },
    hevc: { label: 'HEVC / H.265 (MP4)', ext: 'mp4', mime: 'video/mp4', mux: 'hevc', bpp: 0.7, extra: { hevc: { format: 'hevc' } },
      strings: ['hvc1.1.6.L153.B0', 'hvc1.1.6.L150.B0', 'hvc1.1.6.L123.B0', 'hev1.1.6.L153.B0', 'hev1.1.6.L150.B0'] },
    av1: { label: 'AV1 (MP4)', ext: 'mp4', mime: 'video/mp4', mux: 'av1', bpp: 0.65, extra: {},
      strings: ['av01.0.12M.08', 'av01.0.09M.08', 'av01.0.08M.08', 'av01.0.05M.08', 'av01.0.04M.08'] },
    vp9a: { label: 'VP9 transparent (WebM)', ext: 'webm', mime: 'video/webm', mux: 'webm', bpp: 0.9, extra: {}, alpha: true,
      strings: ['vp09.00.51.08', 'vp09.00.41.08', 'vp09.00.40.08', 'vp09.00.31.08', 'vp09.00.10.08'] },
  };

  AV.bitrateFor = (W, H, fps, q, codec = 'avc') =>
    Math.min(80e6, Math.round(W * H * fps * (QUALITY[q] || QUALITY.high) * ((AV.CODECS[codec] || AV.CODECS.avc).bpp)));

  AV.exportSupported = () => typeof VideoEncoder === 'function' && typeof VideoFrame === 'function';

  async function pickVideo(codec, W, H, fps, bitrate) {
    const C = AV.CODECS[codec] || AV.CODECS.avc;
    for (const s of C.strings) {
      const cfg = { codec: s, width: W, height: H, bitrate, framerate: fps, bitrateMode: 'variable', ...C.extra };
      try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return cfg; } catch { /* essai suivant */ }
    }
    return null;
  }

  // Quels codecs ce navigateur sait-il encoder (testé en 1080p30) ?
  AV.probeCodecs = async () => {
    const out = {};
    for (const k of Object.keys(AV.CODECS)) {
      out[k] = AV.exportSupported() ? !!(await pickVideo(k, 1920, 1080, 30, 8e6)) : false;
    }
    return out;
  };

  async function pickAudio(srcRate, ch, container) {
    if (typeof AudioEncoder !== 'function') return null;
    const tries = container === 'webm' ? [['opus', 'opus', 48000]]
      : [['aac', 'mp4a.40.2', srcRate], ['aac', 'mp4a.40.2', 48000], ['aac', 'mp4a.40.2', 44100], ['opus', 'opus', 48000]];
    for (const [kind, codec, sampleRate] of tries) {
      const cfg = { codec, sampleRate, numberOfChannels: ch, bitrate: kind === 'aac' ? 256000 : 192000 };
      try { if ((await AudioEncoder.isConfigSupported(cfg)).supported) return { kind, cfg }; } catch { /* essai suivant */ }
    }
    return null;
  }

  // PCM des canaux entre start et end (secondes), rééchantillonné si besoin, copié, avec fondus.
  async function pcm(buf, sr, ch, start, end, fadeIn, fadeOut) {
    let planes;
    if (sr === buf.sampleRate) {
      const a = Math.min(buf.length, Math.round(start * sr)), b = Math.min(buf.length, Math.round(end * sr));
      planes = Array.from({ length: ch }, (_, c) => buf.getChannelData(Math.min(c, buf.numberOfChannels - 1)).slice(a, b));
    } else {
      const oc = new OfflineAudioContext(ch, Math.max(1, Math.round((end - start) * sr)), sr);
      const s = oc.createBufferSource(); s.buffer = buf; s.connect(oc.destination); s.start(0, start);
      const r = await oc.startRendering();
      planes = Array.from({ length: ch }, (_, c) => r.getChannelData(c).slice());
    }
    const n = planes[0].length, fi = Math.round(fadeIn * sr), fo = Math.round(fadeOut * sr);
    if (fi > 0 || fo > 0) {
      for (let i = 0; i < n; i++) {
        let g = 1;
        if (fi > 0 && i < fi) g = Math.min(g, i / fi);
        if (fo > 0 && i > n - fo) g = Math.min(g, (n - i) / fo);
        if (g < 1) { g *= g; for (const p of planes) p[i] *= g; }
      }
    }
    return planes;
  }

  const tick = () => new Promise(r => setTimeout(r, 0));

  // ---------- Destinations ----------
  // Mémoire avec écritures positionnées (WebM : l'en-tête est réécrit à la fin).
  class MemSink {
    constructor() { this.parts = []; this.size = 0; }
    write(d, pos) { this.parts.push([pos, d.slice ? d.slice() : new Uint8Array(d)]); this.size = Math.max(this.size, pos + d.length); }
    result() { const out = new Uint8Array(this.size); for (const [p, d] of this.parts) out.set(d, p); this.parts = []; return out.buffer; }
  }
  // Fichier sur le disque (File System Access) : écritures en file, avec contre-pression.
  class DiskSink {
    constructor(writable) { this.w = writable; this.q = Promise.resolve(); this.pending = 0; this.err = null; this.bytes = 0; }
    write(d, pos) {
      const data = d.slice ? d.slice() : new Uint8Array(d);
      this.pending++; this.bytes = Math.max(this.bytes, pos + data.length);
      this.q = this.q.then(() => this.w.write({ type: 'write', position: pos, data }))
        .then(() => { this.pending--; }, e => { this.pending--; this.err = this.err || e; });
    }
    async drain(max = 16) { while (this.pending > max) { await this.q; } if (this.err) throw this.err; }
    async close() { await this.q; if (this.err) throw this.err; await this.w.close(); }
    async abort() { try { await this.q; } catch { /* ignoré */ } try { await this.w.abort(); } catch { /* ignoré */ } }
  }
  AV.DiskSink = DiskSink;

  const PREROLL = 2;        // secondes analysées et dessinées avant le début d'un extrait, non encodées
  const PREROLL_LONG = 12;  // analyse seule, pour remplir l'historique du spectrogramme

  // Cœur de l'export (page ou Worker).
  // o : { au: { ch, mono, sr, gain }, W, H, fps, q, codec, start, end,
  //       audio: { kind, cfg, planes } | null, sink (DiskSink) | null,
  //       mblur: { n, shutter }, onProgress(i, total, info), isCancelled(),
  //       bgVideoData (MP4 de la vidéo de fond, décodé ici) | bgVideoSeek (repli : <video> positionnée dans la page) }
  AV.exportVideo = async (o) => {
    const { au, W, H, fps, q, end, onProgress, isCancelled } = o;
    const codec = AV.CODECS[o.codec] ? o.codec : 'avc', C = AV.CODECS[codec], alpha = !!C.alpha;
    const start = Math.max(0, Math.min(o.start || 0, end)), len = end - start;
    const bitrate = AV.bitrateFor(W, H, fps, q, codec);
    const vcfg = await pickVideo(codec, W, H, fps, bitrate);
    if (!vcfg) throw new Error(`Ce navigateur ne sait pas encoder en ${C.label} en ${W}×${H}. Essayez H.264 ou une résolution plus basse.`);
    const acfg = o.audio, ch = acfg ? acfg.cfg.numberOfChannels : 0;
    const sink = o.sink || null;
    let failure = null;
    const fail = e => { failure = failure || e; };

    // Multiplexeur
    let mp4 = null, mp4Target = null, webm = null, mem = null, audioDesc = null;
    if (C.mux === 'webm') {
      mem = sink ? null : new MemSink();
      webm = new AV.WebmMuxer({ sink: sink || mem, width: W, height: H, alpha, duration: len, audio: acfg ? { channels: ch, sampleRate: acfg.cfg.sampleRate } : null });
    } else {
      mp4Target = sink ? new Mp4Muxer.StreamTarget({ onData: (d, p) => sink.write(d, p), chunked: true, chunkSize: 8 * 2 ** 20 }) : new Mp4Muxer.ArrayBufferTarget();
      mp4 = new Mp4Muxer.Muxer({
        target: mp4Target,
        video: { codec: C.mux, width: W, height: H, frameRate: fps },
        audio: acfg ? { codec: acfg.kind, numberOfChannels: ch, sampleRate: acfg.cfg.sampleRate } : undefined,
        fastStart: sink ? false : 'in-memory',
        firstTimestampBehavior: 'offset',
      });
    }
    // Vidéo de fond : décodée image par image (WebCodecs) ou, en repli, positionnée dans la page.
    let vloop = null;
    if (AV.P.bgMode === 'video') {
      if (o.bgVideoData) vloop = await AV.VideoLoop.open(o.bgVideoData);
      if (!vloop && o.bgVideoSeek) vloop = o.bgVideoSeek;
    }
    const cancel = async encs => { for (const e of encs) try { e.close(); } catch { /* déjà fermé */ } if (vloop && vloop.close) vloop.close(); throw new Error('cancel'); };

    // 1. Audio (rapide)
    if (acfg) {
      const aenc = new AudioEncoder({
        output: (c, m) => {
          if (mp4) mp4.addAudioChunk(c, m);
          else { if (m && m.decoderConfig && m.decoderConfig.description) audioDesc = m.decoderConfig.description; const d = new Uint8Array(c.byteLength); c.copyTo(d); webm.addAudio(d, c.timestamp); }
        }, error: fail,
      });
      aenc.configure(acfg.cfg);
      const sr = acfg.cfg.sampleRate, data = acfg.planes, n0 = data[0].length, F = 4096;
      for (let i = 0; i < n0; i += F) {
        if (failure) throw failure;
        if (isCancelled()) await cancel([aenc]);
        const n = Math.min(F, n0 - i), planes = new Float32Array(n * ch);
        for (let c = 0; c < ch; c++) planes.set(data[c].subarray(i, i + n), c * n);
        const ad = new AudioData({ format: 'f32-planar', sampleRate: sr, numberOfFrames: n, numberOfChannels: ch, timestamp: Math.round(i * 1e6 / sr), data: planes });
        aenc.encode(ad); ad.close();
        while (aenc.encodeQueueSize > 32) await tick();
      }
      await aenc.flush(); aenc.close();
    }
    if (webm) webm.start(audioDesc);

    // 2. Vidéo, image par image
    const total = Math.max(1, Math.round(len * fps)), gop = fps * 2;
    const frameTs = i => Math.round(i * 1e6 / fps);
    // WebM alpha : on apparie chaque image couleur à son image alpha (même horodatage), dans l'ordre.
    const pend = new Map();
    let nextOut = 0;
    const emit = () => {
      for (;;) {
        const e = pend.get(frameTs(nextOut));
        if (!e || !e.data || (alpha && !e.alpha)) return;
        pend.delete(frameTs(nextOut));
        webm.addVideo(e.data, alpha ? e.alpha : null, frameTs(nextOut), e.key);
        nextOut++;
      }
    };
    const slot = ts => { let e = pend.get(ts); if (!e) pend.set(ts, e = {}); return e; };
    const venc = new VideoEncoder({
      output: (c, m) => {
        if (mp4) { mp4.addVideoChunk(c, m); return; }
        const d = new Uint8Array(c.byteLength); c.copyTo(d);
        const e = slot(c.timestamp); e.data = d; e.key = c.type === 'key'; emit();
      }, error: fail,
    });
    venc.configure(vcfg);
    let aenc2 = null;
    if (alpha) {
      aenc2 = new VideoEncoder({
        output: c => { const d = new Uint8Array(c.byteLength); c.copyTo(d); slot(c.timestamp).alpha = d; emit(); },
        error: fail,
      });
      aenc2.configure({ ...vcfg, bitrate: Math.max(500000, Math.round(bitrate / 4)) });
    }
    const encs = aenc2 ? [venc, aenc2] : [venc];

    const cv = AV.canvas(W, H), ctx = cv.getContext('2d', { alpha });
    const sub = Math.max(1, Math.min(16, (o.mblur && o.mblur.n) | 0 || 1)), shutter = Math.min(1, Math.max(0.05, (o.mblur && o.mblur.shutter) || 0.5));
    const scv = sub > 1 ? AV.canvas(W, H) : null, sctx = scv ? scv.getContext('2d', { alpha }) : null;
    const acv = alpha ? AV.canvas(W, H) : null, actx = acv ? acv.getContext('2d') : null;
    const surf = AV.makeSurface(), A = new AV.Analyzer();
    const ropt = { transparent: alpha, bgVideo: vloop }, preopt = { transparent: alpha, bgVideo: null };

    // Pré-roulage : l'analyse (et le rendu sur les 2 dernières secondes) tourne avant l'extrait,
    // pour que lissage, temps forts, historique, rétroaction et particules soient dans le même
    // état qu'en lisant le morceau depuis le début.
    const usesSpectro = AV.P.style === 'spectro' || (AV.P.seqMode !== 'off' && (AV.P.seqStyles || []).includes('spectro'));
    const preLen = Math.min(start, usesSpectro ? PREROLL_LONG : PREROLL);
    let prevT = start - 1 / fps;
    for (let j = Math.round(preLen * fps); j > 0; j--) {
      if (isCancelled()) await cancel(encs);
      const t = start - j / fps;
      A.step(au, t, 1 / fps, true);
      if (j <= PREROLL * fps) AV.render(ctx, W, H, A, au, t, len, surf, start, preopt);
      prevT = t;
      if (j % 30 === 0) await tick();
    }

    const t0 = performance.now();
    for (let i = 0; i < total; i++) {
      if (failure) throw failure;
      if (isCancelled()) await cancel(encs);
      const tEnd = start + i / fps;
      if (sub === 1) {
        A.step(au, tEnd, Math.max(1e-4, tEnd - prevT), true);
        if (vloop) await vloop.seek(tEnd);
        AV.render(ctx, W, H, A, au, tEnd, len, surf, start, ropt);
      } else {
        // Flou de mouvement : moyenne de sous-images réparties sur l'obturateur (fraction de 1/fps)
        for (let k = 0; k < sub; k++) {
          const tk = tEnd - shutter / fps * (sub - 1 - k) / sub;
          A.step(au, tk, Math.max(1e-4, tk - prevT), true); prevT = tk;
          if (vloop) await vloop.seek(tk);
          AV.render(sctx, W, H, A, au, tk, len, surf, start, ropt);
          ctx.globalCompositeOperation = k ? 'source-over' : 'copy';
          ctx.globalAlpha = 1 / (k + 1);
          ctx.drawImage(scv, 0, 0);
        }
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      }
      prevT = tEnd;
      const ts = frameTs(i), key = i % gop === 0;
      // Avec alpha, on encode la couleur non prémultipliée (getImageData), sinon les bords
      // semi-transparents (lueur, anneaux) seraient assombris une fois la vidéo superposée.
      const vf = alpha
        ? new VideoFrame(ctx.getImageData(0, 0, W, H).data, { format: 'RGBX', codedWidth: W, codedHeight: H, timestamp: ts, duration: Math.round(1e6 / fps) })
        : new VideoFrame(cv, { timestamp: ts, duration: Math.round(1e6 / fps), alpha: 'discard' });
      venc.encode(vf, { keyFrame: key });
      vf.close();
      if (alpha) {
        // Alpha codé en luminance : blanc = opaque, noir = transparent
        actx.globalCompositeOperation = 'copy'; actx.drawImage(cv, 0, 0);
        actx.globalCompositeOperation = 'source-in'; actx.fillStyle = '#fff'; actx.fillRect(0, 0, W, H);
        actx.globalCompositeOperation = 'destination-over'; actx.fillStyle = '#000'; actx.fillRect(0, 0, W, H);
        const af = new VideoFrame(acv, { timestamp: ts, duration: Math.round(1e6 / fps), alpha: 'discard' });
        aenc2.encode(af, { keyFrame: key }); af.close();
      }
      while (venc.encodeQueueSize > 6 || (aenc2 && aenc2.encodeQueueSize > 6)) await tick();
      if (sink) await sink.drain();
      if (i % 5 === 0 || i === total - 1) {
        const el = (performance.now() - t0) / 1000;
        onProgress(i + 1, total, { speed: (i + 1) / el, eta: (total - i - 1) / ((i + 1) / el) });
        await tick();
      }
    }
    for (const e of encs) await e.flush();
    for (const e of encs) e.close();
    if (vloop && vloop.close) vloop.close();
    if (failure) throw failure;

    let buffer = null;
    if (mp4) { mp4.finalize(); if (!sink) buffer = mp4Target.buffer; }
    else { emit(); webm.finish(); if (!sink) buffer = mem.result(); }
    if (sink) await sink.drain(0);

    const prof = vcfg.codec.startsWith('avc1') ? `H.264 ${vcfg.codec.slice(5, 7) === '64' ? 'High' : vcfg.codec.slice(5, 7) === '4d' ? 'Main' : 'Baseline'}`
      : codec === 'hevc' ? 'HEVC' : codec === 'av1' ? 'AV1' : 'VP9 + alpha';
    return {
      buffer, ext: C.ext, mime: C.mime,
      info: `${prof}, ${(bitrate / 1e6).toFixed(1)} Mb/s` + (sub > 1 ? `, flou de mouvement ${sub} sous-images` : '') +
        (acfg ? `, audio ${acfg.kind.toUpperCase()} ${acfg.cfg.sampleRate / 1000} kHz` : ', sans audio (encodeur audio indisponible)'),
    };
  };

  // ---------- Côté page ----------
  // Lance l'export dans un Worker (OffscreenCanvas) : l'interface reste fluide.
  // Si le Worker ne démarre pas (page ouverte en file://, navigateur ancien), l'export se fait dans la page.
  // o : { au (page), W, H, fps, q, codec, start, end, mblur, fileHandle, onProgress, isCancelled, onMode }
  AV.runExport = async (o) => {
    const C = AV.CODECS[o.codec] || AV.CODECS.avc, au = o.au;
    const ch = Math.min(2, au.buf.numberOfChannels);
    const ac = await pickAudio(au.sr, ch, C.mux === 'webm' ? 'webm' : 'mp4');
    const audio = ac ? { ...ac, planes: await pcm(au.buf, ac.cfg.sampleRate, ch, o.start, o.end, +AV.P.fadeIn || 0, +AV.P.fadeOut || 0) } : null;
    const base = { au: { ch: au.ch, mono: au.mono, sr: au.sr, gain: au.gain }, W: o.W, H: o.H, fps: o.fps, q: o.q, codec: o.codec, start: o.start, end: o.end, mblur: o.mblur, audio };
    // Vidéo de fond : MP4 décodable → copie du fichier (Worker ou page) ; sinon repli dans la page.
    const bgv = AV.P.bgMode === 'video' ? AV.bgVideoSrc : null;
    if (bgv && bgv.buf) base.bgVideoData = bgv.buf.slice(0);
    const seekOnly = !!(bgv && !bgv.buf);

    const viaWorker = typeof Worker === 'function' && typeof OffscreenCanvas === 'function' && !o.noWorker && !seekOnly ? await startWorker() : null;
    if (viaWorker) {
      o.onMode && o.onMode('worker');
      return viaWorker(base, o);
    }
    o.onMode && o.onMode('page');
    let sink = null;
    if (o.fileHandle) sink = new DiskSink(await o.fileHandle.createWritable());
    const bgVideoSeek = seekOnly ? await seekLoop(bgv.url) : null;
    try {
      const r = await AV.exportVideo({ ...base, sink, bgVideoSeek, onProgress: o.onProgress, isCancelled: o.isCancelled });
      if (sink) await sink.close();
      return { ...r, bytes: sink ? sink.bytes : r.buffer.byteLength };
    } catch (e) { if (sink) await sink.abort(); throw e; }
  };

  // Repli pour une vidéo que WebCodecs ne sait pas lire directement (WebM, MOV ProRes…) :
  // un élément <video> positionné à chaque image (plus lent, mais exact).
  async function seekLoop(url) {
    const v = document.createElement('video');
    v.muted = true; v.preload = 'auto'; v.playsInline = true; v.src = url;
    await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = () => rej(new Error('vidéo de fond illisible')); });
    const dur = v.duration;
    const L = { frame: v, w: v.videoWidth, h: v.videoHeight, last: -1 };
    L.seek = async t => {
      const vt = Math.min(dur - 1e-3, ((t % dur) + dur) % dur + 1e-3);   // +1 ms : pas d'arrondi vers l'image précédente
      if (Math.abs(vt - L.last) < 1e-4) return v;
      L.last = vt;
      await new Promise(r => { const to = setTimeout(r, 3000); v.onseeked = () => { clearTimeout(to); r(); }; v.currentTime = vt; });
      return v;
    };
    L.close = () => { v.removeAttribute('src'); v.load(); };
    return L;
  }

  function startWorker() {
    return new Promise(resolve => {
      let w;
      try { w = new Worker(new URL('js/worker.js', document.baseURI)); } catch { resolve(null); return; }
      const to = setTimeout(() => { w.terminate(); resolve(null); }, 8000);
      w.onerror = e => { e.preventDefault && e.preventDefault(); clearTimeout(to); w.terminate(); resolve(null); };
      w.onmessage = e => {
        if (e.data && e.data.type === 'ready') {
          clearTimeout(to); w.onerror = null;
          resolve(e.data.ok ? (base, o) => runInWorker(w, base, o) : (w.terminate(), null));
        }
      };
    });
  }

  async function runInWorker(w, base, o) {
    const clone = async b => (b ? createImageBitmap(b) : null);
    const bgImage = await clone(AV.bgImage), cover = await clone(AV.cover), logo = await clone(AV.logo);
    const transfer = [bgImage, cover, logo].filter(Boolean);
    if (base.audio) transfer.push(...base.audio.planes.map(p => p.buffer));
    if (base.bgVideoData) transfer.push(base.bgVideoData);
    return new Promise((resolve, reject) => {
      const poll = setInterval(() => { if (o.isCancelled()) w.postMessage({ type: 'cancel' }); }, 100);
      const done = () => { clearInterval(poll); w.terminate(); };
      w.onmessage = e => {
        const m = e.data;
        if (m.type === 'progress') o.onProgress(m.i, m.total, m.p);
        else if (m.type === 'done') { done(); resolve(m.r); }
        else if (m.type === 'error') { done(); reject(new Error(m.message)); }
      };
      w.onerror = e => { done(); reject(new Error((e && e.message) || 'erreur du Worker')); };
      w.postMessage({
        type: 'start', base, fileHandle: o.fileHandle || null,
        P: JSON.parse(JSON.stringify(AV.P)), shape: AV.shape || null, bgImage, cover, logo, lyrics: AV.lyrics || null, seqCuts: AV.seqCuts || null, tempo: AV.tempo ? { bpm: AV.tempo.bpm, beats: AV.tempo.beats, bar: AV.tempo.bar } : null, fontCss: new URL(AV.FONT_CSS, document.baseURI).href,
      }, transfer);
    });
  }
}
