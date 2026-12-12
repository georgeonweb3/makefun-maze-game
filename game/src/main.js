// HEDGEWIND ATLAS — boot, input, sound, staged screenshots.
// Keyboard (WASD/arrows), mouse click-to-pathfind, touch buttons; every
// sound is synthesised WebAudio (no audio files, no network, offline).
import { createGame, nextGarden, update, clickTo, solveRoute, reveal, fmtTime } from "./sim.js";
import { draw, tileLayout, VIEW_W, VIEW_H } from "./render.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);
const shot = params.get("shot");
const seed = Number(params.get("seed")) || 20261212;

let state = createGame(seed, 0);
let screen = "title"; // title | playing | paused
let particles = [];
let muted = false;
let best = "";
try {
  const saved = JSON.parse(localStorage.getItem("hedgewind-best") || "null");
  if (saved) best = `best campaign ${fmtTime(saved.time)} · score ${saved.score}`;
} catch { /* private mode: play without persistence */ }

// --- synthesised sound -------------------------------------------------
let audio = null;
function tone(freq, dur = 0.12, type = "sine", gain = 0.06, slide = 0) {
  if (muted) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), audio.currentTime + dur);
    g.gain.setValueAtTime(gain, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
    o.connect(g).connect(audio.destination);
    o.start(); o.stop(audio.currentTime + dur);
  } catch { /* no audio device: the garden is quiet */ }
}
const SOUNDS = {
  key: () => { tone(880, 0.12, "triangle", 0.08); setTimeout(() => tone(1320, 0.16, "triangle", 0.08), 80); },
  gem: () => tone(1560, 0.09, "sine", 0.05),
  heart: () => tone(660, 0.18, "sine", 0.07, 220),
  sting: () => tone(220, 0.25, "sawtooth", 0.07, -140),
  portal: () => tone(520, 0.3, "sine", 0.07, 700),
  spring: () => tone(300, 0.18, "square", 0.04, 500),
  thorn: () => tone(180, 0.15, "triangle", 0.05),
  locked: () => tone(140, 0.2, "square", 0.05),
  gateOpen: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.2, "triangle", 0.08), i * 90)),
  clear: () => [784, 988, 1175, 1568].forEach((f, i) => setTimeout(() => tone(f, 0.28, "triangle", 0.09), i * 120)),
  over: () => [392, 330, 262].forEach((f, i) => setTimeout(() => tone(f, 0.3, "triangle", 0.08), i * 160)),
};
function burst(x, y, color, n = 14) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 0.3 + Math.random() * 0.9;
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.4, life: 1, r: 3 + Math.random() * 4, color });
  }
}
function handleEvents(events) {
  for (const e of events) {
    SOUNDS[e.type]?.();
    if (e.type === "key") burst(e.x, e.y, "#ffd166", 20);
    if (e.type === "gem") burst(e.x, e.y, "#17bebb", 10);
    if (e.type === "sting") burst(e.x, e.y, "#e63946", 16);
    if (e.type === "portal") burst(e.x, e.y, "#c77dff", 18);
    if (e.type === "clear") burst(e.x, e.y, "#ffb703", 40);
    if (e.type === "clear" && state.status === "won") {
      try {
        const prev = JSON.parse(localStorage.getItem("hedgewind-best") || "null");
        if (!prev || state.score > prev.score) {
          localStorage.setItem("hedgewind-best", JSON.stringify({ time: state.campaignTime, score: state.score }));
          best = `best campaign ${fmtTime(state.campaignTime)} · score ${state.score}`;
        }
      } catch { /* ignore */ }
    }
  }
}

// --- input ---------------------------------------------------------------
const held = new Set();
const KEYDIR = {
  ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
};
function advance() {
  if (screen === "title") { screen = "playing"; return; }
  if (state.status === "clear") { state = nextGarden(state); screen = "playing"; }
  else if (state.status === "won") { state = createGame(seed + 1, 0); screen = "playing"; }
  else if (state.status === "over") {
    state = createGame(state.seed, state.level, {
      score: state.score - state.gardenScore, time: state.campaignTime,
      steps: state.campaignSteps, medals: state.medals,
    });
    screen = "playing";
  }
}
addEventListener("keydown", (e) => {
  if (KEYDIR[e.code]) { held.add(e.code); e.preventDefault(); if (screen === "title") screen = "playing"; }
  if (e.code === "Enter" || e.code === "Space") { advance(); e.preventDefault(); }
  if (e.code === "KeyP" && state.status === "playing") screen = screen === "paused" ? "playing" : "paused";
  if (e.code === "KeyM") muted = !muted;
  if (e.code === "KeyR" && screen !== "title") {
    state = createGame(state.seed, state.level, {
      score: state.score - state.gardenScore, time: state.campaignTime,
      steps: state.campaignSteps, medals: state.medals,
    });
    screen = "playing";
  }
});
addEventListener("keyup", (e) => held.delete(e.code));
canvas.addEventListener("pointerdown", (e) => {
  if (screen === "title" || state.status !== "playing") { advance(); return; }
  const rect = canvas.getBoundingClientRect();
  const mx = ((e.clientX - rect.left) / rect.width) * VIEW_W;
  const my = ((e.clientY - rect.top) / rect.height) * VIEW_H;
  const { tile, camX, camY, ox, oy } = tileLayout(state);
  const tx = camX + Math.floor((mx - ox) / tile);
  const ty = camY + Math.floor((my - oy) / tile);
  if (clickTo(state, tx, ty)) tone(740, 0.06, "sine", 0.03);
});
for (const btn of document.querySelectorAll("[data-dir]")) {
  const dir = btn.dataset.dir.split(",").map(Number);
  btn.addEventListener("pointerdown", (e) => { e.preventDefault(); touchDir = dir; if (screen === "title") screen = "playing"; });
  btn.addEventListener("pointerup", () => { touchDir = null; });
  btn.addEventListener("pointerleave", () => { touchDir = null; });
}
let touchDir = null;

// --- staged screenshots (real game state, walked there by the rules) ----
function walkRoute(s, tiles) {
  // Teleport-walk a BFS route tile by tile, inking the atlas and counting
  // steps exactly as play would, so staged shots show a genuine mid-run.
  for (const [x, y] of tiles) {
    s.player.x = s.player.tx = s.player.px = x;
    s.player.y = s.player.ty = s.player.py = y;
    s.steps++; reveal(s);
    for (const k of s.keys) if (!k.taken && k.x === x && k.y === y) { k.taken = true; s.keysGot++; s.score += 200; s.gardenScore += 200; }
    for (const g of s.gems) if (!g.taken && g.x === x && g.y === y) { g.taken = true; s.gemsGot++; s.score += 50; s.gardenScore += 50; }
  }
}
if (shot === "title") {
  screen = "title";
  const route = solveRoute(state);
  walkRoute(state, route.slice(0, Math.floor(route.length * 0.45)));
  state.time = 38; state.messageT = 0;
} else if (shot === "play") {
  screen = "playing";
  const route = solveRoute(state);
  walkRoute(state, route.slice(0, Math.floor(route.length * 0.5)));
  state.time = 47; state.message = `Sun-key ${state.keysGot} of 3. The atlas inks on.`; state.messageT = 99;
  state.wasps[0].chasing = true;
} else if (shot === "atlas") {
  screen = "playing";
  state = createGame(seed, 2, { score: 1450, time: 164, steps: 231, medals: ["gold", "silver"] });
  const route = solveRoute(state);
  walkRoute(state, route.slice(0, Math.floor(route.length * 0.8)));
  state.time = 96; state.message = "The Sun Gate chains fall away. Run for the gate!"; state.messageT = 99;
} else if (shot === "clear") {
  screen = "playing";
  const route = solveRoute(state);
  walkRoute(state, route);
  state.time = 58;
  // finish through the real rule path
  state.player.x = state.player.tx = state.player.px = state.exit[0];
  state.player.y = state.player.ty = state.player.py = state.exit[1] - 0;
  const ev = [];
  state.status = "playing";
  // step onto the gate from a neighbour to trigger finishGarden honestly
  const n = route[route.length - 2] || [state.exit[0] - 1, state.exit[1]];
  state.player.x = state.player.tx = state.player.px = n[0];
  state.player.y = state.player.ty = state.player.py = n[1];
  state.pathQueue = [[state.exit[0], state.exit[1]]];
  for (let i = 0; i < 40 && state.status === "playing"; i++) ev.push(...update(state, 0.05, {}));
}

// --- main loop -------------------------------------------------------------
let last = performance.now();
function frame(nowMs) {
  const now = nowMs / 1000;
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  if (screen === "playing" && !shot) {
    let dir = touchDir;
    for (const code of held) if (KEYDIR[code]) dir = KEYDIR[code];
    handleEvents(update(state, dt, { dir }));
  }
  particles = particles.filter((p) => (p.life -= dt * 1.4) > 0);
  for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += dt * 0.6; }
  draw(ctx, state, now, { screen, particles, best });
  window.__diag = {
    status: state.status, screen, level: state.level, keys: state.keysGot,
    steps: state.steps, score: state.score, time: Math.round(state.time),
  };
  if (shot) window.__shotReady = true;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
