"use strict";

const canvas = document.querySelector("#alley");
const ctx = canvas.getContext("2d");
ctx.imageSmoothingEnabled = false;

const { width, height } = canvas;
const worldWidth = 1040;
const ground = 180;
const player = { x: 119, facing: 1, walkFrame: 0, moving: false };
const cat = { x: 80, facing: 1, stride: 0 };
const stations = [
  { id: "projects", label: "PROJECTS", device: "CRT TERMINAL", x: 150, top: 136 },
  { id: "experience", label: "EXPERIENCE", device: "STREET CAM", x: 376, top: 109 },
  { id: "amanah", label: "AMANAH", device: "LOCKED DOOR", x: 631, top: 116 },
  { id: "light", label: "LIGHT_SWITCH", device: "FUSE BOX", x: 884, top: 132 },
];
const lamps = [58, 298, 521, 781, 966];
const visited = new Set();
const keys = new Set();
const pointers = new Map();
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const portfolio = document.querySelector("#portfolio");
const prompt = document.querySelector("#prompt");
const dialog = document.querySelector("#station-dialog");
const flash = document.querySelector("#flash");
const enter = document.querySelector("#enter");
const visitedCount = document.querySelector("#visited");
const stationList = new Map(stations.map(station => [
  station, document.querySelector(`[data-station="${station.id}"]`),
]));
const moveKeys = { KeyA: -1, ArrowLeft: -1, KeyD: 1, ArrowRight: 1 };
const inspectKeys = new Set(["KeyE", "Space"]);

let camera = 0;
let activeStation = null;
let flashMode = null;
let flashReturnFocus = canvas;
let hasAsh = false;
let previousTime = null;
let ambientTime = 0;

function loadImage(src) {
  const image = new Image();
  image.src = src;
  return image;
}

const street = loadImage("refs/street.png");
const lamp = loadImage("sprites/lamp.png");
const ash = loadImage("sprites/ash.png");
const boyIdle = loadImage("sprites/boy_idle.png");
const boyWalk = [0, 1, 2, 3].map(number => loadImage(`sprites/boy_walk_${number}.png`));
const calico = [1, 2, 3, 4].map(number => loadImage(`sprites/cat-${number}.png`));

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function rect(color, x, y, w, h) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

function sprite(image, x, y, w, h, facing = 1) {
  if (!image.naturalWidth) return;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(facing, 1);
  ctx.drawImage(image, -Math.floor(w / 2), -h, w, h);
  ctx.restore();
}

// A fixed seed keeps the masonry and rain distribution consistent on reload.
let seed = 272;
function random() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 4294967296;
}

const pavement = new Map();
for (let y = 0; y < 6; y++) {
  for (let x = -12; x < worldWidth; x += 18) {
    const light = random();
    if (light < .45) continue;
    pavement.set([x + (y % 2) * 9, ground + y * 6], {
      width: 2 + Math.floor(random() * 12),
      color: light > .84 ? "#443b52" : "#342d41",
    });
  }
}
const drops = Array.from({ length: 75 }, () => ({
  x: random() * width, y: random() * height, speed: 55 + random() * 74,
}));

function drawBackground() {
  rect("#13111c", 0, 0, width, height);
  if (street.naturalWidth) {
    const streetWidth = 722;
    const offset = camera * (streetWidth - width) / (worldWidth - width);
    ctx.drawImage(street, -Math.round(offset), -100, streetWidth, 406);
  }
  rect("#100e19a0", 0, 0, width, height);
  const shade = ctx.createLinearGradient(0, 0, 0, ground);
  shade.addColorStop(0, "#100e19aa");
  shade.addColorStop(.58, "#100e1900");
  shade.addColorStop(1, "#100e19c0");
  rect(shade, 0, 0, width, ground);
}

function drawPavement() {
  rect("#161320", 0, ground - 4, worldWidth, 3);
  rect("#494056", 0, ground - 1, worldWidth, 1);
  rect("#282334", 0, ground, worldWidth, 18);
  rect("#4a4055", 0, ground + 17, worldWidth, 1);
  rect("#1c1828", 0, ground + 18, worldWidth, 22);
  rect("#100e18", 0, ground + 20, worldWidth, 2);
  for (const [[x, y], mark] of pavement) {
    if (x < camera - 18 || x > camera + width) continue;
    rect(mark.color, x, y + 2, mark.width, 1);
    if (y < ground + 18) rect("#1c1826", x - 2, y + 3, 1, 3);
  }
  for (const x of [223, 451, 715, 945]) {
    rect("#12101b", x, ground + 11, 19, 4);
    for (let slat = 2; slat < 18; slat += 4) rect("#4b4258", x + slat, ground + 12, 1, 2);
  }
}

function drawLamp(x, time) {
  const bulbX = x + 9;
  const glow = ctx.createRadialGradient(bulbX, 120, 1, bulbX, 120, 56);
  glow.addColorStop(0, "#f6ad582e");
  glow.addColorStop(.43, "#e397471c");
  glow.addColorStop(1, "#e3974700");
  const brightness = reducedMotion.matches
    ? 1
    : .82 + .12 * Math.sin(time * 3 + x) + .06 * Math.sin(time * 11 + x);
  ctx.globalAlpha = brightness;
  rect(glow, bulbX - 56, 64, 112, 112);
  rect("#a16d422b", x - 5, ground + 3, 31, 2);
  rect("#d99b5240", x + 2, ground + 7, 21, 1);
  rect("#a16d4240", x - 9, ground + 13, 18, 1);
  ctx.globalAlpha = 1;
  sprite(lamp, x, ground, 33, 81);
}

function drawTerminal(x) {
  rect("#12101a", x - 18, 173, 36, 7);
  rect("#201b2b", x - 15, 157, 30, 20);
  rect("#3d334b", x - 14, 158, 5, 18);
  rect("#77647a", x - 20, 138, 36, 20);
  rect("#342e47", x - 21, 140, 35, 19);
  rect("#17151e", x - 17, 142, 26, 14);
  rect("#8069a0", x - 15, 144, 22, 10);
  rect("#b2a6c6", x - 13, 146, 3, 1);
  rect("#b2a6c6", x - 12, 147, 3, 1);
  rect("#b2a6c6", x - 13, 148, 3, 1);
  rect("#d0bdd9", x - 8, 149, 5, 1);
  rect("#d99b52", x + 11, 154, 2, 2);
  rect("#54465d", x - 17, 160, 32, 2);
  rect("#30283b", x - 10, 166, 18, 7);
  rect("#6d5a6b", x - 6, 168, 7, 1);
}

function drawCamera(x) {
  rect("#100e16", x + 9, 111, 6, 69);
  rect("#4b4055", x + 10, 113, 2, 63);
  rect("#191522", x + 5, 174, 14, 6);
  rect("#5a4c60", x - 6, 123, 17, 3);
  rect("#272132", x - 9, 117, 5, 10);
  rect("#716579", x - 19, 111, 25, 8);
  rect("#b5a7b4", x - 17, 111, 20, 2);
  rect("#342e47", x - 19, 116, 23, 4);
  rect("#211b2a", x - 22, 113, 7, 6);
  rect("#d99b52", x - 21, 114, 2, 3);
}

function drawDoor(x) {
  rect("#1a1624", x - 24, 120, 48, 60);
  rect("#5f5066", x - 22, 119, 44, 3);
  rect("#40354e", x - 21, 122, 3, 55);
  rect("#40354e", x + 18, 122, 3, 55);
  rect("#31283d", x - 16, 125, 32, 51);
  rect("#211b2c", x - 13, 128, 26, 45);
  rect("#3b3048", x - 10, 131, 20, 10);
  rect("#58455b", x - 8, 133, 16, 5);
  rect("#a07550", x + 8, 150, 3, 5);
  rect("#605269", x - 25, 176, 50, 3);
}

function drawFuse(x) {
  rect("#15111d", x - 5, 118, 8, 62);
  rect("#54465b", x - 4, 118, 2, 60);
  rect("#705d62", x - 14, 136, 28, 25);
  rect("#352b3a", x - 12, 138, 24, 22);
  rect("#998078", x - 9, 140, 12, 2);
  rect("#1a1623", x - 4, 146, 8, 8);
  rect(hasAsh ? "#594e5a" : "#d99b52", x - 2, hasAsh ? 151 : 147, 4, 2);
  rect("#7b6363", x + 8, 147, 2, 4);
}

const drawDevices = [drawTerminal, drawCamera, drawDoor, drawFuse];

function drawRain(time) {
  for (const drop of drops) {
    const y = (drop.y + time * drop.speed) % height;
    const x = ((drop.x - time * drop.speed * .35 - camera * .45) % width + width) % width;
    for (let step = 0; step < 3; step++) {
      rect(step === 0 ? "#c0b2d127" : "#c0b2d14f", x - step, y + step * 2, 1, 2);
    }
  }
}

function draw(time) {
  drawBackground();
  ctx.save();
  ctx.translate(-Math.round(camera), 0);
  drawPavement();
  for (const x of lamps) drawLamp(x, time);
  stations.forEach((station, index) => drawDevices[index](station.x));
  if (hasAsh) sprite(ash, stations[3].x + 25, ground + 1, 28, 27);
  rect("#100e18a0", cat.x - 11, ground, 22, 2);
  sprite(calico[Math.floor(cat.stride) % 4], cat.x, ground, 26, 18, cat.facing);
  rect("#100e18b0", player.x - 10, ground, 20, 2);
  const boy = player.moving ? boyWalk[Math.floor(player.walkFrame)] : boyIdle;
  sprite(boy, player.x, ground, 24, 45, player.facing);
  ctx.restore();
  if (!reducedMotion.matches) drawRain(time);
}

function updatePrompt() {
  const nearby = stations.find(station => Math.abs(station.x - player.x) <= 37) ?? null;
  if (nearby !== activeStation) {
    stationList.get(activeStation)?.removeAttribute("aria-current");
    activeStation = nearby;
    prompt.hidden = !nearby;
    if (nearby) {
      prompt.textContent = `[E] ${nearby.label}`;
      prompt.style.top = `${(nearby.top - 6) * 100 / height}%`;
      stationList.get(nearby).setAttribute("aria-current", "location");
    }
  }
  if (nearby) prompt.style.left = `${(nearby.x - Math.round(camera)) * 100 / width}%`;
}

function update(dt) {
  const pressed = [...keys, ...pointers.values()];
  const right = pressed.some(code => moveKeys[code] === 1);
  const left = pressed.some(code => moveKeys[code] === -1);
  const direction = Number(right) - Number(left);
  const nextX = clamp(player.x + direction * 112 * dt, 22, worldWidth - 22);
  if (direction) player.facing = direction;
  player.moving = nextX !== player.x;
  player.walkFrame = player.moving ? (player.walkFrame + dt * 9) % boyWalk.length : 0;
  player.x = nextX;

  const gap = clamp(player.x - player.facing * 37, 11, worldWidth - 11) - cat.x;
  const distance = Math.abs(gap);
  if (distance > 6) {
    cat.facing = Math.sign(gap);
    cat.x += cat.facing * Math.min(distance, dt * clamp(distance * 2.7, 24, 135));
    cat.stride = (cat.stride + dt * 7) % 4;
  } else {
    cat.stride = 0;
  }
  const target = clamp(player.x - width * .45, 0, worldWidth - width);
  camera += (target - camera) * Math.min(1, dt * 9);
  updatePrompt();
}

function loop(time) {
  const dt = previousTime === null ? 0 : Math.min((time - previousTime) / 1000, .05);
  previousTime = time;
  if (!dialog.open && !flashMode) {
    ambientTime += dt;
    update(dt);
  }
  draw(ambientTime);
  requestAnimationFrame(loop);
}

function clearInput() {
  keys.clear();
  pointers.clear();
  player.moving = false;
  player.walkFrame = 0;
}

function dismissFlash() {
  document.documentElement.classList.remove("light-entry");
  flash.classList.add("fading");
  if (flashMode === "fuse") hasAsh = true;
  window.setTimeout(() => {
    flash.classList.remove("active", "fading");
    enter.hidden = true;
    portfolio.inert = false;
    flashMode = null;
    flashReturnFocus.focus({ preventScroll: true });
  }, 450);
}

function showFlash(mode) {
  flashMode = mode;
  flashReturnFocus = portfolio.contains(document.activeElement) ? document.activeElement : canvas;
  clearInput();
  portfolio.inert = true;
  enter.hidden = mode !== "entry";
  flash.classList.add("active");
  if (mode === "entry") {
    enter.focus();
  } else {
    flash.tabIndex = -1;
    flash.focus();
    window.setTimeout(dismissFlash, 1200);
  }
}

function inspect() {
  if (!activeStation || dialog.open || flashMode) return;
  const { id, label, device } = activeStation;
  visited.add(id);
  stationList.get(activeStation).dataset.visited = "";
  visitedCount.textContent = `${visited.size} / ${stations.length} explored`;
  clearInput();

  if (id === "light") {
    if (!hasAsh) showFlash("fuse");
    return;
  }
  document.querySelector("#station-title").textContent = label;
  document.querySelector("#station-device").textContent = device;
  document.querySelector("#station-content").replaceChildren(
    document.getElementById(id).content.cloneNode(true),
  );
  dialog.showModal();
}

window.addEventListener("keydown", event => {
  if (dialog.open || flashMode || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.code === "Space" && event.target.closest?.("button, a")) return;
  if (moveKeys[event.code]) {
    event.preventDefault();
    keys.add(event.code);
  } else if (inspectKeys.has(event.code)) {
    event.preventDefault();
    if (!event.repeat) inspect();
  }
});
window.addEventListener("keyup", event => keys.delete(event.code));
window.addEventListener("blur", clearInput);
document.addEventListener("visibilitychange", clearInput);

for (const button of document.querySelectorAll("[data-walk]")) {
  button.addEventListener("pointerdown", event => {
    if (event.button !== 0 || dialog.open || flashMode) return;
    button.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, button.dataset.walk === "left" ? "ArrowLeft" : "ArrowRight");
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    button.addEventListener(type, event => pointers.delete(event.pointerId));
  }
}
document.querySelector("#inspect").addEventListener("click", inspect);
enter.addEventListener("click", () => {
  if (!flash.classList.contains("fading")) dismissFlash();
});

updatePrompt();
if (document.documentElement.classList.contains("light-entry")) showFlash("entry");
requestAnimationFrame(loop);
