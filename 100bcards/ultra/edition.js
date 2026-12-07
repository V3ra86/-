(() => {
  'use strict';

  const rules = globalThis.UltraDraw;
  const profiles = globalThis.UltraProfiles;
  const catalog = globalThis.UltraCatalog;
  const traits = globalThis.UltraTraits ?? {};
  const isLocal = location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const officialArt = globalThis.UltraOfficialArt;
  const heroIds = new Map(catalog.filter(card => card.group === 'hero').map(card => [card.name, card.id]));
  const groups = { hero: '奥特英雄', kaiju: '怪兽与宇宙人', form: '形态与装甲' };
  const shelves = { normal: 'normal', rare: 'blue', advanced: 'purple', gold: 'gold' };
  const starter = 'base:1';
  const packKey = pack => pack.id === 'starter' ? starter : `${pack.id}:${pack.cards}`;
  const packs = new Map([rules.getPack('starter'), ...rules.marketPacks].map(pack => [packKey(pack), pack]));
  const packKeys = new Map([...packs].map(([key, pack]) => [pack.id, key]));
  const kinds = new Map([...packs].map(([key, pack]) => [key, {
    name: pack.name, weights: pack.weights, shelf: shelves[pack.shelf] ?? 'normal', lon: null
  }]));
  const characters = new Map(catalog.map((card, index) => {
    const values = profiles.scoreFor(card);
    return [card.id, {
      ...card,
      serial: index + 1,
      place: groups[card.group],
      tier: rules.tiers.indexOf(card.rarity),
      score: Math.round(values.reduce((total, value) => total + value, 0) / values.length),
      attributes: profiles.dimensions.map((name, axis) => ({ name, score: values[axis], tier: 0 })),
      traits: traits[card.id] ?? [],
      search: [card.name, card.english, card.character, card.form].filter(Boolean).join(' ').toLowerCase()
    }];
  }));

  function stateFor(save) {
    const inventory = Object.fromEntries(Object.entries(save.packs)
      .filter(([key]) => packs.has(key)).map(([key, count]) => [packs.get(key).id, count]));
    return rules.restoreState({
      ...save.ultra, packs: inventory, currentPack: packs.get(save.currentPack)?.id, sound: save.sound
    });
  }

  function applyState(save, progress) {
    const { packs: inventory, currentPack, sound, ...collectionProgress } = progress;
    save.packs = Object.fromEntries(Object.entries(inventory).map(([id, count]) => [packKeys.get(id), count]));
    save.currentPack = packKeys.get(currentPack) ?? starter;
    save.keys = Object.keys(collectionProgress.collection);
    save.ultra = collectionProgress;
    save.sound = sound;
    return save;
  }

  function restore(fresh, raw) {
    const progress = raw?.ultra ? stateFor({ ...fresh, ...raw }) : rules.freshState();
    const save = applyState(fresh, progress);
    if (!raw?.ultra) return save;
    save.draws = Number.isSafeInteger(raw.draws) && raw.draws >= 0 ? raw.draws : 0;
    save.guideSeen = raw.guideSeen === true;
    save.favorites = Array.isArray(raw.favorites)
      ? [...new Set(raw.favorites.filter(id => save.ultra.collection[id] > 0))] : [];
    return save;
  }

  function validSave(data) {
    const record = value => value && typeof value === 'object' && !Array.isArray(value);
    return record(data?.ultra) && record(data.ultra.collection) && record(data.packs) &&
      Number.isSafeInteger(data.ultra.drawn) && data.ultra.drawn >= 0;
  }

  function draw(progress, count, key) {
    const pack = packs.get(key);
    if (!pack) return null;
    const outcome = rules.draw(progress, count, Math.random, pack.id);
    if (!outcome) return null;
    return { updated: outcome.updated, people: outcome.results.map(({ card, isNew }) => ({
      ...characters.get(card.id), isNew
    })) };
  }

  function binderKeys(save, { owned, favorites, group, search }) {
    const query = search.trim().toLowerCase();
    const keys = favorites ? save.favorites : owned ? save.keys : [...characters.keys()];
    return keys.filter(key => {
      const person = characters.get(key);
      return (!group || person.group === group) && (!query || person.search.includes(query));
    });
  }

  function paintPortrait(canvas, person) {
    const context = canvas.getContext('2d');
    if (!context) return;
    const { width, height } = canvas;
    const hue = (person.serial * 29 + (person.group === 'hero' ? 116 : 20)) % 360;
    const background = context.createLinearGradient(0, 0, width, height);
    background.addColorStop(0, `hsl(${hue} 32% 14%)`);
    background.addColorStop(1, `hsl(${(hue + 38) % 360} 29% 31%)`);
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#e7f4ff38';
    for (let i = 0; i < 35; i++) {
      const x = ((i * 131 + person.serial * 17) % 997) / 997 * width;
      const y = ((i * 67 + person.serial * 13) % 313) / 313 * height;
      context.fillRect(x, y, Math.max(1, width / 245), Math.max(1, width / 245));
    }
    const radius = height * .245;
    context.strokeStyle = '#e7f4ff66';
    context.lineWidth = height / 150;
    context.beginPath();
    context.ellipse(width / 2, height * .48, radius * 1.62, radius * .66, -.37, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = '#f1f7ffeb';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = `${height * .40}px system-ui, sans-serif`;
    context.fillText({ hero: '✦', kaiju: '⬡', form: '◇' }[person.group], width / 2, height * .48);
    context.font = `600 ${Math.floor(height * .071)}px system-ui, sans-serif`;
    context.fillText(person.place, width / 2, height * .82);

    const artwork = officialArt[person.id];
    if (!isLocal || !artwork) return;
    const base = officialArt[heroIds.get(person.character)];
    const fallback = base && base.image !== artwork.image ? { ...base, kind: 'base' } : null;
    showArtwork(canvas.parentElement, person, artwork, fallback);
  }

  function showArtwork(frame, person, artwork, fallback) {
    const credit = frame.querySelector('.ultra-portrait-source');
    const image = document.createElement('img');
    image.className = 'ultra-official-art';
    const name = artwork.kind === 'base' ? person.character : person.name;
    image.alt = credit ? `${name}的资料图` : '';
    image.loading = credit ? 'eager' : 'lazy';
    image.addEventListener('load', () => {
      frame.classList.add('ultra-art-loaded');
      const label = artwork.kind === 'base' ? '本体图源' : '图源';
      if (credit) {
        credit.textContent = `${label}：${artwork.credit ?? '圆谷官方'} ↗`;
        credit.href = artwork.source;
      }
    }, { once: true });
    image.addEventListener('error', () => {
      image.remove();
      if (fallback) showArtwork(frame, person, fallback, null);
    }, { once: true });
    frame.append(image);
    image.src = artwork.image;
  }

  globalThis.UltraEdition = {
    title: '超光档案', size: characters.size, kinds, marketKeys: [...packKeys.values()].filter(key => key !== starter),
    person: key => characters.get(key), pack: key => packs.get(key) ?? packs.get(starter),
    artworkSource: person => ({
      url: officialArt[person.id]?.source ?? person.source,
      label: officialArt[person.id]?.credit ?? '圆谷官方'
    }),
    restore, validSave, stateFor, applyState, draw, binderKeys, paintPortrait, limits: rules.limits,
    claim: (progress, key) => rules.claim(progress, packs.get(key)?.id)
  };
})();
