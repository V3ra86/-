(() => {
  'use strict';

  const dimensions = ['战力', '智力', '羁绊', '人气', '幸运', '魅力'];
  const scores = {
    'hero-ultraman': [91, 83, 94, 100, 76, 96],
    'hero-ultraseven': [92, 94, 91, 96, 68, 94],
    'hero-ultraman-tiga': [94, 86, 97, 100, 81, 98],
    'form-tiga-7': [100, 89, 100, 100, 93, 99],
    'hero-ultraman-dyna': [90, 74, 90, 92, 80, 93],
    'hero-ultraman-zero': [97, 85, 92, 99, 80, 97],
    'form-zero-6': [100, 91, 97, 99, 88, 100],
    'hero-ultraman-noa': [100, 98, 91, 98, 75, 100],
    'kaiju-ultraman-belial': [98, 94, 32, 92, 54, 90],
    'kaiju-ultraman-belial-atrocious': [100, 92, 28, 96, 51, 95],
    'kaiju-gomora': [88, 59, 83, 95, 67, 87],
    'kaiju-zetton': [95, 70, 41, 97, 63, 91],
    'kaiju-alien-baltan': [83, 93, 49, 96, 74, 90],
    'kaiju-red-king': [88, 42, 48, 93, 60, 83],
  };
  const rankPopularity = { N: 39, R: 54, SR: 68, SSR: 78, UR: 86 };
  const defaultStats = {
    hero: [72, 70, 75, 0, 55, 70],
    form: [80, 72, 74, 0, 57, 75],
    kaiju: [62, 48, 46, 0, 47, 52],
  };

  function scoreFor(card) {
    if (Object.prototype.hasOwnProperty.call(scores, card.id)) return scores[card.id].slice();
    let seed = 2166136261;
    for (const letter of card.id) seed = Math.imul(seed ^ letter.charCodeAt(0), 16777619);
    return defaultStats[card.group].map((baseline, axis) => {
      seed = Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d);
      const center = axis === 3 ? rankPopularity[card.rarity] : baseline;
      const variation = (seed >>> 0) % 31 - 15;
      return Math.min(100, Math.max(0, center + variation));
    });
  }

  function drawRadar(canvas, values) {
    const context = canvas.getContext('2d');
    if (!context) return;
    const center = canvas.width / 2;
    const radius = center * .86;
    const vertices = dimensions.map((_, axis) => {
      const angle = axis * Math.PI / 3 - Math.PI / 2;
      return [Math.cos(angle), Math.sin(angle)];
    });
    const point = ([x, y], scale) => [center + x * radius * scale, center + y * radius * scale];

    function trace(scaleAt) {
      context.beginPath();
      vertices.forEach((vertex, i) => context[i === 0 ? 'moveTo' : 'lineTo'](...point(vertex, scaleAt(i))));
      context.closePath();
    }

    context.clearRect(0, 0, canvas.width, canvas.height);
    context.lineWidth = 1.9;
    context.strokeStyle = '#969e83';
    for (let ring = 1; ring <= 4; ring += 1) {
      trace(() => ring / 4);
      context.stroke();
    }
    context.strokeStyle = '#8c9b81';
    context.beginPath();
    vertices.forEach(vertex => {
      context.moveTo(center, center);
      context.lineTo(...point(vertex, 1));
    });
    context.stroke();

    trace(i => values[i] / 100);
    const fill = context.createRadialGradient(center, center, 0, center, center, radius);
    fill.addColorStop(0, '#b7d96aa3');
    fill.addColorStop(1, '#48926170');
    context.fillStyle = fill;
    context.fill();
    context.strokeStyle = '#236646';
    context.lineWidth = 4;
    context.stroke();
    context.fillStyle = '#21523a';
    vertices.forEach((vertex, i) => {
      const [x, y] = point(vertex, values[i] / 100);
      context.fillRect(x - 4, y - 4, 8, 8);
    });
  }

  globalThis.UltraProfiles = { dimensions, scoreFor, drawRadar };
})();
