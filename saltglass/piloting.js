// Flight, radar, target hologram and course chart for the Saltglass crossing.
// Gameplay runs in a fixed 640x360 harbor (world units). The flight view follows the Shearwater
// with the camera centered on her, as a late-90s space trader does; the harbor scrolls under her.
const width = 640;
const height = 360;
const launch = {x: 80, y: 180};
const quay = {x: 535, y: 180, name: 'Low Bell', radius: 42, kind: 'quay', cls: 'Mail Quay Station', owner: 'Low Bell'};
const westBerth = {x: launch.x, y: launch.y, name: 'West berth', radius: 42, kind: 'berth', cls: 'Harbor Berth', owner: 'Saltglass'};
const westBuoy = {x: 280, y: 180, name: 'West buoy', radius: 36, kind: 'buoy', cls: 'Channel Buoy', owner: 'Harbor', lamp: '#5df07a'};
const cutBuoy = {x: 260, y: 100, name: 'Cut buoy', radius: 36, kind: 'buoy', cls: 'Channel Buoy', owner: 'Harbor', lamp: '#ff5a4a'};
// Scenery: the Reach itself, below the west berth, and the shoal rocks of the old cut.
const planet = {x: 130, y: 292, name: 'Saltglass Reach', size: 168};
const rocks = [[226, 262, 30, 0], [324, 64, 26, 1], [352, 50, 14, 2], [380, 38, 18, 3], [372, 278, 24, 2], [406, 298, 14, 0], [588, 92, 30, 1], [468, 306, 20, 3], [612, 260, 16, 2]];
const courses = {
  home: {from: launch, to: westBerth},
  west: {from: launch, buoy: westBuoy, to: quay},
  cut: {from: launch, buoy: cutBuoy, to: quay},
  return: {from: quay, buoy: westBuoy, to: westBerth}
};
const dockingSpeed = 28;
const topSpeed = 100;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
const bearing = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const TAU = Math.PI * 2;

export function launchCrossing(route, saved) {
  const {from, buoy} = courses[route];
  const initial = {x: from.x, y: from.y, angle: buoy ? bearing(from, buoy) : 0, vx: 0, vy: 0, cleared: !buoy};
  if (!saved || !['x', 'y', 'angle', 'vx', 'vy'].every(key => Number.isFinite(saved[key]))) return initial;
  return {
    x: clamp(saved.x, 18, width - 18),
    y: clamp(saved.y, 18, height - 18),
    angle: saved.angle % TAU,
    vx: clamp(saved.vx, -topSpeed, topSpeed),
    vy: clamp(saved.vy, -topSpeed, topSpeed),
    cleared: !buoy || saved.cleared === true
  };
}

// Advances the Shearwater one step. Returns the speed lost against the harbor boundary, if any.
export function advanceCrossing(ship, route, input, seconds) {
  const turn = Number(input.has('right')) - Number(input.has('left'));
  ship.angle += turn * 2.6 * seconds;
  if (input.has('thrust') && !input.has('brake')) {
    ship.vx += Math.cos(ship.angle) * 103 * seconds;
    ship.vy += Math.sin(ship.angle) * 103 * seconds;
  }
  const drag = Math.exp(-(input.has('brake') ? 5 : 0.46) * seconds);
  const scale = Math.min(drag, topSpeed / Math.hypot(ship.vx, ship.vy));
  ship.vx *= scale;
  ship.vy *= scale;
  if (Math.hypot(ship.vx, ship.vy) < 0.6) ship.vx = ship.vy = 0;

  const x = ship.x + ship.vx * seconds;
  const y = ship.y + ship.vy * seconds;
  ship.x = clamp(x, 18, width - 18);
  ship.y = clamp(y, 18, height - 18);
  let lost = 0;
  if (x !== ship.x) { lost += Math.abs(ship.vx); ship.vx = 0; }
  if (y !== ship.y) { lost += Math.abs(ship.vy); ship.vy = 0; }
  const {buoy} = courses[route];
  if (buoy && distance(ship, buoy) <= buoy.radius) ship.cleared = true;
  return lost;
}

function targetOf(ship, route) {
  const {buoy, to} = courses[route];
  return ship.cleared ? to : buoy;
}

export function instruments(ship, route) {
  const target = targetOf(ship, route);
  const range = distance(ship, target);
  const speed = Math.hypot(ship.vx, ship.vy);
  const error = bearing(ship, target) - ship.angle;
  const turn = Math.atan2(Math.sin(error), Math.cos(error));
  const inside = range <= target.radius;
  return {
    target: target.name,
    targetClass: target.cls,
    targetOwner: target.owner,
    targetX: target.x / width,
    targetY: target.y / height,
    speed: Math.round(speed),
    range: Math.round(range),
    course: inside ? 'In approach zone' : turn < -0.15 ? 'Turn port' : turn > 0.15 ? 'Turn starboard' : 'Hold heading',
    canDock: ship.cleared && inside && speed <= dockingSpeed,
    approaching: ship.cleared && inside
  };
}

// ---------- Art ----------

const art = {};
function loadArt() {
  if (art.ready) return art;
  art.ready = true;
  for (const [key, file] of [
    ['shearwater', 'shearwater-overhead.webp?v=art4'], ['tender', 'tender.webp?v=fl1'], ['rocks', 'asteroids.webp?v=fl1'],
    ['quay', 'station-low-bell.webp?v=fl2'], ['berth', 'station-berth.webp?v=fl2'], ['planet', 'planet.webp?v=fl2']
  ]) {
    const image = new Image();
    image.decoding = 'async';
    image.src = new URL('./assets/' + file, import.meta.url).href;
    art[key] = image;
  }
  return art;
}
const loaded = image => Boolean(image && image.complete && image.naturalWidth > 0);

function surface(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  return canvas;
}

// Size a canvas's backing store to its CSS box times devicePixelRatio. Returns CSS size and ratio.
// The ratio stops at 2 device pixels per CSS pixel, and a canvas given a pixel budget (the flight
// field) drops below that until its backing store fits; past that point extra pixels only cost frames.
function fit(canvas, budget = Infinity) {
  // The desktop stage is zoomed (index.html); render at the zoomed size so text and sprites stay sharp.
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  let ratio = Math.min(2, (window.devicePixelRatio || 1) * (window.stageZoom || 1));
  if (w * h * ratio * ratio > budget) ratio = Math.max(1, Math.sqrt(budget / (w * h)));
  const bw = Math.max(1, Math.round(w * ratio));
  const bh = Math.max(1, Math.round(h * ratio));
  if (canvas.width !== bw) canvas.width = bw;
  if (canvas.height !== bh) canvas.height = bh;
  return {w, h, ratio};
}

// Three star layers on a 512 px repeating tile: 1 px stars, mostly white, some faintly pink, blue
// or amber, a few 2 px crosses. Drawn as small rects each frame, which costs far less than filling
// the whole canvas with a pattern per layer.
function starLayers() {
  const tile = 512;
  let seed = 1977;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const tints = ['#ffffff', '#ffffff', '#ffffff', '#f3c9d2', '#c3d4ff', '#f2dcb0'];
  return [[16, 0.18, 0.55], [9, 0.4, 0.8], [5, 0.75, 1]].map(([count, depth, brightness], layer) => {
    const stars = [];
    for (let index = 0; index < count; index++) {
      const x = Math.floor(random() * tile);
      const y = Math.floor(random() * tile);
      const alpha = brightness * (0.45 + random() * 0.55);
      const tint = tints[Math.floor(random() * tints.length)];
      stars.push({x, y, alpha, tint, cross: layer === 2 && index % 3 === 0});
    }
    return {stars, depth, tile};
  });
}
const starField = starLayers();

function drawStars(context, w, h, ox, oy) {
  for (const {stars, depth, tile} of starField) {
    const sx = -(((ox * depth) % tile) + tile) % tile;
    const sy = -(((oy * depth) % tile) + tile) % tile;
    for (const star of stars) {
      context.globalAlpha = star.alpha;
      context.fillStyle = star.tint;
      for (let x = sx + star.x; x < w + 1; x += tile) {
        for (let y = sy + star.y; y < h + 1; y += tile) {
          if (star.cross) {
            context.fillRect(x - 1, y, 3, 1);
            context.fillRect(x, y - 1, 1, 3);
          } else context.fillRect(x, y, 1, 1);
        }
      }
    }
  }
  context.globalAlpha = 1;
}

// The Reach as a lit disc: planet.webp carries its own terminator; add only a thin rim on the lit limb.
const planetSize = 110;
function renderPlanet(image, size, ratio) {
  const pad = 4;
  const canvas = surface((size + pad * 2) * ratio, (size + pad * 2) * ratio);
  const context = canvas.getContext('2d');
  context.scale(ratio, ratio);
  const r = size / 2;
  const c = r + pad;
  context.drawImage(image, pad, pad, size, size);
  context.globalCompositeOperation = 'lighter';
  const rim = context.createLinearGradient(c - r, c - r, c + r * 0.3, c + r * 0.3);
  rim.addColorStop(0, '#b8cfff90');
  rim.addColorStop(0.55, '#7f9ad630');
  rim.addColorStop(1, '#0000');
  context.strokeStyle = rim;
  context.lineWidth = 1.5;
  context.beginPath();
  context.arc(c, c, r - 0.5, 0, TAU);
  context.stroke();
  return {canvas, size: size + pad * 2};
}

// The asteroid sheet's four 128 px cells, each clipped to its round body.
function renderRocks(image) {
  const cell = image.naturalHeight;
  return [0, 1, 2, 3].map(index => {
    const canvas = surface(cell, cell);
    const context = canvas.getContext('2d');
    context.beginPath();
    context.arc(cell / 2, cell / 2, cell * 0.47, 0, TAU);
    context.clip();
    context.drawImage(image, index * cell, 0, cell, cell, 0, 0, cell, cell);
    return canvas;
  });
}

// ---------- Flight view ----------

const shearwaterLength = 54;
// Exhaust centers of the two outrigger nacelles on the 320x315 overhead sprite (nose right), in sprite pixels.
const nozzles = [[44, 57], [44, 246]];

function flightPainter(canvas) {
  const context = canvas.getContext('2d');
  const images = loadArt();
  let globe = null;
  let globeRatio = 0;
  let stones = null;
  const ship = surface(1, 1);
  const shipContext = ship.getContext('2d');
  const glow = surface(1, 1);
  const glowContext = glow.getContext('2d');

  // Four blue chevrons at the corners of the landing zone, pointing in.
  function chevrons(x, y, half) {
    context.save();
    context.lineJoin = 'miter';
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      context.save();
      context.translate(x + sx * half, y + sy * half);
      context.rotate(Math.atan2(-sy, -sx));
      context.beginPath();
      context.moveTo(-3, -4);
      context.lineTo(3, 0);
      context.lineTo(-3, 4);
      context.strokeStyle = '#1f3dff';
      context.lineWidth = 3;
      context.stroke();
      context.strokeStyle = '#8fa6ff';
      context.lineWidth = 1;
      context.stroke();
      context.restore();
    }
    context.restore();
  }

  function sprite(image, x, y, size, angle = 0) {
    if (!loaded(image)) return;
    const w = size;
    const h = size * image.naturalHeight / image.naturalWidth;
    context.save();
    context.translate(x, y);
    if (angle) context.rotate(angle);
    context.drawImage(image, -w / 2, -h / 2, w, h);
    context.restore();
  }

  function buoyMark(point, x, y, seconds) {
    context.fillStyle = '#2b2d33';
    context.beginPath();
    context.arc(x, y, 4, 0, TAU);
    context.fill();
    context.fillStyle = '#6f737c';
    context.fillRect(x - 1, y - 4, 2, 8);
    const on = (seconds + (point === cutBuoy ? 0.6 : 0)) % 1.6 < 0.5;
    if (!on) return;
    context.save();
    context.globalCompositeOperation = 'lighter';
    const lamp = context.createRadialGradient(x, y, 0, x, y, 7);
    lamp.addColorStop(0, '#ffffff');
    lamp.addColorStop(0.25, point.lamp);
    lamp.addColorStop(1, '#0000');
    context.fillStyle = lamp;
    context.fillRect(x - 7, y - 7, 14, 14);
    context.restore();
  }

  // Composes the Shearwater at her heading with the key light fixed to the screen (upper left),
  // so the light does not turn with the hull.
  function composeShip(heading, ratio) {
    const box = 64;
    const px = Math.round(box * ratio);
    if (ship.width !== px) { ship.width = ship.height = px; glow.width = glow.height = px; }
    const shearwater = images.shearwater;
    shipContext.setTransform(1, 0, 0, 1, 0, 0);
    shipContext.globalCompositeOperation = 'source-over';
    shipContext.clearRect(0, 0, px, px);
    shipContext.setTransform(ratio, 0, 0, ratio, 0, 0);
    shipContext.translate(box / 2, box / 2);
    shipContext.rotate(heading);
    const length = shearwaterLength;
    const beam = length * shearwater.naturalHeight / shearwater.naturalWidth;
    shipContext.drawImage(shearwater, -length / 2, -beam / 2, length, beam);
    shipContext.setTransform(1, 0, 0, 1, 0, 0);
    shipContext.globalCompositeOperation = 'source-atop';
    const light = shipContext.createLinearGradient(px * 0.2, px * 0.2, px * 0.8, px * 0.8);
    light.addColorStop(0, '#ffffff2e');
    light.addColorStop(0.5, '#0000');
    light.addColorStop(1, '#00000059');
    shipContext.fillStyle = light;
    shipContext.fillRect(0, 0, px, px);
    shipContext.globalCompositeOperation = 'source-over';
    return box;
  }

  // Additive, tapered, flickering exhaust from each nozzle.
  function plumes(heading, seconds) {
    const shearwater = images.shearwater;
    const k = shearwaterLength / shearwater.naturalWidth;
    context.save();
    context.rotate(heading);
    context.globalCompositeOperation = 'lighter';
    nozzles.forEach(([nx, ny], index) => {
      const x = (nx - shearwater.naturalWidth / 2) * k;
      const y = (ny - shearwater.naturalHeight / 2) * k;
      const flicker = 0.82 + 0.18 * Math.sin(seconds * 47 + index * 1.9) * Math.sin(seconds * 31 + index);
      const length = 15 * flicker;
      const flame = context.createLinearGradient(x, 0, x - length, 0);
      flame.addColorStop(0, '#fff6d8');
      flame.addColorStop(0.25, '#ffc062d0');
      flame.addColorStop(0.65, '#ff6a2060');
      flame.addColorStop(1, '#ff300000');
      context.fillStyle = flame;
      context.beginPath();
      context.moveTo(x + 1, y - 2);
      context.quadraticCurveTo(x - length * 0.45, y - 2.2, x - length, y);
      context.quadraticCurveTo(x - length * 0.45, y + 2.2, x + 1, y + 2);
      context.closePath();
      context.fill();
    });
    context.restore();
  }

  return (state, seconds) => {
    const {w, h, ratio} = fit(canvas, 3e6);
    if (!w || !h) return;
    const {ship: shearwater, route, thrust, tender, hit} = state;
    const scale = Math.min(w, h) < 560 ? 1.5 : 2;
    const cx = Math.round(w / 2);
    const cy = Math.round(h / 2);
    const toX = x => cx + (x - shearwater.x) * scale;
    const toY = y => cy + (y - shearwater.y) * scale;

    context.setTransform(1, 0, 0, 1, 0, 0);
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'source-over';
    context.fillStyle = '#000';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawStars(context, w, h, Math.round(shearwater.x * scale), Math.round(shearwater.y * scale));

    if (loaded(images.planet)) {
      if (globeRatio !== ratio) { globe = renderPlanet(images.planet, planetSize, ratio); globeRatio = ratio; }
      context.drawImage(globe.canvas, toX(planet.x) - globe.size / 2, toY(planet.y) - globe.size / 2, globe.size, globe.size);
    }
    if (loaded(images.rocks)) {
      stones ??= renderRocks(images.rocks);
      for (const [x, y, size, cell] of rocks) {
        context.save();
        context.translate(toX(x), toY(y));
        context.rotate(seconds * (0.05 + cell * 0.02) * (cell % 2 ? -1 : 1) + x);
        context.drawImage(stones[cell], -size / 2, -size / 2, size, size);
        context.restore();
      }
    }

    sprite(images.berth, toX(westBerth.x), toY(westBerth.y), 150);
    sprite(images.quay, toX(quay.x), toY(quay.y), 150);
    for (const buoy of [westBuoy, cutBuoy]) buoyMark(buoy, toX(buoy.x), toY(buoy.y), seconds);

    const target = targetOf(shearwater, route);
    chevrons(toX(target.x), toY(target.y), target.radius * scale);

    sprite(images.tender, toX(tender.x), toY(tender.y), 30, Math.PI);

    if (loaded(images.shearwater)) {
      context.save();
      context.translate(cx, cy);
      if (thrust) plumes(shearwater.angle, seconds);
      const box = composeShip(shearwater.angle, ratio);
      context.drawImage(ship, -box / 2, -box / 2, box, box);
      if (hit > 0) {
        // Shield flare: the hull's own silhouette in cyan, fading.
        glowContext.globalCompositeOperation = 'source-over';
        glowContext.clearRect(0, 0, glow.width, glow.height);
        glowContext.drawImage(ship, 0, 0);
        glowContext.globalCompositeOperation = 'source-in';
        glowContext.fillStyle = '#6fd8ff';
        glowContext.fillRect(0, 0, glow.width, glow.height);
        context.globalCompositeOperation = 'lighter';
        context.globalAlpha = hit * 0.8;
        context.shadowColor = '#3fb8ff';
        context.shadowBlur = 8 * ratio;
        context.drawImage(glow, -box / 2, -box / 2, box, box);
      }
      context.restore();
    }
  };
}

// ---------- Radar ----------

// Radar: black, centered on the Shearwater, hollow circles for the Reach and the two
// landing places, 1-2 px dots for buoys and traffic. No rings or crosshair.
export function paintRadar(canvas, ship, tender) {
  const {w, h, ratio} = fit(canvas);
  const context = canvas.getContext('2d');
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, canvas.width, canvas.height);
  if (!ship || !w) return;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  const scale = w / 560;
  const at = point => [Math.round(w / 2 + (point.x - ship.x) * scale), Math.round(h / 2 + (point.y - ship.y) * scale)];
  context.lineWidth = 1;
  const ring = (point, radius, color) => {
    const [x, y] = at(point);
    context.strokeStyle = color;
    context.beginPath();
    context.arc(x + 0.5, y + 0.5, radius, 0, TAU);
    context.stroke();
  };
  ring(planet, 3.5, '#8a8a8a');
  ring(westBerth, 3, '#d8d8d8');
  ring(quay, 3, '#d8d8d8');
  context.fillStyle = '#9a9a9a';
  for (const buoy of [westBuoy, cutBuoy]) {
    const [x, y] = at(buoy);
    context.fillRect(x, y, 1, 1);
  }
  if (tender) {
    const [x, y] = at(tender);
    context.fillStyle = '#e8d36a';
    context.fillRect(x, y, 2, 2);
  }
}

// ---------- Target hologram ----------

function buoySilhouette(context, w, h) {
  context.fillStyle = '#fff';
  context.beginPath();
  context.ellipse(w / 2, h * 0.7, w * 0.16, h * 0.13, 0, 0, TAU);
  context.fill();
  context.fillRect(w / 2 - w * 0.025, h * 0.14, w * 0.05, h * 0.56);
  context.beginPath();
  context.arc(w / 2, h * 0.16, h * 0.08, 0, TAU);
  context.fill();
  context.fillRect(w / 2 - w * 0.12, h * 0.5, w * 0.24, h * 0.06);
}

// The sidebar's target picture: the target's silhouette in red, multiplied by a 2 px scan-line
// mask, drawn with a red bloom. `kind` is 'quay', 'berth' or 'buoy'; null clears it.
// Returns false while the art is still loading.
export function paintHologram(canvas, kind) {
  const {w, h, ratio} = fit(canvas);
  const context = canvas.getContext('2d');
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, canvas.width, canvas.height);
  if (!kind) return true;
  if (!w) return false;
  const image = loadArt()[kind];
  if (kind !== 'buoy' && !loaded(image)) return false;
  // The silhouette, with its own shading in grey.
  const shape = surface(canvas.width, canvas.height);
  const outline = shape.getContext('2d');
  outline.setTransform(ratio, 0, 0, ratio, 0, 0);
  if (kind === 'buoy') {
    buoySilhouette(outline, w, h);
  } else {
    // The station art is already drawn in three-quarter view; fit it upright in the well.
    const size = Math.min(w * 0.9, h * 1.05);
    outline.translate(w / 2, h / 2);
    outline.filter = 'grayscale(1) contrast(1.4) brightness(1.3)';
    outline.drawImage(image, -size / 2, -size / 2, size, size);
    outline.filter = 'none';
  }
  const layer = surface(canvas.width, canvas.height);
  const paint = layer.getContext('2d');
  paint.drawImage(shape, 0, 0);
  paint.globalCompositeOperation = 'multiply';
  paint.fillStyle = '#ff1810';
  paint.fillRect(0, 0, layer.width, layer.height);
  paint.globalCompositeOperation = 'destination-in';
  paint.drawImage(shape, 0, 0);
  // Scan lines: one bright row, one dim row, each one CSS pixel, applied as an alpha mask.
  const lines = surface(layer.width, layer.height);
  const mask = lines.getContext('2d');
  const row = Math.max(1, Math.round(ratio));
  for (let y = 0; y < lines.height; y += row * 2) {
    mask.fillStyle = '#000';
    mask.fillRect(0, y, lines.width, row);
    mask.fillStyle = '#00000052';
    mask.fillRect(0, y + row, lines.width, row);
  }
  paint.drawImage(lines, 0, 0);
  context.shadowColor = '#ff0000';
  context.shadowBlur = 8 * ratio;
  context.drawImage(layer, 0, 0);
  context.shadowBlur = 0;
  context.globalCompositeOperation = 'lighter';
  context.globalAlpha = 0.35;
  context.drawImage(layer, 0, 0);
  context.globalAlpha = 1;
  context.globalCompositeOperation = 'source-over';
  return true;
}

// ---------- Course chart ----------

// Each node carries the authority whose waters it lies in: Saltglass for the Soundings Office,
// Low Bell for the yards, null for open water.
const chartNodes = [
  {...planet, label: 'Saltglass Reach', style: 'world', authority: 'saltglass'},
  {...westBerth, label: 'West berth', style: 'port', authority: 'saltglass'},
  {...westBuoy, label: 'West buoy', style: 'mark', authority: 'saltglass'},
  {...cutBuoy, label: 'Cut buoy', style: 'mark', authority: null},
  {...quay, label: 'Low Bell', style: 'port', authority: 'lowbell'}
];
// Extra unlabelled points that only widen a territory, so Low Bell's yards reach past the quay.
const territoryPoints = [
  {x: 600, y: 240, authority: 'lowbell'}, {x: 470, y: 160, authority: 'lowbell'}, {x: 610, y: 120, authority: 'lowbell'},
  {x: 40, y: 140, authority: 'saltglass'}, {x: 190, y: 230, authority: 'saltglass'}
];
// Muted territory tints: rose-violet for the Soundings Office, teal for the Low Bell yards.
const territoryTint = {saltglass: [168, 92, 150], lowbell: [54, 150, 146]};
const lanes = [[planet, westBerth], [westBerth, westBuoy], [westBuoy, quay], [westBerth, cutBuoy], [cutBuoy, quay]];
export const chartZooms = [1, 1.5, 2];

// zoom scales the map around focus (a harbor point), keeping that point where it sat at 1x.
function chartProjection(w, h, zoom = 1, focus = null) {
  const scale = Math.min((w - 110) / (quay.x - westBerth.x), (h - 60) / (planet.y - cutBuoy.y));
  const mx = (westBerth.x + quay.x) / 2;
  const my = (cutBuoy.y + planet.y) / 2;
  const ox = w / 2 - 24 - mx * scale;
  const oy = h / 2 - my * scale;
  const fx = focus ? ox + focus.x * scale : w / 2;
  const fy = focus ? oy + focus.y * scale : h / 2;
  const project = point => [Math.round(fx + (ox + point.x * scale - fx) * zoom), Math.round(fy + (oy + point.y * scale - fy) * zoom)];
  project.scale = scale * zoom;
  return project;
}

// The last projection each chart canvas was painted with, so a click picks what was drawn.
const chartViews = new WeakMap();

// Which course a click on the chart picks: the buoy nearest the click, if close.
export function chartRouteAt(canvas, clientX, clientY) {
  const box = canvas.getBoundingClientRect();
  const at = chartViews.get(canvas) ?? chartProjection(box.width, box.height);
  for (const [route, buoy] of [['west', westBuoy], ['cut', cutBuoy]]) {
    const [x, y] = at(buoy);
    if (Math.hypot(clientX - box.left - x, clientY - box.top - y) <= 24) return route;
  }
  return null;
}

// Territory: one soft additive radial gradient per node on an offscreen layer, so neighbouring
// nodes of one authority merge into a single cloud, laid under the lanes at low alpha.
let territoryLayer = null;
function paintTerritory(context, canvas, at, ratio) {
  territoryLayer ??= surface(1, 1);
  if (territoryLayer.width !== canvas.width) territoryLayer.width = canvas.width;
  if (territoryLayer.height !== canvas.height) territoryLayer.height = canvas.height;
  const layer = territoryLayer.getContext('2d');
  layer.setTransform(1, 0, 0, 1, 0, 0);
  layer.globalCompositeOperation = 'source-over';
  layer.clearRect(0, 0, territoryLayer.width, territoryLayer.height);
  layer.setTransform(ratio, 0, 0, ratio, 0, 0);
  layer.globalCompositeOperation = 'lighter';
  const radius = 115 * at.scale;
  for (const node of [...chartNodes, ...territoryPoints]) {
    if (!node.authority) continue;
    const [r, g, b] = territoryTint[node.authority];
    const [x, y] = at(node);
    const blob = layer.createRadialGradient(x, y, 0, x, y, radius);
    blob.addColorStop(0, `rgba(${r},${g},${b},0.6)`);
    blob.addColorStop(0.5, `rgba(${r},${g},${b},0.32)`);
    blob.addColorStop(1, `rgba(${r},${g},${b},0)`);
    layer.fillStyle = blob;
    layer.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.globalAlpha = 0.36;
  context.drawImage(territoryLayer, 0, 0);
  context.restore();
}

// The pilot chart as a navigation map: black well, soft territory clouds, 1 px grey lanes,
// hollow nodes with white labels at the right, the plotted course in green, a dashed green
// square on the destination and the Shearwater as a small red arrow. route null draws no course.
// view: {zoom, borders}.
export function paintCourseChart(canvas, route, ship, view = {}) {
  const {w, h, ratio} = fit(canvas);
  const context = canvas.getContext('2d');
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.fillStyle = '#000';
  context.fillRect(0, 0, canvas.width, canvas.height);
  if (!w) return;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  const course = courses[route] ?? null;
  const origin = course?.from ?? ship ?? launch;
  const position = ship ?? {...origin, angle: course?.buoy ? bearing(origin, course.buoy) : 0};
  const zoom = view.zoom ?? 1;
  const at = chartProjection(w, h, zoom, zoom > 1 ? position : null);
  chartViews.set(canvas, at);

  if (view.borders !== false) paintTerritory(context, canvas, at, ratio);

  context.lineWidth = 1;
  context.strokeStyle = '#7c7c7c';
  context.beginPath();
  for (const [a, b] of lanes) {
    const [ax, ay] = at(a);
    const [bx, by] = at(b);
    context.moveTo(ax + 0.5, ay + 0.5);
    context.lineTo(bx + 0.5, by + 0.5);
  }
  context.stroke();

  if (course?.buoy) {
    context.strokeStyle = '#20e020';
    context.lineWidth = 2;
    context.beginPath();
    for (const [index, point] of [course.from, course.buoy, course.to].entries()) {
      const [x, y] = at(point);
      context[index ? 'lineTo' : 'moveTo'](x + 0.5, y + 0.5);
    }
    context.stroke();
  }

  context.font = '10px Arimo, "Liberation Sans", Arial, sans-serif';
  context.textBaseline = 'alphabetic';
  for (const node of chartNodes) {
    const [x, y] = at(node);
    context.lineWidth = 1;
    context.fillStyle = '#000';
    context.strokeStyle = node.style === 'port' ? '#ffffff' : '#8a8a8a';
    context.beginPath();
    context.arc(x + 0.5, y + 0.5, node.style === 'world' ? 4 : 3, 0, TAU);
    context.fill();
    context.stroke();
    // A black halo so a lane or the plotted course never runs through a name.
    context.strokeStyle = '#000';
    context.lineWidth = 3;
    context.lineJoin = 'round';
    // Labels on the straight west channel sit just below it, so the plotted course never strikes through them.
    const ly = node === chartNodes[1] || node === chartNodes[2] ? y + 15 : y + 4;
    context.strokeText(node.label, x + 6, ly);
    context.fillStyle = '#ffffff';
    context.fillText(node.label, x + 6, ly);
  }

  if (course) {
    const [dx, dy] = at(course.to);
    context.strokeStyle = '#20e020';
    context.lineWidth = 1;
    context.setLineDash([2, 2]);
    context.strokeRect(dx - 6.5, dy - 6.5, 14, 14);
    context.setLineDash([]);
  }

  const [sx, sy] = at(position);
  context.save();
  context.translate(sx + 0.5, sy + 0.5);
  context.rotate(position.angle ?? 0);
  context.fillStyle = '#ff2a1a';
  context.beginPath();
  context.moveTo(5, 0);
  context.lineTo(-3, -3.5);
  context.lineTo(-1, 0);
  context.lineTo(-3, 3.5);
  context.closePath();
  context.fill();
  context.restore();
}

// ---------- Loop ----------

// panels: optional {radar, hologram} canvases in the ship rail.
export function runCrossing(canvas, route, saved, update, persist, panels = {}) {
  const ship = launchCrossing(route, saved);
  const paint = flightPainter(canvas);
  const input = new Set();
  let frame;
  let last = performance.now();
  const started = last;
  let nextSave = last + 900;
  let moved = false;
  let paused = false;
  let hitUntil = 0;
  let shownTarget = '';

  function checkpoint() { persist({...ship}); }

  function tick(now) {
    if (paused) {
      last = now;
      frame = requestAnimationFrame(tick);
      return;
    }
    moved ||= input.size > 0 || ship.vx !== 0 || ship.vy !== 0;
    const lost = advanceCrossing(ship, route, input, clamp((now - last) / 1000, 0, 0.05));
    if (lost > 12) hitUntil = now + 450;
    last = now;
    const seconds = (now - started) / 1000;
    const tender = {x: width - (175 + 38 * seconds) % width, y: 113 + 26 * Math.sin(seconds / 3)};
    const thrust = input.has('thrust') && !input.has('brake');
    paint({ship, route, thrust, tender, hit: Math.max(0, (hitUntil - now) / 450)}, seconds);
    if (panels.radar) paintRadar(panels.radar, ship, tender);
    const target = targetOf(ship, route);
    if (panels.hologram && shownTarget !== target.name) {
      if (paintHologram(panels.hologram, target.kind)) shownTarget = target.name;
    }
    update(instruments(ship, route), ship.x / width, ship.y / height, {x: tender.x / width, y: tender.y / height});
    if (now >= nextSave) {
      if (moved) checkpoint();
      moved = false;
      nextSave = now + 900;
    }
    frame = requestAnimationFrame(tick);
  }

  tick(last);
  window.addEventListener('pagehide', checkpoint);
  window.addEventListener('blur', clearInput);

  function clearInput() { input.clear(); }

  return {
    snapshot() { return {...ship}; },
    pause(value) {
      paused = value;
      clearInput();
      if (paused) checkpoint();
    },
    control(name, active) {
      if (active) input.add(name);
      else input.delete(name);
    },
    // Repaint the rail panels after a layout change (the hologram is drawn once per target).
    refresh() { shownTarget = ''; },
    stop() {
      cancelAnimationFrame(frame);
      window.removeEventListener('pagehide', checkpoint);
      window.removeEventListener('blur', clearInput);
      if (panels.radar) paintRadar(panels.radar, null);
      if (panels.hologram) paintHologram(panels.hologram, null);
    }
  };
}
