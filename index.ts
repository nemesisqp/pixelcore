import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const PORT = Number(process.env.PORT) || 3000;
const HOSTNAME = '127.0.0.1';

const SRC_DIR = path.join(ROOT, 'src');
const STARTER_DIR = path.join(ROOT, 'skills/pixelcore/assets/starter');
const ENGINE_DIR = path.join(ROOT, 'skills/pixelcore/assets/engine');
const GALLERY_DIR = path.join(ROOT, 'skills/pixelcore/assets/gallery');
const ANIMECORE_ASSETS_DIR = path.join(ROOT, 'skills/animecore/assets');

const transpiler = new Bun.Transpiler({ loader: 'ts' });

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.ts': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.md': 'text/plain; charset=utf-8',
};

function safeJoin(baseDir: string, relPath: string): string | null {
  const clean = relPath.replace(/^\/+/, '');
  if (clean.includes('\0')) return null;
  const resolved = path.resolve(baseDir, clean);
  if (resolved !== baseDir && !resolved.startsWith(baseDir + path.sep)) return null;
  return resolved;
}

async function serveFile(filePath: string, transpileTs = false): Promise<Response> {
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    return new Response('Not Found', { status: 404 });
  }
  const ext = path.extname(filePath).toLowerCase();
  const headers = {
    'Content-Type': MIME[ext] ?? 'application/octet-stream',
    'Cache-Control': 'no-store',
  };
  if (transpileTs && ext === '.ts') {
    const source = await Bun.file(filePath).text();
    const js = transpiler.transformSync(source);
    return new Response(js, { headers });
  }
  return new Response(Bun.file(filePath), { headers });
}

function titleFromSlug(slug: string): string {
  return slug
    .replace(/\.[^.]+$/, '')
    .replace(/@\dx$/, '')
    .replace(/-loop$/, ' (Loop)')
    .split('-')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

interface GalleryItem {
  id: string;
  title: string;
  category: 'made-with-engine' | 'source' | 'generated';
  categoryLabel: string;
  url: string;
  kind: 'gif' | 'png';
  filename: string;
}

function buildGalleryCatalog(): GalleryItem[] {
  const groups: Array<{ dir: 'made-with-engine' | 'source' | 'generated'; label: string }> = [
    { dir: 'made-with-engine', label: 'Made with Engine' },
    { dir: 'source', label: 'Engine Renders' },
    { dir: 'generated', label: 'Concept Studies' },
  ];
  const items: GalleryItem[] = [];

  for (const g of groups) {
    const dirPath = path.join(GALLERY_DIR, g.dir);
    if (!fs.existsSync(dirPath)) continue;
    const files = fs.readdirSync(dirPath).filter((f) => /\.(png|gif)$/i.test(f)).sort();
    const byBase = new Map<string, string[]>();
    for (const f of files) {
      if (f.includes('-original')) continue;
      const base = f.replace(/(@\dx)?\.(png|gif)$/i, '');
      const list = byBase.get(base) ?? [];
      list.push(f);
      byBase.set(base, list);
    }

    for (const [base, variants] of byBase) {
      // Prefer animated GIF loops or @2x/@3x upscaled crisp PNGs
      const gif = variants.find((v) => v.endsWith('.gif'));
      const hiRes = variants.find((v) => /@(2|3|4)x\.png$/i.test(v));
      const chosen = gif ?? hiRes ?? variants[0];
      if (!chosen) continue;
      items.push({
        id: `${g.dir}/${base}`,
        title: titleFromSlug(base),
        category: g.dir,
        categoryLabel: g.label,
        url: `/gallery/${g.dir}/${chosen}`,
        kind: chosen.endsWith('.gif') ? 'gif' : 'png',
        filename: chosen,
      });
    }
  }
  return items;
}

const ANIME_TEMPLATES = [
  {
    kind: 'lakeside',
    engine: 'animecore',
    title: 'Lakeside Teahouse at Twilight',
    badge: 'ANIMECORE HD',
    summary: 'HD 1280×720 painterly twilight scene with gouache foliage, glowing shoji teahouse, sakura, and lotus pond reflections.',
    command: 'node skills/animecore/scripts/new-scene.mjs my-lakeside --preset lakeside',
  },
  {
    kind: 'rainy-bus-stop',
    engine: 'animecore',
    title: 'Rainy Mountain Bus Stop',
    badge: 'ANIMECORE HD',
    summary: 'HD 1280×720 rainy teal dusk scene with snow-capped peak, pine mist, glowing bus shelter, and wet asphalt puddles.',
    command: 'node skills/animecore/scripts/new-scene.mjs my-rainy-stop --preset rainy-bus-stop',
  },
];

function loadStyleReferences() {
  const manifestPath = path.join(ANIMECORE_ASSETS_DIR, 'references/manifest.json');
  if (!fs.existsSync(manifestPath)) return [];
  const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  return (raw.references ?? []).map((r: any) => ({
    ...r,
    url: `/animecore/references/${r.file}`,
  }));
}

const CATALOG_TEMPLATES = [
  {
    kind: 'still',
    title: 'Atmospheric Still / Poster',
    badge: 'STILL',
    summary: 'Locked camera frame with multi-plane depth, baked occlusion, and lantern bloom.',
    command: 'node skills/pixelcore/scripts/new-project.mjs my-still --kind still --size 640x360',
  },
  {
    kind: 'loop',
    title: 'Seamless Living Loop',
    badge: 'LOOP',
    summary: 'Closed-form cycles snapped to period T for drifting sakura, water ripples, and swaying lanterns.',
    command: 'node skills/pixelcore/scripts/new-project.mjs my-loop --kind loop --size 640x360',
  },
  {
    kind: 'game',
    title: '2D Platformer Level',
    badge: 'GAME',
    summary: 'Collision tilemap, sloped terrain, follow camera, and reactive life kits.',
    command: 'node skills/pixelcore/scripts/new-project.mjs my-game --kind game --size 640x360',
  },
  {
    kind: 'character',
    title: 'Character Turnaround Sheet',
    badge: 'CHARACTER',
    summary: 'Multi-view biped/quadruped sheet with walk cycles under even studio lighting.',
    command: 'node skills/pixelcore/scripts/new-project.mjs my-hero --kind character --size 640x360',
  },
  {
    kind: 'ui',
    title: 'Lit Backdrop UI Screen',
    badge: 'UI SCREEN',
    summary: 'Interactive pixel-grid menus, buttons, and dialogue overlays over a lit nocturnal scene.',
    command: 'node skills/pixelcore/scripts/new-project.mjs my-ui --kind ui --size 640x360',
  },
];

const COZY_PALETTE = [
  { name: 'Pond Shadow', hex: '#0d1512', role: 'Deepest twilight background & letterbox' },
  { name: 'Forest Glass', hex: '#15221d', role: 'Storefront card & panel surface' },
  { name: 'Canopy Slate', hex: '#1c2b25', role: 'Elevated controls & quiet recesses' },
  { name: 'Lantern Amber', hex: '#f4b860', role: 'Primary actions, active borders & glows' },
  { name: 'Window Gold', hex: '#ffd180', role: 'Focus rings, highlights & warm light' },
  { name: 'Sakura Blossom', hex: '#f2b5c4', role: 'Tags, badges & lotus accents' },
  { name: 'Warm Paper', hex: '#eaece8', role: 'Primary typography & shoji curtains' },
  { name: 'Muted Sage', hex: '#95a59e', role: 'Secondary labels & calm captions' },
];

const server = Bun.serve({
  hostname: HOSTNAME,
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    const pathname = decodeURIComponent(url.pathname);

    if (pathname === '/' || pathname === '/index.html') {
      return serveFile(path.join(SRC_DIR, 'index.html'));
    }
    if (pathname === '/classic.html') {
      return serveFile(path.join(SRC_DIR, 'classic.html'));
    }
    if (pathname === '/api/catalog') {
      return Response.json(
        {
          references: loadStyleReferences(),
          animeTemplates: ANIME_TEMPLATES,
          gallery: buildGalleryCatalog(),
          templates: CATALOG_TEMPLATES,
          palette: COZY_PALETTE,
        },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (pathname.startsWith('/animecore/')) {
      const target = safeJoin(ANIMECORE_ASSETS_DIR, pathname.slice('/animecore/'.length));
      return target ? serveFile(target) : new Response('Forbidden', { status: 403 });
    }
    if (pathname.startsWith('/src/')) {
      const target = safeJoin(SRC_DIR, pathname.slice('/src/'.length));
      return target ? serveFile(target, true) : new Response('Forbidden', { status: 403 });
    }
    if (pathname.startsWith('/starter/engine/')) {
      const target = safeJoin(ENGINE_DIR, pathname.slice('/starter/engine/'.length));
      return target ? serveFile(target) : new Response('Forbidden', { status: 403 });
    }
    if (pathname.startsWith('/starter/')) {
      const rel = pathname.slice('/starter/'.length) || 'index.html';
      const target = safeJoin(STARTER_DIR, rel);
      return target ? serveFile(target) : new Response('Forbidden', { status: 403 });
    }
    if (pathname.startsWith('/engine/')) {
      const target = safeJoin(ENGINE_DIR, pathname.slice('/engine/'.length));
      return target ? serveFile(target) : new Response('Forbidden', { status: 403 });
    }
    if (pathname.startsWith('/gallery/')) {
      const target = safeJoin(GALLERY_DIR, pathname.slice('/gallery/'.length));
      return target ? serveFile(target) : new Response('Forbidden', { status: 403 });
    }

    return new Response('Not Found', { status: 404 });
  },
});

console.log(`animecore Cozy Lofi Night Studio listening on http://${server.hostname}:${server.port}`);
