// HEDGEWIND ATLAS — pure maze simulation (no DOM, seeded, deterministic).
// A wind-up fox crosses five turning hedge gardens. Every garden: a maze
// you can see, a golden Sun Gate worth finding (chained until its three
// sun-keys are gathered), an atlas that inks itself as you walk, and a run
// that is timed and counted (timer, steps, gems, score, par, medal).
// Systems: recursive-backtracker maze generation with braiding (loops, so
// no single dead route), BFS pathfinding (click-to-walk and wasp brains),
// wasp patrol/chase/sting, bell portals, thorn patches, spring pads,
// sun-keys, gems, heart pickups, compass target, explored-map ink.
// Importable by Node tests: the whole campaign solves headlessly.

export const GARDENS = [
  { name: "Dawn Hedge",     w: 15, h: 11, wasps: 1, gems: 8,  parTime: 50,  parSteps: 105 },
  { name: "Clover Turn",    w: 19, h: 13, wasps: 2, gems: 10, parTime: 65,  parSteps: 135 },
  { name: "Thorn Gallery",  w: 21, h: 15, wasps: 3, gems: 12, parTime: 80,  parSteps: 160 },
  { name: "Bell Court",     w: 25, h: 17, wasps: 4, gems: 14, parTime: 95,  parSteps: 175 },
  { name: "The Sunken Atlas", w: 27, h: 19, wasps: 5, gems: 16, parTime: 115, parSteps: 215 },
];
export const KEYS_PER_GARDEN = 3;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const idx = (s, x, y) => y * s.w + x;
export const inBounds = (s, x, y) => x >= 0 && y >= 0 && x < s.w && y < s.h;
export const isWall = (s, x, y) => !inBounds(s, x, y) || s.walls[idx(s, x, y)];

// Breadth-first distances / path over open tiles. The one search the whole
// game shares: placement, compass, click-to-walk, wasps, autopilot proof.
export function bfs(s, sx, sy, blocked = null) {
  const dist = new Int32Array(s.w * s.h).fill(-1);
  const prev = new Int32Array(s.w * s.h).fill(-1);
  const q = [sy * s.w + sx];
  dist[q[0]] = 0;
  for (let head = 0; head < q.length; head++) {
    const cur = q[head], cx = cur % s.w, cy = (cur / s.w) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (isWall(s, nx, ny) || (blocked && blocked.has(ny * s.w + nx))) continue;
      const ni = ny * s.w + nx;
      if (dist[ni] !== -1) continue;
      dist[ni] = dist[cur] + 1; prev[ni] = cur; q.push(ni);
    }
  }
  return { dist, prev };
}
export function pathTo(s, sx, sy, tx, ty, blocked = null) {
  if (isWall(s, tx, ty)) return null;
  const { dist, prev } = bfs(s, sx, sy, blocked);
  let cur = ty * s.w + tx;
  if (dist[cur] === -1) return null;
  const path = [];
  while (cur !== -1) { path.push([cur % s.w, (cur / s.w) | 0]); cur = prev[cur]; }
  return path.reverse();
}

function genMaze(w, h, rng) {
  const walls = new Array(w * h).fill(true);
  const stack = [[1, 1]];
  walls[w + 1] = false;
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const opts = [];
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx * 2, ny = cy + dy * 2;
      if (nx > 0 && ny > 0 && nx < w - 1 && ny < h - 1 && walls[ny * w + nx]) opts.push([nx, ny, dx, dy]);
    }
    if (!opts.length) { stack.pop(); continue; }
    const [nx, ny, dx, dy] = opts[(rng() * opts.length) | 0];
    walls[(cy + dy) * w + (cx + dx)] = false;
    walls[ny * w + nx] = false;
    stack.push([nx, ny]);
  }
  // Braid: knock through ~14% of interior walls that join two paths, so
  // gardens have loops to dodge wasps through instead of one forced route.
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    if (!walls[y * w + x]) continue;
    const horiz = !walls[y * w + x - 1] && !walls[y * w + x + 1];
    const vert = !walls[(y - 1) * w + x] && !walls[(y + 1) * w + x];
    if ((horiz || vert) && rng() < 0.14) walls[y * w + x] = false;
  }
  return walls;
}

function farTiles(s, dist, taken, count, rng) {
  // Greedy max-min spread: each pick is far from start, exit and prior picks.
  const picks = [];
  const anchors = taken.slice();
  for (let n = 0; n < count; n++) {
    let best = null, bestScore = -1;
    for (let y = 1; y < s.h - 1; y++) for (let x = 1; x < s.w - 1; x++) {
      if (isWall(s, x, y) || dist[idx(s, x, y)] < 6) continue;
      if (anchors.some(([ax, ay]) => ax === x && ay === y)) continue;
      let minD = 1e9;
      for (const [ax, ay] of anchors) minD = Math.min(minD, Math.abs(ax - x) + Math.abs(ay - y));
      const dead = DIRS.filter(([dx, dy]) => isWall(s, x + dx, y + dy)).length >= 3 ? 4 : 0;
      const score = minD + dead + rng() * 2;
      if (score > bestScore) { bestScore = score; best = [x, y]; }
    }
    if (!best) break;
    picks.push(best); anchors.push(best);
  }
  return picks;
}

export function createGame(seed = 20261212, level = 0, campaign = null) {
  const g = GARDENS[level];
  const rng = mulberry32(seed + level * 7919);
  const s = {
    seed, level, garden: g, w: g.w, h: g.h,
    walls: genMaze(g.w, g.h, rng),
    status: "playing", time: 0, steps: 0, score: campaign?.score ?? 0,
    gardenScore: 0, hearts: 3, keysGot: 0, gemsGot: 0,
    campaignTime: campaign?.time ?? 0, campaignSteps: campaign?.steps ?? 0,
    medals: campaign?.medals ?? [], message: "", messageT: 0,
    invuln: 0, slow: 0, dash: 0, portalCd: 0, shake: 0, rngState: rng,
  };
  s.start = [1, 1];
  const { dist } = bfs(s, 1, 1);
  let exit = [g.w - 2, g.h - 2], best = -1;
  for (let y = 1; y < g.h - 1; y++) for (let x = 1; x < g.w - 1; x++) {
    if (!isWall(s, x, y) && dist[idx(s, x, y)] > best) { best = dist[idx(s, x, y)]; exit = [x, y]; }
  }
  s.exit = exit; s.parRoute = best;
  const used = [s.start, exit];
  s.keys = farTiles(s, dist, used, KEYS_PER_GARDEN, rng).map(([x, y]) => ({ x, y, taken: false }));
  used.push(...s.keys.map((k) => [k.x, k.y]));
  // Bell portals must be a shortcut, never the only corridor: pick a far
  // pair whose tiles can both be blocked while every other open tile
  // stays reachable (so routes can always skirt them).
  s.portals = [];
  const portalCands = farTiles(s, dist, used, 14, rng);
  outer: for (let i = 0; i < portalCands.length; i++) {
    for (let j = i + 1; j < portalCands.length; j++) {
      const blocked = new Set([idx(s, ...portalCands[i]), idx(s, ...portalCands[j])]);
      const reach = bfs(s, 1, 1, blocked).dist;
      const allReach = s.walls.every((w, k) => w || blocked.has(k) || reach[k] !== -1);
      if (allReach) {
        s.portals = [portalCands[i], portalCands[j]].map(([x, y]) => ({ x, y }));
        break outer;
      }
    }
  }
  used.push(...s.portals.map((p) => [p.x, p.y]));
  const open = [];
  for (let y = 1; y < g.h - 1; y++) for (let x = 1; x < g.w - 1; x++) {
    if (!isWall(s, x, y) && dist[idx(s, x, y)] >= 4 && !used.some(([ux, uy]) => ux === x && uy === y)) open.push([x, y]);
  }
  const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
  shuffle(open);
  const take = (n) => open.splice(0, n).map(([x, y]) => ({ x, y, taken: false }));
  s.gems = take(g.gems);
  s.heartPickups = take(1);
  s.thorns = new Set(take(4 + level * 2).map((t) => idx(s, t.x, t.y)));
  s.springs = new Set(take(3).map((t) => idx(s, t.x, t.y)));
  s.wasps = farTiles(s, dist, used, g.wasps, rng).map(([x, y], i) => ({
    x, y, px: x, py: y, tx: x, ty: y, path: [], repath: i * 0.17, chasing: false,
  }));
  s.player = { x: 1, y: 1, px: 1, py: 1, tx: 1, ty: 1, dir: [1, 0], moving: false };
  s.pathQueue = [];
  s.explored = new Array(g.w * g.h).fill(false);
  s.openTiles = s.walls.filter((w) => !w).length;
  reveal(s);
  s.message = `Find ${KEYS_PER_GARDEN} sun-keys, then reach the Sun Gate.`;
  s.messageT = 4;
  return s;
}

export function reveal(s) {
  const { x, y } = s.player;
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    if (dx * dx + dy * dy > 11) continue;
    if (inBounds(s, x + dx, y + dy)) s.explored[idx(s, x + dx, y + dy)] = true;
  }
}
export const chartedPct = (s) =>
  Math.round((100 * s.explored.filter(Boolean).length) / s.explored.length);

// Compass target: nearest remaining sun-key, else the Sun Gate.
export function compassTarget(s) {
  const left = s.keys.filter((k) => !k.taken);
  if (!left.length) return { x: s.exit[0], y: s.exit[1], kind: "gate" };
  const { dist } = bfs(s, s.player.x, s.player.y);
  left.sort((a, b) => dist[idx(s, a.x, a.y)] - dist[idx(s, b.x, b.y)]);
  return { x: left[0].x, y: left[0].y, kind: "key", dist: dist[idx(s, left[0].x, left[0].y)] };
}

function enterTile(s, events) {
  const { x, y } = s.player;
  s.steps++; reveal(s);
  for (const k of s.keys) if (!k.taken && k.x === x && k.y === y) {
    k.taken = true; s.keysGot++; s.score += 200; s.gardenScore += 200;
    events.push({ type: "key", x, y });
    s.message = s.keysGot >= KEYS_PER_GARDEN
      ? "The Sun Gate chains fall away. Run for the gate!"
      : `Sun-key ${s.keysGot} of ${KEYS_PER_GARDEN}. The atlas inks on.`;
    s.messageT = 3.5;
    if (s.keysGot >= KEYS_PER_GARDEN) events.push({ type: "gateOpen", x: s.exit[0], y: s.exit[1] });
  }
  for (const gem of s.gems) if (!gem.taken && gem.x === x && gem.y === y) {
    gem.taken = true; s.gemsGot++; s.score += 50; s.gardenScore += 50;
    events.push({ type: "gem", x, y });
  }
  for (const hp of s.heartPickups) if (!hp.taken && hp.x === x && hp.y === y && s.hearts < 5) {
    hp.taken = true; s.hearts++; events.push({ type: "heart", x, y });
    s.message = "A heart-melon. One more sting forgiven."; s.messageT = 3;
  }
  if (s.thorns.has(idx(s, x, y)) && s.slow <= 0) {
    s.slow = 1.6; events.push({ type: "thorn", x, y });
    s.message = "Thorns snag the winding key. Slow going."; s.messageT = 2.5;
  }
  if (s.springs.has(idx(s, x, y))) { s.dash = 1.2; events.push({ type: "spring", x, y }); }
  if (s.portals.length === 2 && s.portalCd <= 0) {
    const [a, b] = s.portals;
    const dest = (a.x === x && a.y === y) ? b : (b.x === x && b.y === y) ? a : null;
    if (dest) {
      s.player.x = s.player.tx = s.player.px = dest.x;
      s.player.y = s.player.ty = s.player.py = dest.y;
      s.pathQueue = []; s.portalCd = 1.5; reveal(s);
      events.push({ type: "portal", x: dest.x, y: dest.y });
      s.message = "The bell portal rings you across the garden."; s.messageT = 3;
    }
  }
  if (x === s.exit[0] && y === s.exit[1]) {
    if (s.keysGot >= KEYS_PER_GARDEN) finishGarden(s, events);
    else if (s.messageT <= 0) {
      s.message = `The Sun Gate is chained: ${KEYS_PER_GARDEN - s.keysGot} sun-key(s) still out there.`;
      s.messageT = 3; events.push({ type: "locked", x, y });
    }
  }
}

export function medalFor(s) {
  const t = s.time / s.garden.parTime, st = s.steps / s.garden.parSteps;
  const r = Math.max(t, st);
  return r <= 1 ? "gold" : r <= 1.6 ? "silver" : "bronze";
}
function finishGarden(s, events) {
  const bonus = Math.max(0, Math.round(s.garden.parTime - s.time)) * 10
    + Math.max(0, s.garden.parSteps - s.steps) * 5 + s.hearts * 100;
  s.score += bonus; s.gardenScore += bonus; s.clearBonus = bonus;
  s.medal = medalFor(s);
  s.campaignTime += s.time; s.campaignSteps += s.steps;
  s.medals = [...s.medals, s.medal];
  s.status = s.level >= GARDENS.length - 1 ? "won" : "clear";
  events.push({ type: "clear", x: s.exit[0], y: s.exit[1], medal: s.medal, bonus });
}
export function nextGarden(s) {
  return createGame(s.seed, s.level + 1, {
    score: s.score, time: s.campaignTime, steps: s.campaignSteps, medals: s.medals,
  });
}

function moveActor(a, speed, dt) {
  const dx = a.tx - a.px, dy = a.ty - a.py;
  const d = Math.hypot(dx, dy), step = speed * dt;
  if (d <= step || d === 0) { a.px = a.tx; a.py = a.ty; return true; }
  a.px += (dx / d) * step; a.py += (dy / d) * step;
  return false;
}

function updateWasps(s, dt, events) {
  for (const w of s.wasps) {
    w.repath -= dt;
    if (w.px === w.tx && w.py === w.ty) {
      w.x = w.tx; w.y = w.ty;
      if (!w.path.length || w.repath <= 0) {
        const { dist } = bfs(s, w.x, w.y);
        const pd = dist[idx(s, s.player.x, s.player.y)];
        w.chasing = pd !== -1 && pd <= 6;
        let target;
        if (w.chasing) target = [s.player.x, s.player.y];
        else {
          const opts = [];
          for (let y = 1; y < s.h - 1; y++) for (let x = 1; x < s.w - 1; x++) {
            const d = dist[idx(s, x, y)];
            if (d >= 5 && d <= 12) opts.push([x, y]);
          }
          target = opts.length ? opts[(s.rngState() * opts.length) | 0] : [w.x, w.y];
        }
        w.path = (pathTo(s, w.x, w.y, target[0], target[1]) || []).slice(1);
        w.repath = 0.6;
      }
      const next = w.path.shift();
      if (next) { w.tx = next[0]; w.ty = next[1]; }
    }
    moveActor(w, w.chasing ? 3.1 : 2.2, dt);
    const near = Math.hypot(w.px - s.player.px, w.py - s.player.py) < 0.55;
    if (near && s.invuln <= 0 && s.status === "playing") {
      s.hearts--; s.invuln = 2; s.shake = 0.35; s.time += 5;
      events.push({ type: "sting", x: s.player.x, y: s.player.y });
      s.message = s.hearts > 0 ? "Stung! +5s on the clock. Shake it off." : "The winding key stops...";
      s.messageT = 3;
      if (s.hearts <= 0) { s.status = "over"; events.push({ type: "over" }); }
    }
  }
}

// input: { dir:[dx,dy]|null } held direction; click paths ride pathQueue.
export function update(s, dt, input = {}) {
  const events = [];
  if (s.status !== "playing") return events;
  s.time += dt;
  s.messageT = Math.max(0, s.messageT - dt);
  s.invuln = Math.max(0, s.invuln - dt);
  s.slow = Math.max(0, s.slow - dt);
  s.dash = Math.max(0, s.dash - dt);
  s.portalCd = Math.max(0, s.portalCd - dt);
  s.shake = Math.max(0, s.shake - dt);
  const p = s.player;
  if (input.dir) s.pathQueue = [];
  if (p.px === p.tx && p.py === p.ty) {
    p.x = p.tx; p.y = p.ty;
    let next = null;
    if (input.dir && !isWall(s, p.x + input.dir[0], p.y + input.dir[1])) {
      next = [p.x + input.dir[0], p.y + input.dir[1]]; p.dir = input.dir;
    } else if (s.pathQueue.length) {
      const [qx, qy] = s.pathQueue[0];
      if (Math.abs(qx - p.x) + Math.abs(qy - p.y) === 1 && !isWall(s, qx, qy)) {
        next = s.pathQueue.shift(); p.dir = [next[0] - p.x, next[1] - p.y];
      } else s.pathQueue = [];
    } else if (input.dir) p.dir = input.dir;
    if (next) { p.tx = next[0]; p.ty = next[1]; p.moving = true; }
    else p.moving = false;
  }
  const speed = (s.slow > 0 ? 2.6 : 5.2) * (s.dash > 0 ? 1.7 : 1);
  const wasMoving = p.px !== p.tx || p.py !== p.ty;
  if (wasMoving && moveActor(p, speed, dt)) {
    p.x = p.tx; p.y = p.ty;
    enterTile(s, events);
  }
  updateWasps(s, dt, events);
  return events;
}

export function clickTo(s, tx, ty) {
  const path = pathTo(s, s.player.x, s.player.y, tx, ty);
  if (!path || path.length < 2) return false;
  s.pathQueue = path.slice(1);
  return true;
}

// Autopilot proof route: keys in nearest order, then the gate. Tests walk
// it tile by tile through update(), so the proof uses the real rules.
export function solveRoute(s) {
  // Prefer routes that skirt the bell portals (stepping on one teleports
  // you off-route); if a portal sits in the only corridor, walk through it
  // and let the caller re-solve from the twin.
  const blocked = new Set(s.portals.map((p) => idx(s, p.x, p.y)));
  return solveRouteAvoiding(s, blocked) || solveRouteAvoiding(s, null);
}
function solveRouteAvoiding(s, blocked) {
  const route = [];
  let at = [s.player.x, s.player.y];
  const left = s.keys.filter((k) => !k.taken).map((k) => [k.x, k.y]);
  while (left.length) {
    const { dist } = bfs(s, at[0], at[1], blocked);
    if (left.some(([x, y]) => dist[idx(s, x, y)] === -1)) return null;
    left.sort((a, b) => dist[idx(s, a[0], a[1])] - dist[idx(s, b[0], b[1])]);
    const target = left.shift();
    const leg = pathTo(s, at[0], at[1], target[0], target[1], blocked);
    if (!leg) return null;
    route.push(...leg.slice(1)); at = target;
  }
  const last = pathTo(s, at[0], at[1], s.exit[0], s.exit[1], blocked);
  if (!last) return null;
  route.push(...last.slice(1));
  return route;
}

export const fmtTime = (t) => {
  const m = Math.floor(t / 60), sec = Math.floor(t % 60);
  return `${m}:${String(sec).padStart(2, "0")}`;
};
