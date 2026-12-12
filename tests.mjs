// Headless proof for Hedgewind Atlas: the autopilot walks the real rules
// (update + pathQueue) through every garden, and a fuzz run proves the fox
// can never clip a hedge. Run: node tests.mjs
import {
  GARDENS, KEYS_PER_GARDEN, createGame, nextGarden, update, clickTo,
  solveRoute, bfs, isWall, chartedPct, compassTarget, mulberry32,
} from "./game/src/sim.js";

let pass = 0, fail = 0;
const check = (name, cond, extra = "") => {
  if (cond) { pass++; console.log(`ok   ${name}${extra ? " — " + extra : ""}`); }
  else { fail++; console.log(`FAIL ${name}${extra ? " — " + extra : ""}`); }
};

function autopilot(s, maxTicks = 20000) {
  const route = solveRoute(s);
  if (!route) return { ok: false, why: "no route" };
  s.pathQueue = route.slice();
  s.hearts = 99; // proof of solvability, not of wasp-dodging
  let ticks = 0;
  while (s.status === "playing" && ticks < maxTicks) {
    update(s, 1 / 30, {});
    ticks++;
    if (!s.pathQueue.length && s.status === "playing" && s.player.px === s.player.tx) {
      const again = solveRoute(s);
      if (!again || !again.length) break;
      s.pathQueue = again;
    }
  }
  return { ok: s.status === "clear" || s.status === "won", ticks };
}

// 1. Every garden x 20 seeds: solvable, keys+gate reachable, autopilot clears.
let solved = 0, total = 0, worstTicks = 0;
for (let level = 0; level < GARDENS.length; level++) {
  for (let seed = 1; seed <= 20; seed++) {
    total++;
    const s = createGame(seed * 1013, level);
    const { dist } = bfs(s, 1, 1);
    const reach = (x, y) => dist[y * s.w + x] !== -1;
    const placed = s.keys.length === KEYS_PER_GARDEN
      && s.keys.every((k) => reach(k.x, k.y)) && reach(s.exit[0], s.exit[1])
      && s.portals.every((p) => reach(p.x, p.y));
    const r = autopilot(s);
    if (placed && r.ok && s.keysGot === KEYS_PER_GARDEN) solved++;
    worstTicks = Math.max(worstTicks, r.ticks || 0);
  }
}
check(`autopilot clears ${total} garden/seeds (3 keys + gate each)`, solved === total,
  `${solved}/${total}, worst ${worstTicks} ticks`);

// 2. Full campaign: five gardens in a row to the win screen.
{
  let s = createGame(20261212, 0);
  const medals = [];
  for (let level = 0; level < GARDENS.length; level++) {
    const r = autopilot(s);
    medals.push(s.medal);
    if (!r.ok) break;
    if (s.status === "clear") s = nextGarden(s);
  }
  check("campaign reaches won with 5 medals", s.status === "won" && medals.length === 5,
    `medals ${medals.join(",")}, score ${s.score}, campaign steps ${s.campaignSteps}`);
}

// 3. Gate stays chained without keys.
{
  const s = createGame(42, 0);
  s.player.x = s.player.tx = s.player.px = s.exit[0];
  s.player.y = s.player.ty = s.player.py = s.exit[1];
  // step off and back on through the real movement path
  const n = [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dx, dy]) => [s.exit[0] + dx, s.exit[1] + dy])
    .find(([x, y]) => !isWall(s, x, y));
  s.pathQueue = [n, s.exit];
  for (let i = 0; i < 200 && s.pathQueue.length; i++) update(s, 1 / 30, {});
  check("chained gate does not clear without keys", s.status === "playing" && s.keysGot === 0);
}

// 4. Atlas inks, compass points at a key then the gate, run is counted.
{
  const s = createGame(7, 1);
  const before = chartedPct(s);
  check("compass targets a sun-key first", compassTarget(s).kind === "key");
  const route = solveRoute(s);
  s.pathQueue = route.slice(0, 40);
  s.hearts = 99;
  for (let i = 0; i < 3000 && s.pathQueue.length; i++) update(s, 1 / 30, {});
  check("atlas fills as you walk", chartedPct(s) > before, `${before}% -> ${chartedPct(s)}%`);
  check("run is timed and counted", s.time > 0 && s.steps >= 30, `${s.time.toFixed(1)}s, ${s.steps} steps`);
  s.keys.forEach((k) => { k.taken = true; }); s.keysGot = KEYS_PER_GARDEN;
  check("compass retargets to the gate", compassTarget(s).kind === "gate");
}

// 5. Click-to-walk pathfinds; wall clicks refuse.
{
  const s = createGame(9, 0);
  check("click on open path queues a route", clickTo(s, s.keys[0].x, s.keys[0].y) && s.pathQueue.length > 0);
  check("click on a hedge refuses", clickTo(s, 0, 0) === false);
}

// 6. Portal, thorn, spring, sting rules fire.
{
  const s = createGame(11, 2);
  const [a, b] = s.portals;
  const near = [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dx, dy]) => [a.x + dx, a.y + dy]).find(([x, y]) => !isWall(s, x, y));
  s.player.x = s.player.tx = s.player.px = near[0];
  s.player.y = s.player.ty = s.player.py = near[1];
  s.pathQueue = [[a.x, a.y]];
  let portal = false;
  for (let i = 0; i < 200; i++) portal = update(s, 1 / 30, {}).some((e) => e.type === "portal") || portal;
  check("bell portal rings fox to its twin", portal && s.player.x === b.x && s.player.y === b.y);

  const s2 = createGame(11, 2);
  const thorn = [...s2.thorns][0];
  const tx = thorn % s2.w, ty = (thorn / s2.w) | 0;
  const tn = [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dx, dy]) => [tx + dx, ty + dy]).find(([x, y]) => !isWall(s2, x, y));
  s2.player.x = s2.player.tx = s2.player.px = tn[0];
  s2.player.y = s2.player.ty = s2.player.py = tn[1];
  s2.pathQueue = [[tx, ty]];
  for (let i = 0; i < 200 && s2.slow <= 0; i++) update(s2, 1 / 30, {});
  check("thorn patch slows the fox", s2.slow > 0);

  const s3 = createGame(11, 2);
  s3.wasps[0].x = s3.wasps[0].tx = s3.wasps[0].px = s3.player.x;
  s3.wasps[0].y = s3.wasps[0].ty = s3.wasps[0].py = s3.player.y;
  const hearts = s3.hearts;
  update(s3, 1 / 30, {});
  check("wasp sting costs a heart and +5s", s3.hearts === hearts - 1 && s3.time >= 5);
}

// 7. Fuzz: 10,000 random inputs, fox never inside a hedge or out of bounds.
{
  const s = createGame(99, 4);
  s.hearts = 9999;
  const rng = mulberry32(1234);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], null];
  let clean = true;
  for (let i = 0; i < 10000; i++) {
    if (i % 25 === 0) {
      const tx = 1 + ((rng() * (s.w - 2)) | 0), ty = 1 + ((rng() * (s.h - 2)) | 0);
      if (!isWall(s, tx, ty)) clickTo(s, tx, ty);
    }
    update(s, 1 / 30, { dir: dirs[(rng() * dirs.length) | 0] });
    const { px, py } = s.player;
    if (!(px >= 0 && py >= 0 && px < s.w && py < s.h)) clean = false;
    // centre of the fox is never inside a wall tile
    if (isWall(s, Math.round(px), Math.round(py)) && Math.abs(px - Math.round(px)) < 0.01
      && Math.abs(py - Math.round(py)) < 0.01) clean = false;
    if (s.status !== "playing") break;
  }
  check("10,000-step fuzz: no wall clip, no escape", clean, `ended ${s.status}, ${s.steps} steps`);
}

// 8. Determinism: same seed, same garden, same autopilot result.
{
  const a = createGame(555, 3), b = createGame(555, 3);
  const sameWalls = a.walls.every((w, i) => w === b.walls[i]);
  autopilot(a); autopilot(b);
  check("seeded gardens are deterministic", sameWalls && a.score === b.score && a.steps === b.steps,
    `score ${a.score}, steps ${a.steps}`);
}

// 9. Maze shape sanity across the campaign.
{
  let ok = true;
  for (let level = 0; level < GARDENS.length; level++) {
    const s = createGame(20261212, level);
    const { dist } = bfs(s, 1, 1);
    const openReached = s.walls.every((w, i) => w || dist[i] !== -1);
    ok = ok && openReached && s.wasps.length === GARDENS[level].wasps && s.gems.length === GARDENS[level].gems;
  }
  check("every open tile reachable; wasp/gem counts per garden", ok);
}

console.log(`\n${pass}/${pass + fail} checks pass`);
process.exit(fail ? 1 : 0);
