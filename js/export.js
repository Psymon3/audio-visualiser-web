// Export MP4 hors ligne : chaque image est dessinée puis encodée en H.264 par WebCodecs,
// l'audio est encodé en AAC (ou Opus si le navigateur ne sait pas encoder l'AAC),
// et mp4-muxer assemble le tout dans un fichier .mp4. Aucun serveur.
window.AV = window.AV || {};
{
  const QUALITY = { std: 0.08, high: 0.16, max: 0.3 };   // bits par pixel et par image

  AV.bitrateFor = (W, H, fps, q) => Math.min(80e6, Math.round(W * H * fps * (QUALITY[q] || QUALITY.high)));

  AV.exportSupported = () => typeof VideoEncoder === 'function' && typeof VideoFrame === 'function';

  async function pickVideo(W, H, fps, bitrate) {
    const codecs = ['avc1.640034', 'avc1.640033', 'avc1.64002a', 'avc1.640028', 'avc1.4d0034', 'avc1.4d0028', 'avc1.42e034', 'avc1.42e028', 'avc1.42001f'];
    for (const codec of codecs) {
      const cfg = { codec, width: W, height: H, bitrate, framerate: fps, bitrateMode: 'variable', avc: { format: 'avc' } };
      try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return cfg; } catch { /* essai suivant */ }
    }
    return null;
  }

  async function pickAudio(srcRate, ch) {
    if (typeof AudioEncoder !== 'function') return null;
    const tries = [['aac', 'mp4a.40.2', srcRate], ['aac', 'mp4a.40.2', 48000], ['aac', 'mp4a.40.2', 44100], ['opus', 'opus', 48000]];
    for (const [kind, codec, sampleRate] of tries) {
      const cfg = { codec, sampleRate, numberOfChannels: ch, bitrate: kind === 'aac' ? 256000 : 192000 };
      try { if ((await AudioEncoder.isConfigSupported(cfg)).supported) return { kind, cfg }; } catch { /* essai suivant */ }
    }
    return null;
  }

  // PCM des canaux entre start et end (secondes), rééchantillonné si besoin.
  async function pcm(buf, sr, ch, start, end) {
    if (sr === buf.sampleRate) {
      const a = Math.min(buf.length, Math.round(start * sr)), b = Math.min(buf.length, Math.round(end * sr));
      return Array.from({ length: ch }, (_, c) => buf.getChannelData(Math.min(c, buf.numberOfChannels - 1)).subarray(a, b));
    }
    const oc = new OfflineAudioContext(ch, Math.max(1, Math.round((end - start) * sr)), sr);
    const s = oc.createBufferSource(); s.buffer = buf; s.connect(oc.destination); s.start(0, start);
    const r = await oc.startRendering();
    return Array.from({ length: ch }, (_, c) => r.getChannelData(c));
  }

  const tick = () => new Promise(r => setTimeout(r, 0));

  const PREROLL = 2;   // secondes analysées (et dessinées) avant le début d'un extrait, non encodées

  // opts : { au, W, H, fps, q, start, end, onProgress(i, total, info), isCancelled() }
  // start / end : bornes de l'extrait en secondes dans le morceau (start = 0 par défaut).
  AV.exportMp4 = async (opts) => {
    const { au, W, H, fps, q, end, onProgress, isCancelled } = opts;
    const start = Math.max(0, Math.min(opts.start || 0, end)), len = end - start;
    const bitrate = AV.bitrateFor(W, H, fps, q);
    const vcfg = await pickVideo(W, H, fps, bitrate);
    if (!vcfg) throw new Error(`Ce navigateur ne sait pas encoder du H.264 en ${W}×${H}. Essayez une résolution plus basse.`);
    const ch = Math.min(2, au.buf.numberOfChannels);
    const acfg = await pickAudio(au.sr, ch);

    const target = new Mp4Muxer.ArrayBufferTarget();
    const muxer = new Mp4Muxer.Muxer({
      target,
      video: { codec: 'avc', width: W, height: H, frameRate: fps },
      audio: acfg ? { codec: acfg.kind, numberOfChannels: ch, sampleRate: acfg.cfg.sampleRate } : undefined,
      fastStart: 'in-memory',
      firstTimestampBehavior: 'offset',
    });
    let failure = null;

    // 1. Audio (rapide)
    if (acfg) {
      const aenc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: e => { failure = e; } });
      aenc.configure(acfg.cfg);
      const sr = acfg.cfg.sampleRate, data = await pcm(au.buf, sr, ch, start, end), n0 = data[0].length, F = 4096;
      for (let i = 0; i < n0; i += F) {
        if (failure) throw failure;
        if (isCancelled()) { aenc.close(); throw new Error('cancel'); }
        const n = Math.min(F, n0 - i), planes = new Float32Array(n * ch);
        for (let c = 0; c < ch; c++) planes.set(data[c].subarray(i, i + n), c * n);
        const ad = new AudioData({ format: 'f32-planar', sampleRate: sr, numberOfFrames: n, numberOfChannels: ch, timestamp: Math.round(i * 1e6 / sr), data: planes });
        aenc.encode(ad); ad.close();
        while (aenc.encodeQueueSize > 32) await tick();
      }
      await aenc.flush(); aenc.close();
    }

    // 2. Vidéo, image par image
    const venc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: e => { failure = e; } });
    venc.configure(vcfg);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d', { alpha: false });
    const surf = AV.makeSurface(), A = new AV.Analyzer();
    const total = Math.max(1, Math.round(len * fps)), gop = fps * 2;
    // Pré-roulage : on fait tourner l'analyse et le rendu sur les secondes qui précèdent l'extrait,
    // pour que le lissage, l'historique (Lignes), la rétroaction (Psyché) et la rotation
    // soient dans le même état qu'en lisant le morceau depuis le début.
    for (let j = Math.round(Math.min(PREROLL, start) * fps); j > 0; j--) {
      if (isCancelled()) { venc.close(); throw new Error('cancel'); }
      const t = start - j / fps;
      A.step(au, t, 1 / fps, true);
      AV.render(ctx, W, H, A, au, t, len, surf, start);
    }
    const t0 = performance.now();
    for (let i = 0; i < total; i++) {
      if (failure) throw failure;
      if (isCancelled()) { venc.close(); throw new Error('cancel'); }
      const t = start + i / fps;
      A.step(au, t, 1 / fps, true);
      AV.render(ctx, W, H, A, au, t, len, surf, start);
      const vf = new VideoFrame(cv, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
      venc.encode(vf, { keyFrame: i % gop === 0 });
      vf.close();
      while (venc.encodeQueueSize > 6) await tick();
      if (i % 5 === 0 || i === total - 1) {
        const el = (performance.now() - t0) / 1000;
        onProgress(i + 1, total, { speed: (i + 1) / el, eta: (total - i - 1) / ((i + 1) / el) });
        await tick();
      }
    }
    await venc.flush(); venc.close();
    if (failure) throw failure;
    muxer.finalize();
    return {
      blob: new Blob([target.buffer], { type: 'video/mp4' }),
      info: `H.264 ${vcfg.codec.slice(5, 7) === '64' ? 'High' : vcfg.codec.slice(5, 7) === '4d' ? 'Main' : 'Baseline'}, ${(bitrate / 1e6).toFixed(1)} Mb/s` +
        (acfg ? `, audio ${acfg.kind.toUpperCase()} ${acfg.cfg.sampleRate / 1000} kHz` : ', sans audio (encodeur audio indisponible)'),
    };
  };
}
