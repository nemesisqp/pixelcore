import { initAmbientParticles, type ParticleMode } from './particles.ts';

interface GalleryItem {
  id: string;
  title: string;
  category: string;
  categoryLabel: string;
  url: string;
  kind: string;
  filename: string;
}

interface TemplateItem {
  kind: string;
  title: string;
  badge: string;
  summary: string;
  command: string;
}

interface PaletteSwatch {
  name: string;
  hex: string;
  role: string;
}

interface StyleReference {
  id: string;
  title: string;
  file: string;
  mood: string;
  moodLabel: string;
  preset: string;
  url: string;
  palette: string[];
  traits: string[];
}

interface CatalogResponse {
  references: StyleReference[];
  animeTemplates: TemplateItem[];
  gallery: GalleryItem[];
  templates: TemplateItem[];
  palette: PaletteSwatch[];
}

interface PxHandle {
  ready?: boolean;
  stats?: () => { fps?: number; scene?: string; paused?: boolean };
  set?: (opts: Record<string, unknown>) => unknown;
  pause?: (on?: boolean) => boolean;
  capture?: (view?: string, scale?: number) => string | null;
}

const particleCanvas = document.getElementById('ambient-particles') as HTMLCanvasElement;
const particles = initAmbientParticles(particleCanvas);

const stageFrame = document.getElementById('stage-frame') as HTMLIFrameElement;
const stageStatus = document.getElementById('stage-status') as HTMLElement;
const statFps = document.getElementById('stat-fps') as HTMLElement;
const statView = document.getElementById('stat-view') as HTMLElement;

const btnAmbience = document.getElementById('btn-ambience') as HTMLButtonElement;
const ambienceLabel = document.getElementById('ambience-label') as HTMLElement;
const btnPause = document.getElementById('btn-pause') as HTMLButtonElement;
const btnHud = document.getElementById('btn-hud') as HTMLButtonElement;
const btnResetEnv = document.getElementById('btn-reset-env') as HTMLButtonElement;
const btnCapture = document.getElementById('btn-capture') as HTMLButtonElement;

const sliderTime = document.getElementById('slider-time') as HTMLInputElement;
const sliderWind = document.getElementById('slider-wind') as HTMLInputElement;
const sliderBloom = document.getElementById('slider-bloom') as HTMLInputElement;
const sliderExposure = document.getElementById('slider-exposure') as HTMLInputElement;
const sliderFog = document.getElementById('slider-fog') as HTMLInputElement;
const valTime = document.getElementById('val-time') as HTMLElement;
const valWind = document.getElementById('val-wind') as HTMLElement;
const valBloom = document.getElementById('val-bloom') as HTMLElement;
const valExposure = document.getElementById('val-exposure') as HTMLElement;
const valFog = document.getElementById('val-fog') as HTMLElement;

const paletteGrid = document.getElementById('palette-grid') as HTMLElement;
const referencesGrid = document.getElementById('references-grid') as HTMLElement;
const galleryGrid = document.getElementById('gallery-grid') as HTMLElement;
const templatesGrid = document.getElementById('templates-grid') as HTMLElement;
const btnFullscreen = document.getElementById('btn-fullscreen-canvas') as HTMLAnchorElement;
const statRes = document.getElementById('stat-res') as HTMLElement;
const stageHint = document.getElementById('stage-hint') as HTMLElement;

const modalBackdrop = document.getElementById('gallery-modal') as HTMLElement;
const modalTitle = document.getElementById('modal-title') as HTMLElement;
const modalBadge = document.getElementById('modal-badge') as HTMLElement;
const modalImg = document.getElementById('modal-img') as HTMLImageElement;
const modalFilename = document.getElementById('modal-filename') as HTMLElement;
const modalClose = document.getElementById('modal-close') as HTMLButtonElement;
const modalPrev = document.getElementById('modal-prev') as HTMLButtonElement;
const modalNext = document.getElementById('modal-next') as HTMLButtonElement;

const toastEl = document.getElementById('toast') as HTMLElement;
let toastTimer = 0;

function showToast(msg: string) {
  toastEl.textContent = msg;
  toastEl.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.classList.remove('is-visible');
  }, 2200);
}

function getPx(): PxHandle | null {
  try {
    const win = stageFrame.contentWindow as (Window & { __px?: PxHandle }) | null;
    return win?.__px ?? null;
  } catch {
    return null;
  }
}

let currentSceneKey = 'anime-lakeside';
let currentView = 'final';
let hudVisible = true;
let isPaused = false;

function syncStageTelemetry() {
  const px = getPx();
  const isPixel = currentSceneKey === 'pixel-lofi';
  const engineLabel = isPixel ? 'WebGL2' : 'WebGL2 2.5D';
  if (!px || !px.ready) {
    stageStatus.textContent = `Settling ${engineLabel}…`;
    return;
  }
  stageStatus.textContent = isPaused ? 'Paused' : `Live · ${engineLabel}`;
  const st = px.stats?.();
  if (st && typeof st.fps === 'number') {
    statFps.textContent = st.fps > 0 ? st.fps.toFixed(0) : '60';
  }
}

window.setInterval(syncStageTelemetry, 450);

stageFrame.addEventListener('load', () => {
  isPaused = false;
  btnPause.textContent = 'Pause';
  hudVisible = true;
  btnHud.textContent = 'Hide HUD';
  currentView = 'final';
  statView.textContent = 'final';
  document.querySelectorAll<HTMLButtonElement>('#view-pills [data-view]').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.view === 'final');
  });
  document.querySelectorAll<HTMLButtonElement>('#weather-pills [data-weather]').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.weather === 'auto');
  });
  window.setTimeout(syncStageTelemetry, 300);
});

const SCENE_META: Record<string, { url: string; res: string; hint: string; time: string; wind: string }> = {
  'anime-lakeside': {
    url: '/animecore/starter/lakeside-teahouse.html',
    res: '1280×720',
    hint: '2.5D Shader-Animated Artwork · GLSL foliage wind, pond ripples, bloom & sakura',
    time: '0.78',
    wind: '0.90',
  },
  'anime-rainy': {
    url: '/animecore/starter/rainy-bus-stop.html',
    res: '1280×720',
    hint: '2.5D Shader-Animated Artwork · Rainy mountain mist, shelter roof & wet asphalt ripples',
    time: '0.65',
    wind: '1.15',
  },
  'pixel-lofi': {
    url: '/starter/index.html',
    res: '640×360',
    hint: 'PixelCore WebGL2 · Click inside canvas + Arrow keys / A-D to stroll',
    time: '0.78',
    wind: '0.90',
  },
};

function timeLabel(v: number): string {
  if (v < 0.28) return `${v.toFixed(2)} · Day`;
  if (v < 0.54) return `${v.toFixed(2)} · Golden`;
  if (v < 0.84) return `${v.toFixed(2)} · Twilight`;
  return `${v.toFixed(2)} · Night`;
}

function windLabel(v: number): string {
  if (v < 0.25) return `${v.toFixed(2)} · Calm`;
  if (v < 1.05) return `${v.toFixed(2)} · Breeze`;
  if (v < 1.65) return `${v.toFixed(2)} · Breezy`;
  return `${v.toFixed(2)} · Gusty`;
}

function selectScene(key: string) {
  currentSceneKey = key;
  const meta = SCENE_META[key] ?? SCENE_META['anime-lakeside']!;
  document.querySelectorAll<HTMLButtonElement>('[data-scene]').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.scene === key);
  });
  stageStatus.textContent = 'Loading scene…';
  stageFrame.src = meta.url;
  btnFullscreen.href = meta.url;
  statRes.textContent = meta.res;
  stageHint.textContent = meta.hint;
  sliderTime.value = meta.time;
  sliderWind.value = meta.wind;
  valTime.textContent = timeLabel(Number(meta.time));
  valWind.textContent = windLabel(Number(meta.wind));
}

// Scene switcher
document.querySelectorAll<HTMLButtonElement>('[data-scene]').forEach((btn) => {
  btn.addEventListener('click', () => {
    selectScene(btn.dataset.scene ?? 'anime-lakeside');
  });
});

// Render pass pills
document.querySelectorAll<HTMLButtonElement>('#view-pills [data-view]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const view = btn.dataset.view ?? 'final';
    currentView = view;
    statView.textContent = view;
    document.querySelectorAll<HTMLButtonElement>('#view-pills [data-view]').forEach((b) => {
      b.classList.toggle('is-active', b === btn);
    });
    getPx()?.set?.({ view });
  });
});

// Weather & Flora pills (also syncs wind preset to weather mood)
const WEATHER_WIND: Record<string, number> = {
  sakura: 0.75,
  autumn: 1.35,
  rain: 1.55,
  snow: 0.55,
};
document.querySelectorAll<HTMLButtonElement>('#weather-pills [data-weather]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const weather = btn.dataset.weather ?? 'auto';
    document.querySelectorAll<HTMLButtonElement>('#weather-pills [data-weather]').forEach((b) => {
      b.classList.toggle('is-active', b === btn);
    });
    const meta = SCENE_META[currentSceneKey] ?? SCENE_META['anime-lakeside']!;
    const targetWind = weather === 'auto' ? Number(meta.wind) : (WEATHER_WIND[weather] ?? Number(sliderWind.value));
    sliderWind.value = targetWind.toFixed(2);
    valWind.textContent = windLabel(targetWind);
    getPx()?.set?.({
      env: {
        weather,
        wind: { strength: Math.min(1, targetWind / 2.2), raw: targetWind, dir: [1, 0] },
      },
    });
  });
});

// Atmosphere sliders
function patchEnv() {
  const timeOfDay = Number(sliderTime.value);
  const wind = Number(sliderWind.value);
  const bloom = Number(sliderBloom.value);
  const exposure = Number(sliderExposure.value);
  const density = Number(sliderFog.value);
  valTime.textContent = timeLabel(timeOfDay);
  valWind.textContent = windLabel(wind);
  valBloom.textContent = bloom.toFixed(2);
  valExposure.textContent = exposure.toFixed(2);
  valFog.textContent = density.toFixed(2);
  getPx()?.set?.({
    env: {
      timeOfDay,
      wind: { strength: Math.min(1, wind / 2.2), raw: wind, dir: [1, 0] },
      bloom: { intensity: bloom },
      grade: { exposure },
      fog: { density },
    },
  });
}

sliderTime.addEventListener('input', patchEnv);
sliderWind.addEventListener('input', patchEnv);
sliderBloom.addEventListener('input', patchEnv);
sliderExposure.addEventListener('input', patchEnv);
sliderFog.addEventListener('input', patchEnv);

valTime.textContent = timeLabel(Number(sliderTime.value));
valWind.textContent = windLabel(Number(sliderWind.value));

btnPause.addEventListener('click', () => {
  const px = getPx();
  if (!px?.pause) return;
  isPaused = !isPaused;
  px.pause(isPaused);
  btnPause.textContent = isPaused ? 'Resume' : 'Pause';
  syncStageTelemetry();
});

btnHud.addEventListener('click', () => {
  const px = getPx();
  if (!px?.set) return;
  hudVisible = !hudVisible;
  px.set({ hud: hudVisible });
  btnHud.textContent = hudVisible ? 'Hide HUD' : 'Show HUD';
});

btnResetEnv.addEventListener('click', () => {
  const meta = SCENE_META[currentSceneKey] ?? SCENE_META['anime-lakeside']!;
  sliderTime.value = meta.time;
  sliderWind.value = meta.wind;
  sliderBloom.value = '1.45';
  sliderExposure.value = '1.0';
  sliderFog.value = '0.83';
  valTime.textContent = timeLabel(Number(meta.time));
  valWind.textContent = windLabel(Number(meta.wind));
  valBloom.textContent = '1.45';
  valExposure.textContent = '1.00';
  valFog.textContent = '0.83';
  document.querySelectorAll<HTMLButtonElement>('#weather-pills [data-weather]').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.weather === 'auto');
  });
  getPx()?.set?.({ env: null });
  showToast('Lighting & wind reset to scene defaults');
});

btnCapture.addEventListener('click', () => {
  const url = getPx()?.capture?.(currentView, 2);
  if (!url) {
    showToast('Canvas still settling — try again in a moment');
    return;
  }
  const a = document.createElement('a');
  a.href = url;
  a.download = `animecore-${currentView}-2x.png`;
  a.click();
  showToast(`Captured ${currentView} at 2× pixel scale`);
});

// Ambience particle toggle
const MODES: ParticleMode[] = ['all', 'fireflies', 'sakura', 'off'];
const MODE_LABELS: Record<ParticleMode, string> = {
  all: 'All',
  fireflies: 'Fireflies',
  sakura: 'Sakura',
  off: 'Off',
};
ambienceLabel.textContent = MODE_LABELS[particles.getMode()];

btnAmbience.addEventListener('click', () => {
  const cur = particles.getMode();
  const next = MODES[(MODES.indexOf(cur) + 1) % MODES.length] ?? 'all';
  particles.setMode(next);
  ambienceLabel.textContent = MODE_LABELS[next];
});

// Catalog rendering (Palette, Gallery, Templates)
let allGallery: GalleryItem[] = [];
let filteredGallery: GalleryItem[] = [];
let activeFilter = 'all';
let modalIndex = 0;

function renderPalette(palette: PaletteSwatch[]) {
  paletteGrid.innerHTML = '';
  for (const sw of palette) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'storefront-card swatch-card';
    btn.innerHTML = `
      <span class="swatch-chip" style="background:${sw.hex}"></span>
      <span class="swatch-meta">
        <div class="swatch-name">${sw.name}</div>
        <div class="swatch-hex">${sw.hex}</div>
        <div class="swatch-role">${sw.role}</div>
      </span>
    `;
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(sw.hex);
        showToast(`Copied ${sw.name} (${sw.hex})`);
      } catch {
        showToast(`${sw.name}: ${sw.hex}`);
      }
    });
    paletteGrid.appendChild(btn);
  }
}

function renderGallery() {
  filteredGallery =
    activeFilter === 'all' ? allGallery : allGallery.filter((item) => item.category === activeFilter);
  galleryGrid.innerHTML = '';

  filteredGallery.forEach((item, idx) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'storefront-card gallery-card';
    card.innerHTML = `
      <div class="gallery-thumb">
        <img src="${item.url}" alt="${item.title}" loading="lazy" />
      </div>
      <div class="gallery-info">
        <span class="gallery-title">${item.title}</span>
        <span class="sakura-badge">${item.categoryLabel}</span>
      </div>
    `;
    card.addEventListener('click', () => openModal(idx));
    galleryGrid.appendChild(card);
  });
}

function renderReferences(references: StyleReference[]) {
  referencesGrid.innerHTML = '';
  for (const ref of references) {
    const card = document.createElement('article');
    card.className = 'storefront-card reference-card';
    const dots = ref.palette.map((hex) => `<span class="ref-dot" style="background:${hex}" title="${hex}"></span>`).join('');
    const traits = ref.traits.map((t) => `<li>${t}</li>`).join('');
    card.innerHTML = `
      <div class="reference-thumb" role="button" tabindex="0" aria-label="Inspect ${ref.title}">
        <img src="${ref.url}" alt="${ref.title}" />
      </div>
      <div class="reference-head">
        <h3>${ref.title}</h3>
        <span class="sakura-badge">${ref.moodLabel}</span>
      </div>
      <div class="reference-swatches">${dots}</div>
      <ul class="reference-traits">${traits}</ul>
      <div class="pill-grid">
        <button class="btn btn-primary" data-launch="${ref.preset}" type="button">Load Live Painterly Scene</button>
        <button class="btn btn-secondary" data-inspect="${ref.id}" type="button">Inspect Reference</button>
      </div>
    `;
    const openRef = () => {
      modalTitle.textContent = ref.title;
      modalBadge.textContent = ref.moodLabel;
      modalImg.src = ref.url;
      modalImg.alt = ref.title;
      modalFilename.textContent = `skills/animecore/assets/references/${ref.file}`;
      modalBackdrop.hidden = false;
      requestAnimationFrame(() => modalBackdrop.classList.add('is-open'));
    };
    card.querySelector('.reference-thumb')?.addEventListener('click', openRef);
    card.querySelector(`[data-inspect="${ref.id}"]`)?.addEventListener('click', openRef);
    card.querySelector(`[data-launch="${ref.preset}"]`)?.addEventListener('click', () => {
      selectScene(ref.preset === 'rainy-bus-stop' ? 'anime-rainy' : 'anime-lakeside');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    referencesGrid.appendChild(card);
  }
}

function renderTemplates(templates: TemplateItem[]) {
  templatesGrid.innerHTML = '';
  for (const tpl of templates) {
    const isAnime = tpl.badge.includes('ANIMECORE');
    const card = document.createElement('article');
    card.className = 'storefront-card template-card';
    card.innerHTML = `
      <div><span class="${isAnime ? 'sakura-badge' : 'amber-badge'}">${tpl.badge}</span></div>
      <h3>${tpl.title}</h3>
      <p>${tpl.summary}</p>
      <div class="cmd-box">${tpl.command}</div>
      <button class="btn btn-secondary" type="button">Copy Command</button>
    `;
    const copyBtn = card.querySelector('button')!;
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(tpl.command);
        showToast(`Copied ${tpl.kind} scaffold command`);
      } catch {
        showToast(tpl.command);
      }
    });
    templatesGrid.appendChild(card);
  }
}

function openModal(idx: number) {
  if (!filteredGallery.length) return;
  modalIndex = (idx + filteredGallery.length) % filteredGallery.length;
  const item = filteredGallery[modalIndex]!;
  modalTitle.textContent = item.title;
  modalBadge.textContent = item.categoryLabel;
  modalImg.src = item.url;
  modalImg.alt = item.title;
  modalFilename.textContent = item.filename;
  modalBackdrop.hidden = false;
  requestAnimationFrame(() => {
    modalBackdrop.classList.add('is-open');
  });
}

function closeModal() {
  modalBackdrop.classList.remove('is-open');
  window.setTimeout(() => {
    modalBackdrop.hidden = true;
  }, 280);
}

modalClose.addEventListener('click', closeModal);
modalBackdrop.addEventListener('click', (e) => {
  if (e.target === modalBackdrop) closeModal();
});
modalPrev.addEventListener('click', () => openModal(modalIndex - 1));
modalNext.addEventListener('click', () => openModal(modalIndex + 1));

window.addEventListener('keydown', (e) => {
  if (modalBackdrop.hidden) return;
  if (e.key === 'Escape') closeModal();
  else if (e.key === 'ArrowLeft') openModal(modalIndex - 1);
  else if (e.key === 'ArrowRight') openModal(modalIndex + 1);
});

document.querySelectorAll<HTMLButtonElement>('#gallery-filters [data-filter]').forEach((btn) => {
  btn.addEventListener('click', () => {
    activeFilter = btn.dataset.filter ?? 'all';
    document.querySelectorAll<HTMLButtonElement>('#gallery-filters [data-filter]').forEach((b) => {
      b.classList.toggle('is-active', b === btn);
    });
    renderGallery();
  });
});

async function loadCatalog() {
  const res = await fetch('/api/catalog');
  if (!res.ok) return;
  const data = (await res.json()) as CatalogResponse;
  allGallery = data.gallery;
  renderReferences(data.references ?? []);
  renderPalette(data.palette);
  renderGallery();
  renderTemplates([...(data.animeTemplates ?? []), ...data.templates]);
}

loadCatalog();
