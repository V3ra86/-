const { execFile } = require('node:child_process');
const { readFileSync, renameSync, writeFileSync } = require('node:fs');
const { basename, join } = require('node:path');
const { promisify } = require('node:util');
const sources = require('./official-art-sources.cjs');

const curl = promisify(execFile);
const globalSite = 'https://tsuburaya-prod.com';
const indexUrls = [`${globalSite}/heroeslist`, `${globalSite}/encyclopedialist`];
const officialHosts = new Set([
  'tsuburaya-prod.com', 'm-78.jp', 'www.m-78.jp', 'www.tv-tokyo.co.jp',
  'cocreco.kodansha.co.jp', 'd34gglw95p9zsk.cloudfront.net'
]);
const imageAttributes = ['data-src', 'data-lazy', 'data-lazy-src', 'data-original', 'src'];

function officialUrl(value, base) {
  const url = new URL(value.replaceAll('&amp;', '&'), base);
  if (url.protocol !== 'https:' || !officialHosts.has(url.hostname)) return null;
  return url;
}

async function readPage(page) {
  const { stdout } = await curl(process.platform === 'win32' ? 'curl.exe' : 'curl', [
    '--fail', '--silent', '--show-error', '--location', '--compressed',
    '--max-time', '20', '--retry', '2', '--write-out', '\n%{url_effective}', page
  ], { encoding: 'utf8', maxBuffer: 12 * 1024 * 1024 });
  const end = stdout.lastIndexOf('\n');
  const source = officialUrl(stdout.slice(end + 1).trim())?.href;
  if (!source) throw new Error(`Unexpected redirect from ${page}`);
  return { html: stdout.slice(0, end), source };
}

function readAttribute(tag, name) {
  const match = tag.match(new RegExp(`\\s${name}\\s*=\\s*(["'])(.*?)\\1`, 'is'));
  return match?.[2] ?? '';
}

function imagesIn(html, source) {
  const images = new Map();
  for (const [tag] of html.matchAll(/<img\b[^>]*>/gi)) {
    for (const name of imageAttributes) {
      const value = readAttribute(tag, name);
      if (!value || /^(?:data|blob):/i.test(value)) continue;
      const url = officialUrl(value, source);
      if (!url) continue;
      const resource = url.hostname.replace(/^www\./, '') + url.pathname;
      if (!images.has(resource)) images.set(resource, { image: url.href, file: decodeURIComponent(basename(url.pathname)) });
      break;
    }
  }
  return [...images.values()];
}

function profileKey(value, base) {
  const url = officialUrl(value, base);
  return url ? url.origin + url.pathname.replace(/\/$/, '') : '';
}

function directoryImages({ html, source }) {
  const entries = new Map();
  for (const [anchor, body] of html.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = readAttribute(anchor.slice(0, anchor.indexOf('>') + 1), 'href');
    const key = href ? profileKey(href, source) : '';
    if (!/^https:\/\/tsuburaya-prod\.com\/(?:heroes|encyclopedia)\/[\w-]+$/.test(key)) continue;
    const photo = imagesIn(body, source).find(({ image }) => new URL(image).pathname.startsWith('/wp-content/uploads/'));
    if (photo) entries.set(key, { image: photo.image, source: key, kind: 'exact' });
  }
  if (!entries.size) throw new Error(`No profile images found at ${source}`);
  return entries;
}

async function exactImages(groups, knownIds) {
  const entries = new Map();
  const queue = [...groups];
  async function readNext() {
    while (queue.length) {
      const group = queue.shift();
      const { html, source } = await readPage(group.source);
      const photos = imagesIn(html, source);
      for (const [id, file] of Object.entries(group.files)) {
        if (!knownIds.has(id) || entries.has(id)) throw new Error(`Unknown or duplicate card ID: ${id}`);
        const matches = photos.filter(photo => photo.file === file);
        if (matches.length !== 1) throw new Error(`Expected one ${file} for ${id} at ${source}, found ${matches.length}`);
        entries.set(id, { image: matches[0].image, source, kind: 'exact', ...(group.credit && { credit: group.credit }) });
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(queue.length, 4) }, readNext));
  return entries;
}

async function main() {
  const catalogText = readFileSync(join(__dirname, 'catalog.js'), 'utf8');
  const catalog = JSON.parse(catalogText.match(/^globalThis\.UltraCatalog\s*=\s*([\s\S]+);\s*$/)[1]);
  const directories = Promise.all(indexUrls.map(async url => directoryImages(await readPage(url))));
  const [listings, exact] = await Promise.all([
    directories, exactImages(sources, new Set(catalog.map(card => card.id)))
  ]);
  const profiles = new Map(listings.flatMap(entries => [...entries]));
  const heroByName = new Map(catalog.filter(card => card.group === 'hero').map(card => [card.name, card]));
  const result = {};
  const missing = [];
  const counts = { exact: 0, base: 0 };
  for (const card of catalog) {
    const profile = profiles.get(profileKey(card.source));
    let match = exact.get(card.id);
    if (!match && card.group !== 'form') match = profile;
    if (!match && card.group === 'form') {
      const hero = heroByName.get(card.character);
      const base = (hero && (exact.get(hero.id) ?? profiles.get(profileKey(hero.source)))) ?? profile;
      if (base) match = { ...base, kind: 'base' };
    }
    if (!match) { missing.push(`${card.id} ${card.name}`); continue; }
    result[card.id] = match;
    counts[match.kind]++;
  }

  const output = join(__dirname, 'official-art.js');
  const temporary = `${output}.${process.pid}.tmp`;
  const header = '// Generated by node ultra/match-art.cjs. Each entry cites its official source page.\n';
  writeFileSync(temporary, `${header}globalThis.UltraOfficialArt = ${JSON.stringify(result, null, 2)};\n`);
  renameSync(temporary, output);
  console.log(`Catalog: ${catalog.length}; exact: ${counts.exact}; base portrait: ${counts.base}; missing: ${missing.length}`);
  for (const item of missing) console.log(item);
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
