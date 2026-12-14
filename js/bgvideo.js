// Vidéo de fond en boucle pour l'export : lecture du MP4 (piste vidéo) et décodage image par image
// avec WebCodecs (VideoDecoder), dans la page comme dans le Worker. L'image affichée à l'instant t
// est celle de la vidéo à t modulo sa durée : l'export est exact, quelle que soit la cadence.
window.AV = window.AV || {};
{
  const str = (u8, a, b) => String.fromCharCode(...u8.subarray(a, b));
  const hex2 = v => v.toString(16).padStart(2, '0');

  // ---------- Démultiplexage MP4 / MOV (piste vidéo seulement) ----------
  // Renvoie { config: VideoDecoderConfig, samples: [{ off, size, cts, dur, key }] (µs), duration (µs) } ou null.
  AV.demuxMp4 = buf => {
    const u8 = new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    const boxes = (a, b) => {
      const out = [];
      for (let i = a; i + 8 <= b;) {
        let size = dv.getUint32(i), h = 8;
        if (size === 1) { size = dv.getUint32(i + 8) * 2 ** 32 + dv.getUint32(i + 12); h = 16; } else if (size === 0) size = b - i;
        if (size < h || i + size > b) break;
        out.push({ type: str(u8, i + 4, i + 8), s: i + h, e: i + size, at: i });
        i += size;
      }
      return out;
    };
    const find = (list, type) => list.find(x => x.type === type);
    const kids = bx => boxes(bx.s, bx.e);
    const moov = find(boxes(0, u8.length), 'moov');
    if (!moov) return null;
    for (const trak of kids(moov).filter(x => x.type === 'trak')) {
      const mdia = find(kids(trak), 'mdia'); if (!mdia) continue;
      const mk = kids(mdia), hdlr = find(mk, 'hdlr');
      if (!hdlr || str(u8, hdlr.s + 8, hdlr.s + 12) !== 'vide') continue;
      const mdhd = find(mk, 'mdhd'), v1 = u8[mdhd.s] === 1;
      const timescale = dv.getUint32(mdhd.s + (v1 ? 20 : 12));
      const stbl = find(kids(find(mk, 'minf')), 'stbl'), sk = kids(stbl);
      // Description du codec
      const stsd = find(sk, 'stsd'), entry = boxes(stsd.s + 8, stsd.e)[0];
      if (!entry) return null;
      const fmt = entry.type, width = dv.getUint16(entry.s + 24), height = dv.getUint16(entry.s + 26);
      const ek = boxes(entry.s + 78, entry.e);
      let codec = '', description;
      const avcC = find(ek, 'avcC'), hvcC = find(ek, 'hvcC'), vpcC = find(ek, 'vpcC'), av1C = find(ek, 'av1C');
      if ((fmt === 'avc1' || fmt === 'avc3') && avcC) {
        codec = `avc1.${hex2(u8[avcC.s + 1])}${hex2(u8[avcC.s + 2])}${hex2(u8[avcC.s + 3])}`;
        description = u8.slice(avcC.s, avcC.e);
      } else if ((fmt === 'hvc1' || fmt === 'hev1') && hvcC) {
        const b = hvcC.s, p1 = u8[b + 1], space = ['', 'A', 'B', 'C'][p1 >> 6], tier = p1 & 0x20 ? 'H' : 'L';
        let compat = dv.getUint32(b + 2), rev = 0;
        for (let i = 0; i < 32; i++) { rev = (rev << 1) | (compat & 1); compat >>>= 1; }
        const cons = [];
        for (let i = 6; i < 12; i++) cons.push(u8[b + i]);
        while (cons.length && !cons[cons.length - 1]) cons.pop();
        codec = `${fmt}.${space}${p1 & 0x1f}.${(rev >>> 0).toString(16)}.${tier}${u8[b + 12]}` + cons.map(c => '.' + c.toString(16)).join('');
        description = u8.slice(hvcC.s, hvcC.e);
      } else if (fmt === 'vp09' && vpcC) {
        const b = vpcC.s + 4;
        codec = `vp09.${String(u8[b]).padStart(2, '0')}.${String(u8[b + 1]).padStart(2, '0')}.${String(u8[b + 2] >> 4).padStart(2, '0')}`;
      } else if (fmt === 'av01' && av1C) {
        const b = av1C.s, prof = u8[b + 1] >> 5, lvl = u8[b + 1] & 31, tier = u8[b + 2] & 0x80 ? 'H' : 'M';
        const depth = u8[b + 2] & 0x40 ? (prof === 2 && u8[b + 2] & 0x20 ? 12 : 10) : 8;
        codec = `av01.${prof}.${String(lvl).padStart(2, '0')}${tier}.${String(depth).padStart(2, '0')}`;
        description = u8.slice(av1C.s, av1C.e);
      } else return null;
      // Tables d'échantillons
      const box = t => find(sk, t);
      const stts = box('stts'), ctts = box('ctts'), stsc = box('stsc'), stsz = box('stsz'), stco = box('stco') || box('co64'), stss = box('stss');
      const n = dv.getUint32(stsz.s + 8), fixed = dv.getUint32(stsz.s + 4);
      const size = i => (fixed || dv.getUint32(stsz.s + 12 + i * 4));
      const dts = new Float64Array(n), dur = new Float64Array(n);
      { let k = 0, t = 0; const c = dv.getUint32(stts.s + 4);
        for (let e = 0; e < c; e++) { const cnt = dv.getUint32(stts.s + 8 + e * 8), d = dv.getUint32(stts.s + 12 + e * 8); for (let j = 0; j < cnt && k < n; j++, k++) { dts[k] = t; dur[k] = d; t += d; } } }
      const cts = Float64Array.from(dts);
      if (ctts) { const v = u8[ctts.s], c = dv.getUint32(ctts.s + 4); let k = 0;
        for (let e = 0; e < c; e++) { const cnt = dv.getUint32(ctts.s + 8 + e * 8), o = v ? dv.getInt32(ctts.s + 12 + e * 8) : dv.getUint32(ctts.s + 12 + e * 8); for (let j = 0; j < cnt && k < n; j++, k++) cts[k] += o; } }
      const keys = new Uint8Array(n).fill(stss ? 0 : 1);
      if (stss) { const c = dv.getUint32(stss.s + 4); for (let e = 0; e < c; e++) keys[dv.getUint32(stss.s + 8 + e * 4) - 1] = 1; }
      const co64 = stco.type === 'co64', nch = dv.getUint32(stco.s + 4);
      const chunkOff = c => co64 ? dv.getUint32(stco.s + 8 + c * 8) * 2 ** 32 + dv.getUint32(stco.s + 12 + c * 8) : dv.getUint32(stco.s + 8 + c * 4);
      const off = new Float64Array(n), sc = dv.getUint32(stsc.s + 4);
      { let k = 0;
        for (let e = 0; e < sc; e++) {
          const first = dv.getUint32(stsc.s + 8 + e * 12) - 1, per = dv.getUint32(stsc.s + 12 + e * 12);
          const last = e + 1 < sc ? dv.getUint32(stsc.s + 20 + e * 12) - 1 : nch;
          for (let ch = first; ch < last && k < n; ch++) { let o = chunkOff(ch); for (let j = 0; j < per && k < n; j++, k++) { off[k] = o; o += size(k); } }
        } }
      // Décalage d'édition simple : la première image affichée commence à 0
      let minCts = Infinity; for (let i = 0; i < n; i++) if (cts[i] < minCts) minCts = cts[i];
      const us = v => Math.round(v * 1e6 / timescale), samples = [];
      let end = 0;
      for (let i = 0; i < n; i++) {
        const c = us(cts[i] - minCts), d = Math.max(1, us(dur[i]));
        samples.push({ off: off[i], size: size(i), cts: c, dur: d, key: !!keys[i] });
        end = Math.max(end, c + d);
      }
      if (!samples.length || !samples[0].key) return null;
      const config = { codec, codedWidth: width, codedHeight: height, ...(description ? { description } : {}) };
      return { config, samples, duration: end, width, height };
    }
    return null;
  };

  // ---------- Lecture en boucle, image exacte à l'instant t ----------
  class VideoLoop {
    static async open(buf) {
      const info = AV.demuxMp4(buf);
      if (!info || typeof VideoDecoder !== 'function') return null;
      const sup = await VideoDecoder.isConfigSupported(info.config).catch(() => null);
      if (!sup || !sup.supported) return null;
      return new VideoLoop(new Uint8Array(buf), info);
    }
    constructor(u8, info) {
      this.u8 = u8; this.info = info; this.dur = info.duration; this.frames = []; this.frame = null;
      this.w = info.width; this.h = info.height; this.err = null;
      this.restart();
    }
    restart() {
      if (this.dec) try { this.dec.close(); } catch { /* déjà fermé */ }
      for (const f of this.frames) f.close();
      this.frames = []; this.next = 0; this.done = false; this.lastT = -1;
      this.dec = new VideoDecoder({
        output: f => { this.frames.push(f); this.frames.sort((a, b) => a.timestamp - b.timestamp); if (this.wake) this.wake(); },
        error: e => { this.err = e; if (this.wake) this.wake(); },
      });
      this.dec.ondequeue = () => { if (this.wake) this.wake(); };
      this.dec.configure(this.info.config);
    }
    feed(k) {
      const S = this.info.samples;
      for (let i = 0; i < k && this.next < S.length; i++, this.next++) {
        const s = S[this.next];
        this.dec.decode(new EncodedVideoChunk({ type: s.key ? 'key' : 'delta', timestamp: s.cts, duration: s.dur, data: this.u8.subarray(s.off, s.off + s.size) }));
      }
    }
    // Prépare this.frame pour l'instant t (secondes).
    async seek(t) {
      const vt = Math.round((((t * 1e6) % this.dur) + this.dur) % this.dur);
      if (vt < this.lastT) this.restart();              // retour au début de la boucle
      this.lastT = vt;
      for (let guard = 0; guard < 100000; guard++) {
        if (this.err) throw this.err;
        // On s'arrête dès qu'une image postérieure à vt est décodée (l'image affichée est alors connue).
        if (this.frames.some(f => f.timestamp > vt) || this.done) break;
        if (this.next < this.info.samples.length) {
          while (this.dec.decodeQueueSize < 3 && this.next < this.info.samples.length) this.feed(1);
          await new Promise(r => { this.wake = r; setTimeout(r, 30); });   // une image décodée ou une place libérée
        } else { await this.dec.flush(); this.done = true; }
      }
      // Image affichée : la dernière dont l'horodatage est ≤ vt ; les plus anciennes sont libérées.
      let k = -1;
      for (let i = 0; i < this.frames.length; i++) if (this.frames[i].timestamp <= vt) k = i;
      if (k < 0) k = 0;
      for (let i = 0; i < k; i++) this.frames[i].close();
      this.frames = this.frames.slice(Math.max(0, k));
      const f = this.frames[0];
      if (f) { this.frame = f; this.w = f.displayWidth; this.h = f.displayHeight; }
      return this.frame;
    }
    close() {
      try { this.dec.close(); } catch { /* déjà fermé */ }
      for (const f of this.frames) f.close();
      this.frames = []; this.frame = null;
    }
  }
  AV.VideoLoop = VideoLoop;
}
