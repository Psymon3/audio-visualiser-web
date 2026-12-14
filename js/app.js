// Interface : paramètres, chargement audio, lecture, prévisualisation, export.
{
  const $ = s => document.querySelector(s);
  const STORE = 'av-params-v1';

  const PALETTES = [
    { n: 'Braise', c: ['#ff5a36', '#ffb03a', '#ffe9b0'], bg: '#140906' },
    { n: 'Lagon', c: ['#00d6c3', '#2f7bff', '#bdf3ff'], bg: '#03131a' },
    { n: 'Aurore', c: ['#6dff9e', '#27c8ff', '#d08bff'], bg: '#060914' },
    { n: 'Fuchsia', c: ['#ff2e88', '#ff9a3c', '#fff1d6'], bg: '#12040c' },
    { n: 'Mono', c: ['#ffffff', '#bfbfbf', '#7a7a7a'], bg: '#000000' },
    { n: 'Papier', c: ['#1d1d1d', '#e2412b', '#1f5fbf'], bg: '#f1ede4' },
  ];
  const STYLES = [
    ['barres', 'Barres', '<rect x="3" y="12" width="3" height="9" rx="1"/><rect x="8.5" y="6" width="3" height="15" rx="1"/><rect x="14" y="9" width="3" height="12" rx="1"/><rect x="19.5" y="3" width="3" height="18" rx="1"/>'],
    ['ondes', 'Ondes', '<path d="M2 12c2-7 4-7 6 0s4 7 6 0 4-7 6 0 2 4 2 4" fill="none" stroke="currentColor" stroke-width="2"/>'],
    ['cercles', 'Cercles', '<circle cx="12" cy="12" r="5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4M4.2 4.2l2.8 2.8M17 17l2.8 2.8M4.2 19.8 7 17M17 7l2.8-2.8" stroke="currentColor" stroke-width="2"/>'],
    ['lignes', 'Lignes', '<path d="M2 20h20M3 15c4 0 5-5 9-5s5 5 9 5M5 10c3 0 4-4 7-4s4 4 7 4" fill="none" stroke="currentColor" stroke-width="2"/>'],
    ['fractales', 'Fractales', '<path d="M12 22V13M12 13l-5-5M12 13l5-5M7 8 4 7M7 8l-1-4M17 8l3-1M17 8l1-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'],
    ['psyche', 'Psyché', '<circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2c3 4 3 6 0 7-3-1-3-3 0-7zM12 22c-3-4-3-6 0-7 3 1 3 3 0 7zM2 12c4-3 6-3 7 0-1 3-3 3-7 0zM22 12c-4 3-6 3-7 0 1-3 3-3 7 0z" fill="none" stroke="currentColor" stroke-width="1.6"/>'],
    ['spectro', 'Spectro', '<rect x="2" y="4" width="20" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5 16h3M9 13h3M13 9h3M17 12h2M5 12h2M9 9h2M13 15h4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'],
    ['lissajous', 'Lissajous', '<path d="M12 3c5 0 8 4 4 9s-9 9-11 6 3-9 7-12 8-3 7 1-6 10-9 11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'],
    ['blob', 'Blob', '<path d="M12 3c3 0 4 2 6 3s3 4 2 7-2 5-5 6-6 1-8-1-4-5-3-8 3-4 4-5 2-2 4-2z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3"/>'],
    ['flux', 'Particules', '<path d="M3 8c4-3 7 3 11 0s5-2 7-1M3 14c4-3 7 3 11 0s5-2 7-1" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="2 3"/><circle cx="6" cy="19" r="1.3"/><circle cx="18" cy="4" r="1.3"/>'],
  ];
  // clé, libellé, min, max, pas, défaut
  const SLIDERS = [
    ['sens', 'Sensibilité', 0.3, 3, 0.05, 1.2],
    ['smooth', 'Lissage', 0, 0.95, 0.01, 0.6],
    ['react', 'Réaction aux basses', 0, 2, 0.05, 1],
    ['count', 'Densité', 16, 192, 4, 72],
    ['thick', 'Épaisseur', 0.5, 4, 0.1, 1.5],
    ['glow', 'Lueur', 0, 2, 0.05, 0.7],
    ['spin', 'Rotation', -1, 1, 0.05, 0.15],
    ['sym', 'Branches', 3, 12, 1, 6],
  ];
  const BG_SLIDERS = [['bgMotion', 'Mouvement de l\'image de fond', 0, 1, 0.05, 0.5]];
  const COVER_SLIDERS = [['coverSize', 'Taille de l\'image', 0.5, 1.6, 0.05, 1]];
  const FX_SLIDERS = [
    ['fxShake', 'Secousse', 0, 1, 0.05, 0],
    ['fxZoom', 'Zoom pulsé', 0, 1, 0.05, 0],
    ['fxFlash', 'Éclair', 0, 1, 0.05, 0],
    ['fxChroma', 'Aberration chromatique', 0, 1, 0.05, 0],
    ['fxGrain', 'Grain', 0, 1, 0.05, 0],
    ['fxVignette', 'Vignette', 0, 1, 0.05, 0],
    ['fxScan', 'Lignes de balayage', 0, 1, 0.05, 0],
  ];
  const TEXT_SLIDERS = [['textReact', 'Réaction du texte au son', 0, 1, 0.05, 0]];
  const LYR_SLIDERS = [['lyrSize', 'Taille des paroles', 0.5, 2, 0.05, 1], ['lyrOffset', 'Décalage des paroles', -5, 5, 0.1, 0]];
  const EXPORT_SLIDERS = [['fadeIn', 'Fondu d\'entrée', 0, 5, 0.1, 0], ['fadeOut', 'Fondu de sortie', 0, 5, 0.1, 0]];
  const SEQ_SLIDERS = [['seqEvery', 'Intervalle', 4, 60, 1, 16], ['seqFade', 'Durée du fondu', 0.3, 6, 0.1, 2]];
  const ALL_SLIDERS = SLIDERS.concat(BG_SLIDERS, COVER_SLIDERS, FX_SLIDERS, TEXT_SLIDERS, LYR_SLIDERS, EXPORT_SLIDERS, SEQ_SLIDERS);
  const SHAPE_SLIDERS = [
    ['shapeEvery', 'Intervalle entre deux retours', 2, 30, 0.5, 8],
    ['shapeHold', 'Durée sur la forme', 0.5, 10, 0.1, 2.5],
    ['shapeTrans', 'Durée de la transition', 0.2, 3, 0.1, 0.8],
    ['shapeSize', 'Taille de la forme', 0.5, 1.6, 0.05, 1],
  ];
  // Styles qui savent prendre la forme d'un SVG importé
  const SHAPE_STYLES = ['barres', 'ondes', 'cercles', 'lignes', 'fractales', 'psyche', 'spectro', 'lissajous', 'blob', 'flux'];
  const SECONDS = ['shapeEvery', 'shapeHold', 'shapeTrans', 'fadeIn', 'fadeOut', 'lyrOffset', 'seqEvery', 'seqFade'];
  // Formats d'image : clé, libellé, rapport largeur:hauteur. La définition fixe le petit côté.
  const FORMATS = [
    ['169', 'Paysage 16:9', 16, 9],
    ['916', 'Vertical 9:16', 9, 16],
    ['story', 'Story', 9, 16],
    ['11', 'Carré 1:1', 1, 1],
    ['45', 'Portrait 4:5', 4, 5],
    ['43', 'Classique 4:3', 4, 3],
    ['219', 'Cinéma 21:9', 64, 27],
    ['custom', 'Libre', 0, 0],
  ];
  // Limites de l'encodeur H.264 : dimensions paires, côté de 144 à 4096 px,
  // au plus 36 864 macroblocs de 16×16 par image (niveau 5.1/5.2, soit la 4K DCI).
  const MIN_SIDE = 144, MAX_SIDE = 4096, MAX_MB = 36864;
  const even = v => Math.max(2, Math.round(v / 2) * 2);
  function legalSize(w, h) {
    w = Math.max(1, +w || 0); h = Math.max(1, +h || 0);
    let k = Math.min(1, MAX_SIDE / w, MAX_SIDE / h);
    k = Math.max(k, MIN_SIDE / Math.min(w, h));
    w *= k; h *= k;
    if (w * h > MAX_MB * 256) { const r = Math.sqrt(MAX_MB * 256 / (w * h)); w *= r; h *= r; }
    w = Math.min(MAX_SIDE, Math.max(MIN_SIDE, even(w))); h = Math.min(MAX_SIDE, Math.max(MIN_SIDE, even(h)));
    while (Math.ceil(w / 16) * Math.ceil(h / 16) > MAX_MB) { if (w >= h) w -= 2; else h -= 2; }
    return [w, h];
  }
  function presetSize(fmt, scale) {
    const f = FORMATS.find(x => x[0] === fmt);
    if (!f || !f[2]) return null;
    const s = +scale || 1080, [, , rw, rh] = f;
    return legalSize(rw >= rh ? s * rw / rh : s, rw >= rh ? s : s * rh / rw);
  }
  const dims = () => P.res.split('x').map(Number);
  const DEF = {
    style: 'barres', pal: 0, c1: '#ff5a36', c2: '#ffb03a', c3: '#ffe9b0', bg: '#140906', bgMode: 'grad',
    mirror: false, title: '', sub: '', textPos: 'bl', progress: true,
    res: '1920x1080', fmt: '169', scale: '1080', fps: '30', q: 'high', range: 'all', cutA: 0, cutB: 30,
    shapeMode: 'cycle', refCols: null, refCombo: 0, refThumb: '',
    coverShape: 'circle', font: 'Sora', textColor: 'auto', lyrPos: 'bottom',
    codec: 'avc', mblur: '1', toDisk: false,
    seqMode: 'off', seqOrder: 'list', seqStyles: STYLES.map(x => x[0]),
  };
  ALL_SLIDERS.concat(SHAPE_SLIDERS).forEach(s => { DEF[s[0]] = s[5]; });
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORE)) || {}; } catch { /* stockage indisponible */ }
  const P = AV.P = Object.assign({}, DEF, saved);
  if (!saved.fmt && saved.res) {                // anciens réglages : retrouver le format correspondant
    const hit = FORMATS.flatMap(f => ['720', '1080', '1440', '2160'].map(sc => [f[0], sc]))
      .find(([f, sc]) => f !== 'story' && String(presetSize(f, sc)) === saved.res.replace('x', ','));
    if (hit) [P.fmt, P.scale] = hit; else P.fmt = 'custom';
  }
  { const [w, h] = legalSize(...P.res.split('x')); P.res = `${w}x${h}`; }
  if (/^\d+$/.test(P.range)) { P.cutA = 0; P.cutB = +P.range; P.range = 'cut'; }   // anciens choix 15 / 30 / 60 s
  const persist = () => { try { localStorage.setItem(STORE, JSON.stringify(P)); } catch { /* ignoré */ } };

  const screen = $('#screen');
  let booted = false;
  // ---------- Construction de l'interface ----------
  $('#styles').innerHTML = STYLES.map(([k, l, ico]) =>
    `<button type="button" data-style="${k}" aria-pressed="false"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ico}</svg>${l}</button>`).join('');
  $('#palettes').innerHTML = PALETTES.map((p, i) =>
    `<button type="button" data-pal="${i}" title="${p.n}" aria-label="Palette ${p.n}" aria-pressed="false" style="background:${p.bg}">${p.c.map(c => `<span style="background:${c}"></span>`).join('')}</button>`).join('');
  const sliderHTML = list => list.map(([k, l, mn, mx, st]) =>
    `<label class="field"><span>${l}</span><output id="o-${k}"></output><input type="range" data-k="${k}" min="${mn}" max="${mx}" step="${st}"></label>`).join('');
  $('#sliders').innerHTML = sliderHTML(SLIDERS);
  $('#formats').innerHTML = FORMATS.map(([k, l, rw, rh]) => {
    const iw = rw ? Math.round(22 * Math.min(1, rw / rh)) : 18, ih = rw ? Math.round(22 * Math.min(1, rh / rw)) : 18;
    return `<button type="button" data-fmt="${k}" aria-pressed="false"><i style="width:${iw}px;height:${ih}px${rw ? '' : ';border-style:dashed'}"></i>${l}<small></small></button>`;
  }).join('');
  $('#shapesliders').innerHTML = sliderHTML(SHAPE_SLIDERS);
  $('#bgsliders').innerHTML = sliderHTML(BG_SLIDERS);
  $('#coversliders').innerHTML = sliderHTML(COVER_SLIDERS);
  $('#fxsliders').innerHTML = sliderHTML(FX_SLIDERS);
  $('#textsliders').innerHTML = sliderHTML(TEXT_SLIDERS);
  $('#lyrsliders').innerHTML = sliderHTML(LYR_SLIDERS);
  $('#exportsliders').innerHTML = sliderHTML(EXPORT_SLIDERS);
  $('#seqsliders').innerHTML = sliderHTML(SEQ_SLIDERS);
  $('#seqpick').innerHTML = STYLES.map(([k, l]) => `<button type="button" data-seq="${k}" aria-pressed="false">${l}</button>`).join('');
  if (!Array.isArray(P.seqStyles)) P.seqStyles = STYLES.map(x => x[0]);
  $('#fontsel').innerHTML = AV.FONTS.map(f => `<option value="${f}" style="font-family:'${f}'">${f}</option>`).join('');

  const fmtVal = (k, v) => k === 'count' || k === 'sym' ? String(v)
    : k === 'lyrOffset' ? `${+v > 0 ? '+' : ''}${(+v).toFixed(1)} s`
    : k === 'fadeIn' || k === 'fadeOut' ? (+v ? `${(+v).toFixed(1)} s` : 'aucun')
    : SECONDS.includes(k) ? `${(+v).toFixed(1)} s` : (+v).toFixed(2);
  function syncUI() {
    document.querySelectorAll('[data-k]').forEach(el => {
      const k = el.dataset.k;
      if (el.type === 'checkbox') el.checked = !!P[k]; else el.value = P[k];
      const o = document.getElementById('o-' + k); if (o) o.textContent = fmtVal(k, P[k]);
    });
    document.querySelectorAll('[data-style]').forEach(b => b.setAttribute('aria-pressed', b.dataset.style === P.style));
    document.querySelectorAll('[data-pal]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.pal === P.pal));
    if (P.fmt !== 'custom') { const sz = presetSize(P.fmt, P.scale); if (sz) P.res = `${sz[0]}x${sz[1]}`; }
    const [w, h] = dims();
    document.querySelectorAll('[data-fmt]').forEach(b => {
      b.setAttribute('aria-pressed', b.dataset.fmt === P.fmt);
      const sz = b.dataset.fmt === 'custom' ? [w, h] : presetSize(b.dataset.fmt, P.scale);
      b.querySelector('small').textContent = b.dataset.fmt === 'custom' && P.fmt !== 'custom' ? 'L × H' : `${sz[0]}×${sz[1]}`;
    });
    if (document.activeElement !== $('#fw')) $('#fw').value = w;
    if (document.activeElement !== $('#fh')) $('#fh').value = h;
    if (!fmtNote) {
      const g = (a, b) => (b ? g(b, a % b) : a), d = g(w, h);
      fmtNote = `Rapport ${Math.max(w, h) / d > 32 ? (w >= h ? `${(w / h).toFixed(2).replace('.', ',')}:1` : `1:${(h / w).toFixed(2).replace('.', ',')}`) : `${w / d}:${h / d}`}` + (P.fmt === 'story' ? ', texte remonté hors des zones couvertes par l\'interface (Instagram, TikTok).' : '.');
    }
    $('#fmthint').textContent = fmtNote; $('#fmthint').classList.toggle('warn', fmtWarn);
    syncMedia(); syncCut(); syncExtras();
    $('#rate').textContent = `${w}×${h}, ${P.fps} img/s, environ ${(AV.bitrateFor(w, h, +P.fps, P.q, P.codec) / 1e6).toFixed(1)} Mb/s` +
      (+P.mblur > 1 ? `, flou de mouvement : rendu ${P.mblur} fois plus long.` : '.');
    fit();
  }

  // ---------- Format d'image ----------
  let fmtNote = '', fmtWarn = false;
  $('#formats').addEventListener('click', e => {
    const b = e.target.closest('[data-fmt]'); if (!b) return;
    P.fmt = b.dataset.fmt; fmtNote = ''; fmtWarn = false; persist(); syncUI();
  });
  function setCustom(w, h, quiet) {
    const [lw, lh] = legalSize(w, h);
    fmtWarn = !quiet && lw !== Math.round(+w) || lh !== Math.round(+h);
    fmtNote = fmtWarn ? `Ajusté à ${lw}×${lh} : l'encodeur H.264 veut des dimensions paires, de ${MIN_SIDE} à ${MAX_SIDE} px, et au plus environ 9,4 millions de pixels.` : '';
    P.fmt = 'custom'; P.res = `${lw}x${lh}`;
    persist(); syncUI();
  }
  ['#fw', '#fh'].forEach(id => {
    $(id).addEventListener('change', () => setCustom($('#fw').value, $('#fh').value));
    $(id).addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
  });
  $('#fswap').addEventListener('click', () => {
    const [w, h] = dims();
    const f = FORMATS.find(x => x[0] === P.fmt), twin = f && f[2] && FORMATS.find(x => x[2] === f[3] && x[3] === f[2] && x[0] !== 'story');
    if (twin) { P.fmt = twin[0]; fmtNote = ''; fmtWarn = false; persist(); syncUI(); } else setCustom(h, w);
  });

  document.addEventListener('input', e => {
    const el = e.target, k = el.dataset && el.dataset.k;
    if (!k) return;
    if (k === 'scale') { fmtNote = ''; fmtWarn = false; if (P.fmt === 'custom') { const [w, h] = dims(), m = Math.min(w, h); P.scale = el.value; setCustom(w * +el.value / m, h * +el.value / m, true); return; } }
    P[k] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value;
    if (['c1', 'c2', 'c3', 'bg'].includes(k)) P.pal = -1;
    persist(); syncUI();
  });
  $('#styles').addEventListener('click', e => {
    const b = e.target.closest('[data-style]'); if (!b) return;
    P.style = b.dataset.style; A.reset(); persist(); syncUI();
  });
  $('#palettes').addEventListener('click', e => {
    const b = e.target.closest('[data-pal]'); if (!b) return;
    const p = PALETTES[+b.dataset.pal];
    Object.assign(P, { pal: +b.dataset.pal, c1: p.c[0], c2: p.c[1], c3: p.c[2], bg: p.bg });
    persist(); syncUI();
  });
  $('#bgfile').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try { AV.bgImage = await createImageBitmap(f); P.bgMode = 'image'; persist(); syncUI(); }
    catch { status('Image illisible.', true); }
  });

  // ---------- Image de référence (palette) ----------
  function applyRef() {
    if (!P.refCols) return;
    const p = AV.paletteFrom(P.refCols, P.refCombo);
    Object.assign(P, { pal: -1, c1: p.c[0], c2: p.c[1], c3: p.c[2], bg: p.bg });
    persist(); syncUI();
  }
  $('#reffile').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const img = await createImageBitmap(f);
      P.refCols = AV.extractColors(img); P.refCombo = 0;
      const t = document.createElement('canvas'), s = 112 / Math.max(img.width, img.height);
      t.width = Math.max(1, Math.round(img.width * s)); t.height = Math.max(1, Math.round(img.height * s));
      t.getContext('2d').drawImage(img, 0, 0, t.width, t.height);
      P.refThumb = t.toDataURL('image/jpeg', 0.8);
      applyRef(); status('');
    } catch { status('Image de référence illisible.', true); }
    e.target.value = '';
  });
  $('#refnext').addEventListener('click', () => { P.refCombo = (P.refCombo || 0) + 1; applyRef(); });
  $('#refapply').addEventListener('click', applyRef);

  // ---------- Forme SVG ----------
  const SHAPE_STORE = 'av-shape-v1';
  let shapeName = '';
  try {
    const o = JSON.parse(localStorage.getItem(SHAPE_STORE));
    if (o && o.pts) { AV.shape = AV.shapeFromJSON(o); shapeName = o.name || 'forme.svg'; }
  } catch { /* forme absente ou abîmée */ }
  function shapePath(sh) {
    let d = '';
    for (let i = 0; i < sh.n; i++) d += `${sh.brk[i] ? 'M' : 'L'}${sh.pts[i * 2].toFixed(3)} ${sh.pts[i * 2 + 1].toFixed(3)}`;
    return d;
  }
  async function loadSvg(f) {
    try {
      const raw = AV.parseSvg(await f.text());
      AV.shape = AV.prepShape(raw); shapeName = f.name;
      try { localStorage.setItem(SHAPE_STORE, JSON.stringify({ name: f.name, ...AV.shapeToJSON(raw) })); } catch { /* trop gros */ }
      if (P.shapeMode === 'off') P.shapeMode = 'cycle';
      if (!SHAPE_STYLES.includes(P.style)) { P.style = 'cercles'; A.reset(); }
      persist(); syncUI(); status('');
    } catch (err) { status(`SVG inutilisable : ${(err && err.message) || err}.`, true); }
  }
  $('#svgfile').addEventListener('change', e => { const f = e.target.files[0]; if (f) loadSvg(f); e.target.value = ''; });
  $('#shapeclear').addEventListener('click', () => {
    AV.shape = null; shapeName = '';
    try { localStorage.removeItem(SHAPE_STORE); } catch { /* ignoré */ }
    syncUI();
  });

  let shownShape = null;
  function syncMedia() {
    $('#refbox').classList.toggle('hide', !P.refCols);
    if (P.refCols) {
      $('#refthumb').src = P.refThumb || '';
      $('#refthumb').classList.toggle('hide', !P.refThumb);
      $('#refcols').innerHTML = P.refCols.map(o => `<span style="background:${o.hex};flex-grow:${(0.15 + o.w).toFixed(3)}"></span>`).join('');
    }
    $('#shapebox').classList.toggle('hide', !AV.shape);
    if (AV.shape && shownShape !== AV.shape) { shownShape = AV.shape; $('#shapeprev path').setAttribute('d', shapePath(AV.shape)); }
    $('#shapename').textContent = shapeName;
    const timed = !!AV.shape && (P.shapeMode === 'cycle' || P.shapeMode === 'bass');
    for (const k of ['shapeEvery', 'shapeHold', 'shapeTrans']) show(k, timed);
    show('shapeSize', !!AV.shape && P.shapeMode !== 'off');
    const desc = {
      barres: 'Les barres s\'alignent le long du contour.', ondes: 'L\'onde et le spectre s\'enroulent autour du contour.',
      cercles: 'Les rayons se posent sur le contour.', lignes: 'Le paysage devient un tunnel de formes emboîtées.',
      fractales: 'Les arbres poussent depuis le contour.', psyche: 'L\'anneau central prend la forme ; la rétroaction en fait un tunnel.',
      spectro: 'La forme sert de pochoir au spectrogramme.', lissajous: 'Le repère prend la forme et la figure épouse sa silhouette.',
      blob: 'Les contours du blob se posent sur la forme.', flux: 'Les particules dessinent la forme.',
    }[P.style] || '';
    const mode = { bass: 'Elle apparaît sur un coup de basse marqué, au plus une fois par intervalle.', cycle: 'Elle apparaît à intervalle régulier, puis s\'efface.', always: 'Elle reste en permanence.' }[P.shapeMode];
    $('#shapehint').textContent = !AV.shape
      ? 'Importez un SVG (logo, silhouette, pictogramme) : le visualiseur prendra sa forme de temps en temps.'
      : mode ? `${desc} ${mode}` : 'Forme désactivée.';
  }


  // ---------- Image centrale (pochette, logo) ----------
  const COVER_STORE = 'av-cover-v1';
  let coverName = '', coverURL = '';
  async function setCover(blobOrUrl, name, persistIt) {
    const src = typeof blobOrUrl === 'string' ? await (await fetch(blobOrUrl)).blob() : blobOrUrl;
    let img = await createImageBitmap(src);
    if (Math.max(img.width, img.height) > 1600) {        // on garde une copie raisonnable
      const s = 1600 / Math.max(img.width, img.height);
      img = await createImageBitmap(img, { resizeWidth: Math.round(img.width * s), resizeHeight: Math.round(img.height * s), resizeQuality: 'high' });
    }
    AV.cover = img; coverName = name;
    if (coverURL) URL.revokeObjectURL(coverURL);
    coverURL = URL.createObjectURL(src);
    if (!booted) return;
    if (persistIt) {
      try {
        const s = Math.min(1, 1024 / Math.max(img.width, img.height)), t = document.createElement('canvas');
        t.width = Math.round(img.width * s); t.height = Math.round(img.height * s);
        t.getContext('2d').drawImage(img, 0, 0, t.width, t.height);
        localStorage.setItem(COVER_STORE, JSON.stringify({ name, data: t.toDataURL('image/webp', 0.9) }));
      } catch { /* trop gros pour le stockage local : gardée pour cette session */ }
    }
    syncUI();
  }
  try { const o = JSON.parse(localStorage.getItem(COVER_STORE)); if (o && o.data) setCover(o.data, o.name, false).catch(() => {}); } catch { /* absente */ }
  $('#coverfile').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try { await setCover(f, f.name, true); status(''); } catch { status('Image centrale illisible.', true); }
    e.target.value = '';
  });
  $('#coverclear').addEventListener('click', () => {
    AV.cover = null; coverName = '';
    try { localStorage.removeItem(COVER_STORE); } catch { /* ignoré */ }
    syncUI();
  });

  // ---------- Paroles ----------
  const LYR_STORE = 'av-lyrics-v1';
  let lyrName = '';
  function setLyrics(text, name, persistIt) {
    AV.lyrics = AV.parseLyrics(text); lyrName = name;
    if (persistIt) try { localStorage.setItem(LYR_STORE, JSON.stringify({ name, text })); } catch { /* trop gros */ }
    if (P.lyrPos === 'none') P.lyrPos = 'bottom';
    if (booted) syncUI();
  }
  try { const o = JSON.parse(localStorage.getItem(LYR_STORE)); if (o && o.text) setLyrics(o.text, o.name, false); } catch { /* absentes */ }
  async function loadLyrics(f) {
    try { setLyrics(await f.text(), f.name, true); status(''); }
    catch (err) { status(`Paroles inutilisables : ${(err && err.message) || err}.`, true); }
  }
  $('#lyrfile').addEventListener('change', e => { const f = e.target.files[0]; if (f) loadLyrics(f); e.target.value = ''; });
  $('#lyrclear').addEventListener('click', () => {
    AV.lyrics = null; lyrName = '';
    try { localStorage.removeItem(LYR_STORE); } catch { /* ignoré */ }
    syncUI();
  });

  // ---------- Codecs ----------
  let codecOK = null;
  const diskOK = typeof window.showSaveFilePicker === 'function';
  AV.probeCodecs().then(r => {
    codecOK = r;
    document.querySelectorAll('#codecsel option').forEach(o => {
      o.disabled = !r[o.value];
      o.textContent = AV.CODECS[o.value].label.replace(' (MP4)', '').replace(' (WebM)', '') + (r[o.value] ? '' : ' (indisponible ici)');
    });
    if (!r[P.codec]) { P.codec = 'avc'; persist(); }
    syncUI();
  });
  // ---------- Réglages affichés seulement quand ils ont un effet ----------
  const COVER_STYLES = ['cercles', 'fractales', 'psyche', 'blob', 'flux'];
  const USES = {                     // styles qui utilisent chaque réglage du panneau Rendu
    count: ['barres', 'ondes', 'cercles', 'lignes', 'psyche', 'spectro', 'blob', 'flux'],
    spin: ['cercles', 'fractales', 'psyche', 'lissajous', 'blob'],
    sym: ['fractales', 'psyche'],
    mirror: ['barres', 'ondes', 'spectro'],
    react: ['cercles', 'fractales', 'psyche', 'lissajous', 'blob', 'flux'],
  };
  const field = k => { const el = document.querySelector(`[data-k="${k}"]`); return el && el.closest('label'); };
  const show = (k, on) => { const el = field(k); if (el) el.classList.toggle('hide', !on); };
  const sectionOf = sel => $(sel).closest('section');
  // Styles qui peuvent apparaître : le style choisi, plus ceux de l'enchaînement s'il est actif.
  const liveStyles = () => P.seqMode === 'off' ? [P.style] : [...new Set([P.style, ...(P.seqStyles || [])])];
  function syncVisibility() {
    const sts = liveStyles(), any = list => sts.some(x => list.includes(x)), clear = P.codec === 'vp9a';
    for (const k of ['count', 'spin', 'sym', 'mirror']) show(k, any(USES[k]));
    show('react', any(USES.react) || P.bgMode === 'grad' || (P.bgMode === 'image' && +P.bgMotion > 0));
    // Image centrale : seulement pour les styles qui l'affichent ; réglages seulement si une image est chargée
    sectionOf('#coverfile').classList.toggle('hide', !any(COVER_STYLES));
    show('coverShape', !!AV.cover); $('#coversliders').classList.toggle('hide', !AV.cover);
    // Forme SVG : propre au style Cercles ; le mode n'a de sens qu'avec une forme chargée
    sectionOf('#svgfile').classList.toggle('hide', !any(SHAPE_STYLES));
    show('shapeMode', !!AV.shape);
    // Effets qui peignent le fond : sans objet en WebM transparent
    for (const k of ['fxGrain', 'fxVignette', 'fxScan']) show(k, !clear);
    // Texte : police, couleur et réaction seulement s'il y a un titre affiché (la police sert aussi aux paroles)
    const hasText = !!(P.title || P.sub) && P.textPos !== 'none', hasLyr = !!AV.lyrics && P.lyrPos !== 'none';
    show('textPos', !!(P.title || P.sub));
    show('textColor', hasText); show('textReact', hasText);
    show('font', hasText || hasLyr);
    // Paroles : réglages seulement avec un fichier chargé
    show('lyrPos', !!AV.lyrics);
    $('#lyrsliders').classList.toggle('hide', !hasLyr);
    // Export
    $('#todisk').closest('label').classList.toggle('hide', !diskOK);
  }

  // ---------- Enchaînement des styles ----------
  let cutsKey = '';
  function refreshCuts() {
    if (!au || P.seqMode !== 'music') return;
    const key = `${au.name}|${au.dur}|${au.mono.length}|${P.seqEvery}`;
    if (key === cutsKey) return;
    cutsKey = key;
    AV.seqCuts = AV.musicCuts(au.mono, au.sr, +P.seqEvery);
  }
  const STYLE_NAME = Object.fromEntries(STYLES.map(([k, l]) => [k, l]));
  function syncSeq() {
    const on = P.seqMode !== 'off';
    show('seqOrder', on);
    $('#seqsliders').classList.toggle('hide', !on);
    $('#seqpick').classList.toggle('hide', !on);
    const lab = field('seqEvery'); if (lab) lab.querySelector('span').textContent = P.seqMode === 'music' ? 'Écart minimal' : 'Intervalle';
    document.querySelectorAll('[data-seq]').forEach(b => b.setAttribute('aria-pressed', P.seqStyles.includes(b.dataset.seq)));
    refreshCuts();
    const times = on && au ? AV.seqTimes(au.dur) : [];
    $('#seqticks').innerHTML = times.map(t => `<i style="left:${(t / au.dur * 100).toFixed(2)}%"></i>`).join('');
    $('#seqhint').textContent = !on ? 'Le visualiseur peut passer d\'un style à l\'autre au fil du morceau, avec un fondu enchaîné.'
      : !P.seqStyles.length ? 'Choisissez au moins un style à inclure.'
      : !times.length ? (P.seqMode === 'music' ? 'Aucun changement de partie trouvé : baissez l\'écart minimal ou passez en mode Régulier.'
        : 'Aucun changement : l\'intervalle est plus long que le morceau.')
      : `${times.length} changement${times.length > 1 ? 's' : ''} sur le morceau (repères sous la barre de lecture), ` +
        (P.seqMode === 'music' ? 'calés sur les changements de partie et les attaques. ' : 'à intervalle fixe. ') +
        `On commence par ${STYLE_NAME[P.style]}.`;
  }
  $('#seqpick').addEventListener('click', e => {
    const b = e.target.closest('[data-seq]'); if (!b) return;
    const k = b.dataset.seq, cur = P.seqStyles || [];
    P.seqStyles = cur.includes(k) ? cur.filter(x => x !== k) : STYLES.map(x => x[0]).filter(x => x === k || cur.includes(x));
    persist(); syncUI();
  });

  function syncExtras() {
    syncSeq();
    syncVisibility();
    $('#bgsliders').classList.toggle('hide', P.bgMode !== 'image');
    $('#coverbox').classList.toggle('hide', !AV.cover);
    if (AV.cover) { $('#coverthumb').src = coverURL; $('#covername').textContent = coverName; }
    $('#lyrbox').classList.toggle('hide', !AV.lyrics);
    $('#lyrname').textContent = AV.lyrics ? `${lyrName} · ${AV.lyrics.filter(l => l.text).length} lignes` : '';
    $('#lyrhint').textContent = AV.lyrics ? 'Ajustez le décalage si les paroles arrivent trop tôt ou trop tard.' : 'Importez un fichier .lrc ou .srt : les paroles s\'affichent ligne par ligne, avec la suivante en plus petit.';
    const C = AV.CODECS[P.codec] || AV.CODECS.avc;
    $('#codechint').textContent = P.codec === 'vp9a'
      ? 'WebM VP9 avec couche alpha : fond transparent (damier dans l\'aperçu), audio Opus. À superposer dans un logiciel de montage (Kdenlive, Shotcut, OBS, DaVinci Resolve…).'
      : P.codec === 'hevc' ? 'HEVC : environ 30 % plus léger que le H.264 à qualité égale. Lu par la plupart des appareils récents.'
      : P.codec === 'av1' ? 'AV1 : le plus compact ; encodage plus lent, lu par les navigateurs et appareils récents.' : '';
    $('#export').textContent = `Exporter en ${C.ext.toUpperCase()}`;
    $('#todisk').closest('label').title = 'La vidéo est écrite au fur et à mesure dans le fichier choisi : aucune limite de mémoire (longs morceaux, 4K).';
    screen.classList.toggle('checker', P.codec === 'vp9a');
  }

  // ---------- Réinitialisation par section ----------
  document.querySelectorAll('.panel > section').forEach(sec => {
    const h = sec.querySelector('h2'); if (!h) return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'reset'; b.textContent = 'Réinitialiser';
    b.title = 'Remettre les réglages de cette section par défaut';
    h.appendChild(b);
    b.addEventListener('click', () => {
      const keys = new Set((sec.dataset.keys || '').split(/\s+/).filter(Boolean));
      sec.querySelectorAll('[data-k]').forEach(el => keys.add(el.dataset.k));
      for (const k of keys) if (k in DEF) P[k] = Array.isArray(DEF[k]) ? DEF[k].slice() : DEF[k];
      if (keys.has('c1')) { const p = PALETTES[0]; Object.assign(P, { pal: 0, c1: p.c[0], c2: p.c[1], c3: p.c[2], bg: p.bg }); }
      if (keys.has('style')) A.reset();
      fmtNote = ''; fmtWarn = false;
      persist(); syncUI();
    });
  });

  // ---------- Audio ----------
  let au = null, actx = null, src = null, playing = false, t0 = 0, off = 0;
  const A = new AV.Analyzer();
  const getCtx = () => actx || (actx = new (window.AudioContext || window.webkitAudioContext)());
  const fmtT = s => { s = Math.max(0, s); return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };
  const curTime = () => playing ? Math.min(au.dur, actx.currentTime - t0) : off;

  // ---------- Extrait (découpe début → fin) ----------
  // Saisie souple : « 1:30 », « 1:30.5 », « 1m30 », « 1min30s », « 1'30 », « 90 », « 90,5 s », « 1:02:03 ».
  function parseTime(str) {
    const v = String(str).trim().toLowerCase().replace(/,/g, '.').replace(/\s+/g, '');
    if (!v) return NaN;
    let m;
    if ((m = v.match(/^(\d+(?:\.\d+)?)(?:s|sec)?$/))) return +m[1];
    if ((m = v.match(/^(\d+):(\d{1,2}(?:\.\d+)?)$/)) && +m[2] < 60) return +m[1] * 60 + +m[2];
    if ((m = v.match(/^(\d+):(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/)) && +m[2] < 60 && +m[3] < 60) return +m[1] * 3600 + +m[2] * 60 + +m[3];
    if ((m = v.match(/^(\d+)(?:m|mn|min|')(?:(\d{1,2}(?:\.\d+)?)(?:s|sec|")?)?$/)) && !(+m[2] >= 60)) return +m[1] * 60 + (+m[2] || 0);
    return NaN;
  }
  // m:ss, avec les dixièmes seulement s'il y en a.
  const fmtCut = s => {
    s = Math.max(0, Math.round(s * 10) / 10);
    const sec = s % 60, whole = Math.abs(sec - Math.round(sec)) < 1e-6;
    return `${Math.floor(s / 60)}:${(whole ? String(Math.round(sec)) : sec.toFixed(1)).padStart(whole ? 2 : 4, '0')}`;
  };
  // Durée lisible : « 25 s », « 5,5 s », « 1 min 25 s ».
  const fmtLen = d => {
    d = Math.round(d * 10) / 10;
    const m = Math.floor(d / 60), r = Math.round((d - m * 60) * 10) / 10, sec = `${String(r).replace('.', ',')} s`;
    return m ? `${m} min${r ? ' ' + sec : ''}` : sec;
  };
  const MIN_CUT = 0.5;
  let cutErr = '', cutStop = null;
  // Vérifie l'extrait ; renvoie [début, fin] valides ou null.
  function cutRange() {
    cutErr = '';
    const a = +P.cutA, b = +P.cutB, dur = au ? au.dur : Infinity;
    if (!Number.isFinite(a) || !Number.isFinite(b)) cutErr = 'Temps illisible. Écrivez par exemple 1:30 ou 90.';
    else if (a >= dur) cutErr = `Le début dépasse la fin du morceau (${fmtCut(dur)}).`;
    else if (b > dur + 0.05) cutErr = `La fin dépasse la durée du morceau (${fmtCut(dur)}).`;
    else if (b - a < MIN_CUT) cutErr = b <= a ? 'La fin doit venir après le début.' : 'Extrait trop court (une demi-seconde au minimum).';
    return cutErr ? null : [a, Math.min(b, dur)];
  }
  // Bornes de l'export : [début, fin] du morceau ou de l'extrait ; null si l'extrait est invalide.
  const exportRange = () => P.range === 'cut' ? cutRange() : [0, au.dur];
  function syncCut() {
    const on = P.range === 'cut';
    $('#cut').classList.toggle('hide', !on);
    const r = on ? cutRange() : null;
    for (const [id, k] of [['#cutA', 'cutA'], ['#cutB', 'cutB']]) {
      const el = $(id);
      if (document.activeElement !== el) el.value = Number.isFinite(+P[k]) ? fmtCut(+P[k]) : el.value;
      const badA = !Number.isFinite(+P.cutA) || +P.cutA >= (au ? au.dur : Infinity);
      el.setAttribute('aria-invalid', String(on && !r && (k === 'cutA' ? badA : !badA)));
    }
    $('#cuthint').textContent = !on ? '' : r ? `Extrait de ${fmtLen(r[1] - r[0])}${au ? ` (morceau : ${fmtCut(au.dur)})` : ''}. Saisie en minutes:secondes (1:30) ou en secondes (90).` : cutErr;
    $('#cuthint').classList.toggle('warn', on && !r);
    $('#cutplay').disabled = !on || !r || !au;
    if (!exporting) $('#export').disabled = !AV.exportSupported() || (on && !r);
    const seg = $('#seg');
    seg.classList.toggle('hide', !on || !r || !au);
    if (on && r && au) { seg.style.left = `${r[0] / au.dur * 100}%`; seg.style.width = `${(r[1] - r[0]) / au.dur * 100}%`; }
  }
  function setCut(k, raw) {
    const v = parseTime(raw);
    P[k] = Number.isFinite(v) ? Math.round(v * 10) / 10 : NaN;
    persist(); syncCut();
  }
  for (const [id, k] of [['#cutA', 'cutA'], ['#cutB', 'cutB']]) {
    const el = $(id);
    el.addEventListener('input', () => setCut(k, el.value));
    el.addEventListener('change', () => { setCut(k, el.value); if (Number.isFinite(+P[k])) el.value = fmtCut(+P[k]); });
    el.addEventListener('keydown', e => { if (e.key === 'Enter') el.blur(); });
    el.addEventListener('blur', () => { if (Number.isFinite(+P[k])) el.value = fmtCut(+P[k]); });
  }
  $('#cutAnow').addEventListener('click', () => { if (!au) return; P.cutA = Math.round(curTime() * 10) / 10; if (!(P.cutB - P.cutA >= MIN_CUT)) P.cutB = Math.min(au.dur, P.cutA + 30); persist(); syncCut(); });
  $('#cutBnow').addEventListener('click', () => { if (!au) return; P.cutB = Math.round(curTime() * 10) / 10; persist(); syncCut(); });
  document.querySelectorAll('[data-len]').forEach(b => b.addEventListener('click', () => {
    const a = Number.isFinite(+P.cutA) ? +P.cutA : 0;
    P.cutA = a; P.cutB = au ? Math.min(au.dur, a + +b.dataset.len) : a + +b.dataset.len;
    persist(); syncCut();
  }));
  $('#cutplay').addEventListener('click', () => {
    const r = cutRange(); if (!au || !r) return;
    seekTo(r[0]); cutStop = r[1]; play();
  });

  function setAudio(buf, name, isDemo) {
    pause(); off = 0;
    const ch = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i));
    const mono = new Float32Array(buf.length);
    for (const d of ch) for (let i = 0; i < d.length; i++) mono[i] += d[i] / ch.length;
    let peak = 1e-4;
    for (let i = 0; i < mono.length; i++) { const v = Math.abs(mono[i]); if (v > peak) peak = v; }
    au = { buf, ch, mono, sr: buf.sampleRate, dur: buf.duration, name, gain: Math.min(8, 0.9 / peak) };
    A.reset(); cutStop = null;
    if (+P.cutB > au.dur) P.cutB = Math.round(au.dur * 10) / 10;   // extrait ramené dans le nouveau morceau
    if (!(+P.cutB - +P.cutA >= MIN_CUT)) { P.cutA = 0; P.cutB = Math.round(Math.min(au.dur, 30) * 10) / 10; }
    syncCut();
    $('#tdur').textContent = fmtT(au.dur);
    $('#track').textContent = isDemo
      ? `Démo intégrée : ${Math.round(au.dur)} s générées dans le navigateur. Importez votre son ou déposez-le sur l'écran.`
      : `${name} · ${fmtT(au.dur)} · ${au.sr / 1000} kHz · ${buf.numberOfChannels > 1 ? 'stéréo' : 'mono'}`;
    if (!isDemo && !P.title) { P.title = name.replace(/\.[^.]+$/, ''); syncUI(); }
    cutsKey = ''; AV.seqCuts = null;
    if (booted) syncUI();
    $('#result').classList.add('hide');
  }

  async function loadFile(f) {
    if (!f) return;
    $('#track').textContent = `Décodage de ${f.name}…`;
    try {
      const buf = await getCtx().decodeAudioData(await f.arrayBuffer());
      setAudio(buf, f.name, false);
    } catch {
      $('#track').textContent = `Impossible de lire ${f.name}. Formats conseillés : MP3, WAV, OGG, FLAC.`;
    }
  }

  function play() {
    if (!au || playing) return;
    const c = getCtx(); c.resume();
    if (off >= au.dur - 0.05) off = 0;
    src = c.createBufferSource(); src.buffer = au.buf; src.connect(c.destination);
    src.start(0, off); t0 = c.currentTime - off; playing = true; playIcon();
  }
  function pause() {
    cutStop = null;
    if (!playing) return;
    off = curTime(); try { src.stop(); } catch { /* déjà arrêté */ }
    src = null; playing = false; playIcon();
  }
  function seekTo(t) { const was = playing; pause(); off = Math.max(0, Math.min(au.dur, t)); A.reset(); if (was) play(); }
  function playIcon() {
    $('#play').innerHTML = playing
      ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><rect x="5" y="4" width="5" height="16" rx="1"/><rect x="14" y="4" width="5" height="16" rx="1"/></svg>'
      : '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4v16l13-8z"/></svg>';
    $('#play').setAttribute('aria-label', playing ? 'Pause' : 'Lecture');
  }

  $('#play').addEventListener('click', () => (playing ? pause() : play()));
  $('#file').addEventListener('change', e => loadFile(e.target.files[0]));
  let seeking = false;
  $('#seek').addEventListener('input', e => { seeking = true; if (au) seekTo(e.target.value / 1000 * au.dur); });
  $('#seek').addEventListener('change', () => { seeking = false; });
  function toggleFull() {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (screen.requestFullscreen) screen.requestFullscreen().catch(() => {});
  }
  $('#fs').addEventListener('click', toggleFull);
  document.addEventListener('fullscreenchange', fit);
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = e.target.tagName, typing = /INPUT|SELECT|TEXTAREA/.test(tag) && e.target.type !== 'range' && e.target.type !== 'checkbox';
    if (typing) return;
    if (e.code === 'Space' && tag !== 'BUTTON') { e.preventDefault(); playing ? pause() : play(); return; }
    if (tag === 'INPUT' && e.target.type === 'range') return;       // les flèches règlent le curseur
    if (!au) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      seekTo(curTime() + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 : 5));
    } else if (e.key === 'Home') { e.preventDefault(); seekTo(0); }
    else if (e.key === 'f' || e.key === 'F') toggleFull();
    else if (/^[0-9]$/.test(e.key)) {
      const st = STYLES[(+e.key + 9) % 10];
      if (st) { P.style = st[0]; A.reset(); persist(); syncUI(); }
    }
  });
  ['dragenter', 'dragover'].forEach(t => addEventListener(t, e => { e.preventDefault(); document.body.classList.add('dragging'); }));
  ['dragleave', 'drop'].forEach(t => addEventListener(t, e => { e.preventDefault(); if (t === 'drop' || !e.relatedTarget) document.body.classList.remove('dragging'); }));
  addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f && /\.(lrc|srt|vtt)$/i.test(f.name)) loadLyrics(f); else if (f && (f.type === 'image/svg+xml' || /\.svg$/i.test(f.name))) loadSvg(f); else if (f && f.type.startsWith('image/')) { $('#bgfile').files = e.dataTransfer.files; $('#bgfile').dispatchEvent(new Event('change')); } else loadFile(f); });

  // Démo synthétisée : grosse caisse, charleston, basse, nappes et arpège (16 s)
  async function demo() {
    const sr = 44100, dur = 16, oc = new OfflineAudioContext(2, sr * dur, sr), beat = 60 / 118;
    const out = oc.createGain(); out.gain.value = 0.8; out.connect(oc.destination);
    out.gain.setValueAtTime(0.0001, 0); out.gain.exponentialRampToValueAtTime(0.8, 0.4);
    out.gain.setValueAtTime(0.8, dur - 1.2); out.gain.exponentialRampToValueAtTime(0.0001, dur);
    const mtof = m => 440 * 2 ** ((m - 69) / 12);
    const noise = oc.createBuffer(1, sr * 0.2, sr), nd = noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const env = (g, t, a, peak, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
    const prog = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
    for (let b = 0, t = 0; t < dur; b++, t += beat) {
      const o = oc.createOscillator(), g = oc.createGain();
      o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      env(g, t, 0.003, 1, 0.38); o.connect(g).connect(out); o.start(t); o.stop(t + 0.45);
      const h = oc.createBufferSource(), hp = oc.createBiquadFilter(), hg = oc.createGain();
      h.buffer = noise; hp.type = 'highpass'; hp.frequency.value = 7500;
      env(hg, t + beat / 2, 0.002, 0.28, 0.07); h.connect(hp).connect(hg).connect(out); h.start(t + beat / 2);
      const chord = prog[Math.floor(b / 4) % 4];
      for (let s = 0; s < 2; s++) {                                   // basse en croches
        const bo = oc.createOscillator(), lp = oc.createBiquadFilter(), bg = oc.createGain(), ts = t + s * beat / 2;
        bo.type = 'sawtooth'; bo.frequency.value = mtof(chord[0] - 24);
        lp.type = 'lowpass'; lp.frequency.setValueAtTime(900, ts); lp.frequency.exponentialRampToValueAtTime(160, ts + 0.2);
        env(bg, ts, 0.005, 0.35, 0.22); bo.connect(lp).connect(bg).connect(out); bo.start(ts); bo.stop(ts + 0.3);
      }
      for (let s = 0; s < 4; s++) {                                   // arpège en doubles croches
        const ao = oc.createOscillator(), ag = oc.createGain(), pan = oc.createStereoPanner(), ts = t + s * beat / 4;
        ao.type = 'triangle'; ao.frequency.value = mtof(chord[(b * 4 + s) % 3] + 24);
        pan.pan.value = Math.sin((b * 4 + s) * 0.7) * 0.7;
        env(ag, ts, 0.004, 0.1, 0.16); ao.connect(ag).connect(pan).connect(out); ao.start(ts); ao.stop(ts + 0.2);
      }
      if (b % 4 === 0) for (const note of chord) {                     // nappes
        const po = oc.createOscillator(), pg = oc.createGain();
        po.type = 'sawtooth'; po.frequency.value = mtof(note); po.detune.value = (note % 3 - 1) * 8;
        const lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
        pg.gain.setValueAtTime(0.0001, t); pg.gain.linearRampToValueAtTime(0.035, t + 0.4); pg.gain.linearRampToValueAtTime(0.0001, t + beat * 4);
        po.connect(lp).connect(pg).connect(out); po.start(t); po.stop(t + beat * 4 + 0.05);
      }
    }
    setAudio(await oc.startRendering(), 'demo.wav', true);
  }

  // ---------- Prévisualisation ----------
  const view = $('#view'), vctx = view.getContext('2d'), surf = AV.makeSurface(), beatDot = $('#beatdot');
  function fit() {
    const [w, h] = dims();
    screen.style.aspectRatio = `${w} / ${h}`;
    screen.style.width = `min(100%, calc(68vh * ${(w / h).toFixed(4)}))`;
    screen.style.setProperty('--ar', (w / h).toFixed(5));
    const full = document.fullscreenElement === screen;
    const r = (full ? view : screen).getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    const cw = Math.max(2, Math.round(r.width * dpr)), ch = Math.max(2, Math.round(cw * h / w));
    if (view.width !== cw || view.height !== ch) { view.width = cw; view.height = ch; }
  }
  const resizer = new ResizeObserver(fit); resizer.observe(screen);

  let exporting = false, last = performance.now(), shownLive = null;
  function loop(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (au && !exporting) {
      let t = curTime();
      if (playing && cutStop !== null && t >= cutStop) { pause(); off = t; }   // fin de l'écoute de l'extrait
      if (playing && t >= au.dur) { pause(); off = au.dur; t = au.dur; }
      A.step(au, t, playing ? dt : 1 / 60, playing);
      // En mode extrait, la barre de progression suit l'extrait, comme dans la vidéo exportée.
      const r = P.range === 'cut' ? cutRange() : null;
      const ropt = { transparent: P.codec === 'vp9a' };
      if (r) AV.render(vctx, view.width, view.height, A, au, t, r[1] - r[0], surf, r[0], ropt);
      else AV.render(vctx, view.width, view.height, A, au, t, au.dur, surf, 0, ropt);
      beatDot.style.opacity = (0.15 + 0.85 * A.beat).toFixed(2);
      const live = P.seqMode !== 'off' ? AV.liveStyle : null;
      if (live !== shownLive) {
        shownLive = live;
        document.querySelectorAll('[data-seq]').forEach(b => b.classList.toggle('live', b.dataset.seq === live));
      }
      $('#tcur').textContent = fmtT(t);
      if (!seeking) $('#seek').value = Math.round(t / au.dur * 1000);
    }
    requestAnimationFrame(loop);
  }

  // ---------- Export ----------
  let cancelled = false, lastBlob = null, lastName = '', outURL = null;
  const status = (msg, warn) => { const s = $('#status'); s.textContent = msg; s.classList.toggle('warn', !!warn); };
  const downloadsP = (window.claude && typeof window.claude.use === 'function')
    ? window.claude.use('downloads').catch(() => null) : Promise.resolve(undefined);

  if (!AV.exportSupported()) {
    $('#export').disabled = true;
    status("Ce navigateur ne gère pas WebCodecs, nécessaire à l'export. Utilisez Chrome, Edge ou un Firefox récent.", true);
  }

  const baseName = (start, end, W, H, fps) =>
    `${(P.title || au.name.replace(/\.[^.]+$/, '') || 'visualiseur').replace(/[^\w\- àâçéèêëîïôûùüÿœ]/gi, '').trim() || 'visualiseur'}${P.range === 'cut' ? `_${fmtCut(start).replace(':', 'm')}-${fmtCut(end).replace(':', 'm')}` : ''}_${W}x${H}_${fps}fps`;

  $('#export').addEventListener('click', async () => {
    if (!au || exporting) return;
    pause();
    const [W, H] = dims(), fps = +P.fps, C = AV.CODECS[P.codec] || AV.CODECS.avc;
    const r = exportRange();
    if (!r) { syncCut(); status(cutErr, true); return; }
    const [start, end] = r;
    // Écriture directe : le sélecteur de fichier doit s'ouvrir tout de suite (geste de l'utilisateur).
    let fileHandle = null;
    if (P.toDisk && diskOK) {
      try {
        fileHandle = await window.showSaveFilePicker({
          suggestedName: `${baseName(start, end, W, H, fps)}.${C.ext}`,
          types: [{ description: `Vidéo ${C.ext.toUpperCase()}`, accept: { [C.mime]: [`.${C.ext}`] } }],
        });
      } catch (e) {
        if (e && e.name === 'AbortError') { status('Export annulé.'); return; }
        status("Écriture directe impossible ici : la vidéo sera gardée en mémoire.", true);
      }
    }
    exporting = true; cancelled = false;
    $('#export').disabled = true; $('#prog').classList.remove('hide'); $('#result').classList.add('hide');
    status('');
    try { await document.fonts.ready; await document.fonts.load(`700 40px "${P.font}"`); await document.fonts.load(`400 40px "${P.font}"`); } catch { /* polices facultatives */ }
    let mode = '';
    try {
      const res = await AV.runExport({
        au, W, H, fps, q: P.q, codec: P.codec, start, end, fileHandle,
        mblur: { n: +P.mblur || 1, shutter: 0.5 },
        onMode: m => { mode = m; },
        isCancelled: () => cancelled,
        onProgress: (i, total, p) => {
          $('#progbar').style.width = `${(i / total * 100).toFixed(1)}%`;
          $('#progtxt').textContent = `Image ${i} sur ${total} · ${p.speed.toFixed(p.speed < 10 ? 1 : 0)} img/s · reste environ ${fmtT(p.eta)}` +
            (mode === 'worker' ? ' · rendu en arrière-plan' : '');
        },
      });
      const mo = (res.bytes / 1048576).toFixed(1);
      if (fileHandle) {
        status(`Terminé : ${res.info}. Enregistré dans ${fileHandle.name} (${mo} Mo).`);
      } else {
        lastBlob = new Blob([res.buffer], { type: res.mime });
        lastName = `${baseName(start, end, W, H, fps)}.${res.ext}`;
        if (outURL) URL.revokeObjectURL(outURL);
        outURL = URL.createObjectURL(lastBlob);
        $('#out').src = outURL;
        $('#result').classList.remove('hide');
        $('#save').textContent = `Télécharger le ${res.ext.toUpperCase()} (${mo} Mo)`;
        status(`Terminé : ${res.info}.`);
      }
    } catch (e) {
      status(e && e.message === 'cancel' ? 'Export annulé.' : `Échec de l'export : ${(e && e.message) || e}`, !(e && e.message === 'cancel'));
    } finally {
      exporting = false; $('#prog').classList.add('hide'); syncCut();
    }
  });
  $('#cancel').addEventListener('click', () => { cancelled = true; });

  $('#save').addEventListener('click', async () => {
    if (!lastBlob) return;
    const dl = await downloadsP;
    if (dl) {
      try { await dl.save({ filename: lastName, data: lastBlob }); status('Fichier enregistré.'); }
      catch (e) {
        const code = e && e.code;
        status(code === 'declined' ? 'Enregistrement annulé.' : code === 'rate_limited' ? 'Une demande est déjà ouverte, réessayez dans un instant.' : `Enregistrement impossible ici (${code || e}). Faites un clic droit sur la vidéo puis « Enregistrer la vidéo sous ».`, code !== 'declined');
      }
      return;
    }
    const a = document.createElement('a'); a.href = outURL; a.download = lastName;
    document.body.appendChild(a); a.click(); a.remove();
  });

  // ---------- Démarrage ----------
  booted = true; syncUI(); playIcon();
  requestAnimationFrame(loop);
  demo().catch(() => { $('#track').textContent = 'Importez un fichier audio pour commencer.'; });
  AV.debug = { get au() { return au; }, loadFile, play, pause, loadSvg, A };
}
