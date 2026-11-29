import { createCropEditor, framing, imageStyle } from './crop.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const escape = (value = '') => String(value).replace(/[&<>"']/g, character =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);

const slots = {
  header: { label: 'Header capsule', width: 920, height: 430, placement: 'Store page and recommendations' },
  small: { label: 'Small capsule', width: 462, height: 174, placement: 'Search results and store lists' },
  main: { label: 'Main capsule', width: 1232, height: 706, placement: 'Featured tiles' },
  vertical: { label: 'Vertical capsule', width: 748, height: 896, placement: 'Seasonal sale tiles' },
  background: { label: 'Page background', width: 1438, height: 810, placement: 'Optional store backdrop' },
};
const capsuleKeys = ['header', 'small', 'main', 'vertical'];
const screenshot = { label: 'Screenshot', width: 1920, height: 1080 };
const demoShot = { width: 836, height: 470 };
const builtinFiles = {
  ...Object.fromEntries(Object.entries(slots).map(([key, slot]) => [
    key, { file: key === 'background' ? 'hero' : key, name: slot.label + ' · sample', width: slot.width, height: slot.height },
  ])),
  hero: { file: 'hero', name: 'Research gate', width: 1438, height: 810 },
  valley: { ...demoShot, file: 'valley', name: 'Canopy overlook' },
  station: { ...demoShot, file: 'station', name: 'Flooded research station' },
  crossing: { ...demoShot, file: 'crossing', name: 'River crossing' },
  cavern: { ...demoShot, file: 'cavern', name: 'Bioluminescent cavern' },
};

const form = $('#listing');
const preview = $('#preview');
const assetPicker = $('#asset-picker');
const projectPicker = $('#project-picker');
const dialog = $('#media-dialog');
const cropEditor = createCropEditor($('#crop-dialog'), notice);
const fieldInputs = [...form.elements];
const defaultFields = Object.fromEntries(fieldInputs.map(input => [input.name, input.value]));
const releaseStatuses = { coming: 'Coming soon', early: 'Early access', released: 'Available now' };
const sampleFields = {
  title: 'Verdant Protocol',
  short: 'Explore a rewilded research colony, recover the records it left behind, and find a way home before the forest seals the exits.',
  developer: 'Afterlight Works',
  publisher: 'Afterlight Works',
  tags: 'Exploration, Sci-fi, Adventure',
  about: 'The research colony stopped transmitting twelve years ago. Now its emergency beacon is calling you back.\n\nChart flooded labs, crawl beneath a living canopy, and piece together the last expedition’s route. The deeper you go, the more the forest changes around you.',
  price: '£19.99',
  status: 'coming',
  features: 'Single-player, Windows, Controller support',
  requirements: 'Windows 10 or later\n8 GB RAM\n20 GB available storage',
};

function emptyDraft() {
  return { fields: { ...defaultFields }, artwork: {}, gallery: [] };
}

function sampleDraft() {
  return {
    fields: { ...defaultFields, ...sampleFields },
    artwork: Object.fromEntries(Object.keys(slots).map(key => [key, { builtin: key, x: 50, y: 50 }])),
    gallery: ['hero', 'valley', 'station', 'crossing', 'cavern'].map(builtin => ({ builtin })),
  };
}

let draft = sampleDraft();
let currentView = 'store';
let activeMedia = 0;
let wishlisted = false;
let pickerTarget = '';
let noticeTimeout;
let saveTimeout;
let saveVersion = 0;
let pendingOps = Promise.resolve();
const assetUrls = new Map();

const context = {
  store: ['Store page', 'See your listing the way players would browse it.'],
  capsules: ['Capsule sizes', 'Check each format, then inspect the small capsule at thumbnail size.'],
  shelf: ['Store placements', 'See how your art reads alongside sample listings.'],
};

const storage = new Promise((resolve, reject) => {
  const request = indexedDB.open('capsule-studio', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('drafts');
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
  request.onblocked = () => reject(new Error('The draft is open in an older tab.'));
});
storage.catch(() => {});

async function transferDraft(value) {
  const database = await storage;
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('drafts', value ? 'readwrite' : 'readonly');
    const collection = transaction.objectStore('drafts');
    const request = value ? collection.put(value, 'active') : collection.get('active');
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
  });
}

function saveStatus(value, label) {
  const status = $('#save-state');
  status.dataset.state = value;
  status.textContent = label;
}

function persist() {
  window.clearTimeout(saveTimeout);
  const version = ++saveVersion;
  saveStatus('saving', 'Saving…');
  saveTimeout = window.setTimeout(() => writeDraft(version), 220);
}

async function writeDraft(version) {
  if (version !== saveVersion) return;
  try {
    await transferDraft(draft);
    if (version === saveVersion) saveStatus('saved', 'Saved on this device');
  } catch {
    if (version === saveVersion) saveStatus('error', 'Save unavailable · export a backup');
  }
}

function notice(message) {
  const toast = $('#toast');
  clearTimeout(noticeTimeout);
  toast.textContent = message;
  toast.hidden = false;
  noticeTimeout = setTimeout(() => { toast.hidden = true; }, 5000);
}

function info(asset) {
  return asset?.builtin ? builtinFiles[asset.builtin] : asset;
}

function source(asset) {
  if (!asset) return '';
  if (asset.builtin) return './assets/' + info(asset).file + '.webp';
  if (!assetUrls.has(asset.file)) assetUrls.set(asset.file, URL.createObjectURL(asset.file));
  return assetUrls.get(asset.file);
}

function releaseOldUrls() {
  const current = new Set([...Object.values(draft.artwork), ...draft.gallery].map(asset => asset.file));
  for (const [file, url] of assetUrls) {
    if (current.has(file)) continue;
    URL.revokeObjectURL(url);
    assetUrls.delete(file);
  }
}

function artworkTarget(key) {
  if (Object.hasOwn(slots, key)) return { collection: draft.artwork, index: key, dimensions: slots[key] };
  return { collection: draft.gallery, index: Number(key), dimensions: screenshot };
}

function openCrop(key, button) {
  const { collection, index, dimensions } = artworkTarget(key);
  const asset = collection[index];
  if (!asset || asset.kind === 'video') return;
  const selector = `[data-edit-crop="${key}"]`;
  const section = button.closest('.editor-content, #preview');
  cropEditor.open({
    source: info(asset),
    target: dimensions,
    settings: asset.crop ?? asset,
    url: source(asset),
    save(crop) {
      if (collection[index] !== asset) {
        notice('The image changed while you were editing.');
        return;
      }
      asset.crop = crop;
      refreshArtwork();
      const scope = section?.isConnected ? section : document;
      $(selector, scope)?.focus({ preventScroll: true });
    },
  });
}

function artFrame(asset, { width = 1920, height = 1080, label = 'Add artwork', title = '', className = '', actual = false } = {}) {
  const ratio = 'aspect-ratio:' + width + '/' + height + ';';
  const size = actual ? 'width:' + width + 'px;height:' + height + 'px;' : '';
  const crop = framing(asset?.crop ?? asset);
  const background = asset && !crop.transparent ? 'background-color:' + crop.matte + ';' : '';
  return `<div class="art-frame ${className}" style="${ratio}${size}${background}">${asset
    ? `<img src="${source(asset)}" style="${imageStyle({ width, height }, info(asset), crop)}" alt="${escape(info(asset).name)}">${asset.builtin && title ? `<span class="cover-title">${escape(title)}</span>` : ''}`
    : `<span class="art-placeholder">${escape(label)}</span>`}</div>`;
}

function sizeState(asset, slot) {
  if (!asset) return '';
  const { width, height } = info(asset);
  return width === slot.width && height === slot.height ? 'match' : 'mismatch';
}

function drawSlot(key) {
  const slot = slots[key];
  const asset = draft.artwork[key];
  const data = info(asset);
  const previewImage = asset ? artFrame(asset, slot) : '';
  return `<div class="asset-slot">
    <div class="asset-title"><strong>${slot.label}</strong><span>${slot.width} × ${slot.height} px</span></div>
    <button type="button" data-pick="${key}" class="dropzone${asset ? ' has-art' : ''}">
      ${previewImage}<span class="icon upload" aria-hidden="true"></span>
      <strong>${asset ? 'Replace image' : 'Drop an image here'}</strong>
      <small>${asset ? 'Drop a new file or click to browse' : 'Click to browse'}</small>
    </button>
    ${asset ? `<div class="asset-meta" data-size="${sizeState(asset, slot)}"><span class="field-note" title="${escape(data.name)}">${escape(data.name)} · ${data.width} × ${data.height}</span><button type="button" class="text-button" data-remove-art="${key}">Remove</button></div>` : ''}
    ${asset ? `<button type="button" class="button secondary edit-crop" data-edit-crop="${key}">Edit crop</button>` : ''}
  </div>`;
}

function drawEditor() {
  $('#quick-art').innerHTML = drawSlot('header');
  $('#artwork-slots').innerHTML = Object.keys(slots).map(key => drawSlot(key)).join('');
  $('#media-list').innerHTML = draft.gallery.map((asset, index) => `<div class="media-item">
    <div class="media-thumb">${asset.kind === 'video' ? '▶' : artFrame(asset, screenshot)}</div>
    <div class="media-file"><strong title="${escape(info(asset).name)}">${escape(info(asset).name)}</strong>
      ${asset.kind === 'video' ? '' : `<button type="button" class="text-button" data-edit-crop="${index}">Edit crop</button>`}</div>
    <div class="media-actions">
      <button type="button" data-move="${index}" data-step="-1" aria-label="Move item ${index + 1} up" ${index === 0 ? 'disabled' : ''}>↑</button>
      <button type="button" data-move="${index}" data-step="1" aria-label="Move item ${index + 1} down" ${index === draft.gallery.length - 1 ? 'disabled' : ''}>↓</button>
      <button type="button" data-remove-media="${index}" aria-label="Remove item ${index + 1}">×</button>
    </div></div>`).join('');
  releaseOldUrls();
}

function tags(value) {
  return value.split(',').map(tag => tag.trim()).filter(Boolean);
}

function releaseDate(fields) {
  return fields.release.trim().replace(/^coming soon$/i, '');
}

function price(fields, fallback = '') {
  if (fields.status === 'coming') {
    return `<span class="availability">${escape(releaseDate(fields) || releaseStatuses.coming)}</span>`;
  }
  const regular = fields.price.trim();
  const sale = fields.sale?.trim();
  if (sale) {
    const amount = (fields.discount || '').trim().replace(/^[-−]\s*/, '');
    const discount = /^\d+(?:\.\d+)?$/.test(amount) ? amount + '%' : amount;
    return `<span class="price">${discount ? `<span class="discount">−${escape(discount)}</span>` : ''}${regular ? `<s>${escape(regular)}</s>` : ''}<strong>${escape(sale)}</strong></span>`;
  }
  return `<span class="price">${escape(regular || fallback)}</span>`;
}

function factStyle(label, value) {
  if (label === 'Release') return 'release-text';
  if (label !== 'Reviews') return '';
  if (/\bpositive\b/i.test(value)) return 'review-positive';
  if (/\bmixed\b/i.test(value)) return 'review-mixed';
  if (/\bnegative\b/i.test(value)) return 'review-negative';
  return 'review-text';
}

function storePage() {
  const fields = draft.fields;
  const title = fields.title || 'Your game title';
  const asset = draft.gallery[activeMedia];
  const backdrop = draft.artwork.background;
  const cardTags = tags(fields.tags);
  const graphic = draft.artwork.header;
  const callout = releaseStatuses[fields.status];
  const date = releaseDate(fields);
  const stage = asset?.kind === 'video'
    ? `<video src="${source(asset)}" controls playsinline preload="metadata" aria-label="${escape(info(asset).name)}"></video>`
    : asset
      ? `<button type="button" data-lightbox="${activeMedia}" aria-label="Enlarge ${escape(info(asset).name)}">${artFrame(asset)}<span class="gallery-zoom"><span class="icon expand" aria-hidden="true"></span></span></button>`
      : artFrame(undefined, { label: 'Add screenshots or trailers in Media' });
  const facts = [['Reviews', fields.reviews], ['Release', date || callout], ['Developer', fields.developer], ['Publisher', fields.publisher]]
    .filter(([, value]) => value).map(([label, value]) => `<dt>${label}</dt><dd class="${factStyle(label, value)}">${escape(value)}</dd>`).join('');
  return `<article class="storefront">
    <div class="store-page">
      <div class="store-backdrop" aria-hidden="true">${backdrop ? artFrame(backdrop, slots.background) : ''}</div>
      <p class="store-path">All games <span aria-hidden="true">/</span> ${escape(cardTags[0] || 'Game details')}</p>
      <h3 class="game-title">${escape(title)}</h3>
      <div class="product-grid">
        <section class="gallery" aria-label="Game media">
          <div class="gallery-stage">${stage}</div>
          ${draft.gallery.length ? `<div class="gallery-strip">${draft.gallery.map((item, index) => `<button type="button" data-gallery="${index}" aria-pressed="${index === activeMedia}" aria-label="${escape(info(item).name)}">${item.kind === 'video' ? '<span aria-hidden="true">▶</span>' : artFrame(item, screenshot)}</button>`).join('')}</div>` : ''}
        </section>
        <aside class="product-aside" aria-label="Game information">
          ${artFrame(graphic, { width: 920, height: 430, label: 'Add a header capsule', title })}
          <div class="product-info"><p>${escape(fields.short || 'Your short description goes here.')}</p>
            ${facts ? `<dl class="game-facts">${facts}</dl>` : ''}
            ${cardTags.length ? `<div class="tags" aria-label="Tags">${cardTags.map(tag => `<span>${escape(tag)}</span>`).join('')}</div>` : ''}
          </div>
        </aside>
      </div>
      <div class="wishlist-bar">
        <button type="button" class="button" data-wishlist aria-pressed="${wishlisted}" title="Preview the wishlist button">${wishlisted ? '✓ Wishlisted' : '♡ Add to wishlist'}</button>
      </div>
      <div class="details-grid">
        <div class="listing-body">
          <section class="offer">
            <div><h4>${fields.status === 'released' ? 'Buy ' + escape(title) : escape(callout)}</h4>
              ${fields.status === 'coming' && date ? `<p>${escape(date)}</p>` : ''}
              ${fields.status === 'early' ? `<p>${escape(title)}</p>` : ''}
            </div>
            ${fields.status !== 'coming' ? price(fields, 'Price to be announced') : ''}
          </section>
          <section class="about-block"><h4>About the game</h4><p>${escape(fields.about || 'Your full description goes here.')}</p></section>
        </div>
        <section class="details-card"><h4>Platform &amp; features</h4><p>${escape(tags(fields.features).join(' · ') || 'Add platforms and features in the editor.')}</p>
          ${fields.requirements ? `<h4>System requirements</h4><p>${escape(fields.requirements)}</p>` : ''}</section>
      </div>
    </div>
  </article>`;
}

function capsuleLab() {
  const title = draft.fields.title || 'Your game title';
  return `<section class="surface"><h3>Thumbnail legibility</h3><p>Check whether your game title reads at a glance.</p>
    <div class="thumbnail-test">${artFrame(draft.artwork.small, { width: 120, height: 45, label: 'Small capsule', title })}<span>120 × 45 px</span></div>
  </section>
  <section class="surface"><h3>Store capsule formats</h3>
    <div class="lab-grid">${capsuleKeys.map(key => {
      const slot = slots[key];
      const asset = draft.artwork[key];
      const state = sizeState(asset, slot);
      const data = info(asset);
      const status = !asset ? 'Drop artwork into this slot to preview it.' : state === 'match'
        ? '✓ Source matches the required dimensions' : `Source is ${data.width} × ${data.height} px. Edit crop to export at the target size.`;
      return `<article class="lab-card"><div class="lab-title"><h4>${slot.label}</h4><span>${slot.width} × ${slot.height} px</span></div>
        ${artFrame(asset, { ...slot, title, className: key === 'vertical' ? 'vertical-frame' : '' })}
        <p class="lab-status" data-size="${state}">${status}</p><p>${slot.placement}</p>
        <button type="button" class="button secondary" data-pick="${key}">${asset ? 'Replace' : 'Add artwork'}</button>
        ${asset ? `<button type="button" class="button secondary" data-edit-crop="${key}">Edit crop</button>
          <button type="button" class="button secondary" data-actual="${key}">100% size</button>` : ''}</article>`;
    }).join('')}</div></section>`;
}

const peers = [
  { title: 'Deep Signal', detail: 'Sci-fi · Puzzle', price: '£12.99', artwork: 'station' },
  { title: 'Hollow Crossing', detail: 'Adventure · Story Rich', price: '£16.99', sale: '£10.19', discount: '40%', artwork: 'crossing' },
  { title: 'Lantern Below', detail: 'Exploration · Atmospheric', price: '£9.99', artwork: 'cavern' },
];

function shelves() {
  const fields = draft.fields;
  const title = fields.title || 'Your game title';
  const rows = [peers[0], null, ...peers.slice(1)];
  const cards = [peers[1], null, peers[2]];
  const listingPrice = peer => price(peer || fields, 'Price to be announced');
  function listing(peer, key) {
    const dimensions = key === 'small' ? { width: 120, height: 45 } : slots[key];
    return peer
      ? artFrame({ builtin: peer.artwork }, { ...dimensions, title: peer.title })
      : artFrame(draft.artwork[key], { ...dimensions, title, label: slots[key].label });
  }
  return `<section class="surface"><h3>Search results</h3><p>Compare a 120 × 45 thumbnail beside other listings.</p>
    <div class="shelf-list">${rows.map(peer => `<article class="shelf-row${peer ? '' : ' current'}">
      ${listing(peer, 'small')}<div><strong>${escape(peer?.title || title)}</strong><small>${escape(peer?.detail || tags(fields.tags).join(' · ') || 'Your listing')}</small></div>
      ${listingPrice(peer)}</article>`).join('')}</div></section>
  <section class="surface"><h3>Featured games</h3><p>Compare your main capsule in a storefront grid.</p>
    <div class="offers-grid">${cards.map(peer => `<article class="shelf-card${peer ? '' : ' current'}">${listing(peer, 'main')}<strong class="shelf-title">${escape(peer?.title || title)}</strong>${listingPrice(peer)}</article>`).join('')}</div></section>
  <section class="surface"><h3>Seasonal offers</h3><p>See how your vertical art and discount stand out.</p>
    <div class="offers-grid">${cards.map(peer => `<article class="shelf-card${peer ? '' : ' current'}">${listing(peer, 'vertical')}<strong class="shelf-title">${escape(peer?.title || title)}</strong>${listingPrice(peer)}</article>`).join('')}</div></section>`;
}

function drawPreview(restoreFocus) {
  const views = { store: storePage, capsules: capsuleLab, shelf: shelves };
  preview.innerHTML = views[currentView]();
  if (restoreFocus) $(restoreFocus, preview)?.focus({ preventScroll: true });
}

function countShort() {
  $('#short-count').textContent = draft.fields.short.length + ' / 300';
}

function showDraft() {
  const reviews = form.elements.namedItem('reviews');
  const reviewValue = draft.fields.reviews ?? defaultFields.reviews;
  $('[data-saved-review]', reviews)?.remove();
  if (![...reviews.options].some(option => option.value === reviewValue)) {
    const saved = new Option(reviewValue, reviewValue);
    saved.dataset.savedReview = 'true';
    reviews.add(saved);
  }
  for (const input of fieldInputs) input.value = draft.fields[input.name] ?? defaultFields[input.name];
  activeMedia = 0;
  wishlisted = false;
  countShort();
  drawEditor();
  drawPreview();
}

function refreshArtwork() {
  drawEditor();
  drawPreview();
  persist();
}

async function readAsset(file, imagesOnly) {
  const kind = file.type.startsWith('video/') && !imagesOnly ? 'video' : 'image';
  if (kind === 'image' && !file.type.startsWith('image/')) throw new Error('Choose a supported image file.');
  if (kind === 'video') return { file, kind, name: file.name };
  const url = URL.createObjectURL(file);
  try {
    const bitmap = new Image();
    bitmap.src = url;
    await bitmap.decode();
    return { file, kind, name: file.name, width: bitmap.naturalWidth, height: bitmap.naturalHeight, x: 50, y: 50 };
  } catch {
    throw new Error('This image could not be opened.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

function enqueue(operation) {
  pendingOps = pendingOps.then(operation).catch(error => notice(error.message));
}

function addFiles(target, files) {
  if (!target || !files.length) return;
  enqueue(async () => {
    if (target === 'gallery') {
      const results = await Promise.allSettled(files.map(file => readAsset(file, false)));
      const assets = results.filter(item => item.status === 'fulfilled').map(item => item.value);
      if (!assets.length) throw new Error('Choose an image or a browser-supported video.');
      draft.gallery.push(...assets);
      refreshArtwork();
      if (assets.length !== files.length) notice('Some files could not be opened.');
      return;
    }
    draft.artwork[target] = await readAsset(files[0], true);
    refreshArtwork();
    if (files.length > 1) notice('This slot uses the first image. Add more in Artwork or Media.');
  });
}

function chooseFiles(target) {
  pickerTarget = target;
  assetPicker.accept = target === 'gallery' ? 'image/*,video/*' : 'image/*';
  assetPicker.multiple = target === 'gallery';
  assetPicker.click();
}

function readDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('An asset could not be read.'));
    reader.readAsDataURL(file);
  });
}

async function exportAsset(asset) {
  if (asset.builtin) return asset;
  const { file, ...rest } = asset;
  return { ...rest, data: await readDataUrl(file) };
}

async function exportDraft() {
  const button = $('#export-project');
  button.disabled = true;
  try {
    await pendingOps;
    const { fields, artwork, gallery } = structuredClone(draft);
    const payload = {
      format: 'capsule-studio',
      version: 1,
      fields,
      artwork: Object.fromEntries(await Promise.all(Object.entries(artwork).map(async ([key, asset]) => [key, await exportAsset(asset)]))),
      gallery: await Promise.all(gallery.map(exportAsset)),
    };
    const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
    const link = document.createElement('a');
    const base = fields.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'capsule';
    link.download = base + '-draft.json';
    link.href = URL.createObjectURL(blob);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    notice('Draft exported with your artwork and media.');
  } catch {
    notice('The draft could not be exported.');
  } finally {
    button.disabled = false;
  }
}

async function importAsset(asset, imagesOnly) {
  if (asset && Object.hasOwn(builtinFiles, asset.builtin)) {
    return { builtin: asset.builtin, crop: framing(asset.crop ?? asset) };
  }
  if (!asset || typeof asset.data !== 'string' ||
      !/^data:(image|video)\/[\w.+-]+;base64,/.test(asset.data) ||
      (imagesOnly && !asset.data.startsWith('data:image/'))) {
    throw new Error('This draft contains an unsupported asset.');
  }
  const blob = await fetch(asset.data).then(response => response.blob());
  const name = typeof asset.name === 'string' ? asset.name.slice(0, 240) : 'Imported asset';
  const restored = await readAsset(new File([blob], name, { type: blob.type }), imagesOnly);
  return { ...restored, crop: framing(asset.crop ?? asset) };
}

async function importDraft(file) {
  let payload;
  try {
    payload = JSON.parse(await file.text());
  } catch {
    throw new Error('This file is not a Capsule Studio draft.');
  }
  if (payload?.format !== 'capsule-studio' || payload.version !== 1 ||
      !payload.fields || !payload.artwork || !Array.isArray(payload.gallery)) {
    throw new Error('This file is not a supported Capsule Studio draft.');
  }
  const imported = emptyDraft();
  for (const input of fieldInputs) {
    const value = payload.fields[input.name];
    if (typeof value !== 'string') continue;
    if (input.name === 'status' && !Object.hasOwn(releaseStatuses, value)) continue;
    imported.fields[input.name] = input.maxLength >= 0 ? value.slice(0, input.maxLength) : value;
  }
  for (const key of Object.keys(slots)) {
    if (payload.artwork[key]) imported.artwork[key] = await importAsset(payload.artwork[key], true);
  }
  imported.gallery = await Promise.all(payload.gallery.map(asset => importAsset(asset, false)));
  draft = imported;
  showDraft();
  persist();
  notice('Draft imported.');
}

function selectSection(button, selector, key) {
  $$(selector).forEach(tab => tab.setAttribute('aria-pressed', String(tab === button)));
  if (key === 'editor') $$(selector).forEach(tab => { $('#' + tab.dataset.editor).hidden = tab !== button; });
}

function switchView(button) {
  currentView = button.dataset.view;
  selectSection(button, '[data-view]', 'view');
  const [title, description] = context[currentView];
  $('#view-title').textContent = title;
  $('#view-description').textContent = description;
  drawPreview();
}

function showDialog(label, body) {
  $('#dialog-label').textContent = label;
  $('#dialog-body').innerHTML = body;
  dialog.showModal();
}

function setMenu(open) {
  $('#project-menu').hidden = !open;
  $('#project-toggle').setAttribute('aria-expanded', String(open));
}

function replaceDraft(data, confirmation) {
  if (!window.confirm(confirmation)) return;
  enqueue(() => {
    draft = data;
    showDraft();
    switchView($('[data-view="store"]'));
    selectSection($('[data-editor="listing"]'), '[data-editor]', 'editor');
    persist();
  });
}

form.addEventListener('submit', event => event.preventDefault());
form.addEventListener('input', event => {
  const input = event.target;
  if (!Object.hasOwn(defaultFields, input.name)) return;
  draft.fields[input.name] = input.value;
  countShort();
  drawPreview();
  persist();
});

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!event.target.closest('.top-actions')) setMenu(false);
  if (!button) return;
  const { editor, view, device, pick, gallery, lightbox, actual, editCrop, removeArt, removeMedia, move, step } = button.dataset;
  if (editor) selectSection(button, '[data-editor]', 'editor');
  if (view) switchView(button);
  if (device) {
    selectSection(button, '[data-device]:is(button)', 'device');
    preview.dataset.device = device;
  }
  if (pick) chooseFiles(pick);
  if (editCrop !== undefined) openCrop(editCrop, button);
  if (gallery !== undefined) {
    activeMedia = Number(gallery);
    drawPreview(`[data-gallery="${activeMedia}"]`);
  }
  if (lightbox !== undefined) {
    const asset = draft.gallery[Number(lightbox)];
    showDialog(info(asset).name, artFrame(asset, { ...screenshot, className: 'lightbox-image' }));
  }
  if (actual) {
    const slot = slots[actual];
    showDialog(`${slot.label} · ${slot.width} × ${slot.height} px at 100%`,
      artFrame(draft.artwork[actual], { ...slot, actual: true, title: draft.fields.title }));
  }
  if (removeArt) {
    delete draft.artwork[removeArt];
    refreshArtwork();
    $('.editor-content:not([hidden]) [data-pick="' + removeArt + '"]')?.focus();
  }
  if (removeMedia !== undefined) {
    const index = Number(removeMedia);
    draft.gallery.splice(index, 1);
    if (activeMedia > index) activeMedia--;
    activeMedia = Math.max(0, Math.min(activeMedia, draft.gallery.length - 1));
    refreshArtwork();
    ($(`[data-remove-media="${Math.min(index, draft.gallery.length - 1)}"]`) || $('[data-pick="gallery"]')).focus();
  }
  if (move !== undefined) {
    const index = Number(move);
    const next = index + Number(step);
    const selected = draft.gallery[activeMedia];
    [draft.gallery[index], draft.gallery[next]] = [draft.gallery[next], draft.gallery[index]];
    activeMedia = draft.gallery.indexOf(selected);
    refreshArtwork();
    $(`[data-move="${next}"]:not(:disabled)`)?.focus();
  }
  if (button.hasAttribute('data-wishlist')) {
    wishlisted = !wishlisted;
    drawPreview('[data-wishlist]');
  }
});

for (const eventName of ['dragover', 'dragleave', 'drop']) {
  document.addEventListener(eventName, event => {
    const dropzone = event.target.closest('.dropzone[data-pick]');
    if (!dropzone) {
      if (eventName !== 'dragleave' && event.dataTransfer.types.includes('Files')) event.preventDefault();
      return;
    }
    event.preventDefault();
    dropzone.classList.toggle('dragging', eventName === 'dragover');
    if (eventName === 'drop') addFiles(dropzone.dataset.pick, [...event.dataTransfer.files]);
  });
}

assetPicker.addEventListener('change', () => {
  addFiles(pickerTarget, [...assetPicker.files]);
  assetPicker.value = '';
});
projectPicker.addEventListener('change', () => {
  const file = projectPicker.files[0];
  if (file && window.confirm('Replace the current draft with this file? Export your current draft first if you want to keep it.')) {
    enqueue(() => importDraft(file));
  }
  projectPicker.value = '';
});

$('#project-toggle').addEventListener('click', () => setMenu($('#project-menu').hidden));
$('#project-menu').addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    setMenu(false);
    $('#project-toggle').focus();
  }
});
$('#import-project').addEventListener('click', () => { setMenu(false); projectPicker.click(); });
$('#new-project').addEventListener('click', () => {
  setMenu(false);
  replaceDraft(emptyDraft(), 'Start a blank draft? Export your current draft first if you want to keep it.');
});
$('#sample-project').addEventListener('click', () => {
  setMenu(false);
  replaceDraft(sampleDraft(), 'Load the sample and replace the current draft? Export it first if you want to keep it.');
});
$('#export-project').addEventListener('click', exportDraft);
$('#focus-preview').addEventListener('click', event => {
  const expanded = $('.workspace').classList.toggle('focus-mode');
  event.currentTarget.setAttribute('aria-pressed', String(expanded));
  event.currentTarget.setAttribute('aria-label', expanded ? 'Show editor' : 'Expand preview');
  event.currentTarget.title = expanded ? 'Show editor' : 'Expand preview';
});
$('#close-dialog').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => { $('#dialog-body').textContent = ''; });
document.addEventListener('visibilitychange', () => {
  if (document.hidden && $('#save-state').dataset.state === 'saving') {
    clearTimeout(saveTimeout);
    writeDraft(saveVersion);
  }
});

try {
  const saved = await transferDraft();
  if (saved) draft = { ...saved, fields: { ...defaultFields, ...saved.fields } };
  saveStatus(saved ? 'saved' : 'ready', saved ? 'Saved on this device' : 'Sample project');
} catch {
  saveStatus('error', 'Save unavailable · export a backup');
}
showDraft();
