// HEDGEWIND ATLAS — canvas renderer. Daylight hedge gardens drawn tile by
// tile (no image files): hedge walls with flowers, sandy paths, thorn
// patches, spring pads, bell portals, sun-keys, gems, the chained Sun
// Gate, a wind-up fox, striped wasps, and the atlas panel that inks
// itself in as the run is timed and counted.
import { GARDENS, KEYS_PER_GARDEN, chartedPct, compassTarget, fmtTime } from "./sim.js";

export const VIEW_W = 1280, VIEW_H = 720, PANEL_X = 884;
const hash = (x, y, n) => { let h = (x * 374761393 + y * 668265263 + n * 974634) >>> 0; h = (h ^ (h >> 13)) >>> 0; return (h % 1000) / 1000; };

function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

export function tileLayout(s) {
  const tile = Math.min(64, Math.floor(Math.min((PANEL_X - 32) / s.w, (VIEW_H - 96) / s.h)));
  const vw = Math.min(s.w, Math.floor((PANEL_X - 32) / tile));
  const vh = Math.min(s.h, Math.floor((VIEW_H - 96) / tile));
  const camX = Math.max(0, Math.min(s.w - vw, Math.round(s.player.px - vw / 2)));
  const camY = Math.max(0, Math.min(s.h - vh, Math.round(s.player.py - vh / 2)));
  return { tile, vw, vh, camX, camY, ox: 16 + ((PANEL_X - 32) - vw * tile) / 2, oy: 80 };
}

function drawTile(c, s, x, y, px, py, t, now) {
  const i = y * s.w + x;
  if (s.walls[i]) {
    const g = ["#2e6b34", "#35793c", "#2a6130", "#3d8544"][(hash(x, y, 1) * 4) | 0];
    c.fillStyle = g; rr(c, px + 1, py + 1, t - 2, t - 2, Math.min(10, t / 4)); c.fill();
    c.fillStyle = "rgba(255,255,255,0.10)";
    c.beginPath(); c.arc(px + t * (0.25 + hash(x, y, 2) * 0.5), py + t * 0.3, t * 0.16, 0, 7); c.fill();
    if (hash(x, y, 3) > 0.72) { // hedge flowers
      c.fillStyle = ["#ff8fab", "#ffd166", "#ffffff"][(hash(x, y, 4) * 3) | 0];
      for (let k = 0; k < 3; k++) {
        c.beginPath();
        c.arc(px + t * (0.2 + hash(x, y, 5 + k) * 0.6), py + t * (0.2 + hash(x, y, 8 + k) * 0.6), Math.max(2, t * 0.055), 0, 7);
        c.fill();
      }
    }
    return;
  }
  c.fillStyle = (x + y) % 2 ? "#f2e3b3" : "#eed9a4";
  c.fillRect(px, py, t, t);
  c.fillStyle = "rgba(180,140,70,0.18)";
  if (hash(x, y, 6) > 0.6) { c.beginPath(); c.arc(px + t * hash(x, y, 7), py + t * hash(x, y, 9), t * 0.05, 0, 7); c.fill(); }
  if (s.thorns.has(i)) {
    c.strokeStyle = "#6d3b8a"; c.lineWidth = Math.max(2, t * 0.06); c.lineCap = "round";
    for (let k = 0; k < 5; k++) {
      const bx = px + t * (0.18 + k * 0.16);
      c.beginPath(); c.moveTo(bx, py + t * 0.82);
      c.lineTo(bx + t * 0.08, py + t * (0.3 + hash(x, y, k) * 0.25)); c.stroke();
    }
  }
  if (s.springs.has(i)) {
    c.fillStyle = "#e76f51"; rr(c, px + t * 0.16, py + t * 0.16, t * 0.68, t * 0.68, t * 0.18); c.fill();
    c.strokeStyle = "#fff3e0"; c.lineWidth = Math.max(2, t * 0.07);
    c.beginPath(); c.moveTo(px + t * 0.32, py + t * 0.62); c.lineTo(px + t * 0.5, py + t * 0.36);
    c.lineTo(px + t * 0.68, py + t * 0.62); c.stroke();
  }
}

function drawKey(c, cx, cy, r, now) {
  const bob = Math.sin(now * 3 + cx) * r * 0.12;
  c.save(); c.translate(cx, cy + bob); c.rotate(-0.6);
  c.strokeStyle = "#d99a06"; c.fillStyle = "#ffd166"; c.lineWidth = r * 0.34;
  c.beginPath(); c.arc(-r * 0.45, 0, r * 0.5, 0, 7); c.stroke();
  c.beginPath(); c.moveTo(0, 0); c.lineTo(r * 1.05, 0); c.stroke();
  c.beginPath(); c.moveTo(r * 0.7, 0); c.lineTo(r * 0.7, r * 0.5);
  c.moveTo(r * 1.02, 0); c.lineTo(r * 1.02, r * 0.62); c.stroke();
  c.restore();
}
function drawGem(c, cx, cy, r, now) {
  const bob = Math.sin(now * 2.4 + cx * 0.7) * r * 0.15;
  c.fillStyle = "#17bebb";
  c.beginPath(); c.moveTo(cx, cy - r + bob); c.lineTo(cx + r * 0.75, cy + bob);
  c.lineTo(cx, cy + r + bob); c.lineTo(cx - r * 0.75, cy + bob); c.closePath(); c.fill();
  c.fillStyle = "rgba(255,255,255,0.65)";
  c.beginPath(); c.moveTo(cx, cy - r + bob); c.lineTo(cx + r * 0.38, cy + bob); c.lineTo(cx, cy + bob); c.closePath(); c.fill();
}
function drawGate(c, s, px, py, t, now) {
  const open = s.keysGot >= KEYS_PER_GARDEN;
  const glow = 0.5 + Math.sin(now * 3) * 0.2;
  c.fillStyle = open ? `rgba(255,209,102,${glow})` : "rgba(120,110,90,0.35)";
  c.beginPath(); c.arc(px + t / 2, py + t / 2, t * 0.62, 0, 7); c.fill();
  c.strokeStyle = open ? "#d99a06" : "#8a7a5c"; c.lineWidth = Math.max(3, t * 0.1);
  c.beginPath(); c.arc(px + t / 2, py + t * 0.62, t * 0.34, Math.PI, 0); c.stroke();
  c.beginPath();
  c.moveTo(px + t * 0.16, py + t * 0.62); c.lineTo(px + t * 0.16, py + t * 0.95);
  c.moveTo(px + t * 0.84, py + t * 0.62); c.lineTo(px + t * 0.84, py + t * 0.95); c.stroke();
  c.fillStyle = open ? "#ffb703" : "#a08c66";
  c.beginPath(); c.arc(px + t / 2, py + t * 0.42, t * 0.15, 0, 7); c.fill(); // sun disc
  if (!open) {
    c.strokeStyle = "#5c5344"; c.lineWidth = Math.max(2, t * 0.06);
    c.beginPath(); c.moveTo(px + t * 0.14, py + t * 0.3); c.lineTo(px + t * 0.86, py + t * 0.78);
    c.moveTo(px + t * 0.86, py + t * 0.3); c.lineTo(px + t * 0.14, py + t * 0.78); c.stroke();
    c.fillStyle = "#5c5344"; rr(c, px + t * 0.4, py + t * 0.46, t * 0.2, t * 0.2, 3); c.fill();
  }
}
function drawFox(c, s, px, py, t, now) {
  const p = s.player;
  if (s.invuln > 0 && Math.floor(now * 10) % 2 === 0) c.globalAlpha = 0.45;
  const cx = px + t / 2, cy = py + t / 2, r = t * 0.34;
  const wag = Math.sin(now * (p.moving ? 14 : 4)) * r * 0.25;
  c.fillStyle = "#e76f51"; // tail
  c.beginPath(); c.ellipse(cx - p.dir[0] * r * 0.9 - p.dir[1] * wag * 0.4,
    cy - p.dir[1] * r * 0.9 + p.dir[0] * wag * 0.4, r * 0.62, r * 0.34,
    Math.atan2(p.dir[1], p.dir[0]), 0, 7); c.fill();
  c.fillStyle = "#fff3e0";
  c.beginPath(); c.arc(cx - p.dir[0] * r * 1.35, cy - p.dir[1] * r * 1.35, r * 0.3, 0, 7); c.fill();
  c.fillStyle = "#f4842c"; // body
  c.beginPath(); c.arc(cx, cy, r, 0, 7); c.fill();
  c.fillStyle = "#fff3e0";
  c.beginPath(); c.ellipse(cx + p.dir[0] * r * 0.35, cy + p.dir[1] * r * 0.35, r * 0.55, r * 0.45, 0, 0, 7); c.fill();
  for (const side of [-1, 1]) { // ears
    const ex = cx + (-p.dir[1]) * side * r * 0.55 - p.dir[0] * r * 0.3;
    const ey = cy + (p.dir[0]) * side * r * 0.55 - p.dir[1] * r * 0.3;
    c.fillStyle = "#f4842c";
    c.beginPath(); c.moveTo(ex - r * 0.34, ey + r * 0.2); c.lineTo(ex + r * 0.34, ey + r * 0.2);
    c.lineTo(ex - p.dir[0] * r * 0.4, ey - r * 0.95); c.closePath(); c.fill();
    c.fillStyle = "#7a3b12";
    c.beginPath(); c.moveTo(ex - r * 0.16, ey + r * 0.05); c.lineTo(ex + r * 0.16, ey + r * 0.05);
    c.lineTo(ex - p.dir[0] * r * 0.4, ey - r * 0.62); c.closePath(); c.fill();
  }
  c.fillStyle = "#33302a"; // nose + eyes
  c.beginPath(); c.arc(cx + p.dir[0] * r * 0.82, cy + p.dir[1] * r * 0.82, r * 0.16, 0, 7); c.fill();
  for (const side of [-1, 1]) {
    c.beginPath();
    c.arc(cx + p.dir[0] * r * 0.45 - p.dir[1] * side * r * 0.38,
      cy + p.dir[1] * r * 0.45 + p.dir[0] * side * r * 0.38, r * 0.11, 0, 7); c.fill();
  }
  // brass winding key on the back, turning as it walks
  c.save(); c.translate(cx - p.dir[0] * r * 0.15, cy - p.dir[1] * r * 0.15);
  c.rotate(now * (p.moving ? 6 : 1.2));
  c.strokeStyle = "#c99700"; c.lineWidth = Math.max(2, r * 0.16);
  c.beginPath(); c.moveTo(-r * 0.42, 0); c.lineTo(r * 0.42, 0); c.stroke();
  c.beginPath(); c.arc(-r * 0.55, 0, r * 0.2, 0, 7); c.stroke();
  c.beginPath(); c.arc(r * 0.55, 0, r * 0.2, 0, 7); c.stroke();
  c.restore();
  c.globalAlpha = 1;
}
function drawWasp(c, w, px, py, t, now) {
  const cx = px + t / 2, cy = py + t / 2 + Math.sin(now * 9 + w.x) * t * 0.05, r = t * 0.3;
  c.fillStyle = "rgba(220,240,255,0.8)"; // wings
  for (const side of [-1, 1]) {
    c.beginPath(); c.ellipse(cx + side * r * 0.75, cy - r * 0.65, r * 0.62, r * 0.3, side * 0.6, 0, 7); c.fill();
  }
  c.fillStyle = w.chasing ? "#ffb703" : "#ffd60a";
  c.beginPath(); c.ellipse(cx, cy, r * 1.05, r * 0.8, 0, 0, 7); c.fill();
  c.fillStyle = "#33302a";
  for (const off of [-0.45, 0, 0.45]) c.fillRect(cx + off * r - r * 0.13, cy - r * 0.78, r * 0.26, r * 1.56);
  c.beginPath(); c.moveTo(cx + r * 1.05, cy); c.lineTo(cx + r * 1.5, cy + r * 0.12);
  c.lineTo(cx + r * 1.05, cy + r * 0.3); c.closePath(); c.fill(); // sting
  if (w.chasing) {
    c.fillStyle = "#d00000"; c.font = `bold ${Math.max(13, t * 0.42)}px system-ui`;
    c.textAlign = "center"; c.fillText("!", cx, cy - r * 1.25);
  }
}

function drawPanel(c, s, now, best) {
  c.fillStyle = "#fff8e7"; c.fillRect(PANEL_X, 0, VIEW_W - PANEL_X, VIEW_H);
  c.fillStyle = "#2e6b34"; c.fillRect(PANEL_X, 0, 6, VIEW_H);
  const x = PANEL_X + 26;
  c.textAlign = "left"; c.fillStyle = "#23401f";
  c.font = "bold 30px Georgia, serif"; c.fillText("HEDGEWIND", x, 48);
  c.font = "bold 30px Georgia, serif"; c.fillText("ATLAS", x, 82);
  c.font = "15px system-ui"; c.fillStyle = "#6b5d43";
  c.fillText(`Garden ${s.level + 1} of ${GARDENS.length} · ${s.garden.name}`, x, 110);
  // counted run: timer, steps, score
  const rows = [
    ["TIME", fmtTime(s.time), `par ${fmtTime(s.garden.parTime)}`],
    ["STEPS", String(s.steps), `par ${s.garden.parSteps}`],
    ["SCORE", String(s.score), `gems ${s.gemsGot}/${s.gems.length}`],
    ["CHARTED", `${chartedPct(s)}%`, "atlas inked"],
  ];
  let y = 142;
  for (const [label, val, sub] of rows) {
    c.fillStyle = "#f2e3b3"; rr(c, x, y - 24, 160, 44, 8); c.fill();
    c.fillStyle = "#6b5d43"; c.font = "bold 11px system-ui"; c.fillText(label, x + 10, y - 8);
    c.fillStyle = "#23401f"; c.font = "bold 24px system-ui"; c.fillText(val, x + 10, y + 15);
    c.fillStyle = "#6b5d43"; c.font = "13px system-ui"; c.fillText(sub, x + 172, y + 4);
    y += 50;
  }
  // keys + hearts
  c.font = "bold 13px system-ui"; c.fillStyle = "#6b5d43"; c.fillText("SUN-KEYS", x, y + 6);
  for (let i = 0; i < KEYS_PER_GARDEN; i++) {
    c.globalAlpha = i < s.keysGot ? 1 : 0.25;
    drawKey(c, x + 24 + i * 52, y + 34, 15, now);
  }
  c.globalAlpha = 1;
  c.fillStyle = "#6b5d43"; c.fillText("HEARTS", x + 185, y + 6);
  c.font = "24px system-ui";
  for (let i = 0; i < Math.max(3, s.hearts); i++) {
    c.fillStyle = i < s.hearts ? "#e63946" : "#d8cdb2";
    c.fillText("♥", x + 185 + i * 28, y + 42);
  }
  y += 60;
  // atlas minimap: inks in as explored
  c.fillStyle = "#6b5d43"; c.font = "bold 13px system-ui";
  c.fillText("ATLAS — fills as you walk", x, y);
  const mw = 344, mh = 148, cell = Math.min(mw / s.w, mh / s.h);
  const mx = x, my = y + 10;
  c.fillStyle = "#e9dcb8"; rr(c, mx - 6, my - 6, s.w * cell + 12, s.h * cell + 12, 8); c.fill();
  for (let ty = 0; ty < s.h; ty++) for (let tx = 0; tx < s.w; tx++) {
    const i = ty * s.w + tx;
    if (!s.explored[i]) continue;
    c.fillStyle = s.walls[i] ? "#35793c" : "#f7ecc8";
    c.fillRect(mx + tx * cell, my + ty * cell, Math.ceil(cell), Math.ceil(cell));
  }
  const dot = (tx, ty, col, r = 4) => {
    if (!s.explored[ty * s.w + tx]) return;
    c.fillStyle = col; c.beginPath();
    c.arc(mx + (tx + 0.5) * cell, my + (ty + 0.5) * cell, r, 0, 7); c.fill();
  };
  s.keys.forEach((k) => { if (!k.taken) dot(k.x, k.y, "#d99a06", 5); });
  s.portals.forEach((p) => dot(p.x, p.y, "#7b2cbf", 4));
  dot(s.exit[0], s.exit[1], "#ffb703", 6);
  s.wasps.forEach((w) => dot(w.x, w.y, "#d00000", 3.5));
  c.fillStyle = "#f4842c"; c.strokeStyle = "#fff"; c.lineWidth = 2;
  c.beginPath(); c.arc(mx + (s.player.px + 0.5) * cell, my + (s.player.py + 0.5) * cell, 6, 0, 7);
  c.fill(); c.stroke();
  y = my + s.h * cell + 34;
  // compass
  const target = compassTarget(s);
  const ang = Math.atan2(target.y - s.player.py, target.x - s.player.px);
  c.fillStyle = "#6b5d43"; c.font = "bold 13px system-ui";
  c.fillText(target.kind === "gate" ? "COMPASS → SUN GATE" : "COMPASS → NEAREST SUN-KEY", x, y);
  c.save(); c.translate(x + 24, y + 30); c.rotate(ang);
  c.fillStyle = target.kind === "gate" ? "#ffb703" : "#d99a06";
  c.beginPath(); c.moveTo(20, 0); c.lineTo(-12, -9); c.lineTo(-6, 0); c.lineTo(-12, 9); c.closePath(); c.fill();
  c.restore();
  c.fillStyle = "#23401f"; c.font = "15px system-ui";
  c.fillText(target.kind === "gate" ? "the gate stands open" : `${target.dist} steps by path`, x + 58, y + 36);
  if (best) { c.fillStyle = "#6b5d43"; c.font = "13px system-ui"; c.fillText(best, x, y + 62); }
  c.fillStyle = "#6b5d43"; c.font = "13px system-ui";
  c.fillText("WASD / arrows · click a path to walk it", x, VIEW_H - 44);
  c.fillText("P pause · R restart garden · M mute", x, VIEW_H - 22);
}

function overlay(c, title, lines, accent = "#2e6b34") {
  c.fillStyle = "rgba(35,64,31,0.55)"; c.fillRect(0, 0, PANEL_X, VIEW_H);
  const w = 620, h = 150 + lines.length * 34, x = (PANEL_X - w) / 2, y = (VIEW_H - h) / 2;
  c.fillStyle = "#fff8e7"; rr(c, x, y, w, h, 18); c.fill();
  c.strokeStyle = accent; c.lineWidth = 5; rr(c, x, y, w, h, 18); c.stroke();
  c.textAlign = "center"; c.fillStyle = accent;
  c.font = "bold 44px Georgia, serif"; c.fillText(title, PANEL_X / 2, y + 68);
  c.fillStyle = "#40382a"; c.font = "19px system-ui";
  lines.forEach((line, i) => c.fillText(line, PANEL_X / 2, y + 116 + i * 34));
  c.textAlign = "left";
}

export function draw(c, s, now, fx = {}) {
  c.fillStyle = "#bfe3a8"; c.fillRect(0, 0, VIEW_W, VIEW_H);
  const { tile: t, vw, vh, camX, camY, ox, oy } = tileLayout(s);
  c.save();
  if (s.shake > 0) c.translate((Math.random() - 0.5) * 10 * s.shake, (Math.random() - 0.5) * 10 * s.shake);
  c.fillStyle = "#23401f"; c.font = "bold 34px Georgia, serif"; c.textAlign = "left";
  c.fillText(`Garden ${s.level + 1} — ${s.garden.name}`, 20, 48);
  c.font = "16px system-ui"; c.fillStyle = "#40603a";
  c.fillText("Gather 3 sun-keys, dodge the wasps, slip out the Sun Gate.", 20, 72);
  // board frame
  c.fillStyle = "#8a6d3b"; rr(c, ox - 8, oy - 8, vw * t + 16, vh * t + 16, 14); c.fill();
  for (let ty = camY; ty < camY + vh; ty++) for (let tx = camX; tx < camX + vw; tx++) {
    drawTile(c, s, tx, ty, ox + (tx - camX) * t, oy + (ty - camY) * t, t, now);
  }
  const at = (x, y) => [ox + (x - camX) * t, oy + (y - camY) * t];
  const visible = (x, y) => x >= camX - 1 && x < camX + vw + 1 && y >= camY - 1 && y < camY + vh + 1;
  // click-path preview dots
  c.fillStyle = "rgba(46,107,52,0.55)";
  for (const [qx, qy] of s.pathQueue) if (visible(qx, qy)) {
    const [px, py] = at(qx, qy);
    c.beginPath(); c.arc(px + t / 2, py + t / 2, Math.max(3, t * 0.1), 0, 7); c.fill();
  }
  if (visible(s.exit[0], s.exit[1])) { const [px, py] = at(s.exit[0], s.exit[1]); drawGate(c, s, px, py, t, now); }
  for (const p of s.portals) if (visible(p.x, p.y)) {
    const [px, py] = at(p.x, p.y);
    for (let ring = 0; ring < 3; ring++) {
      c.strokeStyle = ["#7b2cbf", "#9d4edd", "#c77dff"][ring];
      c.lineWidth = Math.max(2, t * 0.06);
      c.beginPath();
      c.arc(px + t / 2, py + t / 2, t * (0.16 + ring * 0.11) + Math.sin(now * 4 + ring) * 2, 0, 7);
      c.stroke();
    }
    c.fillStyle = "#5a189a"; c.font = `bold ${Math.max(11, t * 0.3)}px system-ui`; c.textAlign = "center";
    c.fillText("♪", px + t / 2, py + t * 0.62); c.textAlign = "left";
  }
  for (const gem of s.gems) if (!gem.taken && visible(gem.x, gem.y)) {
    const [px, py] = at(gem.x, gem.y); drawGem(c, px + t / 2, py + t / 2, t * 0.2, now);
  }
  for (const hp of s.heartPickups) if (!hp.taken && visible(hp.x, hp.y)) {
    const [px, py] = at(hp.x, hp.y);
    c.fillStyle = "#e63946"; c.font = `${t * 0.55}px system-ui`; c.textAlign = "center";
    c.fillText("♥", px + t / 2, py + t * 0.72); c.textAlign = "left";
  }
  for (const k of s.keys) if (!k.taken && visible(k.x, k.y)) {
    const [px, py] = at(k.x, k.y);
    c.fillStyle = "rgba(255,209,102,0.45)";
    c.beginPath(); c.arc(px + t / 2, py + t / 2, t * 0.44, 0, 7); c.fill();
    drawKey(c, px + t / 2, py + t / 2, t * 0.3, now);
  }
  for (const w of s.wasps) if (visible(w.px, w.py)) {
    const [px, py] = at(w.px, w.py); drawWasp(c, w, px, py, t, now);
  }
  { const [px, py] = at(s.player.px, s.player.py); drawFox(c, s, px, py, t, now); }
  // particles
  for (const p of fx.particles || []) {
    const [px, py] = at(p.x, p.y);
    c.globalAlpha = Math.max(0, p.life);
    c.fillStyle = p.color;
    c.beginPath(); c.arc(px + t / 2 + p.vx * 30, py + t / 2 + p.vy * 30, p.r, 0, 7); c.fill();
  }
  c.globalAlpha = 1;
  if (s.messageT > 0 && s.status === "playing") {
    c.font = "bold 19px system-ui";
    const w = c.measureText(s.message).width + 36;
    c.fillStyle = "rgba(255,248,231,0.94)"; rr(c, (PANEL_X - w) / 2, VIEW_H - 58, w, 40, 12); c.fill();
    c.strokeStyle = "#2e6b34"; c.lineWidth = 2; rr(c, (PANEL_X - w) / 2, VIEW_H - 58, w, 40, 12); c.stroke();
    c.fillStyle = "#23401f"; c.textAlign = "center";
    c.fillText(s.message, PANEL_X / 2, VIEW_H - 32); c.textAlign = "left";
  }
  c.restore();
  drawPanel(c, s, now, fx.best);
  if (fx.screen === "title") {
    overlay(c, "HEDGEWIND ATLAS", [
      "A wind-up fox. Five turning gardens. Three sun-keys a garden.",
      "The atlas inks itself as you walk; every run is timed and counted.",
      "Dodge the wasps, ring the bell portals, spring the pads,",
      "mind the thorns — and slip out the golden Sun Gate.",
      "",
      "WASD / arrows or click a path · P pause · R restart",
      "Press Enter or click to start Garden 1",
    ]);
  } else if (s.status === "clear") {
    overlay(c, `${s.garden.name} charted!`, [
      `${s.medal.toUpperCase()} medal · time ${fmtTime(s.time)} (par ${fmtTime(s.garden.parTime)})`,
      `steps ${s.steps} (par ${s.garden.parSteps}) · gems ${s.gemsGot}/${s.gems.length} · atlas ${chartedPct(s)}%`,
      `clear bonus +${s.clearBonus} · score ${s.score}`,
      "",
      `Press Enter for Garden ${s.level + 2} — ${GARDENS[s.level + 1].name}`,
    ], "#d99a06");
  } else if (s.status === "won") {
    overlay(c, "The Atlas is complete!", [
      `All five gardens charted · medals: ${s.medals.join(", ")}`,
      `campaign time ${fmtTime(s.campaignTime)} · steps ${s.campaignSteps}`,
      `final score ${s.score}`,
      "",
      "Press Enter to wind the fox and play again",
    ], "#d99a06");
  } else if (s.status === "over") {
    overlay(c, "The winding key stops", [
      `The wasps of ${s.garden.name} win this run.`,
      `time ${fmtTime(s.time)} · steps ${s.steps} · keys ${s.keysGot}/${KEYS_PER_GARDEN} · score ${s.score}`,
      "",
      "Press Enter to retry this garden",
    ], "#b23a48");
  } else if (fx.screen === "paused") {
    overlay(c, "Paused", ["The fox holds its breath.", "", "Press P to keep charting"]);
  }
  return { tile: t, camX, camY, ox, oy };
}
