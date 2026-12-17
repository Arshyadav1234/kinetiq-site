const contactConfig = {
  whatsappNumber: '',
  email: ''
};

// The pinned composition needs room for both the artwork and its controls.
const compactViewport = '(max-width: 900px), (max-height: 560px), (pointer: coarse)';
const readingLayout = matchMedia(`${compactViewport}, (prefers-reduced-motion: reduce)`);

/* TechText canvas engine adapted from the React Bits source supplied by the user.
   React lifecycle replaced with DOM mounting; rendering, outlines and springs retained. */
(() => {
'use strict';
const LABEL_FONT = '10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const FALLOFF_STEPS = 8;
const SPRING = 320;
const INHERIT = /^(currentcolor|inherit)$/i;
const INTRO_DELAY = 0.15;
const KICK_DECAY = 0.62;

const approach = (current, target, dt, seconds) => current + (target - current) * (1 - Math.exp(-dt / seconds));

const clamp01 = value => Math.min(1, Math.max(0, Number(value) || 0));

const smoothstep = (edge0, edge1, value) => {
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};

const noise = (...values) => {
  let h = 2166136261;
  for (const value of values) {
    h = Math.imul(h ^ (value | 0), 16777619);
    h ^= h >>> 13;
    h = Math.imul(h, 0x5bd1e995);
    h ^= h >>> 15;
  }
  return (h >>> 0) / 4294967296;
};

const signed = value => (value > 0 ? `+${value}` : value < 0 ? `−${-value}` : '0');

function mountTechText(host) {
  const containerRef = { current: host };
  const canvasRef = { current: host.querySelector('canvas') };
  const wakeRef = { current: () => {} };
  const settingsRef = { current: {

  text: 'React Bits',
  fontFamily: '',
  fontWeight: 600,
  fontSize: 150,
  letterSpacing: -0.05,
  color: 'currentColor',
  accentColor: 'currentColor',
  align: 'center',
  reach: 200,
  softness: 0.7,
  dashLength: 4,
  dashGap: 2,
  strokeWidth: 1.5,
  lineStyle: 'dashed',
  reveal: 'letter',
  specks: 15,
  selection: true,
  labels: true,
  draggable: false,
  bounce: 0.4,
  sweep: false,
  speed: 1,
  clickKick: false,
  intro: 'none',
  introDuration: 2,
  guides: false,
    text: host.dataset.text,
    fontFamily: '"Space Grotesk", sans-serif',
    fontWeight: 500,
    fontSize: parseFloat(getComputedStyle(host).fontSize),
    letterSpacing: -0.065,
    intro: 'none',
    reveal: 'letter',
    guides: false,
    sweep: false,
    speed: 0.8,
    specks: 15,
    clickKick: false
  }};
    const container = containerRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const scratch = document.createElement('canvas');
    const scratchCtx = scratch.getContext('2d');
    if (!container || !canvas || !ctx || !scratchCtx) return undefined;

    const reducedMotion = false; // Reduced-motion users retain the HTML heading instead.
    let width = 1;
    let height = 1;
    let dpr = 1;
    let raf = 0;
    let last = performance.now();
    let visible = false;
    let alive = true;
    let layoutKey = '';
    let sizeDirty = true;
    let requestedFont = '';
    let word = null;
    let glyphs = [];
    let presence = 0;
    let clock = 0;
    let pulse = 0;
    let placed = false;
    let dragging = -1;
    let cursor = '';
    let introClock = 0;
    let introKind = '';
    let introducing = false;
    let fontsReady = !document.fonts;
    let guideAlpha = 0;
    const kicks = [];
    const press = { x: 0, y: 0, time: 0, index: -1 };
    const pointer = { x: 0, y: 0, inside: false };
    const grab = { x: 0, y: 0 };
    const lens = { x: 0, y: 0 };
    const frame = { x1: 0, y1: 0, x2: 0, y2: 0, alpha: 0, index: -1 };

    const refreshFonts = () => {
      layoutKey = '';
      wakeRef.current();
    };

    const fontsLoaded = () => {
      fontsReady = true;
      refreshFonts();
    };

    const family = s => s.fontFamily || getComputedStyle(container).fontFamily || 'sans-serif';
    const fontFor = (s, size) => `${s.fontWeight} ${size}px ${family(s)}`;

    const palette = s => {
      const current = getComputedStyle(container).color || '#000000';
      const pick = value => (!value || INHERIT.test(String(value).trim()) ? current : value);
      return { ink: pick(s.color), accent: pick(s.accentColor) };
    };

    const setFont = (target, s, size) => {
      target.font = fontFor(s, size);
      if ('letterSpacing' in target) target.letterSpacing = `${s.letterSpacing * size}px`;
      target.textAlign = 'left';
      target.textBaseline = 'alphabetic';
    };

    const sprite = (s, view, glyph, stroke, ink) => {
      const pad = Math.ceil(s.strokeWidth * 2 + 4);
      const left = glyph.box.x1 - pad;
      const top = glyph.box.y1 - pad;
      const w = glyph.box.x2 - glyph.box.x1 + pad * 2;
      const h = glyph.box.y2 - glyph.box.y1 + pad * 2;
      const image = document.createElement('canvas');
      image.width = Math.max(1, Math.ceil(w * dpr));
      image.height = Math.max(1, Math.ceil(h * dpr));
      const c = image.getContext('2d');
      if (!c) return { image, left, top };
      c.setTransform(dpr, 0, 0, dpr, -left * dpr, -top * dpr);
      setFont(c, s, view.size);
      if (stroke) {
        c.lineJoin = 'round';
        c.lineWidth = s.strokeWidth * 2;
        c.lineCap = 'butt';
        c.strokeStyle = ink;
        if (s.lineStyle !== 'solid') c.setLineDash([Math.max(1, s.dashLength), Math.max(1, s.dashGap)]);
        c.strokeText(glyph.char, glyph.x, view.baseline);
        c.setLineDash([]);
        c.globalCompositeOperation = 'destination-out';
        c.fillStyle = '#000000';
        c.fillText(glyph.char, glyph.x, view.baseline);
        c.globalCompositeOperation = 'source-over';
      } else {
        c.fillStyle = ink;
        c.fillText(glyph.char, glyph.x, view.baseline);
      }
      return { image, left, top };
    };

    const ensureLayout = (s, ink) => {
      const key = [
        s.text,
        family(s),
        s.fontWeight,
        s.fontSize,
        s.letterSpacing,
        s.align,
        ink,
        s.dashLength,
        s.dashGap,
        s.strokeWidth,
        s.lineStyle,
        width,
        height,
        dpr
      ].join('|');
      if (key === layoutKey && word) return word;
      layoutKey = key;
      const wanted = fontFor(s, 64);
      if (document.fonts && wanted !== requestedFont) {
        requestedFont = wanted;
        document.fonts.load(wanted, s.text).then(refreshFonts, refreshFonts);
      }

      const probe = scratchCtx;
      setFont(probe, s, s.fontSize);
      let m = probe.measureText(s.text);
      const fit = Math.min(
        1,
        (width * 0.9) / Math.max(m.actualBoundingBoxLeft + m.actualBoundingBoxRight, 1),
        (height * 0.66) / Math.max(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, 1)
      );
      const size = s.fontSize * fit;
      setFont(probe, s, size);
      m = probe.measureText(s.text);
      const inkWidth = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
      const inkHeight = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
      const margin = width * 0.05;
      const start =
        s.align === 'left' ? margin : s.align === 'right' ? width - margin - inkWidth : (width - inkWidth) / 2;
      const x = start + m.actualBoundingBoxLeft;
      const baseline = (height - inkHeight) / 2 + m.actualBoundingBoxAscent;
      const xHeight = baseline - probe.measureText('x').actualBoundingBoxAscent;
      const capHeight = baseline - probe.measureText('H').actualBoundingBoxAscent;
      const ascender = baseline - probe.measureText('d').actualBoundingBoxAscent;
      const descender = baseline + probe.measureText('p').actualBoundingBoxDescent;
      const top = baseline - m.actualBoundingBoxAscent;
      const bottom = baseline + m.actualBoundingBoxDescent;
      const inkTop = Math.min(top, capHeight) - 2;
      const inkBottom = Math.max(bottom, baseline) + 2;
      const next = {
        size,
        baseline,
        left: x - m.actualBoundingBoxLeft,
        right: x + m.actualBoundingBoxRight,
        top,
        bottom,
        lines: [
          { y: baseline, label: 'baseline' },
          { y: xHeight, label: 'x-height' },
          { y: capHeight, label: 'cap height' },
          ...(capHeight - ascender > Math.max(11, size * 0.06) ? [{ y: ascender, label: 'ascender' }] : []),
          { y: descender, label: 'descender' }
        ],
        bands: [
          { y0: xHeight, y1: baseline, up: true, order: 0 },
          { y0: capHeight, y1: xHeight, up: true, order: 1 },
          { y0: inkTop, y1: capHeight, up: true, order: 2 },
          { y0: baseline, y1: inkBottom, up: false, order: 1 }
        ].filter(band => band.y1 - band.y0 > 0.5)
      };
      word = next;

      const chars = Array.from(s.text);
      const previous = glyphs;
      glyphs = [];
      let prefix = '';
      chars.forEach((char, i) => {
        prefix += char;
        const own = probe.measureText(char);
        const gx = x + probe.measureText(prefix).width - own.width;
        if (!char.trim()) return;
        const base = {
          char,
          x: gx,
          box: {
            x1: gx - own.actualBoundingBoxLeft,
            y1: baseline - own.actualBoundingBoxAscent,
            x2: gx + own.actualBoundingBoxRight,
            y2: baseline + own.actualBoundingBoxDescent
          }
        };
        const kept = previous[glyphs.length];
        const sameGlyph = kept?.char === char && kept.index === i;
        glyphs.push({
          ...base,
          offset: sameGlyph ? kept.offset : { x: 0, y: 0 },
          velocity: sameGlyph ? kept.velocity : { x: 0, y: 0 },
          outline: sameGlyph ? kept.outline : 0,
          shown: sameGlyph ? kept.shown : 1,
          cells: null,
          assembled: 0,
          index: i,
          fill: sprite(s, next, base, false, ink),
          dashes: sprite(s, next, base, true, ink)
        });
      });
      if (dragging >= 0 && glyphs[dragging]?.index !== previous[dragging]?.index) dragging = -1;
      if (frame.index >= 0 && glyphs[frame.index]?.char !== previous[frame.index]?.char) frame.index = -1;
      return next;
    };

    const glyphAt = (x, y) => {
      if (!word || y < word.top - 24 || y > word.bottom + 24) return -1;
      let best = -1;
      let bestDistance = Infinity;
      glyphs.forEach((glyph, i) => {
        const x1 = glyph.box.x1 + glyph.offset.x;
        const x2 = glyph.box.x2 + glyph.offset.x;
        const d = x < x1 ? x1 - x : x > x2 ? x - x2 : 0;
        if (d < bestDistance) {
          bestDistance = d;
          best = i;
        }
      });
      return bestDistance < 28 ? best : -1;
    };

    const falloff = (target, cx, cy, radius, strength, softness) => {
      const inner = Math.min(1, Math.max(0, 1 - softness));
      const gradient = target.createRadialGradient(cx, cy, 0, cx, cy, radius);
      gradient.addColorStop(0, `rgba(0, 0, 0, ${strength})`);
      if (inner > 0.995) {
        gradient.addColorStop(0.995, `rgba(0, 0, 0, ${strength})`);
        gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
        return gradient;
      }
      for (let i = 0; i <= FALLOFF_STEPS; i++) {
        const t = i / FALLOFF_STEPS;
        const eased = t * t * (3 - 2 * t);
        gradient.addColorStop(inner + (1 - inner) * t, `rgba(0, 0, 0, ${strength * (1 - eased)})`);
      }
      return gradient;
    };

    const blit = (target, art, dx, dy, originX, originY) => {
      target.drawImage(
        art.image,
        Math.round((art.left + dx) * dpr - originX),
        Math.round((art.top + dy) * dpr - originY)
      );
    };

    const drawReveal = s => {
      const radius = s.reach * dpr;
      const cx = lens.x * dpr;
      const cy = lens.y * dpr;
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = falloff(ctx, cx, cy, radius, presence, s.softness);
      ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
      ctx.globalCompositeOperation = 'source-over';

      const x0 = Math.max(0, Math.floor(cx - radius));
      const y0 = Math.max(0, Math.floor(cy - radius));
      const x1 = Math.min(canvas.width, Math.ceil(cx + radius));
      const y1 = Math.min(canvas.height, Math.ceil(cy + radius));
      if (x1 <= x0 || y1 <= y0) return;
      const w = x1 - x0;
      const h = y1 - y0;
      if (scratch.width < w || scratch.height < h) {
        scratch.width = Math.max(scratch.width, w);
        scratch.height = Math.max(scratch.height, h);
      }
      scratchCtx.setTransform(1, 0, 0, 1, 0, 0);
      scratchCtx.globalCompositeOperation = 'source-over';
      scratchCtx.clearRect(0, 0, w, h);
      for (const glyph of glyphs) blit(scratchCtx, glyph.dashes, glyph.offset.x, glyph.offset.y, x0, y0);
      scratchCtx.globalCompositeOperation = 'destination-in';
      scratchCtx.fillStyle = falloff(scratchCtx, cx - x0, cy - y0, radius, 1, s.softness);
      scratchCtx.fillRect(0, 0, w, h);
      scratchCtx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = presence;
      ctx.drawImage(scratch, 0, 0, w, h, x0, y0, w, h);
      ctx.globalAlpha = 1;
    };

    const crisp = value => (Math.round(value * dpr) + 0.5) / dpr;

    const perimeterPoint = (distance, w, h) => {
      let d = ((distance % (2 * (w + h))) + 2 * (w + h)) % (2 * (w + h));
      if (d < w) return [frame.x1 + d, frame.y1, 0, -1];
      d -= w;
      if (d < h) return [frame.x2, frame.y1 + d, 1, 0];
      d -= h;
      if (d < w) return [frame.x2 - d, frame.y2, 0, 1];
      d -= w;
      return [frame.x1, frame.y2 - d, -1, 0];
    };

    const drawSpecks = (s, a, accent) => {
      const w = frame.x2 - frame.x1;
      const h = frame.y2 - frame.y1;
      if (w < 2 || h < 2) return;
      const perimeter = 2 * (w + h);
      const seed = frame.index + 1;
      const grid = 3;
      ctx.fillStyle = accent;
      ctx.strokeStyle = accent;

      for (let k = 0; k < s.specks; k++) {
        const period = 0.5 + noise(seed, k, 11) * 1.2;
        const t = pulse / period + noise(seed, k, 17);
        const cycle = Math.floor(t);
        const life = t - cycle;
        if (life > 0.7) continue;
        const [px, py, nx, ny] = perimeterPoint(noise(seed, k, cycle) * perimeter, w, h);
        const pick = noise(seed, k, cycle, 2);
        const size = pick < 0.46 ? 2 : pick < 0.7 ? 3 : pick < 0.84 ? 5 : pick < 0.94 ? 8 : 11;
        const large = size >= 8;
        const out = (large ? 9 : 4) + Math.floor(noise(seed, k, cycle, 1) * 5) * grid;
        const x = frame.x1 + Math.round((px + nx * out - frame.x1) / grid) * grid;
        const y = frame.y1 + Math.round((py + ny * out - frame.y1) / grid) * grid;
        const tone = noise(seed, k, cycle, 3);
        const blink = life < 0.06 || (life > 0.32 && life < 0.36) ? 0.35 : 1;
        const alpha = a * (large ? 0.3 + 0.4 * tone : 0.3 + 0.6 * tone) * blink;
        const left = Math.round(x - size / 2);
        const top = Math.round(y - size / 2);
        ctx.globalAlpha = alpha;
        if (tone < 0.26 || (large && tone < 0.78)) {
          ctx.strokeRect(left + 0.5, top + 0.5, size, size);
          if (large && tone > 0.5) ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
        } else {
          ctx.fillRect(left, top, size, size);
        }
      }

      for (let j = 0; j < 2; j++) {
        const head = (pulse * 0.42 * s.speed + j * 0.5) * perimeter;
        for (let i = 0; i < 4; i++) {
          const [x, y] = perimeterPoint(head - i * 6, w, h);
          const size = i === 0 ? 3 : 2;
          ctx.globalAlpha = a * [0.95, 0.55, 0.32, 0.16][i];
          ctx.fillRect(Math.round(x - size / 2), Math.round(y - size / 2), size, size);
        }
      }
      ctx.globalAlpha = 1;
    };

    const drawFrame = (s, accent) => {
      const glyph = glyphs[frame.index];
      if (!glyph || frame.alpha < 0.01) return;
      const a = frame.alpha;
      const x1 = crisp(frame.x1);
      const y1 = crisp(frame.y1);
      const x2 = crisp(frame.x2);
      const y2 = crisp(frame.y2);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = accent;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1;

      const moved = Math.hypot(glyph.offset.x, glyph.offset.y);
      if (moved > 1) {
        const hx = (glyph.box.x1 + glyph.box.x2) / 2;
        const hy = (glyph.box.y1 + glyph.box.y2) / 2;
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.lineTo(hx + glyph.offset.x, hy + glyph.offset.y);
        ctx.setLineDash([3, 4]);
        ctx.globalAlpha = 0.45 * a;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.rect(Math.round(hx) - 2, Math.round(hy) - 2, 4, 4);
        ctx.globalAlpha = 0.7 * a;
        ctx.fill();
      }

      ctx.beginPath();
      ctx.rect(x1, y1, x2 - x1, y2 - y1);
      ctx.globalAlpha = 0.5 * a;
      ctx.stroke();

      ctx.beginPath();
      for (const [cx, cy] of [
        [x1, y1],
        [x2, y1],
        [x2, y2],
        [x1, y2]
      ]) {
        ctx.rect(Math.round(cx) - 2, Math.round(cy) - 2, 5, 5);
      }
      ctx.globalAlpha = 0.95 * a;
      ctx.fill();
      ctx.globalAlpha = 1;

      if (s.specks > 0) drawSpecks(s, a, accent);

      if (!s.labels) return;
      ctx.font = LABEL_FONT;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.62 * a;
      const label =
        moved > 1
          ? `${signed(Math.round(glyph.offset.x))}, ${signed(Math.round(-glyph.offset.y))}`
          : `${glyph.char}  ${Math.round(glyph.box.x2 - glyph.box.x1)} × ${Math.round(glyph.box.y2 - glyph.box.y1)}`;
      ctx.fillText(label, Math.round(frame.x1), Math.round(frame.y1) - 7);
      ctx.globalAlpha = 1;
    };

    const drawLines = (s, view, accent, alpha, growth) => {
      const pad = Math.max(12, view.size * 0.12);
      const x1 = Math.round(view.left - pad);
      const x2 = Math.round(view.right + pad);
      const room = width - x2 > x1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.strokeStyle = accent;
      ctx.fillStyle = accent;
      ctx.lineWidth = 1;
      ctx.font = LABEL_FONT;
      ctx.textBaseline = 'middle';
      ctx.textAlign = room ? 'left' : 'right';
      view.lines.forEach((line, k) => {
        const grow = growth(k);
        if (grow <= 0.001) return;
        const y = crisp(line.y);
        const end = x1 + (x2 - x1) * grow;
        ctx.globalAlpha = alpha * 0.4;
        ctx.beginPath();
        ctx.moveTo(x1, y);
        ctx.lineTo(end, y);
        ctx.stroke();
        ctx.globalAlpha = alpha * 0.9;
        ctx.fillRect(x1 - 1, Math.round(line.y) - 1, 3, 3);
        ctx.fillRect(Math.round(end) - 1, Math.round(line.y) - 1, 3, 3);
        if (s.labels) {
          ctx.globalAlpha = alpha * 0.62 * smoothstep(0.7, 1, grow);
          ctx.fillText(line.label, room ? x2 + 8 : x1 - 8, Math.round(line.y));
        }
      });
      ctx.textAlign = 'left';
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
    };

    const ensureCells = (glyph, view) => {
      if (glyph.cells) return glyph.cells;
      const art = glyph.fill;
      const size = Math.max(3, Math.round(view.size / 26));
      const w = art.image.width;
      const h = art.image.height;
      const source = art.image.getContext('2d');
      const cells = [];
      glyph.cells = cells;
      glyph.assembled = 0;
      if (!source || w < 2 || h < 2) return cells;
      const data = source.getImageData(0, 0, w, h).data;
      const gx = Math.floor(art.left / size) * size;
      const gy = Math.floor(art.top / size) * size;
      const cols = Math.ceil((art.left + w / dpr - gx) / size) + 1;
      const rows = Math.ceil((art.top + h / dpr - gy) / size) + 1;
      const hit = new Uint8Array(cols * rows);
      for (let py = 0; py < h; py++) {
        for (let px = 0; px < w; px++) {
          if (data[(py * w + px) * 4 + 3] < 24) continue;
          const cx = Math.floor((art.left + px / dpr - gx) / size);
          const cy = Math.floor((art.top + py / dpr - gy) / size);
          hit[cy * cols + cx] = 1;
        }
      }
      const center = (glyph.box.x1 + glyph.box.x2) / 2;
      const along = clamp01((center - view.left) / Math.max(1, view.right - view.left));
      for (let k = 0; k < hit.length; k++) {
        if (!hit[k]) continue;
        const angle = noise(glyph.index, k, 1) * Math.PI * 2;
        const distance = view.size * (0.25 + 0.6 * noise(glyph.index, k, 2));
        const start = 0.03 + 0.36 * along + 0.12 * noise(glyph.index, k, 3);
        const land = start + 0.3 + 0.14 * noise(glyph.index, k, 4);
        cells.push({
          x: gx + (k % cols) * size,
          y: gy + Math.floor(k / cols) * size,
          size,
          dx: Math.cos(angle) * distance,
          dy: Math.sin(angle) * distance * 0.7,
          start,
          land
        });
        glyph.assembled = Math.max(glyph.assembled, land);
      }
      return cells;
    };

    const cellRect = (x, y, size) => {
      const left = Math.round(x * dpr);
      const top = Math.round(y * dpr);
      return [left, top, Math.round((x + size) * dpr) - left, Math.round((y + size) * dpr) - top];
    };

    const drawAssembling = (glyph, progress, accent) => {
      const cells = glyph.cells || [];
      ctx.save();
      ctx.beginPath();
      let landed = 0;
      for (const cell of cells) {
        if (progress < cell.land) continue;
        const [x, y, w, h] = cellRect(cell.x, cell.y, cell.size);
        ctx.rect(x, y, w, h);
        landed++;
      }
      if (landed) {
        ctx.clip();
        blit(ctx, glyph.fill, 0, 0, 0, 0);
      }
      ctx.restore();
      ctx.fillStyle = accent;
      for (const cell of cells) {
        if (progress < cell.start || progress >= cell.land) continue;
        const u = (progress - cell.start) / (cell.land - cell.start);
        const eased = 1 - Math.pow(1 - u, 4);
        const size = cell.size * (0.4 + 0.6 * eased);
        const x = cell.x + (cell.size - size) / 2 + cell.dx * (1 - eased);
        const y = cell.y + (cell.size - size) / 2 + cell.dy * (1 - eased);
        const [left, top, w, h] = cellRect(x, y, size);
        ctx.globalAlpha = Math.min(1, u * 4) * (0.55 + 0.45 * eased);
        ctx.fillRect(left, top, Math.max(1, w), Math.max(1, h));
      }
      ctx.globalAlpha = 1;
    };

    const drawFilling = (glyph, lead, progress, view) => {
      const art = glyph.fill;
      const left = Math.floor(art.left * dpr);
      const top = Math.floor(art.top * dpr);
      const w = art.image.width + 2;
      const h = art.image.height + 2;
      const fill = clamp01((progress - 0.24 - 0.28 * lead) / 0.48);
      const rects = [];
      for (const band of view.bands) {
        const amount = smoothstep(0.3 * band.order, 0.3 * band.order + 0.4, fill);
        if (amount <= 0) continue;
        const span = (band.y1 - band.y0) * amount;
        const y0 = Math.round((band.up ? band.y1 - span : band.y0) * dpr);
        const y1 = Math.round((band.up ? band.y1 : band.y0 + span) * dpr);
        if (y1 > y0) rects.push([y0, y1 - y0]);
      }
      const outline = smoothstep(0.08 + 0.2 * lead, 0.22 + 0.2 * lead, progress);
      if (outline > 0.001) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(left - 2, top - 2, w + 2, h + 2);
        for (const [y, span] of rects) ctx.rect(left - 2, y, w + 2, span);
        ctx.clip('evenodd');
        ctx.globalAlpha = outline;
        blit(ctx, glyph.dashes, 0, 0, 0, 0);
        ctx.restore();
      }
      if (rects.length) {
        ctx.save();
        ctx.beginPath();
        for (const [y, span] of rects) ctx.rect(left - 2, y, w + 2, span);
        ctx.clip();
        blit(ctx, glyph.fill, 0, 0, 0, 0);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    };

    const kick = index => {
      const strength = (word ? word.size : 120) * 11;
      kicks.push({ index, at: pulse, velocity: strength });
      for (let d = 1; d < glyphs.length; d++) {
        const velocity = strength * Math.pow(KICK_DECAY, d);
        if (velocity < 30) break;
        for (const j of [index - d, index + d]) {
          if (j >= 0 && j < glyphs.length) kicks.push({ index: j, at: pulse + d * 0.055, velocity });
        }
      }
      wakeRef.current();
    };

    const tick = now => {
      raf = 0;
      const s = settingsRef.current;
      if (!s || !alive || !visible || document.hidden) return;
      if (sizeDirty) {
        sizeDirty = false;
        width = Math.max(1, container.clientWidth);
        height = Math.max(1, container.clientHeight);
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        const pixelWidth = Math.round(width * dpr);
        const pixelHeight = Math.round(height * dpr);
        if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
        if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const { ink, accent } = palette(s);
      const view = ensureLayout(s, ink);
      const damping = 2 * Math.sqrt(SPRING) * (1 - clamp01(s.bounce) * 0.96);

      if (s.intro !== introKind) {
        introKind = s.intro;
        introClock = 0;
      }
      const introOn = introKind !== 'none' && !reducedMotion && glyphs.length > 0;
      if (introOn && fontsReady) introClock += dt;
      const progress = introOn ? clamp01((introClock - INTRO_DELAY) / Math.max(0.3, s.introDuration)) : 1;
      introducing = introOn && progress < 1;

      const sweeping = !introducing && s.sweep && !reducedMotion && !pointer.inside && dragging < 0;
      if (sweeping) clock += dt * s.speed;
      pulse += dt;
      let targetX = pointer.x;
      let targetY = pointer.y;
      if (sweeping) {
        targetX = view.left + (view.right - view.left) * (0.5 - 0.5 * Math.cos(clock * 0.45));
        targetY = view.top + (view.bottom - view.top) * (0.45 + 0.1 * Math.sin(clock * 0.8));
      }
      const active = !introducing && (pointer.inside || sweeping || dragging >= 0);
      if (active && !placed) {
        lens.x = targetX;
        lens.y = targetY;
      }
      if (active) {
        const lag = pointer.inside ? 0.05 : 0.22;
        lens.x = approach(lens.x, targetX, dt, lag);
        lens.y = approach(lens.y, targetY, dt, lag);
      }
      placed = active;
      presence = approach(presence, s.reveal === 'area' && active && dragging < 0 ? 1 : 0, dt, 0.16);

      for (let k = kicks.length - 1; k >= 0; k--) {
        if (kicks[k].at > pulse) continue;
        const glyph = glyphs[kicks[k].index];
        if (glyph) glyph.velocity.y -= kicks[k].velocity;
        kicks.splice(k, 1);
      }

      let moving = false;
      glyphs.forEach((glyph, i) => {
        if (i === dragging) {
          glyph.offset.x = approach(glyph.offset.x, pointer.x - grab.x, dt, 0.03);
          glyph.offset.y = approach(glyph.offset.y, pointer.y - grab.y, dt, 0.03);
          glyph.velocity.x = 0;
          glyph.velocity.y = 0;
          moving = true;
          return;
        }
        const { offset, velocity } = glyph;
        if (Math.abs(offset.x) < 0.05 && Math.abs(offset.y) < 0.05 && Math.hypot(velocity.x, velocity.y) < 0.5) {
          offset.x = 0;
          offset.y = 0;
          velocity.x = 0;
          velocity.y = 0;
          return;
        }
        velocity.x += (-SPRING * offset.x - damping * velocity.x) * dt;
        velocity.y += (-SPRING * offset.y - damping * velocity.y) * dt;
        offset.x += velocity.x * dt;
        offset.y += velocity.y * dt;
        moving = true;
      });

      let typing = -1;
      if (introducing && introKind === 'type') {
        const step = 0.86 / glyphs.length;
        const cursorAt = Math.min(glyphs.length - 1, Math.floor(progress / step));
        typing = progress < 0.93 ? cursorAt : -1;
        glyphs.forEach((glyph, i) => {
          glyph.shown = i < cursorAt ? 1 : i === cursorAt ? smoothstep(0, step * 0.3, progress - i * step) : 0;
        });
      } else {
        glyphs.forEach(glyph => {
          glyph.shown = 1;
        });
      }

      const focus = introducing ? typing : dragging >= 0 ? dragging : active ? glyphAt(lens.x, lens.y) : -1;
      if (focus >= 0 && s.selection) {
        const glyph = glyphs[focus];
        const bx1 = glyph.box.x1 + glyph.offset.x - 6;
        const by1 = glyph.box.y1 + glyph.offset.y - 6;
        const bx2 = glyph.box.x2 + glyph.offset.x + 6;
        const by2 = glyph.box.y2 + glyph.offset.y + 6;
        if (frame.index < 0 || frame.alpha < 0.02) {
          frame.x1 = bx1;
          frame.y1 = by1;
          frame.x2 = bx2;
          frame.y2 = by2;
        }
        const glide = focus === dragging ? 0.02 : 0.08;
        frame.x1 = approach(frame.x1, bx1, dt, glide);
        frame.y1 = approach(frame.y1, by1, dt, glide);
        frame.x2 = approach(frame.x2, bx2, dt, glide);
        frame.y2 = approach(frame.y2, by2, dt, glide);
        frame.index = focus;
      }
      frame.alpha = approach(frame.alpha, focus >= 0 && s.selection ? 1 : 0, dt, 0.1);

      glyphs.forEach((glyph, i) => {
        const target = introducing
          ? introKind === 'type' && (i === typing || (typing >= 0 && i > typing))
            ? 1
            : 0
          : s.reveal === 'letter' && i === focus && i !== dragging
            ? 1
            : 0;
        if (introducing && glyph.shown === 0) glyph.outline = target;
        glyph.outline = approach(glyph.outline, target, dt, 0.09);
        if (Math.abs(glyph.outline - target) > 0.002) moving = true;
        else glyph.outline = target;
      });

      guideAlpha = approach(guideAlpha, s.guides && !introducing && (focus >= 0 || presence > 0.4) ? 1 : 0, dt, 0.14);

      const hovering = !introducing && focus >= 0 && pointer.inside;
      const nextCursor =
        dragging >= 0 ? 'grabbing' : hovering && s.draggable ? 'grab' : hovering && s.clickKick ? 'pointer' : '';
      if (nextCursor !== cursor) {
        cursor = nextCursor;
        container.style.cursor = nextCursor;
      }

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const glyph of glyphs) {
        const moved = Math.hypot(glyph.offset.x, glyph.offset.y);
        if (moved > 1) {
          ctx.globalAlpha = Math.min(1, moved / 24) * 0.55;
          blit(ctx, glyph.dashes, 0, 0, 0, 0);
          ctx.globalAlpha = 1;
        }
      }
      if (introducing && introKind === 'metrics') {
        drawLines(s, view, accent, 1 - smoothstep(0.84, 1, progress), k =>
          smoothstep(0.02 + 0.04 * k, 0.2 + 0.04 * k, progress)
        );
      } else if (guideAlpha > 0.005) {
        drawLines(s, view, accent, guideAlpha * 0.6, () => 1);
      }
      glyphs.forEach((glyph, i) => {
        if (introducing && introKind === 'assemble') {
          ensureCells(glyph, view);
          if (progress < glyph.assembled) {
            drawAssembling(glyph, progress, accent);
            return;
          }
        }
        if (introducing && introKind === 'metrics') {
          const lead = glyphs.length > 1 ? i / (glyphs.length - 1) : 0;
          if (progress < 0.72 + 0.28 * lead) {
            drawFilling(glyph, lead, progress, view);
            return;
          }
        }
        if (glyph.shown < 0.001) return;
        if (glyph.outline < 0.999) {
          ctx.globalAlpha = (1 - glyph.outline) * glyph.shown;
          blit(ctx, glyph.fill, glyph.offset.x, glyph.offset.y, 0, 0);
        }
        if (glyph.outline > 0.001) {
          ctx.globalAlpha = glyph.outline * glyph.shown;
          blit(ctx, glyph.dashes, glyph.offset.x, glyph.offset.y, 0, 0);
        }
        ctx.globalAlpha = 1;
      });
      if (presence > 0.001) drawReveal(s);
      drawFrame(s, accent);
      if (fontsReady) container.classList.add('tech-ready');

      const settling =
        moving ||
        introducing ||
        kicks.length > 0 ||
        (guideAlpha > 0.005 && guideAlpha < 0.995) ||
        Math.abs(presence - (s.reveal === 'area' && active && dragging < 0 ? 1 : 0)) > 0.002 ||
        (frame.alpha > 0.01 && frame.alpha < 0.99);
      if ((active || settling) && visible && alive) raf = requestAnimationFrame(tick);
    };

    const wake = () => {
      if (raf || !visible || !alive) return;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    };
    wakeRef.current = wake;

    const resize = () => {
      sizeDirty = true;
      settingsRef.current.fontSize = parseFloat(getComputedStyle(container).fontSize);
      wake();
    };

    const locate = e => {
      const rect = container.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
    };
    const onMove = e => {
      locate(e);
      pointer.inside = true;
      wake();
    };
    const onLeave = () => {
      if (dragging >= 0) return;
      pointer.inside = false;
      wake();
    };
    const onDown = e => {
      locate(e);
      pointer.inside = true;
      const s = settingsRef.current;
      const primary = e.pointerType !== 'mouse' || e.button === 0;
      const index = introducing || !primary ? -1 : glyphAt(pointer.x, pointer.y);
      press.x = pointer.x;
      press.y = pointer.y;
      press.time = performance.now();
      press.index = index;
      if (s?.draggable && index >= 0) {
        dragging = index;
        grab.x = pointer.x - glyphs[index].offset.x;
        grab.y = pointer.y - glyphs[index].offset.y;
        container.setPointerCapture?.(e.pointerId);
      }
      wake();
    };
    const onUp = e => {
      if (dragging >= 0) {
        dragging = -1;
        container.releasePointerCapture?.(e.pointerId);
        const rect = container.getBoundingClientRect();
        pointer.inside =
          e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
      }
      if (
        e.type === 'pointerup' &&
        press.index >= 0 &&
        settingsRef.current?.clickKick &&
        !reducedMotion &&
        performance.now() - press.time < 450
      ) {
        const rect = container.getBoundingClientRect();
        if (Math.hypot(e.clientX - rect.left - press.x, e.clientY - rect.top - press.y) < 6) kick(press.index);
      }
      press.index = -1;
      wake();
    };

    container.addEventListener('pointermove', onMove, { passive: true });
    container.addEventListener('pointerenter', onMove, { passive: true });
    container.addEventListener('pointerdown', onDown, { passive: true });
    container.addEventListener('pointerup', onUp, { passive: true });
    container.addEventListener('pointercancel', onUp, { passive: true });
    container.addEventListener('pointerleave', onLeave, { passive: true });

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    window.addEventListener('resize', resize, { passive: true });
    const intersectionObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      wake();
    });
    intersectionObserver.observe(container);
    const themeObserver = new MutationObserver(() => {
      // View transitions suspend animation frames while capturing the new page.
      // Draw the new ink synchronously so the captured heading matches its theme.
      cancelAnimationFrame(raf);
      raf = 0;
      tick(performance.now());
    });
    for (const node of [document.documentElement, document.body]) {
      if (node) themeObserver.observe(node, { attributes: true, attributeFilter: ['data-theme'] });
    }
    const schemeQuery = window.matchMedia?.('(prefers-color-scheme: dark)');
    schemeQuery?.addEventListener?.('change', wake);
    if (document.fonts) {
      document.fonts.ready.then(fontsLoaded, fontsLoaded);
      document.fonts.addEventListener('loadingdone', fontsLoaded);
    }

    document.addEventListener('visibilitychange', wake);
    resize();

    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', wake);
      container.classList.remove('tech-ready');
      cancelAnimationFrame(raf);
      wakeRef.current = () => {};
      resizeObserver.disconnect();
      window.removeEventListener('resize', resize);
      intersectionObserver.disconnect();
      themeObserver.disconnect();
      document.fonts?.removeEventListener('loadingdone', fontsLoaded);
      schemeQuery?.removeEventListener?.('change', wake);
      container.style.cursor = '';
      container.removeEventListener('pointermove', onMove);
      container.removeEventListener('pointerenter', onMove);
      container.removeEventListener('pointerdown', onDown);
      container.removeEventListener('pointerup', onUp);
      container.removeEventListener('pointercancel', onUp);
      container.removeEventListener('pointerleave', onLeave);
    };

}
const motion = readingLayout;
let cleanups = [];
function mountHeadings() {
  cleanups.forEach(cleanup => cleanup());
  cleanups = [];
  if (motion.matches) return;
  document.querySelectorAll('.tech-line').forEach(line => {
    const cleanup = mountTechText(line);
    if (cleanup) cleanups.push(cleanup);
  });
}
motion.addEventListener('change', mountHeadings);
mountHeadings();
})();

(() => {
  'use strict';
  const root = document.documentElement;
  const toggle = document.getElementById('theme');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function theme(value) {
    root.dataset.theme = value;
    toggle.setAttribute('aria-checked', String(value === 'dark'));
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--home-bg').trim();
  }
  let savedTheme;
  try { savedTheme = localStorage.getItem('kinetiq-home-theme'); } catch (_) {}
  theme(savedTheme === 'light' ? 'light' : 'dark');
  let themeBusy = false;
  let activeThemeTransition = null;
  const storeTheme = value => {
    theme(value);
    try { localStorage.setItem('kinetiq-home-theme', value); } catch (_) {}
  };
  let inkShape = null;
  function makeInkMask() {
    if (inkShape) return inkShape;
    let seed = 3817;
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const radiusAt = a => 300 * (1 + .08*Math.sin(a*3+1.2) + .045*Math.sin(a*7-.8)
      + .027*Math.sin(a*17+2) + .018*Math.sin(a*37) + .009*Math.sin(a*83+.5)
      + .005*Math.sin(a*173));
    const contours = [];
    const outline = [];
    for(let i=0;i<720;i++) {const a=i/720*Math.PI*2,r=radiusAt(a);outline.push([Math.cos(a)*r,Math.sin(a)*r]);}
    contours.push(outline);
    for(let i=0;i<44;i++) {
      const a=random()*Math.PI*2,r=radiusAt(a)-5,reach=14+random()*35,w=.8+random()*2.4;
      const local=[[-8,-w]];
      const curve=(p0,p1,p2,p3)=>{
        for(let j=1;j<=9;j++) {
          const t=j/9,u=1-t;
          local.push([u*u*u*p0[0]+3*u*u*t*p1[0]+3*u*t*t*p2[0]+t*t*t*p3[0],u*u*u*p0[1]+3*u*u*t*p1[1]+3*u*t*t*p2[1]+t*t*t*p3[1]]);
        }
      };
      curve([-8,-w],[16,-w],[10,-23],[reach*.6,-20]);
      curve([reach*.6,-20],[reach*.9,-19],[reach*.7,-5],[reach,-12]);
      curve([reach,-12],[reach*.65,3],[26,-3],[16,w]);
      curve([16,w],[8,w+3],[-8,w],[-8,-w]);
      contours.push(local.map(([x,y])=>[(r+x)*Math.cos(a)-y*Math.sin(a),(r+x)*Math.sin(a)+y*Math.cos(a)]));
    }
    // Separate flecks and pinholes share even-odd clipping with the main ink mass.
    for(let i=0;i<200;i++) {
      const a=random()*Math.PI*2;
      const r=radiusAt(a)+(i<110?3+random()*29:-random()*18);
      const cx=Math.cos(a)*r,cy=Math.sin(a)*r,rx=.7+random()*3.2,ry=.5+random()*1.8;
      contours.push(Array.from({length:8},(_,j)=>{const t=j/8*Math.PI*2;return [cx+Math.cos(t)*rx,cy+Math.sin(t)*ry];}));
    }
    inkShape=contours;
    return contours;
  }
  function liquidReveal(x,y) {
    const distance=Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y));
    const scale=distance/225*1.1;
    const contours=makeInkMask();
    return [0, 1].map(t => {
      const s = Math.max(.00001, scale * t);
      const path=contours.map(points=>points.map(([px,py],i)=>`${i?'L':'M'}${(x+px*s).toFixed(2)} ${(y+py*s).toFixed(2)}`).join(' ')+'Z').join(' ');
      return {clipPath:`path(evenodd, '${path}')`,offset:t};
    });
  }
  toggle.addEventListener('click', async () => {
    if (themeBusy) return;
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    if (readingLayout.matches || !document.startViewTransition) { storeTheme(next); return; }
    const rect = toggle.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const mask = makeInkMask();
    if (!mask) { storeTheme(next); return; }
    themeBusy = true;
    toggle.setAttribute('aria-busy', 'true');
    root.classList.add('theme-reveal');
    let revealAnimation = null;
    try {
      activeThemeTransition = document.startViewTransition(async () => {
        storeTheme(next);
        // Capture the heading and shader after they have drawn the new palette.
        await new Promise(resolve => setTimeout(resolve, 0));
      });
      await activeThemeTransition.ready;
      if (!reduced.matches) {
        revealAnimation = root.animate(liquidReveal(x, y), {
          duration: 1200,
          easing: 'cubic-bezier(.4,0,.6,1)',
          fill: 'both',
          pseudoElement: '::view-transition-new(root)'
        });
      } else activeThemeTransition.skipTransition();
      await activeThemeTransition.finished;
    } catch (error) {
      console.warn('Theme reveal fallback:', error);
      activeThemeTransition?.skipTransition();
      storeTheme(next);
    } finally {
      revealAnimation?.cancel();
      activeThemeTransition = null;
      root.classList.remove('theme-reveal');
      toggle.removeAttribute('aria-busy');
      themeBusy = false;
    }
  });
  reduced.addEventListener('change', () => {
    if (reduced.matches) activeThemeTransition?.skipTransition();
  });

  const footer = document.querySelector('.site-footer');
  // A short, theme-matched entrance. No artificial loading percentage.
  if (!readingLayout.matches) {
    const doors = document.createElement('div');
    doors.className = 'entry-doors';
    doors.setAttribute('aria-hidden', 'true');
    doors.innerHTML = '<div class="entry-door entry-left"></div><div class="entry-door entry-right"></div><span class="entry-mark"></span>';
    document.body.append(doors);
    const nav = document.querySelector('.nav');
    const main = document.querySelector('main');
    nav.inert = true;
    main.inert = true;
    footer.inert = true;
    let removed = false;
    let fallbackTimer;
    const finishEntry = () => {
      if (removed) return;
      removed = true;
      clearTimeout(fallbackTimer);
      doors.remove();
      nav.inert = false;
      main.inert = false;
      footer.inert = false;
      reduced.removeEventListener('change', finishEntry);
    };
    reduced.addEventListener('change', finishEntry);
    doors.addEventListener('transitionend', event => {
      if (event.target.classList.contains('entry-left') && event.propertyName === 'transform') finishEntry();
    });
    fallbackTimer = setTimeout(finishEntry, 2400);
    const minimum = new Promise(resolve => setTimeout(resolve, 400));
    const fonts = Promise.race([
      document.fonts ? document.fonts.ready.catch(() => {}) : Promise.resolve(),
      new Promise(resolve => setTimeout(resolve, 900))
    ]);
    Promise.all([minimum, fonts]).then(() => {
      if (!removed) requestAnimationFrame(() => doors.classList.add('is-open'));
    });
  }
  // RubberSegment, adapted to the site's buildless DOM. Both edges use slot
  // units so the cut and its duplicate labels stay aligned when fonts resize.
  function mountRubberSegment(track, reduced, navigate) {
    const buttons = [...track.querySelectorAll('[data-project]')];
    const count = buttons.length;
    const last = count - 1;
    const thumb = document.createElement('span');
    thumb.className = 'segment-thumb';
    thumb.setAttribute('aria-hidden', 'true');
    buttons.forEach(button => {
      const copy = document.createElement('span');
      copy.textContent = button.textContent;
      thumb.append(copy);
    });
    track.append(thumb);

    let selected = -1, animation, drag, ignoreClick = false;
    const clip = (l, r) => `inset(0 ${100 * (count - r) / count}% 0 ${100 * l / count}% round 7px)`;
    function select(index, motion = 'jump') {
      if (selected === index && motion === 'jump') return;
      const from = Math.max(0, selected);
      const start = motion === 'jump' || reduced.matches ? null : getComputedStyle(thumb).clipPath;
      animation?.cancel();
      selected = index;
      buttons.forEach((button, i) => button.setAttribute('aria-current', String(i === index)));
      const end = clip(index, index + 1);
      thumb.style.clipPath = end;
      if (reduced.matches || motion === 'jump') return;
      const dir = Math.sign(index - from);
      const squash = Math.min(.12, 3 * count / Math.max(1, thumb.clientWidth));
      const frames = [{ clipPath:start }];
      if (motion === 'stretch') {
        frames.push({ clipPath:clip(Math.min(from,index), Math.max(from,index) + 1), offset:.32 });
      }
      frames.push({ clipPath:clip(index + Math.max(0,dir) * squash, index + 1 + Math.min(0,dir) * squash), offset:.76 }, { clipPath:end });
      animation = thumb.animate(frames.map(frame => ({ ...frame, easing:'cubic-bezier(.23,1,.32,1)' })), {
        duration:motion === 'stretch' ? 495 : 340
      });
    }
    function choose(index, motion) {
      select(index, motion);
      navigate(index);
    }
    select(0);
    buttons.forEach((button, index) => {
      button.addEventListener('click', event => {
        if (ignoreClick && event.detail) return;
        if (index !== selected) choose(index, 'stretch');
        else if (readingLayout.matches) navigate(index);
      });
      button.addEventListener('keydown', event => {
        const targets = { ArrowLeft:index-1, ArrowUp:index-1, ArrowRight:index+1, ArrowDown:index+1, Home:0, End:last };
        if (!Object.hasOwn(targets, event.key)) return;
        event.preventDefault();
        const target = Math.max(0, Math.min(last, targets[event.key]));
        choose(target, 'jump');
        buttons[target].focus({ preventScroll:true });
      });
      button.addEventListener('pointerdown', event => {
        if (!event.isPrimary || event.button !== 0) return;
        ignoreClick = false;
        if (index !== selected) return;
        drag = { id:event.pointerId, start:event.clientX, width:thumb.clientWidth / count, samples:[], live:false };
        button.setPointerCapture(event.pointerId);
      });
    });
    track.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId) return;
      const delta = event.clientX - drag.start;
      if (!drag.live && Math.abs(delta) < 4) return;
      drag.live = true;
      track.dataset.dragging = '';
      animation?.cancel();
      const raw = selected + delta / drag.width;
      const l = Math.max(0, Math.min(last, raw));
      const over = raw - l;
      const squeeze = reduced.matches ? 0 : .55 * over / (1 + .55 * Math.abs(over));
      thumb.style.clipPath = clip(l + Math.max(0,squeeze), l + 1 + Math.min(0,squeeze));
      drag.samples = [...drag.samples, [event.timeStamp,event.clientX]].filter(([t]) => event.timeStamp - t <= 100);
    });
    function finish(event) {
      if (drag?.id !== event.pointerId) return;
      const d = drag;
      drag = null;
      delete track.dataset.dragging;
      if (!d.live) return;
      ignoreClick = true;
      if (event.type !== 'pointerup') { select(selected, 'land'); return; }
      const sample = d.samples.find(([t]) => event.timeStamp - t <= 100);
      const velocity = sample ? (event.clientX - sample[1]) / Math.max(8,event.timeStamp - sample[0]) : 0;
      const glide = Math.abs(velocity) > .11 ? Math.max(-2,Math.min(2,velocity)) * 94 : 0;
      const raw = selected + (event.clientX - d.start + glide) / d.width;
      const target = Math.max(0, Math.min(last, Math.round(raw)));
      choose(target, 'land');
    }
    for (const type of ['pointerup','pointercancel','lostpointercapture']) track.addEventListener(type, finish);
    return index => { if (!drag) select(index); };
  }
  // PixelSwap's growing tile mask, driven by scroll position. The later
  // card builds in from the right and recedes along the same path in reverse.
  function mountWorkPixelSwap(viewport, scenes) {
    if (!CSS.supports('clip-path', 'path("M0 0H1V1H0Z")')) return null;
    viewport.classList.add('work-pixel-swap');
    let tiles = [], lastPosition = -1;
    return {
      measure() {
        const width = viewport.clientWidth;
        const height = viewport.clientHeight;
        const size = Math.max(34, Math.min(54, Math.round(width / 23)), Math.ceil(Math.sqrt(width * height / 300)));
        const columns = Math.ceil(width / size);
        const rows = Math.ceil(height / size);
        const offsetX = (width - columns * size) / 2;
        const offsetY = (height - rows * size) / 2;
        tiles = [];
        for (let row = 0; row < rows; row++) {
          for (let column = 0; column < columns; column++) {
            // A stagger breaks up the edge while preserving a consistent wave.
            const stagger = ((row * 19 + column * 7) % 11) / 10;
            const order = (columns - 1 - column) / Math.max(1, columns - 1);
            tiles.push({
              x:offsetX + (column + .5) * size,
              y:offsetY + (row + .5) * size,
              delay:.66 * order + .12 * stagger,
              half:size / 2 + .75
            });
          }
        }
        lastPosition = -1;
      },
      paint(position) {
        if (position === lastPosition) return;
        lastPosition = position;
        const base = Math.floor(position);
        const amount = position - base;
        const incoming = amount > 0 ? base + 1 : -1;
        scenes.forEach((scene, i) => {
          scene.classList.toggle('pixel-visible', i === base || i === incoming);
          if (i !== incoming) scene.style.removeProperty('clip-path');
        });
        if (incoming === -1) return;

        const path = [];
        for (const { x, y, delay, half } of tiles) {
          const grow = Math.max(0, Math.min(1, (amount - delay) / .22));
          if (!grow) continue;
          const radius = half * (1 - (1 - grow) ** 2);
          const left = (x - radius).toFixed(1);
          const right = (x + radius).toFixed(1);
          const top = (y - radius).toFixed(1);
          const bottom = (y + radius).toFixed(1);
          path.push(`M${left} ${top}H${right}V${bottom}H${left}Z`);
        }
        scenes[incoming].style.clipPath = path.length ? `path("${path.join('')}")` : 'inset(50%)';
      }
    };
  }

  /* Work uses the same timeline for project navigation and the gallery reveal. */
  function mountWorkChapter(section, stage, destination, reduced, wake) {
    const portfolio = document.getElementById('selected-work');
    const heading = portfolio.querySelector('.portfolio-heading');
    new ResizeObserver(() => {
      if (readingLayout.matches) portfolio.style.setProperty('--work-heading-height', heading.offsetHeight + 'px');
    }).observe(heading);
    const anchor = document.createComment('Page 3 position inside the sticky stage');
    portfolio.before(anchor);
    const scenes = [...portfolio.querySelectorAll('.work-scene')];
    const pixelSwap = mountWorkPixelSwap(portfolio.querySelector('.work-viewport'), scenes);
    function syncWorkTheme(index) {
      const theme = scenes[index].dataset.workTheme;
      if (root.dataset.workTheme !== theme) root.dataset.workTheme = theme;
    }
    const lines = scenes.map(scene => [...scene.querySelectorAll('.work-line')]);
    const sweep = document.querySelector('.work-sweep');
    const header = document.querySelector('.nav');
    let brandCrossing = .1, controlsCrossing = .9;
    const indexLabel = document.getElementById('work-index');
    const previous = document.getElementById('work-prev');
    const next = document.getElementById('work-next');
    const syncSegment = mountRubberSegment(portfolio.querySelector('.work-directory'), reduced, goToProject);
    let requestedProject = null;
    const video = document.getElementById('work-motion');
    const shots = [...portfolio.querySelectorAll('[data-shot]')];
    const filmSlot = video.parentElement;
    const poster = filmSlot.querySelector('.motion-poster');
    let unit = innerHeight, foldDistance = 1, width = innerWidth;
    let active = -1, workVisible = false, pointerX = 0, pointerY = 0, mouseX = 0, mouseY = 0;
    let videoReady = false, userPaused = false, playPending = false;
    let pendingShot = null;
    let focusProject = null;
    const clamp = value => Math.max(0, Math.min(1, value));
    const smooth = value => { const t = clamp(value); return t * t * (3 - 2 * t); };
    // In viewport units: reading hold, sweep, first study, side slide, second
    // study, side slide, third study. The final .15 leaves room to settle.
    const timeline = { hold: .45, sweepEnd: 1.35, firstEnd: 2.3, secondStart: 2.95, secondEnd: 3.8, thirdStart: 4.45 };

    const studio = document.querySelector('.studio-sculpture');
    const browserPreview = portfolio.querySelector('.showcase-window');
    const mobileReveals = [
      surface,
      destination.querySelector('.capability-heading'),
      browserPreview,
      ...portfolio.querySelectorAll('.brief-desk, .film-screen')
    ];
    let revealObserver;
    let lastStudioTurn = -1;
    function syncMobileMotion() {
      revealObserver?.disconnect();
      revealObserver = null;
      mobileReveals.forEach(element => element.classList.remove('entered-view'));
      studio.style.removeProperty('--turn');
      lastStudioTurn = -1;
      if (!readingLayout.matches || reduced.matches) return;
      revealObserver = new IntersectionObserver((entries, observer) => {
        for (const entry of entries) {
          if (entry.target === browserPreview) {
            if (entry.isIntersecting && entry.intersectionRatio >= .12) {
              // The unfold changes the preview's own bounds. Stop watching before it moves.
              observer.unobserve(browserPreview);
              browserPreview.classList.add('entered-view');
            }
            continue;
          }
          if (!entry.isIntersecting || (entry.target === surface && entry.intersectionRatio < .12)) {
            entry.target.classList.remove('entered-view');
          } else if (entry.intersectionRatio >= .12) entry.target.classList.add('entered-view');
        }
      }, { rootMargin:'0px 0px -7% 0px', threshold:.12 });
      mobileReveals.forEach(element => revealObserver.observe(element));
    }
    reduced.addEventListener('change', syncMobileMotion);

    function syncLayout() {
      if (readingLayout.matches) {
        section.after(portfolio);
        surface.inert = destination.inert = false;
        surface.style.pointerEvents = '';
        stage.removeAttribute('style');
        scenes.forEach(scene => { scene.inert = false; scene.removeAttribute('aria-hidden'); });
        portfolio.inert = false;
        portfolio.removeAttribute('aria-hidden');
        pointerX = pointerY = mouseX = mouseY = 0;
        root.classList.remove('work-sweeping', 'sweep-brand-passed', 'sweep-controls-passed');
      } else {
        anchor.after(portfolio);
        active = -1;
      }
      root.classList.toggle('reading-layout', readingLayout.matches);
      syncMobileMotion();
      if (readingLayout.matches) comparisonPreview?.cancel();
      syncFilm();
    }
    function measure(distance) {
      foldDistance = distance;
      width = document.documentElement.clientWidth;
      const brandRect = header.querySelector('.brand').getBoundingClientRect();
      const controlsRect = header.querySelector('.nav-right').getBoundingClientRect();
      brandCrossing = (brandRect.left + brandRect.width / 2) / width;
      controlsCrossing = (controlsRect.left + controlsRect.width / 2) / width;
      const baseHeight = section.querySelector('.journey-baseline').offsetHeight;
      unit = readingLayout.matches ? innerHeight : Math.max(1, (section.offsetHeight - baseHeight - destination.offsetHeight) / 5.25);
      if (!readingLayout.matches) pixelSwap?.measure();
    }
    function loadFilm() {
      if (!video.hasAttribute('src')) {
        video.preload = readingLayout.matches ? 'none' : 'metadata';
        video.poster = poster.currentSrc || poster.src;
        video.src = matchMedia(compactViewport).matches
          ? video.dataset.mobileSrc : video.dataset.src;
        video.hidden = false;
      }
    }
    function syncFilm() {
      if (!workVisible || active !== 2 || document.hidden) {
        video.pause();
        return;
      }
      loadFilm();
      if (!videoReady || readingLayout.matches || userPaused || !video.paused || playPending) return;
      playPending = true;
      video.play().catch(error => {
        if (error.name !== 'AbortError') userPaused = true;
      }).finally(() => {
        playPending = false;
        if (!workVisible || active !== 2 || document.hidden) video.pause();
      });
    }
    function paintParallax(dt) {
      const follow = 1 - Math.exp(-dt / 70);
      mouseX += (pointerX - mouseX) * follow;
      mouseY += (pointerY - mouseY) * follow;
      if (Math.abs(pointerX - mouseX) < .01) mouseX = pointerX;
      if (Math.abs(pointerY - mouseY) < .01) mouseY = pointerY;
      portfolio.style.setProperty('--mouse-x', `${mouseX.toFixed(2)}px`);
      portfolio.style.setProperty('--mouse-y', `${mouseY.toFixed(2)}px`);
    }
    function paint(distance, dt, sweepY = null) {
      if (readingLayout.matches) {
        if (!reduced.matches && (lastStudioTurn !== 48 || scrollY <= innerHeight)) {
          // Follow the native scroll. At rest and beyond the hero there are no animation frames to sustain.
          const turn = Math.round(clamp(scrollY / Math.max(1, surface.offsetHeight)) * 48);
          if (turn !== lastStudioTurn) {
            studio.style.setProperty('--turn', turn + 'deg');
            lastStudioTurn = turn;
          }
        }
        const viewport = innerHeight;
        const { top, bottom } = portfolio.getBoundingClientRect();
        const onScreen = top < viewport && bottom > 0;
        let visible = false;
        if (onScreen) {
          const eye = Math.min(viewport * .5, Math.max(header.offsetHeight, heading.getBoundingClientRect().bottom) + 24);
          const current = scenes.findIndex(scene => scene.getBoundingClientRect().bottom >= eye);
          active = current < 0 ? scenes.length - 1 : current;
          const film = filmSlot.getBoundingClientRect();
          visible = film.bottom > 0 && film.top < viewport;
          syncSegment(active);
          syncWorkTheme(active);
        }
        if (visible !== workVisible || (visible && !video.hasAttribute('src'))) {
          workVisible = visible;
          if (visible) loadFilm();
          else video.pause();
        }
        root.classList.toggle('work-active', destination.getBoundingClientRect().top <= header.offsetHeight && top > header.offsetHeight);
        root.classList.toggle('portfolio-active', top <= header.offsetHeight + 1 && bottom > header.offsetHeight + 1);
        return;
      }
      const d = (distance - foldDistance) / unit;
      const reveal = smooth((d - timeline.hold) / (timeline.sweepEnd - timeline.hold));
      const sideA = smooth((d - timeline.firstEnd) / (timeline.secondStart - timeline.firstEnd));
      const sideB = smooth((d - timeline.secondEnd) / (timeline.thirdStart - timeline.secondEnd));
      const position = sideA + sideB;
      const sceneIndex = Math.round(position);
      if (sceneIndex === requestedProject) requestedProject = null;
      if (requestedProject === null) syncSegment(sceneIndex);
      const sweeping = sweepY !== null;
      const visible = !sweeping && reveal >= .995 && !section.inert;
      root.classList.toggle('work-sweeping', sweeping);
      root.classList.toggle('sweep-brand-passed', sweeping && reveal > brandCrossing);
      root.classList.toggle('sweep-controls-passed', sweeping && reveal > controlsCrossing);
      header.style.setProperty('--header-cut', `${100 - reveal * 100}%`);
      if (sweeping) {
        destination.style.setProperty('--service-cut', `${reveal * 100}%`);
        destination.style.setProperty('--sweep-offset', `${scrollY - sweepY}px`);
      }
      stage.style.setProperty('--page-two-cut', `${reveal * 100}%`);
      sweep.style.setProperty('--sweep-x', `${reveal * width}px`);
      sweep.style.setProperty('--sweep-opacity', sweeping ? String(clamp(Math.min(reveal, 1 - reveal) * 22)) : '0');
      if (pixelSwap) pixelSwap.paint(position);
      else portfolio.style.setProperty('--scene-x', `${-position * 100}%`);
      portfolio.style.setProperty('--work-progress', clamp((d - timeline.sweepEnd) / (openings.at(-1) - timeline.sweepEnd)));
      // Transform each line through a fixed mask. Scroll can reverse it cleanly.
      const arrivals = [.94, 2.66, 4.16];
      lines.forEach((group, i) => group.forEach((line, j) => {
        const amount = smooth((d - arrivals[i] - j * .065) / .23);
        line.style.setProperty('--line-y', `${(1 - amount) * 115}%`);
      }));
      paintParallax(dt);
      root.classList.toggle('portfolio-active', reveal > .5 && !section.inert);
      // Never leave focusable controls behind a clipped page or offscreen scene.
      if (sweeping || reveal > .001) destination.inert = true;
      portfolio.inert = !visible;
      portfolio.setAttribute('aria-hidden', String(!visible));
      scenes.forEach((scene, i) => {
        scene.inert = !visible || i !== sceneIndex;
        scene.setAttribute('aria-hidden', String(!visible || i !== sceneIndex));
      });
      if (focusProject !== null && currentStop !== focusProject + 2) focusProject = null;
      if (visible && focusProject === sceneIndex && !transition) {
        focusProjectHeading(sceneIndex);
        focusProject = null;
      }
      if (active !== sceneIndex || workVisible !== visible) {
        active = sceneIndex;
        syncWorkTheme(sceneIndex);
        workVisible = visible;
        if (active !== 0 || !visible) comparisonPreview?.cancel();
        if (active === 0 && visible && liveMode) loadDreamShowz();
        indexLabel.textContent = String(sceneIndex + 1).padStart(2, '0');
        previous.disabled = sceneIndex === 0;
        next.disabled = sceneIndex === 2;
        pointerX = pointerY = 0;
        syncFilm();
      }
    }
    const openings = [1.4, 2.98, 4.48];
    const range = document.getElementById('compare-sites');
    const comparison = range.parentElement;
    const previewButton = document.getElementById('compare-preview');
    const display = document.getElementById('dreamshowz-display');
    const liveWindow = document.getElementById('dreamshowz-live');
    const liveButton = document.getElementById('show-dreamshowz-live');
    const compareButton = document.getElementById('show-dreamshowz-compare');
    const liveHint = document.getElementById('dreamshowz-live-hint');
    const mobileFrame = matchMedia('(max-width:700px)');
    let liveMode = liveButton.getAttribute('aria-pressed') === 'true', liveReady = false, liveFrame;
    let comparisonPreview;

    function sizeDreamShowzFrame() {
      if (!liveFrame) return;
      const { clientWidth, clientHeight } = display;
      if (!clientWidth || !clientHeight) return;
      const scale = mobileFrame.matches ? 1 : Math.min(1, clientWidth / 1280);
      liveFrame.style.width = clientWidth / scale + 'px';
      liveFrame.style.height = clientHeight / scale + 'px';
      liveFrame.style.transform = `scale(${scale})`;
    }
    function setDreamShowzView(showLive) {
      liveMode = showLive;
      if (showLive) comparisonPreview?.cancel();
      display.classList.toggle('is-live', showLive);
      comparison.inert = showLive;
      liveWindow.hidden = !showLive || !liveReady;
      liveButton.setAttribute('aria-pressed', String(showLive));
      compareButton.setAttribute('aria-pressed', String(!showLive));
      previewButton.hidden = showLive;
      liveHint.hidden = !showLive;
      liveHint.textContent = liveReady ? 'Scroll inside to explore' : 'Loading live site…';
    }
    function loadDreamShowz() {
      if (liveFrame || !liveMode) return;
      const frame = document.createElement('iframe');
      frame.title = 'DreamShowz live website';
      frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox');
      frame.allow = 'fullscreen';
      frame.addEventListener('load', () => {
        liveReady = true;
        setDreamShowzView(liveMode);
      }, { once:true });
      frame.src = document.getElementById('dreamshowz-visit').href;
      liveFrame = frame;
      sizeDreamShowzFrame();
      liveWindow.append(frame);
    }
    new ResizeObserver(sizeDreamShowzFrame).observe(display);
    mobileFrame.addEventListener('change', sizeDreamShowzFrame);
    setDreamShowzView(liveMode);
    liveButton.addEventListener('click', () => { setDreamShowzView(true); loadDreamShowz(); });
    compareButton.addEventListener('click', () => setDreamShowzView(false));
    range.addEventListener('input', () => {
      comparison.style.setProperty('--before-width', range.value + '%');
    });
    for (const event of ['pointerdown', 'focus']) {
      range.addEventListener(event, () => comparisonPreview?.cancel());
    }
    previewButton.addEventListener('click', () => {
      if (comparisonPreview) {
        comparisonPreview.cancel();
        return;
      }
      const original = range.value + '%';
      const opposite = range.valueAsNumber < 50 ? '100%' : '0%';
      if (reduced.matches) {
        range.value = opposite.slice(0, -1);
        comparison.style.setProperty('--before-width', opposite);
        return;
      }
      comparisonPreview = comparison.animate([
        { '--before-width':original, easing:'cubic-bezier(.4,0,.2,1)' },
        { '--before-width':opposite, offset:.38 },
        { '--before-width':opposite, offset:.57, easing:'cubic-bezier(.4,0,.2,1)' },
        { '--before-width':original }
      ], { duration:1700 });
      previewButton.textContent = 'Stop preview';
      const restore = () => {
        comparisonPreview = null;
        previewButton.textContent = 'Preview comparison';
      };
      comparisonPreview.finished.then(restore, restore);
    });
    const detail = document.getElementById('redesign-detail');
    const inspect = document.getElementById('inspect-redesign');
    const closeDetail = document.getElementById('close-redesign');
    const detailRange = document.getElementById('compare-redesign');
    inspect.addEventListener('click', () => detail.showModal());
    closeDetail.addEventListener('click', () => detail.close());
    detail.addEventListener('close', () => inspect.focus({ preventScroll:true }));
    detail.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const edge = event.shiftKey ? closeDetail : detailRange;
      if (document.activeElement !== edge) return;
      event.preventDefault();
      (event.shiftKey ? detailRange : closeDetail).focus();
    });
    detailRange.addEventListener('input', () => {
      detailRange.parentElement.style.setProperty('--before-width', detailRange.value + '%');
    });
    function focusProjectHeading(target) {
      const heading = document.getElementById(scenes[target].getAttribute('aria-labelledby'));
      heading.tabIndex = -1;
      heading.focus({ preventScroll:true });
    }
    function goToProject(target, moveFocus = false) {
      if (readingLayout.matches) {
        scenes[target].scrollIntoView({ block:'start', behavior:reduced.matches ? 'instant' : 'smooth' });
        if (moveFocus) focusProjectHeading(target);
        return;
      }
      focusProject = moveFocus ? target : null;
      goToStop(target + 2, false, target);
    }
    previous.addEventListener('click', () => goToProject(Math.max(0, active - 1)));
    next.addEventListener('click', () => goToProject(Math.min(2, active + 1)));

    const brief = document.getElementById('brief-review');
    const headline = document.getElementById('brief-headline');
    const briefLabel = brief.querySelector('label');
    const status = document.getElementById('brief-status');
    const approve = brief.querySelector('[type="submit"]');
    headline.addEventListener('input', () => headline.setCustomValidity(''));
    brief.addEventListener('submit', event => {
      event.preventDefault();
      if (!headline.value.trim()) {
        headline.setCustomValidity('Enter a headline to approve this draft.');
        headline.reportValidity();
        return;
      }
      const approved = !headline.readOnly;
      headline.readOnly = approved;
      brief.classList.toggle('approved', approved);
      briefLabel.textContent = approved ? 'Approved post preview' : 'Draft headline';
      status.textContent = approved ? 'Approved by owner' : 'Awaiting owner review';
      approve.textContent = approved ? 'Edit draft' : 'Approve draft';
      if (!approved) headline.focus({ preventScroll:true });
    });
    portfolio.addEventListener('pointermove', event => {
      if (readingLayout.matches || !workVisible || event.pointerType !== 'mouse') return;
      const visual = event.target.closest('.work-scene');
      if (!visual) { pointerX = pointerY = 0; wake(); return; }
      const rect = visual.getBoundingClientRect();
      pointerX = ((event.clientX - rect.left) / rect.width - .5) * 10;
      pointerY = ((event.clientY - rect.top) / rect.height - .5) * 7;
      wake();
    }, { passive:true });
    portfolio.addEventListener('pointerleave', () => { pointerX = pointerY = 0; wake(); });

    // Real asset paths are always attempted. Fallbacks appear only on failure.
    portfolio.querySelectorAll('.comparison .asset-slot').forEach(slot => {
      const image = slot.querySelector('img');
      const fallback = slot.querySelector('.asset-fallback');
      const loaded = () => { slot.classList.add('is-loaded'); slot.classList.remove('is-missing'); fallback.setAttribute('aria-hidden','true'); };
      const failed = () => { slot.classList.remove('is-loaded'); slot.classList.add('is-missing'); fallback.setAttribute('aria-hidden','false'); };
      image.addEventListener('load', loaded);
      image.addEventListener('error', failed);
      if (image.complete) image.naturalWidth ? loaded() : failed();
    });
    let posterFailed = false, filmFailed = false;
    function syncFilmFallback() {
      const missing = posterFailed && filmFailed;
      filmSlot.classList.toggle('is-missing', missing);
      filmSlot.querySelector('.asset-fallback').setAttribute('aria-hidden', String(!missing));
    }
    const posterLoaded = () => { posterFailed = false; filmSlot.classList.add('has-poster'); syncFilmFallback(); };
    const posterError = () => { posterFailed = true; filmSlot.classList.remove('has-poster'); syncFilmFallback(); };
    const filmLoaded = () => {
      filmFailed = false; videoReady = true;
      filmSlot.classList.add('has-video'); shots.forEach(button => { button.disabled = false; });
      syncFilmFallback(); syncFilm();
    };
    const filmError = () => {
      filmFailed = true; videoReady = false;
      pendingShot = null;
      video.hidden = true;
      filmSlot.classList.remove('has-video'); shots.forEach(button => { button.disabled = true; });
      syncFilmFallback();
    };
    poster.addEventListener('load', posterLoaded);
    poster.addEventListener('error', posterError);
    if (poster.complete) poster.naturalWidth ? posterLoaded() : posterError();
    video.addEventListener('loadeddata', filmLoaded);
    video.addEventListener('loadedmetadata', () => {
      videoReady = true;
      if (pendingShot !== null && workVisible) video.currentTime = pendingShot;
      pendingShot = null;
      syncFilm();
    });
    video.addEventListener('error', filmError);
    if (video.readyState >= 2) filmLoaded(); else if (video.error) filmError();
    video.addEventListener('play', () => { userPaused = false; });
    video.addEventListener('pause', () => {
      if (workVisible && active === 2 && !document.hidden) userPaused = true;
    });
    const playhead = portfolio.querySelector('.film-playhead');
    const elapsed = document.getElementById('film-elapsed');
    let previousFilmTime = 0;
    video.addEventListener('timeupdate', () => {
      const time = video.currentTime;
      const duration = video.duration;
      const jump = time < previousFilmTime || time - previousFilmTime > .55;
      playhead.style.setProperty('--playhead-duration', jump || reduced.matches ? '0ms' : '200ms');
      playhead.style.setProperty('--playhead', Number.isFinite(duration) && duration > 0 ? clamp(time / duration) : 0);
      elapsed.textContent = '00:' + String(Math.floor(time)).padStart(2, '0');
      previousFilmTime = time;
      const current = shots.filter(button => Number(button.dataset.shot) <= video.currentTime).pop();
      shots.forEach(button => button.setAttribute('aria-current', String(button === current)));
    });
    shots.forEach(button => button.addEventListener('click', () => {
      loadFilm();
      const shot = Number(button.dataset.shot);
      if (video.readyState >= 1) video.currentTime = shot;
      else pendingShot = shot;
      video.play().catch(error => { if (error.name !== 'AbortError') userPaused = true; });
    }));
    document.addEventListener('visibilitychange', () => { syncFilm(); wake(); });
    syncLayout();
    return {
      paint, paintParallax, measure, syncLayout, goToProject,
      selectProject(index) {
        requestedProject = index;
        if (index !== null) syncSegment(index);
      },
      projectPositions: () => openings.map(opening => (foldDistance + opening * unit) / foldDistance),
      sweepStart: () => (foldDistance + timeline.hold * unit) / foldDistance,
      sweepEnd: () => (foldDistance + timeline.sweepEnd * unit) / foldDistance,
      isSettling: () => Math.abs(pointerX - mouseX) > .01 || Math.abs(pointerY - mouseY) > .01
    };
  }
  const faq = document.getElementById('faq');
  const contact = document.getElementById('contact');
  const section = document.querySelector('.journey');
  const surface = document.querySelector('.surface');
  const destination = document.querySelector('.destination');
  mountServicesAccordion(destination);
  const stage = document.querySelector('.stage');
  const baseline = document.querySelector('.journey-baseline');
  const workChapter = mountWorkChapter(section, stage, destination, reduced, schedule);
  const chapters = [
    surface, destination, document.getElementById('selected-work'),
    document.querySelector('.research-scene'), document.querySelector('.cursor-scene'), faq, contact
  ];
  const faqStop = chapters.length - 2;
  const contactStop = chapters.length - 1;
  const chapterHashes = new Map([
    ['#home', 0], ['#work', 1], ['#selected-work', 2], ['#dreamshowz-title', 2],
    ['#research-title', 3], ['#motion-title', 4], ['#faq', 5], ['#contact', 6]
  ]);
  const shortcutNav = document.querySelector('.nav-shortcuts');
  const shortcuts = [...shortcutNav.querySelectorAll('[data-chapter-link]')];
  const menuToggle = shortcutNav.querySelector('.nav-menu-toggle');
  let activeShortcut = null;

  function syncShortcutChapter(chapter) {
    const target = chapter === 1 ? '#work' : chapter === faqStop ? '#faq' :
      chapter >= 2 && chapter < faqStop ? '#selected-work' : null;
    if (target === activeShortcut) return;
    activeShortcut = target;
    for (const link of shortcuts) {
      if (link.hash === target) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }
  let serviceHeight = 0;
  let stageHeight = 0;
  let maxProgress = 1;
  let frame = 0;
  let sectionTop = 0;
  let travel = 1;
  let stops = [0, 1];
  let currentStop = 0;
  let readingChapter = 0;
  let faqExit = null;
  let transition = null;
  let progress = 0;
  let lastFrame = 0;
  let commandedY = null;
  let nativeScroll = false;
  function readProgress() {
    const offset = scrollY - sectionTop;
    return Math.max(0, Math.min(maxProgress, offset <= travel + serviceHeight
      ? Math.min(offset, travel) / travel
      : (offset - serviceHeight) / travel));
  }
  function measure() {
    sectionTop = section.getBoundingClientRect().top + scrollY;
    stageHeight = readingLayout.matches ? innerHeight : stage.offsetHeight;
    travel = Math.max(1, baseline.offsetHeight - stageHeight);
    serviceHeight = readingLayout.matches ? 0 : destination.offsetHeight;
    maxProgress = Math.max(1, (section.offsetHeight - stageHeight - serviceHeight) / travel);
    workChapter.measure(travel);
    stops = [0, 1, ...workChapter.projectPositions(), maxProgress, maxProgress];
  }
  function paintIntro(p) {
    // Keep animated properties local to the sticky scene.
    const style = stage.style;
    style.setProperty('--progress', p);
    const unfold = p * p * (3 - 2 * p);
    const arc = reduced.matches ? 0 : Math.sin(p * Math.PI);
    style.setProperty('--fold', `${-arc * 24}deg`);
    style.setProperty('--surface-scale', 1 - arc * .075);
    style.setProperty('--surface-radius', `${arc * 24}px`);
    style.setProperty('--reflection', arc * .6);
    style.setProperty('--reflection-y', `${115 - p * 155}%`);
    style.setProperty('--edge-light', arc);
    root.classList.toggle('work-active', p > .58);
    style.setProperty('--lift', `${-unfold * (reduced.matches ? 0 : 108)}%`);
    style.setProperty('--fade', reduced.matches ? 1 - p : 1);
    style.setProperty('--copy-opacity', Math.max(0, 1 - p * 1.45));
    style.setProperty('--copy-y', reduced.matches ? '0px' : `${-p * 38}px`);
    style.setProperty('--work-scale', reduced.matches ? 1 : .93 + unfold * .07);
    style.setProperty('--work-y', reduced.matches ? '0px' : `${(1 - unfold) * 32}px`);
    surface.inert = p > .5;
    destination.inert = p < .85;
    surface.style.pointerEvents = p > .85 ? 'none' : '';
  }
  const isServicesStop = () => !readingLayout.matches && currentStop === 1;
  const isFooterStop = () => !readingLayout.matches && currentStop >= faqStop;
  function revealFaq() {
    if (reduced.matches) return;
    faq.querySelector('.faq-inner').animate(
      [{ opacity:0, transform:'translateY(14px)' }, { opacity:1, transform:'none' }],
      { duration:400, easing:'cubic-bezier(.23,1,.32,1)' }
    );
  }
  function paint(p, dt = 16.67, sweepY = null) {
    if (!readingLayout.matches) {
      section.inert = isFooterStop();
      faq.inert = contact.inert = !isFooterStop();
      paintIntro(Math.min(1, p));
    }
    workChapter.paint(p * travel, dt, sweepY);
    if (isFooterStop()) root.classList.remove('work-active');
    if (readingLayout.matches) {
      const viewportMarker = innerHeight * .33;
      let chapter = readingChapter;
      while (chapter > 0 && chapters[chapter].getBoundingClientRect().top > viewportMarker) chapter--;
      while (chapter + 1 < chapters.length && chapters[chapter + 1].getBoundingClientRect().top <= viewportMarker) chapter++;
      if (chapter === faqStop && readingChapter === faqStop - 1 && !reduced.matches) {
        revealFaq();
      }
      readingChapter = chapter;
    }
    syncShortcutChapter(readingLayout.matches ? readingChapter : currentStop);
  }
  function stopY(index = currentStop) {
    if (index >= faqStop) return Math.round(chapters[index].getBoundingClientRect().top + scrollY);
    return Math.round(sectionTop + stops[index] * travel + (index > 1 ? serviceHeight : 0));
  }
  function moveScroll(top) {
    scrollTo({ top, behavior:'instant' });
    commandedY = scrollY;
  }
  function syncScrollPosition() {
    if (Math.abs(scrollY - stopY()) > 1) moveScroll(stopY());
  }
  function clearFold() {
    root.classList.remove('hero-folding');
    destination.style.removeProperty('--fold-offset');
  }
  function cancelFaqExit() {
    faqExit?.cancel();
    faqExit = null;
  }
  function foldAt(p) {
    if (p <= 0 || p >= 1) { clearFold(); return; }
    root.classList.add('hero-folding');
    destination.style.setProperty('--fold-offset', `${scrollY - sectionTop - travel}px`);
  }
  function servicesEnd() {
    return stopY(1) + Math.max(0, serviceHeight - stageHeight);
  }
  function scrubProgress() {
    const start = servicesEnd();
    const end = stopY(2);
    if (scrollY <= start || scrollY >= end) return readProgress();
    const sweepStart = workChapter.sweepStart();
    return sweepStart + (stops[2] - sweepStart) * (scrollY - start) / (end - start);
  }
  function sweepAt(p) {
    if (p < 1 || p >= workChapter.sweepEnd()) return null;
    const anchor = servicesEnd();
    return scrollY > anchor + 1 ? anchor : null;
  }
  function syncNativePosition(dt) {
    progress = scrubProgress();
    currentStop = scrollY >= stopY(contactStop) - 1 ? contactStop : scrollY >= stopY(faqStop) - 1 ? faqStop :
      stops.slice(0, faqStop).reduce((closest, stop, index) =>
        Math.abs(stop - progress) < Math.abs(stops[closest] - progress) ? index : closest, 0);
    foldAt(progress);
    paint(progress, dt, sweepAt(progress));
  }
  function goToStop(index, instant = false, selectedProject = null) {
    const next = Math.max(0, Math.min(stops.length - 1, index));
    if (readingLayout.matches) {
      chapters[next].scrollIntoView({ block:'start', behavior:reduced.matches || instant ? 'instant' : 'smooth' });
      return;
    }
    const previous = currentStop;
    const blurFaq = next === faqStop && previous === faqStop - 1 && !instant && !transition;
    cancelFaqExit();
    if (next === previous && next < faqStop && (transition || Math.abs(scrollY - stopY(next)) <= 1)) return;
    const fromY = scrollY;
    const toY = stopY(next);
    const freeTravel = next >= faqStop || previous >= faqStop || (next === 0 && progress > 1);
    const from = progress;
    const to = stops[next];
    const sweepStart = workChapter.sweepStart();
    const forwardSweep = !instant && !freeTravel && previous === 1 && from <= sweepStart && next >= 2;
    const reverseSweep = !instant && !freeTravel && from > sweepStart && from <= stops[2] && next === 1;
    const sweepY = forwardSweep ? fromY : reverseSweep ? stopY(1) : null;
    workChapter.selectProject(forwardSweep ? null : selectedProject);
    currentStop = next;
    nativeScroll = false;
    if (instant || Math.abs(toY - fromY) <= 1) {
      transition = null;
      clearFold();
      moveScroll(toY);
      progress = to;
      paint(progress);
      return;
    }
    if (blurFaq) {
      faqExit = stage.animate([{ filter:'blur(0)' }, { filter:'blur(8px)' }],
        { duration:420, easing:'ease-in-out', fill:'forwards' });
    }
    transition = {
      from:forwardSweep ? sweepStart : from,
      to:forwardSweep ? stops[2] : reverseSweep ? sweepStart : to,
      fromY,
      toY:forwardSweep ? stopY(2) : toY,
      freeTravel,
      sweepY,
      start:performance.now(),
      duration:forwardSweep || reverseSweep ? 1050 : 760,
      blurFaq
    };
    // Release the destination's controls before a contact CTA moves focus.
    if (next >= faqStop) faq.inert = contact.inert = false;
    else if (sweepY !== null) { progress = transition.from; paint(progress, 16.67, sweepY); }
    schedule();
  }
  function animate(now) {
    frame = 0;
    const dt = lastFrame ? Math.min(64, now - lastFrame) : 16.67;
    lastFrame = now;
    if (readingLayout.matches) { paint(0, dt); return; }
    if (nativeScroll) {
      nativeScroll = false;
      syncNativePosition(dt);
    }
    const wasTransitioning = Boolean(transition);
    let focusAfter;
    if (transition) {
      const t = Math.min(1, Math.max(0, (now - transition.start) / transition.duration));
      const eased = t * t * (3 - 2 * t);
      moveScroll(transition.fromY + (transition.toY - transition.fromY) * eased);
      progress = transition.freeTravel ? scrubProgress() : transition.from + (transition.to - transition.from) * eased;
      foldAt(progress);
      if (t === 1 && transition.sweepY !== null && currentStop > 2) {
        transition = { from:progress, to:stops[currentStop], fromY:scrollY, toY:stopY(), sweepY:null, start:now, duration:760 };
      } else if (t === 1) {
        const reveal = transition.blurFaq;
        focusAfter = transition.focus;
        progress = stops[currentStop];
        transition = null;
        wheelResumeAt = now + 120;
        cancelFaqExit();
        clearFold();
        if (reveal) revealFaq();
      }
    }
    if (wasTransitioning) paint(progress, dt, transition ? transition.sweepY ?? sweepAt(progress) : null);
    else workChapter.paintParallax(dt);
    focusAfter?.focus({ preventScroll:true });
    if (transition || workChapter.isSettling()) frame = requestAnimationFrame(animate);
    else lastFrame = 0;
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(animate); }

  // Accumulate small wheel ticks, then let the current chapter settle before accepting more.
  let lastWheel = -Infinity;
  let wheelDistance = 0, wheelDirection = 0, wheelResumeAt = 0;
  function collectWheel(delta, now, nativeOnly = false) {
    const direction = Math.sign(delta);
    if (!direction) return;
    if (now - lastWheel > 170 || direction !== wheelDirection) wheelDistance = 0;
    lastWheel = now;
    wheelDirection = direction;
    if (transition || faqExit || nativeOnly || now < wheelResumeAt) {
      wheelDistance = 0;
      return;
    }
    wheelDistance += Math.abs(delta);
    if (Math.abs(delta) >= 72 || wheelDistance >= 104) {
      wheelDistance = 0;
      goToStop(currentStop + direction);
    }
  }
  function canScrollInside(target, delta) {
    const pane = target.closest('textarea');
    if (!pane) return false;
    return delta > 0 ? pane.scrollTop + pane.clientHeight < pane.scrollHeight - 1 : pane.scrollTop > 0;
  }
  function canScrollServices(delta) {
    if (!isServicesStop()) return false;
    if (delta < 0) return scrollY > stopY() + 1;
    return destination.getBoundingClientRect().bottom > innerHeight + 1;
  }
  function canScrollFooter(delta) {
    if (!isFooterStop()) return false;
    if (delta < 0) return scrollY > stopY() + 1;
    return currentStop === contactStop || faq.getBoundingClientRect().bottom > innerHeight + 1;
  }
  const dialogOpen = () => Boolean(document.querySelector('dialog[open]'));
  function onWheel(event) {
    if (event.defaultPrevented || reduced.matches || event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY) || dialogOpen()) return;
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1);
    const documentScroll = !transition &&
      (canScrollServices(delta) || canScrollFooter(delta));
    const nested = documentScroll || canScrollInside(event.target, delta);
    if (!nested && event.cancelable) event.preventDefault();
    collectWheel(delta, performance.now(), nested);
  }

  function onReadingWheel(event) {
    if (root.classList.contains('reading-wheel') || event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
    root.classList.add('reading-wheel');
  }
  let touch = null;
  window.addEventListener('touchstart', event => {
    touch = null;
    if (readingLayout.matches) {
      root.classList.remove('reading-wheel');
      return;
    }
    if (dialogOpen() || event.touches.length !== 1 || event.target.closest('input, textarea, video, .work-directory')) return;
    const point = event.touches[0];
    touch = { x:point.clientX, y:point.clientY, start:performance.now(), used:false, nested:false };
  }, { passive:true });
  function onTouchMove(event) {
    if (!touch || event.defaultPrevented || event.touches.length !== 1 || reduced.matches) return;
    const point = event.touches[0];
    const delta = touch.y - point.clientY;
    if (Math.abs(delta) < 7 || Math.abs(point.clientX - touch.x) > Math.abs(delta)) return;
    if (!touch.used && (canScrollInside(event.target, delta) || canScrollServices(delta) || canScrollFooter(delta))) {
      touch.nested = true;
    }
    if (touch.nested) return;
    if (event.cancelable) event.preventDefault();
    if (transition || faqExit) touch.used = true;
    if (!touch.used && Math.abs(delta) >= 60 && Math.abs(delta) / Math.max(1, performance.now() - touch.start) >= .16) {
      touch.used = true;
      goToStop(currentStop + Math.sign(delta));
    }
  }
  function syncGestureListeners() {
    window.removeEventListener('wheel', onWheel);
    window.removeEventListener('wheel', onReadingWheel);
    window.removeEventListener('touchmove', onTouchMove);
    touch = null;
    if (readingLayout.matches) {
      window.addEventListener('wheel', onReadingWheel, { passive:true });
    } else {
      root.classList.remove('reading-wheel');
      window.addEventListener('wheel', onWheel, { passive:false });
      window.addEventListener('touchmove', onTouchMove, { passive:false });
    }
  }
  syncGestureListeners();
  for (const type of ['touchend','touchcancel']) window.addEventListener(type, () => { touch = null; }, { passive:true });

  window.addEventListener('keydown', event => {
    if (readingLayout.matches || dialogOpen() || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.target.closest('button, a, summary, input, textarea, select, video, [contenteditable]')) return;
    const direction = { ArrowDown:1, PageDown:1, ArrowUp:-1, PageUp:-1 }[event.key] ?? (event.key === ' ' ? (event.shiftKey ? -1 : 1) : 0);
    if (!direction && event.key !== 'Home' && event.key !== 'End') return;
    if (direction && (canScrollInside(event.target, direction) || canScrollServices(direction) || canScrollFooter(direction))) return;
    event.preventDefault();
    if (event.repeat) return;
    if (event.key === 'End') {
      goToStop(contactStop, true);
      scrollTo({ top:document.documentElement.scrollHeight, behavior:'instant' });
    } else if (event.key === 'Home') goToStop(0, true);
    else if (!transition && !faqExit) goToStop(currentStop + direction);
  });

  window.addEventListener('scroll', () => {
    if (readingLayout.matches) { schedule(); return; }
    if (scrollY === commandedY || dialogOpen()) return;
    // A native thumb drag or track click owns the document position.
    commandedY = null;
    if (transition) workChapter.selectProject(null);
    transition = null;
    cancelFaqExit();
    nativeScroll = true;
    schedule();
  }, { passive:true });
  window.addEventListener('resize', () => {
    if (readingLayout.matches) { schedule(); return; }
    const atStop = Math.abs(scrollY - stopY()) <= 2;
    measure();
    if (transition) transition.toY = stopY(transition.sweepY !== null && currentStop > 2 ? 2 : currentStop);
    else if (atStop && !isFooterStop()) syncScrollPosition();
    nativeScroll = !transition;
    schedule();
  }, { passive:true });
  readingLayout.addEventListener('change', () => {
    const chapter = readingLayout.matches ? currentStop : readingChapter;
    syncGestureListeners();
    workChapter.syncLayout();
    if (readingLayout.matches) section.inert = faq.inert = contact.inert = false;
    measure();
    jumpToChapter(chapter);
  });
  function jumpToChapter(chapter) {
    cancelFaqExit();
    transition = null;
    nativeScroll = false;
    clearFold();
    workChapter.selectProject(null);
    currentStop = Math.min(chapter, stops.length - 1);
    progress = stops[currentStop];
    paint(progress);
    if (readingLayout.matches) {
      chapters[chapter].scrollIntoView({ block:'start', behavior:'instant' });
      paint(progress);
    } else syncScrollPosition();
  }
  function restoreStop(useFragment = false) {
    measure();
    const requested = useFragment ? chapterHashes.get(location.hash) : undefined;
    if (requested !== undefined) { jumpToChapter(requested); return; }
    cancelFaqExit();
    transition = null;
    clearFold();
    if (readingLayout.matches) { paint(0); return; }
    syncNativePosition();
  }
  new ResizeObserver(() => {
    if (readingLayout.matches) { schedule(); return; }
    if (destination.offsetHeight === serviceHeight) return;
    const atStop = Math.abs(scrollY - stopY()) <= 2;
    measure();
    if (transition) transition.toY = stopY(transition.sweepY !== null && currentStop > 2 ? 2 : currentStop);
    else if (atStop && currentStop > 1 && !isFooterStop()) syncScrollPosition();
    nativeScroll = !transition;
    schedule();
  }).observe(destination);
  window.addEventListener('pageshow', event => restoreStop(!event.persisted));
  window.addEventListener('hashchange', () => {
    const chapter = chapterHashes.get(location.hash);
    if (chapter !== undefined) jumpToChapter(chapter);
  });
  restoreStop(true);
  const modifiedClick = event => event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
  for (const link of document.querySelectorAll('[data-proof]')) {
    link.addEventListener('click', event => {
      if (modifiedClick(event)) return;
      event.preventDefault();
      workChapter.goToProject(Number(link.dataset.proof), event.detail === 0);
    });
  }
  const openInquiry = mountContact(contact);
  for (const link of document.querySelectorAll('a[href="#contact"]')) {
    link.addEventListener('click', event => {
      if (modifiedClick(event)) return;
      event.preventDefault();
      const panel = link.hasAttribute('data-service-contact') &&
        destination.querySelector('.service-trigger[aria-expanded="true"]')?.closest('[data-services]');
      openInquiry(link, panel ? panel.dataset.services.split(' ') : null);
      goToStop(contactStop);
      contact.querySelector('fieldset').focus({ preventScroll:true });
    });
  }
  for (const id of ['explore', 'scroll']) document.getElementById(id).addEventListener('click', () => goToStop(1));
  const homeLink = document.querySelector('.nav .brand');
  homeLink.addEventListener('click', event => {
    if (readingLayout.matches || modifiedClick(event)) return;
    event.preventDefault();
    goToStop(0);
  });
  mountFooterGate(footer, reduced, () => {
    if (!readingLayout.matches && !isFooterStop()) goToStop(contactStop, true);
  });
  const menuIsOpen = () => menuToggle.getAttribute('aria-expanded') === 'true';
  const setMenuOpen = open => menuToggle.setAttribute('aria-expanded', String(open));
  menuToggle.addEventListener('click', () => setMenuOpen(!menuIsOpen()));
  matchMedia('(max-width:700px)').addEventListener('change', () => setMenuOpen(false));
  document.addEventListener('pointerdown', event => {
    if (menuIsOpen() && !shortcutNav.contains(event.target)) setMenuOpen(false);
  });
  shortcutNav.addEventListener('focusout', event => {
    if (menuIsOpen() && event.relatedTarget && !shortcutNav.contains(event.relatedTarget)) setMenuOpen(false);
  });
  shortcutNav.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !menuIsOpen()) return;
    event.preventDefault();
    setMenuOpen(false);
    menuToggle.focus();
  });
  for (const link of document.querySelectorAll('[data-chapter-link]')) {
    link.addEventListener('click', event => {
      if (modifiedClick(event)) return;
      const chapter = chapterHashes.get(link.hash);
      if (chapter === undefined) return;
      event.preventDefault();
      if (menuIsOpen()) setMenuOpen(false);
      if (chapter === 0) {
        goToStop(0);
        homeLink.focus({ preventScroll:true });
        return;
      }
      const heading = document.getElementById(chapters[chapter].getAttribute('aria-labelledby'));
      goToStop(chapter);
      if (heading) {
        heading.tabIndex = -1;
        if (transition) transition.focus = heading;
        else heading.focus({ preventScroll:true });
      }
    });
  }
})();

function mountFooterGate(footer, reduced, enterContact) {
  const root = document.documentElement;
  const waiting = 'footer-waiting';
  const isClosed = () => root.classList.contains(waiting);
  const contactEdge = () => footer.getBoundingClientRect().top - innerHeight;
  const gestureDirection = () => isClosed() ? (contactEdge() <= 2 ? 1 : 0) : (contactEdge() < -2 ? -1 : 0);
  const scene = footer.querySelector('.footer-scene');
  const nav = document.querySelector('.nav');
  const contact = document.getElementById('contact');
  let lastWheel = -Infinity;
  let wheelDirection = 0;
  let wheelDistance = null;
  let touchStart;
  let settleFrame = 0;
  let settleGoal;
  let nextGoal = null;
  let idleTimer;
  root.classList.add(waiting);

  // Clip the stationary scene at the contact edge. The browser can scroll the
  // clip with the page without waiting for JavaScript to repaint the parallax.
  function sizeFooter() {
    const height = scene.getBoundingClientRect().height;
    footer.style.setProperty('--footer-height', `${height}px`);
    footer.classList.toggle('footer-pinned', !reduced.matches && height <= innerHeight - nav.offsetHeight);
  }
  const sizes = new ResizeObserver(sizeFooter);
  sizes.observe(scene);
  window.addEventListener('resize', sizeFooter, { passive:true });
  reduced.addEventListener('change', sizeFooter);
  const visibility = new IntersectionObserver(([entry]) => {
    footer.classList.toggle('footer-in-view', entry.intersectionRect.height > 0);
  }, { threshold:[0, .01] });
  visibility.observe(footer);

  function settleFooter(open, instant = false) {
    cancelAnimationFrame(settleFrame);
    clearTimeout(idleTimer);
    settleGoal = open;
    nextGoal = null;
    root.classList.remove(waiting);
    const start = scrollY;
    const collapsedY = Math.max(0, start + contactEdge());
    const target = open ? root.scrollHeight - innerHeight : collapsedY;
    const duration = instant || reduced.matches ? 0 : 440;
    let started;

    function move(now) {
      started ??= now;
      const progress = duration ? Math.min(1, (now - started) / duration) : 1;
      const eased = 1 - (1 - progress) ** 3;
      scrollTo({ top:start + (target - start) * eased, behavior:'instant' });
      if (progress < 1) {
        settleFrame = requestAnimationFrame(move);
        return;
      }
      settleFrame = 0;
      if (!open) {
        if (footer.contains(document.activeElement)) {
          contact.tabIndex = -1;
          contact.focus({ preventScroll:true });
        }
        root.classList.add(waiting);
      }
      if (nextGoal !== null) settleFooter(nextGoal);
    }

    settleFrame = requestAnimationFrame(move);
  }

  function requestFooter(open) {
    if (!settleFrame) settleFooter(open);
    else if (open !== settleGoal) nextGoal = open;
  }

  window.addEventListener('wheel', event => {
    if (event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
    const now = performance.now();
    const direction = Math.sign(event.deltaY);
    const fresh = now - lastWheel > 160 || wheelDirection !== direction;
    lastWheel = now;
    const distance = Math.abs(event.deltaY) * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1);
    if (settleFrame) {
      if (event.cancelable) event.preventDefault();
      if (direction !== (settleGoal ? 1 : -1)) {
        if (fresh || wheelDistance === null) wheelDistance = 0;
        wheelDirection = direction;
        wheelDistance += distance;
        if (wheelDistance >= 32) requestFooter(direction > 0);
      }
      return;
    }
    wheelDirection = direction;
    const pane = event.target.closest('textarea');
    const nested = pane && (direction > 0 ? pane.scrollTop + pane.clientHeight < pane.scrollHeight - 1 : pane.scrollTop > 0);
    if (direction !== gestureDirection() || nested) {
      wheelDistance = null;
      return;
    }
    if (fresh) wheelDistance = 0;
    if (wheelDistance === null) return;
    if (event.cancelable) event.preventDefault();
    wheelDistance += distance;
    if (wheelDistance < 32) return;
    requestFooter(direction > 0);
  }, { capture:true, passive:false });

  window.addEventListener('touchstart', event => {
    touchStart = null;
    if (event.touches.length !== 1 || event.target.closest('input, textarea, select')) return;
    const direction = settleFrame ? (settleGoal ? -1 : 1) : gestureDirection();
    const point = event.touches[0];
    if (direction) touchStart = { x:point.clientX, y:point.clientY, direction };
  }, { passive:true });
  window.addEventListener('touchmove', event => {
    if (!event.cancelable || event.touches.length !== 1) return;
    const point = event.touches[0];
    if (settleFrame || (touchStart && (touchStart.y - point.clientY) * touchStart.direction > 8 &&
        Math.abs(touchStart.y - point.clientY) > Math.abs(touchStart.x - point.clientX))) event.preventDefault();
  }, { capture:true, passive:false });
  window.addEventListener('touchend', event => {
    const point = event.changedTouches[0];
    const lift = touchStart ? touchStart.y - point.clientY : 0;
    if (Math.abs(lift) >= 28 && Math.abs(lift) > Math.abs(touchStart.x - point.clientX) &&
        Math.sign(lift) === touchStart.direction) requestFooter(lift > 0);
    touchStart = null;
  }, { passive:true });
  window.addEventListener('touchcancel', () => { touchStart = null; }, { passive:true });

  window.addEventListener('keydown', event => {
    const direction = { ArrowDown:1, PageDown:1, End:1, ArrowUp:-1, PageUp:-1 }[event.key] ||
      (event.key === ' ' && !event.target.closest('a, button, summary') ? (event.shiftKey ? -1 : 1) : 0);
    if (!direction || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey ||
        event.target.closest('input, textarea, select, [contenteditable]') ||
        (!settleFrame && direction !== gestureDirection())) return;
    event.preventDefault();
    if (!event.repeat) requestFooter(direction > 0);
  }, { capture:true });

  window.addEventListener('scroll', () => {
    if (isClosed() || settleFrame) return;
    clearTimeout(idleTimer);
    // Scrollbar dragging and other native jumps can bypass the gestures above.
    idleTimer = setTimeout(() => {
      const edge = contactEdge();
      if (edge >= -2 && !footer.contains(document.activeElement)) {
        root.classList.add(waiting);
      } else if (edge > -footer.offsetHeight + 2) {
        settleFooter(-edge >= footer.offsetHeight / 2);
      }
    }, 150);
  }, { passive:true });

  document.addEventListener('click', event => {
    if (settleFrame && event.target.closest('a[href^="#"]')) {
      cancelAnimationFrame(settleFrame);
      settleFrame = 0;
    }
  }, { capture:true });

  reduced.addEventListener('change', () => {
    if (settleFrame) settleFooter(contactEdge() < -footer.offsetHeight / 2, true);
  });

  footer.addEventListener('focusin', event => {
    if (isClosed()) {
      enterContact();
      settleFooter(true, true);
    } else if (event.target.matches(':focus-visible') && footer.getBoundingClientRect().top > event.target.getBoundingClientRect().top) {
      settleFooter(true, true);
    }
  });
}


(() => {
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  document.addEventListener('click', event => {
    const control = event.target.closest('.cta-motion');
    if (!motion.matches || !control || control.matches(':disabled,[aria-disabled="true"]')) return;
    const bounds = control.getBoundingClientRect();
    const x = event.detail ? Math.max(0, Math.min(bounds.width, event.clientX - bounds.left)) : bounds.width / 2;
    const y = event.detail ? Math.max(0, Math.min(bounds.height, event.clientY - bounds.top)) : bounds.height / 2;
    const diameter = 2 * Math.hypot(Math.max(x, bounds.width - x), Math.max(y, bounds.height - y));
    control.querySelector('.cta-pulse')?.remove();
    const pulse = document.createElement('i');
    pulse.className = 'cta-pulse';
    pulse.setAttribute('aria-hidden', 'true');
    Object.assign(pulse.style, { left:`${x}px`, top:`${y}px`, width:`${diameter}px` });
    pulse.addEventListener('animationend', () => pulse.remove(), { once:true });
    pulse.addEventListener('animationcancel', () => pulse.remove(), { once:true });
    control.append(pulse);
  }, { capture:true, passive:true });
})();

/* BorderGlow DOM adapter: supplied edge-proximity/angle math, brand-only palette. */
(() => {
  const card = document.querySelector('.border-glow-card');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const positions = ['80% 55%','69% 34%','8% 6%','41% 38%','86% 85%','82% 18%','51% 4%'];
  const names = ['one','two','three','four','five','six','seven'];
  const colors = ['#c6ff3d','#a4c86a','#e2efc7'];
  const map = [0,1,2,0,1,2,1];
  positions.forEach((position,i) => card.style.setProperty(`--gradient-${names[i]}`,`radial-gradient(at ${position}, ${colors[map[i]]} 0px, transparent 50%)`));
  card.style.setProperty('--gradient-base','linear-gradient(#c6ff3d 0 100%)');
  [100,60,50,40,30,20,10].forEach((opacity,i) => card.style.setProperty(`--glow-color${i ? '-'+opacity : ''}`,`hsl(78deg 100% 62% / ${opacity*.4}%)`));
  card.addEventListener('pointermove',event => {
    if(motion.matches || event.pointerType==='touch') return;
    const rect=card.getBoundingClientRect();
    const dx=event.clientX-rect.left-rect.width/2,dy=event.clientY-rect.top-rect.height/2;
    const kx=dx===0?Infinity:rect.width/2/Math.abs(dx);
    const ky=dy===0?Infinity:rect.height/2/Math.abs(dy);
    const edge=Math.min(Math.max(1/Math.min(kx,ky),0),1);
    let angle=Math.atan2(dy,dx)*180/Math.PI+90;if(angle<0)angle+=360;
    card.style.setProperty('--edge-proximity',String(edge*100));
    card.style.setProperty('--cursor-angle',angle+'deg');
  },{passive:true});
  const reset=()=>card.style.setProperty('--edge-proximity','0');
  card.addEventListener('pointerleave',reset);motion.addEventListener('change',reset);
})();


/* React Bits LightTunnel supplied by the user: original shader/render engine,
   with DOM lifecycle, theme adaptation and a pause control. */
(() => {
const INTRO_SECONDS = 1.8;

const VERTEX = `#version 300 es
in vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uResolution;
uniform vec2 uCenter;
uniform float uScale;
uniform float uRatio;
uniform float uTime;
uniform float uDrift;
uniform vec2 uSteer;
uniform float uBend;
uniform float uCount;
uniform float uSwing;
uniform float uWave;
uniform float uWidth;
uniform float uPulseWidth;
uniform float uHead;
uniform float uTail;
uniform float uChance;
uniform float uSpacing;
uniform float uPulseSpeed;
uniform float uFlow;
uniform float uHalo;
uniform float uGlow;
uniform float uBrightness;
uniform float uVariance;
uniform float uBody;
uniform float uFadeNear;
uniform float uFadeFar;
uniform vec3 uCable;
uniform vec3 uPulse;
uniform vec3 uTunnel;
uniform vec3 uSurge;
uniform float uReveal;
uniform float uGrain;
uniform float uSeed;
uniform float uLight;
uniform float uOpacity;
out vec4 outColor;

const float TAU = 6.2831853;

vec3 inkOf(vec3 color, float depthOfInk) {
  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  float peak = max(color.r, max(color.g, color.b));
  float chroma = (peak - min(color.r, min(color.g, color.b))) / max(peak, 0.001);
  return color * min(1.0, mix(depthOfInk, depthOfInk * 1.7, chroma) / max(luma, 0.001));
}

float hash(float n) {
  return fract(sin(n * 127.1 + uSeed * 311.7) * 43758.5453);
}

vec2 bendAt(float depth) {
  float reach = 1.0 - exp(-max(depth, 0.0) * 0.55);
  vec2 wobble = vec2(sin(uDrift * 0.37 + depth * 0.31), cos(uDrift * 0.29 + depth * 0.23)) * uBend;
  return (wobble + uSteer) * reach;
}

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uResolution - uCenter) / uScale;
  float depth = -log(max(length(p), 1e-5));
  vec2 q = p;
  for (int i = 0; i < 4; i++) {
    q = p - bendAt(depth);
    depth = -log(max(length(q), 1e-5));
  }
  float r = length(q);
  float px = r * uScale;
  float turn = atan(q.y, q.x) / TAU;
  float s = turn - uSwing - uWave * sin(depth * 1.2 + uDrift * 0.5);
  float cell = floor(s * uCount);
  float spacing = TAU * px / uCount;
  float near = smoothstep(0.55, 1.25, r);
  float width = uWidth * (1.0 + near * 1.2);
  float soft = uRatio * (0.55 + near * 0.9);
  float tight = uRatio * uHalo * (1.0 + near);
  float wide = tight * 4.5;

  float lines = 0.0;
  float body = 0.0;
  vec3 glow = vec3(0.0);
  float strokes = 0.0;
  for (int k = -3; k <= 3; k++) {
    float i = cell + float(k);
    float id = mod(i, uCount);
    float h1 = hash(id);
    float h2 = hash(id + 17.0);
    float h3 = hash(id + 41.0);
    float h4 = hash(id + 73.0);
    float center = (i + 0.5 + (h1 - 0.5) * 0.55) / uCount;
    center += 0.12 * sin(depth * (0.8 + h2 * 0.9) + uDrift * (0.4 + h3 * 0.5) + h4 * TAU) / uCount;
    float d = abs(s - center) * TAU * px;
    float shade = 1.0 + uVariance * (h3 - 0.5) * 0.9;
    float reach = smoothstep(spacing * 2.4, spacing * 1.4, d);

    lines += smoothstep(width + soft, width - soft, d) * shade;
    body += exp(-d / max(spacing * 0.22, 0.001)) * shade * reach;

    float x = depth * uSpacing + uTime * uPulseSpeed * (0.55 + h2 * 0.6) * uFlow + h4 * 7.0;
    float lead = (fract(x) - 0.5) / uSpacing * uFlow;
    float lit = step(hash(id * 3.7 + floor(x) * 13.1), uChance);
    float limit = 0.5 / uSpacing;
    float head = exp(-pow(max(-lead, 0.0) / uHead, 2.0)) * smoothstep(-limit, -limit * 0.8, lead);
    float tail = exp(-max(lead, 0.0) / uTail) * smoothstep(limit, limit * 0.55, lead);
    float pulse = (lead < 0.0 ? head : tail) * lit;
    float ring = uSurge.y * exp(-pow((depth - uSurge.x) / uSurge.z, 2.0));
    pulse = max(pulse, ring);
    float hot = pulse * (lead < 0.0 ? 1.0 : exp(-max(lead, 0.0) / (uTail * 0.35)));

    float core = uPulseWidth * width + 0.35 * uRatio;
    float stroke = smoothstep(core + soft, core - soft, d);
    float bloom = (exp(-d / tight) * 0.7 + exp(-d / wide) * 0.18) * uGlow * reach;
    vec3 tint = mix(uPulse, vec3(1.0), hot * 0.55 * (1.0 - uLight));
    glow += tint * pulse * (stroke * 1.5 + bloom) * shade;
    strokes += pulse * stroke * shade;
  }

  float lod = smoothstep(4.0, 1.2, spacing);
  float average = min(2.0 * uWidth / max(spacing, 0.001), 1.0);
  lines = mix(lines, average, lod);
  glow = mix(glow, uPulse * average * 0.6 * uChance, lod);
  strokes = mix(strokes, average * 0.6 * uChance, lod);
  body = mix(body, 1.0, lod) * uBody;

  float rr = r * 0.25;
  float fade = smoothstep(0.0, uFadeNear, rr) * smoothstep(uFadeFar, uFadeFar * 0.55, rr);
  fade *= smoothstep(uReveal - 0.6, uReveal, depth);

  float grain = 1.0;
  if (uGrain > 0.0) {
    grain += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + uTime * 7.0) * 43758.5453) - 0.5) * uGrain * 4.0;
  }

  if (uLight > 0.5) {
    float hairline = clamp(lines * 0.26 + body * 0.2, 0.0, 1.0);
    float stroke = clamp(strokes * 1.6, 0.0, 1.0);
    float haze = clamp(length(glow) * 0.12, 0.0, 0.25);
    float ink = clamp(hairline + stroke + haze, 0.0, 1.0) * fade * uOpacity * grain;
    vec3 tone = mix(inkOf(uCable, 0.3), inkOf(uPulse, 0.16), clamp(stroke + haze * 2.0, 0.0, 1.0));
    tone = mix(tone, inkOf(uTunnel, 0.3), clamp(body * uBody, 0.0, 1.0) * 0.5);
    outColor = vec4(tone * ink, ink);
    return;
  }

  vec3 light = (uCable * lines * 0.12 + uTunnel * body * 0.35 + glow) * uBrightness * fade * grain;
  vec3 mapped = (1.0 - exp(-light * 1.4)) * uOpacity;
  outColor = vec4(mapped, max(mapped.r, max(mapped.g, mapped.b)));
}`;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const compile = (gl, type, source) => {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return null;
};

const link = gl => {
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) return null;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.bindAttribLocation(program, 0, 'aPosition');
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  const uniforms = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(program, i);
    if (info) uniforms[info.name] = gl.getUniformLocation(program, info.name);
  }
  return { program, uniforms };
};


  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const containerRef={current:document.querySelector('.light-tunnel-container')};
  const canvasRef={current:document.querySelector('.light-tunnel-canvas')};
  const wakeRef={current:null};
  const settingsRef={current:{
    cableColor:'#8c9f74',pulseColor:'#c6ff3d',tunnelColor:'#a1b580',tunnelOpacity:.015,
    speed:.04,flow:-1,pulseSpeed:1.5,pulseLength:.22,pulseBlend:.7,pulseWidth:.8,
    pulseDensity:.3,cableCount:44,thickness:.19,rimWidth:.12,waviness:.55,sway:.25,
    bend:.18,size:2.05,centerX:0,centerY:.08,glow:.16,fadeNear:.43,fadeFar:1.85,
    brightness:.85,colorVariance:true,grain:false,grainIntensity:0,opacity:.72,
    mouseInteraction:true,mouseStrength:.035,clickSurge:true,intro:false,variation:2,
    lightMode:false,dpr:Math.min(devicePixelRatio||1,1.25)
  }};
  let userPaused = false;
  function mountTunnel(){
    const container = containerRef.current;
    const canvas = canvasRef.current;
    const gl = canvas?.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false
    });
    if (!container || !canvas || !gl) return undefined;

    const program = link(gl);
    if (!program) return undefined;
    const u = program.uniforms;

    const buffer = gl.createBuffer();
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const cache = new Map();
    const parse = (value, fallback) => {
      if (!value) return fallback;
      const key = String(value);
      if (cache.has(key)) return cache.get(key);
      let rgb = fallback;
      if (probe) {
        probe.clearRect(0, 0, 1, 1);
        probe.fillStyle = '#000000';
        probe.fillStyle = key;
        probe.fillRect(0, 0, 1, 1);
        const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
        rgb = [r / 255, g / 255, b / 255];
      }
      cache.set(key, rgb);
      return rgb;
    };

    let reduce = motion.matches || userPaused;
    const pointer = { x: 0, y: 0, inside: false };
    const steer = { x: 0, y: 0 };
    const surge = { age: 10 };
    let time = 0;
    let drift = 0;
    let reveal = settingsRef.current.intro && !reduce ? 0 : 1;
    let raf = 0;
    let last = 0;
    let visible = true;

    const render = () => {
      if (gl.isContextLost()) return;
      const s = settingsRef.current;
      const width = canvas.width;
      const height = canvas.height;
      const ratio = renderRatio;
      const minSide = Math.min(width, height);
      const flow = s.flow;
      const span = 3.4;
      const travel = surge.age * 2.6;
      const surgeDepth = flow > 0 ? span - travel : -0.6 + travel;
      const surgeLevel = surge.age < 2.4 ? Math.min(1, surge.age / 0.12) * Math.exp(-surge.age * 1.1) : 0;
      const eased = reveal * reveal * (3 - 2 * reveal);
      gl.viewport(0, 0, width, height);
      gl.useProgram(program.program);
      gl.bindVertexArray(vao);
      gl.uniform2f(u.uResolution, width, height);
      gl.uniform2f(u.uCenter, s.centerX * minSide, s.centerY * minSide);
      gl.uniform1f(u.uScale, minSide * 0.5 * s.size);
      gl.uniform1f(u.uRatio, ratio);
      gl.uniform1f(u.uTime, time);
      gl.uniform1f(u.uDrift, drift);
      gl.uniform2f(u.uSteer, steer.x, steer.y);
      gl.uniform1f(u.uBend, s.bend * 0.45);
      gl.uniform1f(u.uCount, s.cableCount);
      gl.uniform1f(u.uSwing, (Math.sin(drift * 0.9) * s.sway * 0.5) / (Math.PI * 2));
      gl.uniform1f(u.uWave, s.waviness * 0.15);
      gl.uniform1f(u.uWidth, (0.25 + s.thickness * 1.5) * ratio);
      gl.uniform1f(u.uPulseWidth, 0.6 + s.pulseWidth * 0.9);
      const length = s.pulseLength * 1.2;
      gl.uniform1f(u.uHead, length * (0.08 + s.pulseBlend * 0.22));
      gl.uniform1f(u.uTail, length * (0.5 + s.pulseBlend * 0.7));
      gl.uniform1f(u.uChance, s.pulseDensity);
      gl.uniform1f(u.uSpacing, 0.4);
      gl.uniform1f(u.uPulseSpeed, s.pulseSpeed * 4);
      gl.uniform1f(u.uFlow, flow);
      gl.uniform1f(u.uHalo, 1.2 + s.rimWidth * 8);
      gl.uniform1f(u.uGlow, s.glow);
      gl.uniform1f(u.uBrightness, s.brightness);
      gl.uniform1f(u.uVariance, s.colorVariance ? 1 : 0);
      gl.uniform1f(u.uBody, s.tunnelOpacity);
      gl.uniform1f(u.uFadeNear, s.fadeNear);
      gl.uniform1f(u.uFadeFar, s.fadeFar);
      gl.uniform3fv(u.uCable, parse(s.cableColor, [1, 1, 1]));
      gl.uniform3fv(u.uPulse, parse(s.pulseColor, [1, 1, 1]));
      gl.uniform3fv(u.uTunnel, parse(s.tunnelColor, [1, 1, 1]));
      gl.uniform3f(u.uSurge, surgeDepth, surgeLevel, 0.22);
      gl.uniform1f(u.uReveal, 1.7 - eased * 3.6);
      gl.uniform1f(u.uGrain, s.grain ? s.grainIntensity : 0);
      gl.uniform1f(u.uSeed, s.variation);
      gl.uniform1f(u.uLight, s.lightMode ? 1 : 0);
      gl.uniform1f(u.uOpacity, s.opacity);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const frame = now => {
      raf = 0;
      if (!visible || document.hidden || readingLayout.matches) return;
      const s = settingsRef.current;
      if (!reduce && last && now-last < 32) { raf=requestAnimationFrame(frame); return; }
      const dt = last ? clamp((now - last) / 1000, 0.0005, 0.05) : 1 / 60;
      last = now;
      const motion = reduce ? 0 : 1;
      time += dt * s.speed * motion;
      drift += dt * (s.speed + 0.2) * motion;
      surge.age += dt;
      if (s.intro && !reduce && reveal < 1) reveal = Math.min(1, reveal + dt / INTRO_SECONDS);
      else if (!s.intro || reduce) reveal = 1;

      const engaged = s.mouseInteraction && pointer.inside && !reduce;
      const reach = s.mouseStrength * 2.5;
      const target = engaged ? [pointer.x * reach, pointer.y * reach] : [0, 0];
      const follow = 1 - Math.exp(-dt / 0.6);
      steer.x += (target[0] - steer.x) * follow;
      steer.y += (target[1] - steer.y) * follow;

      render();
      const settled = Math.abs(target[0] - steer.x) < 0.0005 && Math.abs(target[1] - steer.y) < 0.0005;
      const busy = motion > 0 || !settled || reveal < 1 || surge.age < 2.4;
      if (busy) raf = requestAnimationFrame(frame);
      else last = 0;
    };

    const wake = () => {
      if (!raf && visible && !document.hidden && !readingLayout.matches && !gl.isContextLost()) {
        raf = requestAnimationFrame(frame);
      }
    };

    let renderRatio = 1;
    const resize = () => {
      if (readingLayout.matches) return;
      const s = settingsRef.current;
      const width = Math.max(1, container.clientWidth);
      const height = Math.max(1, container.clientHeight);
      // The fine detail lives in the headline. Bound the background fragment workload on large displays.
      const ratio = Math.min(s.dpr, Math.sqrt(600000 / (width * height)));
      renderRatio = ratio;
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
      render();
      wake();
    };

    const locate = event => {
      const rect = container.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      pointer.inside = x >= 0 && y >= 0 && x <= rect.width && y <= rect.height;
      const scale = Math.min(rect.width, rect.height) * 0.5;
      pointer.x = (x - rect.width / 2) / Math.max(1, scale);
      pointer.y = (rect.height / 2 - y) / Math.max(1, scale);
    };

    const onPointerMove = event => {
      if (reduce || document.querySelector('.surface').inert || document.querySelector('main').inert || event.pointerType === 'touch') return;
      locate(event);
      wake();
    };

    const onPointerDown = event => {
      if (document.querySelector('.surface').inert || document.querySelector('main').inert || event.target.closest('button,a,.intro,.nav')) return;
      locate(event);
      if (!pointer.inside || !settingsRef.current.clickSurge || reduce) return;
      surge.age = 0;
      wake();
    };

    const onPointerUp = event => {
      if (event.pointerType !== 'mouse') pointer.inside = false;
    };

    const onPointerLeave = () => {
      pointer.inside = false;
    };

    const onVisibility = () => {
      last = 0;
      wake();
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    const intersection = new IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting);
      if (visible) {
        last = 0;
        wake();
      }
    });
    intersection.observe(container);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });
    document.documentElement.addEventListener('pointerleave', onPointerLeave);
    document.addEventListener('visibilitychange', onVisibility);
    resize();

    let lastDpr = settingsRef.current.dpr;
    wakeRef.current = () => {
      const s = settingsRef.current;
      if (s.dpr !== lastDpr) {
        lastDpr = s.dpr;
        resize();
        return;
      }
      if (!raf && !readingLayout.matches) render();
      wake();
    };

    const control = document.getElementById('tunnel-motion');
    const syncMotion = () => {
      reduce = motion.matches || userPaused;
      if(reduce){pointer.inside=false;steer.x=steer.y=0;surge.age=10;}
      control.setAttribute('aria-pressed',String(reduce));
      control.setAttribute('aria-label',reduce?'Play background motion':'Pause background motion');
      control.textContent=reduce?'▷ MOTION OFF':'Ⅱ MOTION ON';
      last=0;render();wake();
    };
    const syncTheme = () => {
      const s=settingsRef.current;
      s.lightMode=document.documentElement.dataset.theme!=='dark';
      s.cableColor=s.lightMode?'#606954':'#8c9f74';
      s.pulseColor=s.lightMode?'#6c891d':'#c6ff3d';
      s.opacity=s.lightMode?.65:.72;
      render();wake();
    };
    const toggleMotion = () => { userPaused = !userPaused; syncMotion(); };
    const onContextLost = event => {
      event.preventDefault();
      visible = false;
      cancelAnimationFrame(raf);
      raf = 0;
      control.hidden = true;
      container.classList.remove('tunnel-ready');
    };
    const onContextRestored = () => {
      // A restored context has no shader, buffers, or vertex arrays from before the loss.
      unmountTunnel?.();
      unmountTunnel = null;
      syncTunnel();
    };
    control.hidden=false;
    control.addEventListener('click',toggleMotion);
    motion.addEventListener('change',syncMotion);
    const themeObserver=new MutationObserver(syncTheme);
    themeObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    canvas.addEventListener('webglcontextlost',onContextLost);
    canvas.addEventListener('webglcontextrestored',onContextRestored);
    container.classList.add('tunnel-ready');syncTheme();syncMotion();
    return () => {
      themeObserver.disconnect();motion.removeEventListener('change',syncMotion);
      control.removeEventListener('click',toggleMotion);
      canvas.removeEventListener('webglcontextlost',onContextLost);
      canvas.removeEventListener('webglcontextrestored',onContextRestored);
      cancelAnimationFrame(raf);
      wakeRef.current = null;
      resizeObserver.disconnect();
      intersection.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      document.documentElement.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibility);
    };

  }
  let unmountTunnel = null;
  function syncTunnel() {
    if (readingLayout.matches) return;
    if (!unmountTunnel) unmountTunnel = mountTunnel();
    else wakeRef.current?.();
  }
  readingLayout.addEventListener('change', syncTunnel);
  syncTunnel();
})();

// Leave both answers in flow during the handoff so the close and open can run together.
function mountServicesAccordion(section) {
  const triggers = [...section.querySelectorAll('.service-trigger')];
  let expanded = triggers.find(trigger => trigger.getAttribute('aria-expanded') === 'true');
  function setExpanded(trigger, open) {
    trigger.setAttribute('aria-expanded', String(open));
    document.getElementById(trigger.getAttribute('aria-controls')).inert = !open;
  }
  if (expanded && matchMedia('(max-width: 899px), (pointer: coarse)').matches) {
    setExpanded(expanded, false);
    expanded = null;
  }
  triggers.forEach((trigger, index) => {
    trigger.addEventListener('click', () => {
      if (expanded) setExpanded(expanded, false);
      expanded = expanded === trigger ? null : trigger;
      if (expanded) setExpanded(expanded, true);
    });
    trigger.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const last = triggers.length - 1;
      const target = {
        ArrowDown:(index + 1) % triggers.length,
        ArrowUp:(index + last) % triggers.length,
        Home:0,
        End:last
      }[event.key];
      if (target === undefined) return;
      event.preventDefault();
      triggers[target].focus();
    });
  });
}

document.querySelectorAll('.faq-row').forEach(row => {
  const trigger = row.querySelector('summary');
  row.addEventListener('toggle', () => {
    trigger.setAttribute('aria-expanded', String(row.open));
    if (!row.open || !readingLayout.matches) return;
    requestAnimationFrame(() => {
      if (!row.open) return;
      const viewport = window.visualViewport;
      const bottom = viewport ? viewport.offsetTop + viewport.height : innerHeight;
      const top = document.querySelector('.nav').getBoundingClientRect().bottom;
      const summary = trigger.getBoundingClientRect();
      if (summary.top >= bottom || summary.bottom <= top) return;
      const bounds = row.getBoundingClientRect();
      const missing = bounds.bottom - bottom + 10;
      if (missing <= 0) return;
      const sectionEnd = row.closest('.faq').getBoundingClientRect().bottom;
      const offset = Math.min(missing, sectionEnd - bottom, Math.max(0, bounds.top - top - 8));
      if (offset > 1) {
        scrollBy({ top:offset, behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
      }
    });
  });
});

// Keep attribution on this page only. Send labels with the enquiry, never a
// full referring URL, search query, click ID or visitor identifier.
function inquiryAttribution() {
  const query = new URLSearchParams(location.search);
  const tag = key => {
    const value = query.get(key)?.trim().toLowerCase() || '';
    return /^[a-z][a-z0-9_.-]{0,47}$/.test(value) && !/\d{7}/.test(value) ? value : '';
  };
  const sourceTag = tag('utm_source');
  let host = '';
  try {
    if (document.referrer) {
      const referrer = new URL(document.referrer);
      if (referrer.origin !== location.origin) host = referrer.hostname;
    }
  } catch { /* A missing or invalid referrer is a normal visit. */ }

  const channels = [
    ['gemini', 'ai', 'gemini.google.com'],
    ['chatgpt', 'ai', 'chatgpt.com', 'chat.openai.com'],
    ['perplexity', 'ai', 'perplexity.ai'],
    ['claude', 'ai', 'claude.ai'],
    ['copilot', 'ai', 'copilot.microsoft.com'],
    ['google', 'organic', 'google.com', 'google.co.in', 'google.co.uk'],
    ['bing', 'organic', 'bing.com'],
    ['duckduckgo', 'organic', 'duckduckgo.com'],
    ['instagram', 'social', 'instagram.com'],
    ['linkedin', 'social', 'linkedin.com', 'lnkd.in'],
    ['telegram', 'social', 't.me', 'telegram.org'],
    ['facebook', 'social', 'facebook.com'],
    ['x', 'social', 'x.com', 'twitter.com', 't.co'],
    ['whatsapp', 'social', 'whatsapp.com', 'wa.me'],
    ['youtube', 'social', 'youtube.com', 'youtu.be']
  ];
  const paidGoogle = Boolean(query.get('gclid')) && (!sourceTag || sourceTag === 'google');
  const origin = sourceTag || (paidGoogle ? 'google' : host);
  const channel = channels.find(([name, , ...domains]) =>
    (sourceTag || paidGoogle) && name === origin ||
    domains.some(domain => origin === domain || origin.endsWith('.' + domain))
  );
  return {
    source:channel?.[0] || sourceTag || (host ? 'referral' : 'direct-or-unknown'),
    medium:tag('utm_medium') || (paidGoogle ? 'cpc' : channel?.[1]) ||
      (sourceTag ? 'tagged' : host ? 'referral' : 'unknown'),
    campaign:tag('utm_campaign')
  };
}

function mountContact(section) {
  const form = section.querySelector('#inquiry-form');
  const chips = [...section.querySelectorAll('[data-service]')];
  const message = section.querySelector('textarea');
  const send = section.querySelector('#inquiry-submit');
  const sendLabel = send.querySelector('span');
  const sendStatus = section.querySelector('#inquiry-submit-status');
  const copy = section.querySelector('#inquiry-copy');
  const copyLabel = copy.querySelector('.copy-label');
  const copySymbol = copy.querySelector('.copy-symbol');
  const status = section.querySelector('#inquiry-status');
  const help = section.querySelector('#inquiry-draft-help');
  const whatsapp = section.querySelector('#inquiry-whatsapp');
  const email = section.querySelector('#inquiry-email');
  const number = contactConfig.whatsappNumber.replace(/[^0-9]/g, '');
  const address = contactConfig.email.trim();
  whatsapp.hidden = !number;
  email.hidden = !address;
  if (number || address) help.textContent = 'Send your draft directly, or copy it for another app.';
  let feedbackTimer;
  let copyPending = false;
  let submitting = false;
  let attempt;
  const attribution = inquiryAttribution();
  let contactPoint = location.hash === '#contact' ? 'contact-link' : 'form';

  const selectedChips = () => chips.filter(chip => chip.getAttribute('aria-pressed') === 'true');

  function clearSendFeedback() {
    message.setCustomValidity('');
    if (submitting) return;
    sendLabel.textContent = 'Send inquiry';
    sendStatus.textContent = '';
  }

  function resetFeedback() {
    clearTimeout(feedbackTimer);
    copyLabel.textContent = 'Copy message';
    copySymbol.textContent = '⧉';
    status.textContent = '';
  }

  function setSendLink(link, href) {
    if (href) {
      link.href = href;
      link.removeAttribute('aria-disabled');
    } else {
      link.removeAttribute('href');
      link.setAttribute('aria-disabled', 'true');
    }
  }

  function updateLinks() {
    resetFeedback();
    clearSendFeedback();
    const hasDraft = Boolean(message.value.trim());
    copy.disabled = !hasDraft;
    if (number) setSendLink(whatsapp, hasDraft ? 'https://wa.me/' + number + '?' + new URLSearchParams({ text:message.value }) : '');
    if (address) {
      const query = new URLSearchParams({ subject:'Project inquiry for Kinetiq', body:message.value });
      setSendLink(email, hasDraft ? 'mailto:' + address + '?' + query.toString().replace(/\+/g, '%20') : '');
    }
  }

  chips.forEach(chip => chip.addEventListener('click', () => {
    chip.setAttribute('aria-pressed', String(chip.getAttribute('aria-pressed') !== 'true'));
    clearSendFeedback();
  }));
  message.addEventListener('input', updateLinks);
  for (const field of [form.elements.name, form.elements.email]) {
    field.addEventListener('input', clearSendFeedback);
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submitting) return;
    const details = message.value.trim();
    if (!details) {
      message.setCustomValidity('Add a little detail about your project.');
      message.reportValidity();
      return;
    }
    if (location.protocol === 'file:' || !globalThis.crypto?.randomUUID) {
      sendStatus.textContent = 'Open the hosted preview to send an inquiry. You can still copy this draft.';
      return;
    }
    const payload = {
      name:form.elements.name.value.trim(),
      email:form.elements.email.value.trim(),
      message:details,
      services:selectedChips().map(chip => chip.dataset.service),
      companyWebsite:form.elements.companyWebsite.value
    };
    const signature = JSON.stringify(payload);
    // Retries must keep both the ID and the original notification content.
    if (attempt?.signature !== signature) {
      attempt = { signature, id:crypto.randomUUID(), sent:false, attribution:{ ...attribution, contactPoint } };
    }
    if (attempt.sent) {
      sendStatus.textContent = 'This inquiry has already been sent.';
      return;
    }
    submitting = true;
    send.disabled = true;
    send.setAttribute('aria-busy', 'true');
    sendLabel.textContent = 'Sending…';
    sendStatus.textContent = '';
    try {
      const response = await fetch(form.action, {
        method:'POST',
        headers:{ 'Content-Type':'application/json' },
        referrerPolicy:'no-referrer',
        body:JSON.stringify({ ...payload, submissionId:attempt.id, attribution:attempt.attribution }),
        signal:AbortSignal.timeout(24000)
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || result?.ok !== true) {
        sendStatus.textContent = result?.error || 'We couldn’t confirm delivery. Try again or copy your draft.';
        return;
      }
      attempt.sent = true;
      sendStatus.textContent = 'Inquiry sent.';
    } catch {
      sendStatus.textContent = 'Connection interrupted. Try again or copy your draft.';
    } finally {
      submitting = false;
      send.disabled = false;
      send.removeAttribute('aria-busy');
      sendLabel.textContent = 'Send inquiry';
    }
  });
  send.disabled = false;
  copy.addEventListener('click', async () => {
    if (copyPending || copy.disabled) return;
    const draft = message.value;
    copyPending = true;
    resetFeedback();
    try {
      try {
        await navigator.clipboard.writeText(draft);
      } catch {
        if (message.value !== draft) return;
        message.select();
        const copied = document.execCommand('copy');
        copy.focus({ preventScroll:true });
        if (!copied) throw new Error('Clipboard unavailable');
      }
      if (message.value !== draft) return;
      copyLabel.textContent = 'Copied';
      copySymbol.textContent = '✓';
      status.textContent = 'Message copied.';
    } catch {
      message.select();
      status.textContent = 'Copy unavailable. Use your device’s copy command.';
    } finally {
      copyPending = false;
      if (status.textContent) feedbackTimer = setTimeout(resetFeedback, 2000);
    }
  });
  updateLinks();
  return (link, services) => {
    contactPoint = link.matches('[data-service-contact]') ? 'services'
      : link.matches('.primary') ? 'hero'
      : link.matches('.faq-contact') ? 'faq'
      : link.matches('.footer-pill') ? 'footer' : 'navigation';
    if (!services) return;
    chips.forEach(chip => chip.setAttribute('aria-pressed', String(services.includes(chip.dataset.service))));
    clearSendFeedback();
  };
}
