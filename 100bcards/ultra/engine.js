(() => {
  'use strict';

  const tiers = ['N', 'R', 'SR', 'SSR', 'UR'];
  const basicRates = [51, 30, 14, 4, 1];
  const referenceMaxRates = [39, 30, 20, 8, 3];
  const limits = { SR: 10, SSR: 50, UR: 50 };
  const rareWeights = [0, 500, 100, 10, 1];
  const popular = card => globalThis.UltraProfiles.scoreFor(card)[3] >= 90;
  const allCards = globalThis.UltraCatalog;
  const definitions = [
    { id: 'starter', name: '基础包', cards: 1, weights: basicRates },
    { id: 'basic', name: '基础包', shelf: 'normal', cards: 5, weights: basicRates, note: '全部角色与形态' },
    { id: 'heroes', name: '奥特英雄包', shelf: 'normal', cards: 5, weights: basicRates, group: 'hero', note: '历代奥特英雄与黑暗奥特曼' },
    { id: 'kaiju', name: '怪兽包', shelf: 'normal', cards: 5, weights: basicRates, group: 'kaiju', note: '怪兽与宇宙人' },
    { id: 'forms', name: '形态包', shelf: 'normal', cards: 5, weights: basicRates, group: 'form', note: '变身形态与装甲' },
    { id: 'rare', name: '稀有包', shelf: 'rare', cards: 3, weights: rareWeights, note: '每张至少 R' },
    { id: 'rare-kaiju', name: '稀有怪兽包', shelf: 'rare', cards: 3, weights: rareWeights, group: 'kaiju', note: '每张怪兽或宇宙人至少 R' },
    { id: 'super', name: '超稀有包', shelf: 'advanced', cards: 1, weights: [0, 0, 100, 10, 1], note: '至少 SR' },
    { id: 'mega', name: '超大稀有包', shelf: 'advanced', cards: 10, weights: rareWeights, note: '每张至少 R' },
    { id: 'popular', name: '人气包', shelf: 'advanced', cards: 1, isPopular: true, urChance: .01, note: '人气 90 以上，原始 UR 率 1%' },
    { id: 'gold', name: '黄金包', shelf: 'gold', cards: 1, weights: [0, 0, 0, 1, 0], note: 'SSR，首张 UR 保底优先' },
    { id: 'gold-popular', name: '黄金人气包', shelf: 'gold', cards: 1, isPopular: true, urChance: .05, minRegular: 3, note: '人气 90 以上，原始 UR 率 5%' }
  ];
  const packs = Object.fromEntries(definitions.map(definition => {
    const eligible = allCards.filter(card =>
      (!definition.group || card.group === definition.group) && (!definition.isPopular || popular(card)));
    const pools = tiers.map(tier => eligible.filter(card => card.rarity === tier));
    let weights;
    if (definition.isPopular) {
      const sizes = pools.slice(0, 4).map((pool, index) => index < (definition.minRegular ?? 1) ? 0 : pool.length);
      const total = sizes.reduce((sum, size) => sum + size, 0);
      weights = [...sizes.map(size => (1 - definition.urChance) * size / total), definition.urChance];
    } else {
      weights = definition.weights.map((weight, index) => pools[index].length ? weight : 0);
    }
    return [definition.id, { ...definition, pools, weights }];
  }));
  const marketPacks = Object.values(packs).filter(pack => pack.shelf);
  const owns = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const getPack = id => owns(packs, id) ? packs[id] : packs.starter;
  const stockOf = (state, id = state.currentPack) => owns(state.packs, id) ? state.packs[id] : 0;

  function freshState() {
    return { packs: { starter: 10 }, currentPack: 'starter', drawn: 0, sinceSR: 0,
      sinceSSR: 0, firstUR: false, collection: {}, sound: true };
  }

  function quantity(value, fallback = 0) {
    return Number.isSafeInteger(value) && value >= 0 ? value : fallback;
  }

  function restoreState(value) {
    const defaults = freshState();
    if (!value || typeof value !== 'object') return defaults;
    const collection = {};
    for (const card of allCards) {
      const count = quantity(value.collection?.[card.id]);
      if (count > 0) collection[card.id] = count;
    }
    const inventory = {};
    if (value.packs && typeof value.packs === 'object' && !Array.isArray(value.packs)) {
      for (const id of Object.keys(packs)) {
        const count = quantity(value.packs[id]);
        if (count > 0) inventory[id] = count;
      }
    } else {
      const legacyStock = quantity(value.stock, defaults.packs.starter);
      if (legacyStock > 0) inventory.starter = legacyStock;
    }
    return {
      packs: inventory, currentPack: owns(inventory, value.currentPack) ? value.currentPack : (Object.keys(inventory)[0] ?? 'starter'),
      drawn: quantity(value.drawn),
      sinceSR: Math.min(quantity(value.sinceSR), limits.SR - 1),
      sinceSSR: Math.min(quantity(value.sinceSSR), limits.SSR - 1),
      firstUR: value.firstUR === true, collection,
      sound: value.sound !== false
    };
  }

  function randomRank(pack, floor, random) {
    const weights = pack.weights.slice(floor);
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    if (!total) return pack.pools.findIndex((pool, rank) => rank >= floor && pool.length > 0);
    const roll = random() * total;
    let cumulative = 0;
    return floor + weights.findIndex(weight => roll < (cumulative += weight));
  }

  function draw(state, count, random = Math.random, packId = state.currentPack) {
    if (!Number.isInteger(count) || count < 1 || count > 10 || stockOf(state, packId) < count) return null;
    const pack = getPack(packId);
    const inventory = { ...state.packs };
    inventory[packId] -= count;
    if (!inventory[packId]) delete inventory[packId];
    const currentPack = owns(inventory, state.currentPack) ? state.currentPack : (Object.keys(inventory)[0] ?? 'starter');
    const updated = { ...state, packs: inventory, currentPack, collection: { ...state.collection } };
    const results = [];
    let hasSSR = false;
    const cardCount = pack.cards * count;
    for (let i = 0; i < cardCount; i += 1) {
      let floor = 0;
      if (updated.sinceSR + 1 >= limits.SR) floor = 2;
      if (updated.sinceSSR + 1 >= limits.SSR || (count === 10 && i === cardCount - 1 && !hasSSR)) floor = 3;
      if (!updated.firstUR && updated.drawn + 1 >= limits.UR) floor = 4;
      const rank = randomRank(pack, floor, random);
      const candidates = pack.pools[rank];
      const card = candidates[Math.floor(random() * candidates.length)];
      const priorCount = updated.collection[card.id] || 0;
      updated.collection[card.id] = priorCount + 1;
      updated.drawn += 1;
      updated.sinceSR = rank >= 2 ? 0 : updated.sinceSR + 1;
      updated.sinceSSR = rank >= 3 ? 0 : updated.sinceSSR + 1;
      updated.firstUR ||= rank === 4;
      hasSSR ||= rank >= 3;
      results.push({ card, isNew: priorCount === 0 });
    }
    return { updated, results };
  }

  function claim(state, packId) {
    if (!owns(packs, packId) || !packs[packId].shelf) return null;
    const count = stockOf(state, packId) + 1;
    if (!Number.isSafeInteger(count)) return null;
    const currentPack = stockOf(state) ? state.currentPack : packId;
    return { ...state, currentPack, packs: { ...state.packs, [packId]: count } };
  }

  function select(state, packId) {
    if (!owns(packs, packId) || stockOf(state, packId) === 0) return null;
    return { ...state, currentPack: packId };
  }

  globalThis.UltraDraw = { tiers, referenceMaxRates, limits, getPack, marketPacks, stockOf, freshState, restoreState, draw, claim, select };
})();
