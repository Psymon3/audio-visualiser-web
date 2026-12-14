// Worker d'export : analyse, rendu (OffscreenCanvas) et encodage hors du fil de la page,
// qui reste fluide pendant l'export. Mêmes fichiers que la page, donc même rendu.
self.window = self;
let ok = true;
try {
  importScripts('../lib/mp4-muxer.js', 'media.js', 'analyse.js', 'styles.js', 'styles-plus.js', 'sequence.js', 'tempo.js', 'bgvideo.js', 'webm.js', 'export.js');
  ok = typeof OffscreenCanvas === 'function' && typeof VideoEncoder === 'function' && typeof AV.exportVideo === 'function';
} catch { ok = false; }
postMessage({ type: 'ready', ok });

let cancelled = false;

// Polices : on relit fonts/fonts.css (polices embarquées en data: URL) et on les charge dans le Worker.
async function loadFonts(cssUrl, family) {
  if (!self.fonts || !cssUrl) return;
  try {
    const css = await (await fetch(cssUrl)).text();
    const faces = [];
    for (const m of css.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*@font-face\s*{([^}]*)}/g)) {
      const subset = m[1], body = m[2];
      if (subset !== 'latin' && subset !== 'latin-ext') continue;
      const fam = (body.match(/font-family:\s*'([^']+)'/) || [])[1];
      if (!fam || (family && fam !== family && fam !== 'Sora')) continue;
      const url = (body.match(/url\(([^)]+)\)/) || [])[1];
      const weight = (body.match(/font-weight:\s*([\d ]+)/) || [])[1] || '400';
      const style = (body.match(/font-style:\s*(\w+)/) || [])[1] || 'normal';
      const range = (body.match(/unicode-range:\s*([^;]+)/) || [])[1];
      if (!url) continue;
      const ff = new FontFace(fam, `url(${url})`, { weight: weight.trim(), style, ...(range ? { unicodeRange: range.trim() } : {}) });
      self.fonts.add(ff); faces.push(ff.load().catch(() => null));
    }
    await Promise.race([Promise.all(faces), new Promise(r => setTimeout(r, 6000))]);
  } catch { /* feuille illisible : police système */ }
}

onmessage = async e => {
  const m = e.data;
  if (m.type === 'cancel') { cancelled = true; return; }
  if (m.type !== 'start') return;
  AV.P = m.P; AV.shape = m.shape; AV.bgImage = m.bgImage; AV.cover = m.cover; AV.logo = m.logo; AV.lyrics = m.lyrics; AV.seqCuts = m.seqCuts; AV.tempo = m.tempo;
  await loadFonts(m.fontCss, m.P.font);
  let sink = null;
  try {
    if (m.fileHandle) sink = new AV.DiskSink(await m.fileHandle.createWritable());
    const r = await AV.exportVideo({
      ...m.base, sink,
      isCancelled: () => cancelled,
      onProgress: (i, total, p) => postMessage({ type: 'progress', i, total, p }),
    });
    if (sink) await sink.close();
    const out = { ...r, bytes: sink ? sink.bytes : r.buffer.byteLength };
    postMessage({ type: 'done', r: out }, r.buffer ? [r.buffer] : []);
  } catch (err) {
    if (sink) await sink.abort();
    postMessage({ type: 'error', message: (err && err.message) || String(err) });
  }
};
