// Multiplexeur WebM minimal (VP9 + Opus) avec couche alpha.
// La couche alpha est une seconde piste VP9 (l'alpha codé en luminance) rangée dans les
// BlockAdditions de chaque image, comme le font ffmpeg et libwebm : Chrome, Firefox,
// VLC, OBS ou Kdenlive lisent la transparence.
// Écriture : sink.write(bytes, position) ; tout est écrit dans l'ordre sauf l'en-tête
// (SeekHead, taille du segment) réécrit à la fin.
window.AV = window.AV || {};
{
  const enc = new TextEncoder();
  const concat = parts => {
    let n = 0; for (const p of parts) n += p.length;
    const out = new Uint8Array(n); let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  };
  const idBytes = id => { const b = []; while (id > 0) { b.unshift(id & 255); id = Math.floor(id / 256); } return Uint8Array.from(b); };
  // Taille EBML : longueur minimale, ou forcée (w octets) pour pouvoir la réécrire.
  function vsize(n, w) {
    if (!w) { w = 1; while (n >= 2 ** (7 * w) - 1) w++; }
    const b = new Uint8Array(w);
    for (let i = w - 1, v = n; i >= 0; i--) { b[i] = v % 256; v = Math.floor(v / 256); }
    b[0] |= 1 << (8 - w);
    return b;
  }
  const uint = v => { const b = []; do { b.unshift(v % 256); v = Math.floor(v / 256); } while (v > 0); return Uint8Array.from(b); };
  const f64 = v => { const b = new Uint8Array(8); new DataView(b.buffer).setFloat64(0, v); return b; };
  const el = (id, data) => concat([idBytes(id), vsize(data.length), data]);
  const elU = (id, v) => el(id, uint(v));
  const elS = (id, s) => el(id, enc.encode(s));
  const elF = (id, v) => el(id, f64(v));
  const elM = (id, ...kids) => el(id, concat(kids.filter(Boolean)));
  const voidEl = n => concat([Uint8Array.of(0xEC), vsize(n - 9, 8), new Uint8Array(n - 9)]);   // n octets au total

  function opusHead(ch, sr) {
    const b = new Uint8Array(19), d = new DataView(b.buffer);
    b.set(enc.encode('OpusHead')); b[8] = 1; b[9] = ch; d.setUint16(10, 312, true); d.setUint32(12, sr, true);
    return b;
  }

  class WebmMuxer {
    // opts : { sink, width, height, alpha, duration (s), audio: { channels, sampleRate } | null }
    constructor(o) {
      this.o = o; this.sink = o.sink; this.pos = 0; this.cues = [];
      this.audioQ = []; this.cluster = null; this.lastVideoMs = 0;
      this.head = null;
    }
    write(b) { this.sink.write(b, this.pos); this.pos += b.length; }
    start(audioDescription) {
      const o = this.o;
      this.write(elM(0x1A45DFA3, elU(0x4286, 1), elU(0x42F7, 1), elU(0x42F2, 4), elU(0x42F3, 8), elS(0x4282, 'webm'), elU(0x4287, 4), elU(0x4285, 2)));
      this.segSizePos = this.pos + 4;
      this.write(concat([idBytes(0x18538067), Uint8Array.of(0x01, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF)]));
      this.segStart = this.pos;
      this.seekPos = this.pos; this.write(voidEl(160));                       // réservé au SeekHead
      this.infoPos = this.pos - this.segStart;
      this.write(elM(0x1549A966, elU(0x2AD7B1, 1000000), elS(0x4D80, 'visualiseur-audio'), elS(0x5741, 'visualiseur-audio'), elF(0x4489, o.duration * 1000)));
      this.tracksPos = this.pos - this.segStart;
      const video = elM(0xAE, elU(0xD7, 1), elU(0x73C5, 1), elU(0x83, 1), elS(0x86, 'V_VP9'), elU(0x9C, 0),
        o.alpha ? elU(0x55EE, 1) : null,
        elM(0xE0, elU(0xB0, o.width), elU(0xBA, o.height), o.alpha ? elU(0x53C0, 1) : null));
      let audio = null;
      if (o.audio) {
        const head = audioDescription && audioDescription.byteLength >= 19 ? new Uint8Array(audioDescription) : opusHead(o.audio.channels, o.audio.sampleRate);
        const pre = head[10] | head[11] << 8;
        audio = elM(0xAE, elU(0xD7, 2), elU(0x73C5, 2), elU(0x83, 2), elS(0x86, 'A_OPUS'), elU(0x9C, 0),
          el(0x63A2, head), elU(0x56AA, Math.round(pre / 48000 * 1e9)), elU(0x56BB, 80000000),
          elM(0xE1, elF(0xB5, o.audio.sampleRate), elU(0x9F, o.audio.channels)));
      }
      this.write(elM(0x1654AE6B, video, audio));
      this.started = true;
    }
    // Ajoute un bloc au cluster courant (le crée si besoin).
    block(track, ms, data, key, alpha, simple) {
      if (!this.cluster || ms - this.cluster.ms > 30000) this.newCluster(ms);
      const rel = ms - this.cluster.ms, hdr = new Uint8Array(4);
      hdr[0] = 0x80 | track; hdr[1] = (rel >> 8) & 255; hdr[2] = rel & 255; hdr[3] = simple && key ? 0x80 : 0;
      if (simple) { this.cluster.parts.push(el(0xA3, concat([hdr, data]))); return; }
      let ref = null;
      if (!key) { const b = new Uint8Array(2); new DataView(b.buffer).setInt16(0, -Math.max(1, ms - this.lastVideoMs)); ref = el(0xFB, b); }
      const add = alpha ? elM(0x75A1, elM(0xA6, elU(0xEE, 1), el(0xA5, alpha))) : null;
      this.cluster.parts.push(elM(0xA0, el(0xA1, concat([hdr, data])), add, ref));
    }
    newCluster(ms) {
      this.flushCluster();
      this.cluster = { ms, parts: [elU(0xE7, ms)], pos: this.pos - this.segStart };
    }
    flushCluster() {
      if (!this.cluster) return;
      this.write(el(0x1F43B675, concat(this.cluster.parts)));
      this.cluster = null;
    }
    addAudio(data, tsUs) { this.audioQ.push({ data, ms: Math.round(tsUs / 1000) }); }
    drainAudio(ms) {
      while (this.audioQ.length && this.audioQ[0].ms <= ms) { const a = this.audioQ.shift(); this.block(2, a.ms, a.data, true, null, true); }
    }
    addVideo(data, alpha, tsUs, key) {
      const ms = Math.round(tsUs / 1000);
      if (key) { this.drainAudio(ms - 1); this.newCluster(ms); this.cues.push({ ms, pos: this.cluster.pos }); }
      this.drainAudio(ms);
      this.block(1, ms, data, key, alpha, false);
      this.lastVideoMs = ms;
    }
    finish() {
      this.drainAudio(Infinity); this.flushCluster();
      const cuesPos = this.pos - this.segStart;
      this.write(elM(0x1C53BB6B, ...this.cues.map(c => elM(0xBB, elU(0xB3, c.ms), elM(0xB7, elU(0xF7, 1), elU(0xF1, c.pos))))));
      const seek = (id, p) => elM(0x4DBB, el(0x53AB, idBytes(id)), elU(0x53AC, p));
      const sh = elM(0x114D9B74, seek(0x1549A966, this.infoPos), seek(0x1654AE6B, this.tracksPos), seek(0x1C53BB6B, cuesPos));
      const rest = 160 - sh.length;
      this.sink.write(rest >= 9 ? concat([sh, voidEl(rest)]) : sh, this.seekPos);
      this.sink.write(vsize(this.pos - this.segStart, 8), this.segSizePos);
    }
  }
  AV.WebmMuxer = WebmMuxer;
}
