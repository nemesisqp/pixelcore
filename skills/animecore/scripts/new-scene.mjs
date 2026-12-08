#!/usr/bin/env node
// @ts-check
// new-scene — scaffold a standalone HD painterly animecore project from a preset.
// Usage: node skills/animecore/scripts/new-scene.mjs <dir> [--preset lakeside|rainy-bus-stop] [--force]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPTS_DIR = path.dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = path.dirname(SCRIPTS_DIR);
const ASSETS_DIR = path.join(SKILL_DIR, 'assets');

const PRESETS = {
  lakeside: {
    html: 'lakeside-teahouse.html',
    js: 'lakeside-teahouse.js',
    ref: 'lakeside-teahouse-twilight.jpg',
  },
  'rainy-bus-stop': {
    html: 'rainy-bus-stop.html',
    js: 'rainy-bus-stop.js',
    ref: 'rainy-mountain-bus-stop.jpg',
  },
};

function main() {
  const args = process.argv.slice(2);
  let targetDir = '';
  let preset = 'lakeside';
  let force = false;

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--help' || a === '-h') {
      console.log(`new-scene — scaffold an animecore HD painterly scene\n\n  node skills/animecore/scripts/new-scene.mjs <dir> [--preset lakeside|rainy-bus-stop] [--force]`);
      return 0;
    } else if (a === '--force') {
      force = true;
    } else if (a === '--preset') {
      preset = args[++i] ?? 'lakeside';
    } else if (a.startsWith('--preset=')) {
      preset = a.slice('--preset='.length);
    } else if (!a.startsWith('-')) {
      targetDir = a;
    } else {
      console.error(`new-scene: unknown option ${a}`);
      return 2;
    }
  }

  if (!targetDir) {
    console.error('new-scene: missing <dir>');
    return 2;
  }
  const spec = PRESETS[/** @type {keyof typeof PRESETS} */ (preset)];
  if (!spec) {
    console.error(`new-scene: unknown --preset "${preset}" (expected: ${Object.keys(PRESETS).join(', ')})`);
    return 2;
  }

  const out = path.resolve(targetDir);
  if (fs.existsSync(out)) {
    const items = fs.readdirSync(out).filter((n) => !n.startsWith('.'));
    if (items.length && !force) {
      console.error(`new-scene: ${targetDir} is not empty (use --force to overwrite)`);
      return 1;
    }
  }

  fs.mkdirSync(path.join(out, 'engine'), { recursive: true });
  fs.mkdirSync(path.join(out, 'references'), { recursive: true });

  fs.copyFileSync(path.join(ASSETS_DIR, 'engine/animecore.js'), path.join(out, 'engine/animecore.js'));
  fs.copyFileSync(path.join(ASSETS_DIR, 'references', spec.ref), path.join(out, 'references', spec.ref));

  const html = fs
    .readFileSync(path.join(ASSETS_DIR, 'starter', spec.html), 'utf8')
    .replace(spec.js, 'main.js');
  fs.writeFileSync(path.join(out, 'index.html'), html);

  const js = fs
    .readFileSync(path.join(ASSETS_DIR, 'starter', spec.js), 'utf8')
    .replace('../engine/animecore.js', './engine/animecore.js')
    .replaceAll('../references/', './references/');
  fs.writeFileSync(path.join(out, 'main.js'), js);

  console.log(`new-scene: OK ${out} (preset: ${preset}, reference: references/${spec.ref})`);
  return 0;
}

process.exit(main());
