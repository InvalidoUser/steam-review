const clamp = (value, min, max, fallback) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

export function framing(settings = {}) {
  return {
    x: clamp(settings.x, 0, 100, 50),
    y: clamp(settings.y, 0, 100, 50),
    zoom: clamp(settings.zoom, 1, 4, 1),
    mode: settings.mode === 'fit' ? 'fit' : 'fill',
    turns: [0, 1, 2, 3].includes(settings.turns) ? settings.turns : 0,
    flip: settings.flip === true,
    transparent: settings.transparent === true,
    matte: typeof settings.matte === 'string' && /^#[a-f\d]{6}$/i.test(settings.matte) ? settings.matte : '#1b2838',
  };
}

function imageGeometry(frame, source, crop) {
  const sideways = crop.turns % 2 === 1;
  const rotatedWidth = sideways ? source.height : source.width;
  const rotatedHeight = sideways ? source.width : source.height;
  const scaleToFrame = crop.mode === 'fit' ? Math.min : Math.max;
  const scale = scaleToFrame(frame.width / rotatedWidth, frame.height / rotatedHeight) * crop.zoom;
  const spareX = frame.width - rotatedWidth * scale;
  const spareY = frame.height - rotatedHeight * scale;
  return {
    width: source.width * scale,
    height: source.height * scale,
    centerX: (frame.width - spareX) / 2 + spareX * crop.x / 100,
    centerY: (frame.height - spareY) / 2 + spareY * crop.y / 100,
    spareX,
    spareY,
  };
}

export function imageStyle(frame, source, settings) {
  const crop = framing(settings);
  const geometry = imageGeometry(frame, source, crop);
  const percent = (value, total) => (value / total * 100) + '%';
  return [
    'width:' + percent(geometry.width, frame.width),
    'height:' + percent(geometry.height, frame.height),
    'left:' + percent(geometry.centerX, frame.width),
    'top:' + percent(geometry.centerY, frame.height),
    `transform:translate(-50%,-50%) rotate(${crop.turns * 90}deg) scaleX(${crop.flip ? -1 : 1})`,
  ].join(';');
}

async function exportImage(url, frame, crop, name) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = frame.width;
  canvas.height = frame.height;
  const context = canvas.getContext('2d');
  const geometry = imageGeometry(frame, { width: image.naturalWidth, height: image.naturalHeight }, crop);
  if (!crop.transparent) {
    context.fillStyle = crop.matte;
    context.fillRect(0, 0, frame.width, frame.height);
  }
  context.imageSmoothingQuality = 'high';
  context.translate(geometry.centerX, geometry.centerY);
  context.rotate(crop.turns * Math.PI / 2);
  context.scale(crop.flip ? -1 : 1, 1);
  context.drawImage(image, -geometry.width / 2, -geometry.height / 2, geometry.width, geometry.height);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('The PNG could not be created.');
  const link = document.createElement('a');
  const baseName = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  link.download = `${baseName || 'artwork'}-${frame.width}x${frame.height}.png`;
  link.href = URL.createObjectURL(blob);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function createCropEditor(dialog, notify) {
  const find = selector => dialog.querySelector(selector);
  const frame = find('.crop-frame');
  const image = find('.crop-frame img');
  const modeButtons = [...dialog.querySelectorAll('[data-fit-mode]')];
  const zoom = find('#crop-zoom');
  const x = find('#crop-x');
  const y = find('#crop-y');
  const matte = find('#crop-matte');
  const alpha = find('#crop-transparent');
  const grid = find('#crop-grid');
  const exportWidth = find('#crop-width');
  const exportButton = find('#crop-export');
  const exportStatus = find('#crop-export-status');
  let editing;
  let crop;
  let drag;

  function render() {
    const { target, source } = editing;
    image.style.cssText = imageStyle(target, source, crop);
    frame.style.backgroundColor = crop.transparent ? '' : crop.matte;
    frame.classList.toggle('checkerboard', crop.transparent);
    frame.classList.toggle('show-guides', grid.checked);
    modeButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.fitMode === crop.mode)));
    find('#crop-flip').setAttribute('aria-pressed', String(crop.flip));
    find('#crop-readout').textContent = Math.round(crop.zoom * 100) + '%';
    zoom.value = Math.round(crop.zoom * 100);
    x.value = crop.x;
    y.value = crop.y;
    matte.value = crop.matte;
    matte.disabled = crop.transparent;
    alpha.checked = crop.transparent;
  }

  function updateExportSize() {
    const width = exportWidth.valueAsNumber;
    const valid = exportWidth.validity.valid && Number.isInteger(width);
    exportButton.disabled = !valid || editing.exporting;
    const height = Math.max(1, Math.round(width * editing.target.height / editing.target.width));
    find('#crop-output-size').textContent = valid ? `× ${height} px` : 'Enter 16–4096 px';
    return { width, height };
  }

  for (const button of modeButtons) {
    button.addEventListener('click', () => {
      crop.mode = button.dataset.fitMode;
      render();
    });
  }
  for (const input of [zoom, x, y, matte, alpha, grid]) {
    input.addEventListener('input', () => {
      crop = framing({ ...crop, zoom: Number(zoom.value) / 100, x: Number(x.value), y: Number(y.value), matte: matte.value, transparent: alpha.checked });
      render();
    });
  }
  find('#crop-rotate').addEventListener('click', () => {
    crop.turns = (crop.turns + 1) % 4;
    render();
  });
  find('#crop-flip').addEventListener('click', () => {
    crop.flip = !crop.flip;
    render();
  });
  find('#crop-reset').addEventListener('click', () => {
    crop = framing();
    exportWidth.value = editing.target.width;
    updateExportSize();
    render();
  });
  find('#crop-cancel').addEventListener('click', () => dialog.close('cancel'));

  function offset(dx, dy, initial = crop) {
    const bounds = frame.getBoundingClientRect();
    const geometry = imageGeometry(bounds, editing.source, crop);
    crop = framing({
      ...crop,
      x: Math.abs(geometry.spareX) > .01 ? initial.x + dx / geometry.spareX * 100 : initial.x,
      y: Math.abs(geometry.spareY) > .01 ? initial.y + dy / geometry.spareY * 100 : initial.y,
    });
    render();
  }

  frame.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    frame.setPointerCapture(event.pointerId);
    drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY, initial: { x: crop.x, y: crop.y } };
  });
  frame.addEventListener('pointermove', event => {
    if (drag?.pointer === event.pointerId) offset(event.clientX - drag.x, event.clientY - drag.y, drag.initial);
  });
  frame.addEventListener('lostpointercapture', () => { drag = null; });
  frame.addEventListener('keydown', event => {
    const deltas = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const direction = deltas[event.key];
    if (!direction) return;
    event.preventDefault();
    const step = event.shiftKey ? 12 : 2;
    offset(direction[0] * step, direction[1] * step);
  });
  exportWidth.addEventListener('input', updateExportSize);
  exportButton.addEventListener('click', async () => {
    const output = updateExportSize();
    if (exportButton.disabled) return;
    const session = editing;
    session.exporting = true;
    exportButton.disabled = true;
    try {
      await exportImage(editing.url, output, { ...crop }, editing.target.label);
      const message = `PNG exported at ${output.width} × ${output.height} px.`;
      if (session === editing) {
        exportStatus.textContent = message;
        exportStatus.hidden = false;
      } else {
        notify(message);
      }
    } catch {
      const message = 'The PNG could not be created. Try a smaller width.';
      if (session === editing) {
        exportStatus.textContent = message;
        exportStatus.hidden = false;
      } else {
        notify(message);
      }
    } finally {
      session.exporting = false;
      if (session === editing) updateExportSize();
    }
  });
  dialog.addEventListener('close', () => {
    image.removeAttribute('src');
    const session = editing;
    editing = null;
    drag = null;
    if (dialog.returnValue === 'apply') session?.save(crop);
  });

  return {
    open(options) {
      editing = options;
      crop = framing(options.settings);
      const { source, target } = editing;
      find('#crop-title').textContent = 'Edit ' + target.label.toLowerCase();
      find('#crop-source').textContent = `${source.width} × ${source.height} px source · ${target.width} × ${target.height} px frame`;
      frame.style.aspectRatio = target.width + ' / ' + target.height;
      frame.style.setProperty('--crop-aspect', target.width / target.height);
      image.src = editing.url;
      exportStatus.hidden = true;
      exportWidth.value = target.width;
      updateExportSize();
      dialog.returnValue = '';
      render();
      dialog.showModal();
    },
  };
}
