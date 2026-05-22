/* ============================================================
   memegen — single-page meme generator
   Pure HTML/CSS/JS, Canvas API for text overlay.
   ============================================================ */

/* ============================================================
   TEMPLATE DATA
   Preloaded meme images hosted on imgflip's CDN.
   crossOrigin is set on load so canvas exports stay un-tainted.
   To add/swap a template, grab the image ID from imgflip.com
   and slot it into the URL: https://i.imgflip.com/<ID>.jpg
   ============================================================ */
const TEMPLATES = [
  // --- Classics ---
  { id: 'drake',         name: 'Drake',                  src: 'https://i.imgflip.com/30b1gx.jpg' },
  { id: 'distracted',    name: 'Distracted Boyfriend',   src: 'https://i.imgflip.com/1ur9b0.jpg' },
  { id: 'two-buttons',   name: 'Two Buttons',            src: 'https://i.imgflip.com/1g8my4.jpg' },
  { id: 'expanding',     name: 'Expanding Brain',        src: 'https://i.imgflip.com/1jwhww.jpg' },
  { id: 'pikachu',       name: 'Surprised Pikachu',      src: 'https://i.imgflip.com/2kbn1e.jpg' },
  { id: 'this-is-fine',  name: 'This Is Fine',           src: 'https://i.imgflip.com/wxica.jpg' },
  { id: 'disaster',      name: 'Disaster Girl',          src: 'https://i.imgflip.com/23ls.jpg' },
  { id: 'spongebob',     name: 'Mocking SpongeBob',      src: 'https://i.imgflip.com/1otk96.jpg' },
  { id: 'change-mind',   name: 'Change My Mind',         src: 'https://i.imgflip.com/24y43o.jpg' },
  { id: 'woman-cat',     name: 'Woman Yelling At Cat',   src: 'https://i.imgflip.com/345v97.jpg' },
  { id: 'harold',        name: 'Hide The Pain Harold',   src: 'https://i.imgflip.com/gk5el.jpg' },
  { id: 'doge',          name: 'Doge',                   src: 'https://i.imgflip.com/4t0m5.jpg' },

  // --- Reaction / situational ---
  { id: 'handshake',     name: 'Epic Handshake',         src: 'https://i.imgflip.com/28j0te.jpg' },
  { id: 'buff-cheems',   name: 'Buff Doge vs Cheems',    src: 'https://i.imgflip.com/43a45p.png' },
  { id: 'draw-25',       name: 'Draw 25 (UNO)',          src: 'https://i.imgflip.com/3lmzyx.jpg' },
  { id: 'bateman',       name: 'Patrick Bateman Stare',  src: 'https://i.imgflip.com/4pn1an.png' },
  { id: 'stonks',        name: 'Stonks',                 src: 'https://i.imgflip.com/2za3u1.jpg' },
  { id: 'travolta',      name: 'Confused Travolta',      src: 'https://i.imgflip.com/2fm6x.jpg' },
  { id: 'monkey-puppet', name: 'Awkward Monkey Puppet',  src: 'https://i.imgflip.com/9vct.jpg' },
  { id: 'spiderman-pt',  name: 'Spider-Men Pointing',    src: 'https://i.imgflip.com/9ehk.jpg' },
  { id: 'gru-plan',      name: "Gru's Plan",             src: 'https://i.imgflip.com/26jxvz.jpg' },
  { id: 'one-does-not',  name: 'One Does Not Simply',    src: 'https://i.imgflip.com/1bij.jpg' },
  { id: 'ancient-aliens',name: 'Ancient Aliens',         src: 'https://i.imgflip.com/26am.jpg' },
  { id: 'sad-pablo',     name: 'Sad Pablo Escobar',      src: 'https://i.imgflip.com/1c1uej.jpg' },
];

/* ============================================================
   APP STATE
   Single source of truth — every render reads from here.
   sizes are multipliers (1.0 = default ~canvas.width/12).
   box.x/y are normalized [0..1] so position survives resize.
   ============================================================ */
const state = {
  image: null,
  topText: '',
  topSize: 1.0,
  bottomText: '',
  bottomSize: 1.0,
  boxes: [],         // [{ id, text, x, y, size }]
  dragging: null,    // id of box being dragged, or null
  dragOffset: { dx: 0, dy: 0 },
  boxBounds: {},     // id -> { x, y, w, h } in canvas pixels (refreshed each draw)
};

let nextBoxId = 1;

/* ============================================================
   DOM REFS
   ============================================================ */
const body            = document.body;
const grid            = document.getElementById('template-grid');
const uploadInput     = document.getElementById('upload-input');
const backBtn         = document.getElementById('back-btn');
const canvas          = document.getElementById('meme-canvas');
const ctx             = canvas.getContext('2d');
const topInput        = document.getElementById('top-text');
const topSizeInput    = document.getElementById('top-size');
const bottomInput     = document.getElementById('bottom-text');
const bottomSizeInput = document.getElementById('bottom-size');
const boxesContainer  = document.getElementById('boxes-container');
const addBoxBtn       = document.getElementById('add-box-btn');
const downloadBtn     = document.getElementById('download-btn');

/* ============================================================
   PICKER — render template tiles + upload tile
   ============================================================ */
function renderPicker() {
  grid.innerHTML = '';

  TEMPLATES.forEach(tpl => {
    const card = document.createElement('div');
    card.className = 'tpl-card';
    card.setAttribute('role', 'listitem');
    card.innerHTML = `
      <img src="${tpl.src}" alt="${tpl.name}" loading="lazy" crossorigin="anonymous" />
      <div class="label">${tpl.name}</div>
    `;
    card.addEventListener('click', () => loadTemplate(tpl.src));
    grid.appendChild(card);
  });

  const upload = document.createElement('div');
  upload.className = 'tpl-card upload';
  upload.innerHTML = `<div class="plus">+</div><div class="text">Upload image</div>`;
  upload.addEventListener('click', () => uploadInput.click());
  grid.appendChild(upload);
}

/* ============================================================
   IMAGE LOADING
   ============================================================ */
function loadTemplate(src) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    state.image = img;
    resetTextState();
    switchView('editor');
    draw();
  };
  img.onerror = () => alert('Could not load that image. Try another template.');
  img.src = src;
}

uploadInput.addEventListener('change', e => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => loadTemplate(ev.target.result);
  reader.readAsDataURL(file);
  uploadInput.value = '';
});

function resetTextState() {
  state.topText = '';
  state.topSize = 1.0;
  state.bottomText = '';
  state.bottomSize = 1.0;
  state.boxes = [];
  state.boxBounds = {};
  state.dragging = null;

  topInput.value = '';
  bottomInput.value = '';
  topSizeInput.value = 100;
  bottomSizeInput.value = 100;
  boxesContainer.innerHTML = '';
}

/* ============================================================
   VIEW SWITCHING
   ============================================================ */
function switchView(view) {
  body.classList.toggle('view-picker', view === 'picker');
  body.classList.toggle('view-editor', view === 'editor');
  window.scrollTo(0, 0);
}
backBtn.addEventListener('click', () => switchView('picker'));

/* ============================================================
   DYNAMIC BOX MANAGEMENT
   "+ Add text box" appends a new row of controls AND a state
   entry. Each row is wired to its box by id.
   ============================================================ */
function addBox() {
  const id = `box-${nextBoxId++}`;
  // Slight position jitter so stacked new boxes don't overlap perfectly
  const offset = (state.boxes.length % 5) * 0.06;
  state.boxes.push({
    id,
    text: '',
    x: 0.5,
    y: 0.5 + offset - 0.12,
    size: 1.0,
  });
  renderBoxControl(id);
  draw();
}

function renderBoxControl(id) {
  const box = state.boxes.find(b => b.id === id);
  const index = state.boxes.indexOf(box) + 1;

  const row = document.createElement('div');
  row.className = 'box-row';
  row.dataset.id = id;
  row.innerHTML = `
    <div class="field-label">
      <span>Box ${index} (drag on image to position)</span>
      <button class="remove-btn" type="button" aria-label="Remove">×</button>
    </div>
    <input type="text" class="text-input" maxlength="80" autocomplete="off" placeholder="Type here…" />
    <input type="range" class="size-slider" min="50" max="250" value="100" />
  `;

  const textInput = row.querySelector('.text-input');
  const sizeInput = row.querySelector('.size-slider');
  const removeBtn = row.querySelector('.remove-btn');

  textInput.addEventListener('input', e => {
    box.text = e.target.value;
    draw();
  });
  sizeInput.addEventListener('input', e => {
    box.size = e.target.value / 100;
    draw();
  });
  removeBtn.addEventListener('click', () => removeBox(id));

  boxesContainer.appendChild(row);
}

function removeBox(id) {
  state.boxes = state.boxes.filter(b => b.id !== id);
  delete state.boxBounds[id];
  const row = boxesContainer.querySelector(`[data-id="${id}"]`);
  if (row) row.remove();
  // Re-number the visible labels
  Array.from(boxesContainer.children).forEach((row, i) => {
    const label = row.querySelector('.field-label > span');
    label.textContent = `Box ${i + 1} (drag on image to position)`;
  });
  draw();
}

addBoxBtn.addEventListener('click', addBox);

/* ============================================================
   CANVAS DRAWING
   - Base font size scales with image width so memes always look
     proportionate regardless of source resolution.
   - Per-text size multiplier lets users dial each box in.
   - Bounding boxes are stored after drawing so pointer events
     can hit-test against the actual rendered text.
   ============================================================ */
function draw() {
  if (!state.image) return;

  canvas.width = state.image.naturalWidth;
  canvas.height = state.image.naturalHeight;
  ctx.drawImage(state.image, 0, 0);

  const baseFont = Math.max(24, Math.round(canvas.width / 12));
  const maxWidth = canvas.width * 0.92;
  const padding = canvas.width * 0.04;

  // --- Top text (anchored top-center) ---
  if (state.topText) {
    const fs = baseFont * state.topSize;
    applyTextStyle(fs);
    ctx.textBaseline = 'top';
    drawWrappedText(state.topText.toUpperCase(), canvas.width / 2, padding, maxWidth, fs * 1.05);
  }

  // --- Bottom text (anchored bottom-center, stacks upward) ---
  if (state.bottomText) {
    const fs = baseFont * state.bottomSize;
    applyTextStyle(fs);
    ctx.textBaseline = 'bottom';
    drawWrappedText(state.bottomText.toUpperCase(), canvas.width / 2, canvas.height - padding, maxWidth, fs * 1.05, true);
  }

  // --- Draggable boxes (each rendered at its normalized position) ---
  for (const box of state.boxes) {
    const fs = baseFont * box.size;
    drawBox(box, fs, maxWidth);
  }
}

function applyTextStyle(fontSize) {
  ctx.font = `900 ${fontSize}px Impact, "Anton", "Arial Black", sans-serif`;
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#000';
  ctx.lineWidth = Math.max(3, fontSize / 10);
  ctx.lineJoin = 'round';
  ctx.textAlign = 'center';
}

/* Draw a single draggable box at its normalized position.
   Empty boxes show a dashed placeholder so they can still be grabbed. */
function drawBox(box, fontSize, maxWidth) {
  const cx = box.x * canvas.width;
  const cy = box.y * canvas.height;

  if (box.text) {
    applyTextStyle(fontSize);
    ctx.textBaseline = 'middle';

    const lines = wrapLines(box.text.toUpperCase(), maxWidth);
    const lineHeight = fontSize * 1.05;
    const totalH = lines.length * lineHeight;

    let maxLineW = 0;
    lines.forEach((line, i) => {
      const yy = cy - totalH / 2 + lineHeight / 2 + i * lineHeight;
      ctx.strokeText(line, cx, yy);
      ctx.fillText(line, cx, yy);
      maxLineW = Math.max(maxLineW, ctx.measureText(line).width);
    });

    // Cache bounds for hit-testing (with a little padding for easier grabbing)
    const pad = fontSize * 0.3;
    state.boxBounds[box.id] = {
      x: cx - maxLineW / 2 - pad,
      y: cy - totalH / 2 - pad,
      w: maxLineW + pad * 2,
      h: totalH + pad * 2,
    };
  } else {
    // Placeholder so empty boxes can be positioned before typing
    const w = Math.max(180, canvas.width * 0.22);
    const h = Math.max(60, canvas.width * 0.08);
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 210, 63, 0.95)';
    ctx.lineWidth = Math.max(3, canvas.width / 300);
    ctx.setLineDash([10, 8]);
    ctx.strokeRect(cx - w / 2, cy - h / 2, w, h);
    ctx.fillStyle = 'rgba(255, 210, 63, 0.95)';
    ctx.font = `600 ${Math.max(16, canvas.width / 36)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const idx = state.boxes.indexOf(box) + 1;
    ctx.fillText(`drag box ${idx}`, cx, cy);
    ctx.restore();

    state.boxBounds[box.id] = {
      x: cx - w / 2,
      y: cy - h / 2,
      w,
      h,
    };
  }
}

/* Generic word-wrap — returns an array of lines that fit in maxWidth. */
function wrapLines(text, maxWidth) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/* Draw wrapped text anchored top-down or bottom-up. Used by top/bottom only. */
function drawWrappedText(text, x, y, maxWidth, lineHeight, bottomUp = false) {
  const lines = wrapLines(text, maxWidth);
  if (bottomUp) {
    for (let i = lines.length - 1; i >= 0; i--) {
      const yy = y - (lines.length - 1 - i) * lineHeight;
      ctx.strokeText(lines[i], x, yy);
      ctx.fillText(lines[i], x, yy);
    }
  } else {
    for (let i = 0; i < lines.length; i++) {
      const yy = y + i * lineHeight;
      ctx.strokeText(lines[i], x, yy);
      ctx.fillText(lines[i], x, yy);
    }
  }
}

/* ============================================================
   FIXED TEXT FIELD WIRING
   ============================================================ */
topInput.addEventListener('input', e => { state.topText = e.target.value; draw(); });
bottomInput.addEventListener('input', e => { state.bottomText = e.target.value; draw(); });
topSizeInput.addEventListener('input', e => { state.topSize = e.target.value / 100; draw(); });
bottomSizeInput.addEventListener('input', e => { state.bottomSize = e.target.value / 100; draw(); });

/* ============================================================
   DRAG-TO-POSITION (multi-box)
   Hit-tests against cached bounds from the last draw to figure
   out which box the user grabbed. Maintains an offset so the
   text doesn't snap-jump to the cursor on pickup.
   ============================================================ */
function pointerToCanvas(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) * (canvas.width / rect.width),
    y: (e.clientY - rect.top) * (canvas.height / rect.height),
  };
}

function hitTest(px, py) {
  // Top-most (last in array) wins when boxes overlap
  for (let i = state.boxes.length - 1; i >= 0; i--) {
    const b = state.boxes[i];
    const bb = state.boxBounds[b.id];
    if (!bb) continue;
    if (px >= bb.x && px <= bb.x + bb.w && py >= bb.y && py <= bb.y + bb.h) {
      return b;
    }
  }
  return null;
}

canvas.addEventListener('pointerdown', e => {
  const { x, y } = pointerToCanvas(e);
  const box = hitTest(x, y);
  if (!box) return;

  state.dragging = box.id;
  state.dragOffset = {
    dx: box.x - x / canvas.width,
    dy: box.y - y / canvas.height,
  };
  canvas.classList.add('dragging');
  canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener('pointermove', e => {
  if (!state.dragging) return;
  const box = state.boxes.find(b => b.id === state.dragging);
  if (!box) return;
  const { x, y } = pointerToCanvas(e);
  box.x = clamp(x / canvas.width + state.dragOffset.dx, 0, 1);
  box.y = clamp(y / canvas.height + state.dragOffset.dy, 0, 1);
  draw();
});

function endDrag(e) {
  if (!state.dragging) return;
  state.dragging = null;
  canvas.classList.remove('dragging');
  try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
}
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);

function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

/* ============================================================
   DOWNLOAD
   Empty boxes' dashed placeholders are visible in the editor
   but we strip them by drawing a clean copy on export.
   ============================================================ */
downloadBtn.addEventListener('click', () => {
  if (!state.image) return;

  // Render to an off-screen canvas without empty-box placeholders
  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = canvas.width;
  exportCanvas.height = canvas.height;
  drawForExport(exportCanvas.getContext('2d'));

  exportCanvas.toBlob(blob => {
    if (!blob) {
      alert('Could not export. The source may block cross-origin export — try an uploaded image.');
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `memegen-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
});

/* Draws the meme to a target context, skipping empty-box placeholders. */
function drawForExport(targetCtx) {
  const tCanvas = targetCtx.canvas;
  targetCtx.drawImage(state.image, 0, 0);

  const baseFont = Math.max(24, Math.round(tCanvas.width / 12));
  const maxWidth = tCanvas.width * 0.92;
  const padding = tCanvas.width * 0.04;

  const styled = (fs) => {
    targetCtx.font = `900 ${fs}px Impact, "Anton", "Arial Black", sans-serif`;
    targetCtx.fillStyle = '#fff';
    targetCtx.strokeStyle = '#000';
    targetCtx.lineWidth = Math.max(3, fs / 10);
    targetCtx.lineJoin = 'round';
    targetCtx.textAlign = 'center';
  };

  const wrap = (text) => {
    const words = text.split(/\s+/);
    const lines = [];
    let line = '';
    for (const word of words) {
      const test = line ? line + ' ' + word : word;
      if (targetCtx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines;
  };

  if (state.topText) {
    const fs = baseFont * state.topSize;
    styled(fs);
    targetCtx.textBaseline = 'top';
    const lines = wrap(state.topText.toUpperCase());
    lines.forEach((l, i) => {
      const yy = padding + i * fs * 1.05;
      targetCtx.strokeText(l, tCanvas.width / 2, yy);
      targetCtx.fillText(l, tCanvas.width / 2, yy);
    });
  }
  if (state.bottomText) {
    const fs = baseFont * state.bottomSize;
    styled(fs);
    targetCtx.textBaseline = 'bottom';
    const lines = wrap(state.bottomText.toUpperCase());
    for (let i = lines.length - 1; i >= 0; i--) {
      const yy = tCanvas.height - padding - (lines.length - 1 - i) * fs * 1.05;
      targetCtx.strokeText(lines[i], tCanvas.width / 2, yy);
      targetCtx.fillText(lines[i], tCanvas.width / 2, yy);
    }
  }
  for (const box of state.boxes) {
    if (!box.text) continue; // skip empty placeholders in export
    const fs = baseFont * box.size;
    styled(fs);
    targetCtx.textBaseline = 'middle';
    const lines = wrap(box.text.toUpperCase());
    const lineHeight = fs * 1.05;
    const totalH = lines.length * lineHeight;
    const cx = box.x * tCanvas.width;
    const cy = box.y * tCanvas.height;
    lines.forEach((l, i) => {
      const yy = cy - totalH / 2 + lineHeight / 2 + i * lineHeight;
      targetCtx.strokeText(l, cx, yy);
      targetCtx.fillText(l, cx, yy);
    });
  }
}

/* ============================================================
   INIT
   ============================================================ */
renderPicker();
