import { readFile, writeFile } from 'node:fs/promises';
const root = new URL('../', import.meta.url);
const data = await readFile(new URL('data.js', root), 'utf8');
const items = JSON.parse(data.slice(data.indexOf('['), data.lastIndexOf(']') + 1));
async function get(path) {
  const res = await fetch('https://poe.ninja/poe2/api/economy/' + path, {
    headers: {'User-Agent': 'POE2-UNIQUES/1.0 (+https://github.com/yuufs213/POE2-UNIQUES/issues)'},
    signal: AbortSignal.timeout(30000)
  });
  if (!res.ok) throw Error(path + ' ' + res.status);
  return res.json();
}
const league = (await get('leagues'))[0]?.id;
if (!league) throw Error('Missing challenge league');
const rows = [];
let exalted;
for (const group of ['Jewels','Weapons','Armours','Accessories','Charms','Flasks']) {
  const {core, lines} = await get('stash/current/item/overview?league=' + encodeURIComponent(league) + '&type=Unique' + group);
  if (!lines.length || core.primary !== 'divine' || !(core.rates.exalted > 0)) throw Error('Unexpected feed for ' + group);
  exalted ??= core.rates.exalted;
  rows.push(...lines.filter(row => Number.isFinite(row.primaryValue) && row.primaryValue > 0 && row.listingCount > 0));
}
// Prefer the current standard base over Runeforged or Runemastered variants.
const standardBases = {
  "death-s-harp": "Dualstring Bow",
  "killjoy": "Buckled Wraps",
  "beetlebite": "Threaded Shoes",
  "hyrri-s-ire": "Adorned Coat",
  "irongrasp": "Knight Armour",
  "pragmatism": "Maji Platemail",
  "silks-of-veneration": "Arcane Raiment",
  "vis-mortis": "Scholar's Raiment",
  "zerphi-s-serape": "Reckoner Jacket",
  "alpha-s-howl": "Plumed Cap"
};
const prices = {};
const key = s => s.toLowerCase().replaceAll('’', "'").trim();
for (const item of items) {
  const matches = rows.filter(r => key(r.name) === key(item.name));
  const exact = matches.filter(r => key(r.baseType || '') === key(standardBases[item.id] ?? item.baseType));
  const candidates = exact.length ? exact : (standardBases[item.id] || item.name === 'Grand Spectrum' || new Set(matches.map(r => r.baseType)).size > 1 ? [] : matches);
  const best = candidates.sort((a,b) => Number(!!a.corrupted) - Number(!!b.corrupted) || b.listingCount - a.listingCount)[0];
  if (best) prices[item.id] = best.primaryValue;
}
if (Object.keys(prices).length < items.length * 0.8) throw Error('Incomplete feed. Keeping the previous snapshot.');
console.log(league, Object.keys(prices).length, 'priced,', Object.values(prices).filter(p=>p>=5).length, 'at 5+ div');
await writeFile(new URL('prices.json',root), JSON.stringify({league,updated:new Date().toISOString(),exalted,prices},null,2)+'\n');
