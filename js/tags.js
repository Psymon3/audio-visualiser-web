// Lecture des métadonnées d'un fichier audio : titre, artiste, album, année et pochette.
// Formats : ID3v2.2/2.3/2.4 et ID3v1 (MP3, et WAV/AIFF avec un bloc ID3), MP4/M4A (ilst),
// FLAC (VORBIS_COMMENT, PICTURE), Ogg Vorbis/Opus (commentaires, METADATA_BLOCK_PICTURE),
// WAV (LIST INFO) et AIFF (NAME, AUTH). Tout est lu localement dans l'ArrayBuffer du fichier.
window.AV = window.AV || {};
{
  const dec = enc => { try { return new TextDecoder(enc); } catch { return new TextDecoder('utf-8'); } };
  const UTF8 = dec('utf-8'), LATIN1 = dec('iso-8859-1'), U16LE = dec('utf-16le'), U16BE = dec('utf-16be');
  const str = (u8, a, b) => LATIN1.decode(u8.subarray(a, b));
  const clean = s => (s || '').replace(/\0+$/g, '').replace(/\0/g, ' / ').trim();
  const sniff = u8 => u8[0] === 0x89 && u8[1] === 0x50 ? 'image/png' : u8[0] === 0xff && u8[1] === 0xd8 ? 'image/jpeg'
    : str(u8, 8, 12) === 'WEBP' ? 'image/webp' : str(u8, 0, 3) === 'GIF' ? 'image/gif' : '';

  // ---------- ID3v2 ----------
  const synch = (u8, i) => (u8[i] & 127) << 21 | (u8[i + 1] & 127) << 14 | (u8[i + 2] & 127) << 7 | (u8[i + 3] & 127);
  const be32 = (u8, i) => (u8[i] << 24 | u8[i + 1] << 16 | u8[i + 2] << 8 | u8[i + 3]) >>> 0;
  const le32 = (u8, i) => (u8[i] | u8[i + 1] << 8 | u8[i + 2] << 16 | u8[i + 3] << 24) >>> 0;
  function unsync(u8) {                         // 0xFF 0x00 → 0xFF
    const out = new Uint8Array(u8.length);
    let n = 0;
    for (let i = 0; i < u8.length; i++) { out[n++] = u8[i]; if (u8[i] === 0xff && u8[i + 1] === 0) i++; }
    return out.subarray(0, n);
  }
  // Texte ID3 : premier octet = encodage (0 latin-1, 1 UTF-16 avec BOM, 2 UTF-16BE, 3 UTF-8).
  function id3Text(d, enc) {
    if (enc === 1) {
      if (d[0] === 0xfe && d[1] === 0xff) return U16BE.decode(d.subarray(2));
      if (d[0] === 0xff && d[1] === 0xfe) return U16LE.decode(d.subarray(2));
      return U16LE.decode(d);
    }
    return (enc === 2 ? U16BE : enc === 3 ? UTF8 : LATIN1).decode(d);
  }
  // Fin d'une chaîne terminée par zéro (deux zéros alignés en UTF-16).
  function zEnd(d, i, wide) {
    if (!wide) { while (i < d.length && d[i]) i++; return i; }
    while (i + 1 < d.length && (d[i] || d[i + 1])) i += 2;
    return i;
  }
  function readID3v2(u8, at, out) {
    if (str(u8, at, at + 3) !== 'ID3') return false;
    const ver = u8[at + 3], flags = u8[at + 5], size = synch(u8, at + 6);
    if (ver < 2 || ver > 4) return false;
    let tag = u8.subarray(at + 10, Math.min(u8.length, at + 10 + size));
    if (flags & 0x80 && ver < 4) tag = unsync(tag);
    let p = 0;
    if (flags & 0x40 && ver > 2) p = ver === 4 ? synch(tag, 0) : be32(tag, 0) + 4;   // en-tête étendu
    const idLen = ver === 2 ? 3 : 4, hLen = ver === 2 ? 6 : 10, pics = [];
    while (p + hLen <= tag.length) {
      const id = str(tag, p, p + idLen);
      if (!/^[A-Z0-9]+$/.test(id)) break;                                            // remplissage
      const sz = ver === 2 ? tag[p + 3] << 16 | tag[p + 4] << 8 | tag[p + 5] : ver === 4 ? synch(tag, p + 4) : be32(tag, p + 4);
      const fl = ver === 2 ? 0 : tag[p + 9];
      let d = tag.subarray(p + hLen, Math.min(tag.length, p + hLen + sz));
      p += hLen + sz;
      if (ver === 4) {
        if (fl & 0x0c) continue;                                                     // compressé ou chiffré
        if (fl & 0x40) d = d.subarray(1);
        if (fl & 0x01) d = d.subarray(4);
        if (fl & 0x02) d = unsync(d);
      } else if (ver === 3 && tag[p - sz - 1] & 0xc0) continue;
      if (!d.length) continue;
      const key = { TIT2: 'title', TT2: 'title', TPE1: 'artist', TP1: 'artist', TALB: 'album', TAL: 'album',
        TYER: 'year', TYE: 'year', TDRC: 'year', TPE2: 'albumArtist', TP2: 'albumArtist' }[id];
      if (key) { if (!out[key]) out[key] = clean(id3Text(d.subarray(1), d[0])); continue; }
      if (id === 'APIC' || id === 'PIC') {
        const enc = d[0], wide = enc === 1 || enc === 2;
        let i = 1, mime;
        if (id === 'PIC') { mime = 'image/' + str(d, 1, 4).toLowerCase().replace('jpg', 'jpeg'); i = 4; }
        else { const e = zEnd(d, 1, false); mime = str(d, 1, e).toLowerCase(); i = e + 1; }
        const type = d[i]; i = zEnd(d, i + 1, wide) + (wide ? 2 : 1);
        const data = d.subarray(i);
        if (data.length > 64) pics.push({ type, mime: sniff(data) || (mime.includes('/') ? mime : 'image/' + mime), data });
      }
    }
    const pic = pics.find(x => x.type === 3) || pics[0];
    if (pic && !out.picture) out.picture = pic;
    return true;
  }
  function readID3v1(u8, out) {
    const i = u8.length - 128;
    if (i < 0 || str(u8, i, i + 3) !== 'TAG') return;
    const f = (a, n) => clean(str(u8, i + a, i + a + n)).replace(/\s+$/, '');
    if (!out.title) out.title = f(3, 30);
    if (!out.artist) out.artist = f(33, 30);
    if (!out.album) out.album = f(63, 30);
    if (!out.year) out.year = f(93, 4);
  }

  // ---------- Commentaires Vorbis (FLAC, Ogg) ----------
  function readVorbis(d, out) {
    let i = 0;
    const vl = le32(d, i); i += 4 + vl;
    const n = le32(d, i); i += 4;
    for (let k = 0; k < n && i + 4 <= d.length; k++) {
      const l = le32(d, i); i += 4;
      const s = UTF8.decode(d.subarray(i, i + l)); i += l;
      const eq = s.indexOf('='); if (eq < 1) continue;
      const key = s.slice(0, eq).toUpperCase(), val = s.slice(eq + 1).trim();
      const map = { TITLE: 'title', ARTIST: 'artist', ALBUM: 'album', DATE: 'year', ALBUMARTIST: 'albumArtist' }[key];
      if (map && val && !out[map]) out[map] = val;
      if (key === 'METADATA_BLOCK_PICTURE' && !out.picture) {
        try {
          const bin = atob(val.replace(/\s+/g, '')), b = new Uint8Array(bin.length);
          for (let j = 0; j < bin.length; j++) b[j] = bin.charCodeAt(j);
          readFlacPicture(b, out);
        } catch { /* image abîmée */ }
      }
    }
  }
  function readFlacPicture(d, out) {
    let i = 0;
    const type = be32(d, i); i += 4;
    const ml = be32(d, i), mime = str(d, i + 4, i + 4 + ml); i += 4 + ml;
    const dl = be32(d, i); i += 4 + dl + 16;
    const len = be32(d, i); i += 4;
    const data = d.subarray(i, i + len);
    if (data.length > 64 && (!out.picture || (type === 3 && out.picture.type !== 3))) out.picture = { type, mime: sniff(data) || mime, data };
  }
  function readFlac(u8, at, out) {
    let i = at + 4;
    while (i + 4 <= u8.length) {
      const h = u8[i], type = h & 127, len = u8[i + 1] << 16 | u8[i + 2] << 8 | u8[i + 3];
      const d = u8.subarray(i + 4, i + 4 + len);
      if (type === 4) readVorbis(d, out);
      else if (type === 6) readFlacPicture(d, out);
      i += 4 + len;
      if (h & 128) break;
    }
  }
  // Ogg : on recompose le paquet de commentaires (2e paquet du premier flux), qui peut couvrir plusieurs pages.
  function readOgg(u8, out) {
    let i = 0, serial = -1, cur = [], n = 0;
    const packets = [];
    while (i + 27 <= u8.length && packets.length < 2 && i < 64 * 1048576) {
      if (str(u8, i, i + 4) !== 'OggS') break;
      const ser = le32(u8, i + 14), ns = u8[i + 26];
      let p = i + 27 + ns;
      for (let s = 0; s < ns; s++) {
        const l = u8[i + 27 + s];
        if (serial < 0) serial = ser;
        if (ser === serial) { cur.push(u8.subarray(p, p + l)); n += l; if (l < 255) { packets.push(cur); cur = []; n = 0; } }
        p += l;
        if (packets.length >= 2) break;
      }
      i = p;
    }
    const pk = packets[1]; if (!pk) return;
    const d = new Uint8Array(pk.reduce((a, b) => a + b.length, 0));
    let o = 0; for (const b of pk) { d.set(b, o); o += b.length; }
    if (d[0] === 3 && str(d, 1, 7) === 'vorbis') readVorbis(d.subarray(7), out);
    else if (str(d, 0, 8) === 'OpusTags') readVorbis(d.subarray(8), out);
  }

  // ---------- MP4 / M4A ----------
  function readMp4(u8, out) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    const walk = (a, b, depth) => {
      let i = a;
      while (i + 8 <= b) {
        let size = dv.getUint32(i), h = 8;
        const type = str(u8, i + 4, i + 8);
        if (size === 1) { size = dv.getUint32(i + 8) * 2 ** 32 + dv.getUint32(i + 12); h = 16; }
        else if (size === 0) size = b - i;
        if (size < h || i + size > b) break;
        const s = i + h, e = i + size;
        if (type === 'moov' || type === 'udta' || type === 'ilst') walk(s, e, depth + 1);
        else if (type === 'meta') walk(str(u8, s + 4, s + 8) === 'hdlr' ? s : s + 4, e, depth + 1);
        else if (depth >= 2) item(type, s, e);
        i = e;
      }
    };
    const item = (type, a, b) => {
      for (let i = a; i + 16 <= b;) {                 // atome 'data' : type (1 = UTF-8, 13 = JPEG, 14 = PNG), langue, valeur
        const size = dv.getUint32(i);
        if (size < 16 || i + size > b) break;
        if (str(u8, i + 4, i + 8) === 'data') {
          const kind = dv.getUint32(i + 8) & 0xffffff, d = u8.subarray(i + 16, i + size);
          const key = { '\xa9nam': 'title', '\xa9ART': 'artist', '\xa9alb': 'album', '\xa9day': 'year', aART: 'albumArtist' }[type];
          if (key && !out[key]) out[key] = clean(UTF8.decode(d));
          if (type === 'covr' && !out.picture && d.length > 64) out.picture = { type: 3, mime: sniff(d) || (kind === 14 ? 'image/png' : 'image/jpeg'), data: d };
        }
        i += size;
      }
    };
    walk(0, u8.length, 0);
  }

  // ---------- WAV / AIFF ----------
  function readRiff(u8, out, big) {
    const len = (i) => big ? be32(u8, i) : le32(u8, i);
    for (let i = 12; i + 8 <= u8.length;) {
      const id = str(u8, i, i + 4), sz = len(i + 4), s = i + 8, e = Math.min(u8.length, s + sz);
      if (id === 'id3 ' || id === 'ID3 ') readID3v2(u8, s, out);
      else if (!big && id === 'LIST' && str(u8, s, s + 4) === 'INFO') {
        for (let j = s + 4; j + 8 <= e;) {
          const sid = str(u8, j, j + 4), l = le32(u8, j + 4);
          const key = { INAM: 'title', IART: 'artist', IPRD: 'album', ICRD: 'year' }[sid];
          if (key && !out[key]) out[key] = clean(UTF8.decode(u8.subarray(j + 8, j + 8 + l)));
          j += 8 + l + (l & 1);
        }
      } else if (big && (id === 'NAME' || id === 'AUTH')) {
        const key = id === 'NAME' ? 'title' : 'artist';
        if (!out[key]) out[key] = clean(LATIN1.decode(u8.subarray(s, e)));
      }
      i = s + sz + (sz & 1);
    }
  }

  // Renvoie { title, artist, album, year, picture: { mime, data: Uint8Array } } (champs absents si inconnus).
  // À appeler avant decodeAudioData, qui détache l'ArrayBuffer.
  AV.readTags = buf => {
    const u8 = new Uint8Array(buf), out = {};
    try {
      let at = 0;
      while (str(u8, at, at + 3) === 'ID3') {       // un ou plusieurs blocs ID3v2 en tête (MP3, parfois FLAC)
        readID3v2(u8, at, out);
        at += 10 + synch(u8, at + 6) + (u8[at + 5] & 0x10 ? 10 : 0);
      }
      const magic = str(u8, at, at + 4);
      if (magic === 'fLaC') readFlac(u8, at, out);
      else if (magic === 'OggS') readOgg(u8, out);
      else if (magic === 'RIFF' && str(u8, 8, 12) === 'WAVE') readRiff(u8, out, false);
      else if (magic === 'FORM' && /^AIF[FC]$/.test(str(u8, 8, 12))) readRiff(u8, out, true);
      else if (str(u8, 4, 8) === 'ftyp') readMp4(u8, out);
      readID3v1(u8, out);
    } catch { /* métadonnées abîmées : on garde ce qui a été lu */ }
    if (!out.artist && out.albumArtist) out.artist = out.albumArtist;
    for (const k of ['title', 'artist', 'album', 'year']) if (!out[k]) delete out[k];
    if (out.picture) out.picture = { mime: out.picture.mime, data: out.picture.data.slice() };   // copie détachée du fichier
    delete out.albumArtist;
    return out;
  };
}
