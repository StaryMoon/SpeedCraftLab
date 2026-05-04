const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

const STORAGE_KEY = "speedcraft-lab-v1";

const defaultState = {
  theme: "light",
  best: {
    cps: 0,
    reaction: null,
    scan: null,
    rings: 0,
  },
  reactionRuns: [],
  history: [],
};

let state = loadState();
let activeMode = "cps";

const cps = {
  duration: 5,
  running: false,
  startedAt: 0,
  timer: null,
  clicks: 0,
};

const reaction = {
  phase: "idle",
  timer: null,
  readyAt: 0,
};

const scan = {
  size: 7,
  target: "",
  startedAt: 0,
  streak: 0,
};

const rings = {
  path: [],
  moves: [],
  index: 0,
  streak: 0,
};

function loadState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return { ...defaultState, ...parsed, best: { ...defaultState.best, ...(parsed?.best || {}) } };
  } catch {
    return structuredClone(defaultState);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function formatMs(value) {
  return value == null ? "--" : `${Math.round(value)}ms`;
}

function formatCps(value) {
  return Number(value || 0).toFixed(2);
}

function pushHistory(type, value, label) {
  state.history.unshift({
    type,
    value,
    label,
    at: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
  });
  state.history = state.history.slice(0, 8);
  saveState();
  renderStats();
  renderHistory();
}

function renderStats() {
  $("#bestCps").textContent = formatCps(state.best.cps);
  $("#bestReact").textContent = formatMs(state.best.reaction);
  $("#bestScan").textContent = formatMs(state.best.scan);
  $("#bestRings").textContent = String(state.best.rings || 0);
}

function renderHistory() {
  const list = $("#historyList");
  list.replaceChildren();

  if (!state.history.length) {
    const empty = document.createElement("li");
    empty.innerHTML = `<span>Ready</span><strong>No runs yet</strong>`;
    list.append(empty);
    return;
  }

  for (const item of state.history) {
    const li = document.createElement("li");
    li.innerHTML = `<span>${item.at} · ${item.type}</span><strong>${item.value}</strong><span>${item.label}</span>`;
    list.append(li);
  }
}

function setMode(mode) {
  activeMode = mode;
  $$(".mode-button").forEach((button) => button.classList.toggle("active", button.dataset.mode === mode));
  $$(".panel").forEach((panel) => panel.classList.toggle("active", panel.id === `panel-${mode}`));
  history.replaceState(null, "", `#${mode}`);
}

function initNavigation() {
  $$(".mode-button").forEach((button) => {
    button.addEventListener("click", () => setMode(button.dataset.mode));
  });

  const hashMode = location.hash.replace("#", "");
  if (["cps", "reaction", "scan", "rings"].includes(hashMode)) {
    setMode(hashMode);
  }
}

function setTheme(theme) {
  state.theme = theme;
  document.documentElement.dataset.theme = theme === "dark" ? "dark" : "light";
  saveState();
}

function initTheme() {
  setTheme(state.theme || "light");
  $("#themeButton").addEventListener("click", () => setTheme(state.theme === "dark" ? "light" : "dark"));
}

function resetCps() {
  cps.running = false;
  cps.clicks = 0;
  clearInterval(cps.timer);
  $("#cpsStatus").textContent = "Ready";
  $("#cpsCount").textContent = "0";
  $("#cpsSubline").textContent = "first click starts the sprint";
  $("#cpsTime").textContent = `${cps.duration.toFixed(2)}s`;
  $("#cpsRate").textContent = "0.00 CPS";
  $("#cpsClicks").textContent = "0";
}

function updateCps() {
  const elapsed = (performance.now() - cps.startedAt) / 1000;
  const remaining = Math.max(0, cps.duration - elapsed);
  const rate = cps.clicks / Math.max(0.001, elapsed);

  $("#cpsTime").textContent = `${remaining.toFixed(2)}s`;
  $("#cpsRate").textContent = `${formatCps(rate)} CPS`;
  $("#cpsClicks").textContent = String(cps.clicks);

  if (remaining <= 0) {
    finishCps();
  }
}

function finishCps() {
  clearInterval(cps.timer);
  cps.running = false;
  const rate = cps.clicks / cps.duration;
  $("#cpsStatus").textContent = "Finished";
  $("#cpsCount").textContent = formatCps(rate);
  $("#cpsSubline").textContent = `${cps.clicks} clicks in ${cps.duration}s`;
  $("#cpsTime").textContent = "0.00s";
  $("#cpsRate").textContent = `${formatCps(rate)} CPS`;
  $("#cpsClicks").textContent = String(cps.clicks);

  if (rate > state.best.cps) state.best.cps = rate;
  pushHistory("CPS", `${formatCps(rate)} CPS`, `${cps.clicks} clicks · ${cps.duration}s`);
}

function registerCpsClick() {
  if (!cps.running) {
    cps.running = true;
    cps.startedAt = performance.now();
    cps.clicks = 0;
    $("#cpsStatus").textContent = "Go";
    $("#cpsSubline").textContent = "keep the rhythm clean";
    cps.timer = setInterval(updateCps, 32);
  }

  cps.clicks += 1;
  $("#cpsCount").textContent = String(cps.clicks);
  updateCps();
}

function initCps() {
  $("#cpsPad").addEventListener("click", registerCpsClick);
  $("[data-cps-duration='5']").classList.add("active");
  $$("[data-cps-duration]").forEach((button) => {
    button.addEventListener("click", () => {
      cps.duration = Number(button.dataset.cpsDuration);
      $$("[data-cps-duration]").forEach((item) => item.classList.toggle("active", item === button));
      resetCps();
    });
  });

  window.addEventListener("keydown", (event) => {
    if (activeMode === "cps" && event.code === "Space") {
      event.preventDefault();
      registerCpsClick();
    }
  });

  resetCps();
}

function setReactionPhase(phase) {
  reaction.phase = phase;
  $("#reactionPad").dataset.state = phase;
}

function startReaction() {
  clearTimeout(reaction.timer);
  setReactionPhase("waiting");
  $("#reactionStatus").textContent = "Wait";
  $("#reactionReadout").textContent = "--";
  $("#reactionSubline").textContent = "hold steady";

  const delay = 700 + Math.random() * 1900;
  reaction.timer = setTimeout(() => {
    setReactionPhase("ready");
    reaction.readyAt = performance.now();
    $("#reactionStatus").textContent = "Hit";
    $("#reactionSubline").textContent = "now";
  }, delay);
}

function finishReaction() {
  const value = performance.now() - reaction.readyAt;
  setReactionPhase("idle");
  $("#reactionStatus").textContent = "Start";
  $("#reactionReadout").textContent = formatMs(value);
  $("#reactionSubline").textContent = "watch the color shift";

  state.reactionRuns.unshift(value);
  state.reactionRuns = state.reactionRuns.slice(0, 15);
  if (state.best.reaction == null || value < state.best.reaction) state.best.reaction = value;
  pushHistory("React", formatMs(value), "single-tap latency");
  renderReactionStats(value);
}

function earlyReaction() {
  clearTimeout(reaction.timer);
  setReactionPhase("early");
  $("#reactionStatus").textContent = "Early";
  $("#reactionReadout").textContent = "--";
  $("#reactionSubline").textContent = "resetting";
  setTimeout(() => {
    setReactionPhase("idle");
    $("#reactionStatus").textContent = "Start";
    $("#reactionSubline").textContent = "watch the color shift";
  }, 650);
}

function renderReactionStats(latest = null) {
  $("#reactionLatest").textContent = formatMs(latest);
  const sorted = [...state.reactionRuns].sort((a, b) => a - b);
  const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : null;
  $("#reactionMedian").textContent = formatMs(median);
  $("#reactionRuns").textContent = String(state.reactionRuns.length);
}

function initReaction() {
  $("#reactionPad").addEventListener("click", () => {
    if (reaction.phase === "idle" || reaction.phase === "early") startReaction();
    else if (reaction.phase === "waiting") earlyReaction();
    else if (reaction.phase === "ready") finishReaction();
  });

  $("#reactionReset").addEventListener("click", () => {
    clearTimeout(reaction.timer);
    setReactionPhase("idle");
    $("#reactionStatus").textContent = "Start";
    $("#reactionReadout").textContent = "--";
    $("#reactionSubline").textContent = "watch the color shift";
    renderReactionStats();
  });

  renderReactionStats();
}

function codePool() {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const numbers = "23456789";
  const codes = [];
  for (const letter of letters) {
    for (const number of numbers) {
      codes.push(`${letter}${number}`);
    }
  }
  return codes;
}

function makeScanBoard() {
  const pool = codePool().sort(() => Math.random() - 0.5);
  const count = scan.size * scan.size;
  const values = pool.slice(0, count);
  scan.target = values[Math.floor(Math.random() * values.length)];
  scan.startedAt = performance.now();

  $("#scanTarget").textContent = scan.target;
  $("#scanSizeLabel").textContent = `${scan.size}x${scan.size}`;
  const grid = $("#scanGrid");
  grid.style.gridTemplateColumns = `repeat(${scan.size}, minmax(0, 1fr))`;
  grid.replaceChildren();

  for (const value of values) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "scan-cell";
    button.textContent = value;
    button.dataset.target = String(value === scan.target);
    button.addEventListener("click", () => handleScanClick(value));
    grid.append(button);
  }
}

function handleScanClick(value) {
  if (value !== scan.target) {
    scan.streak = 0;
    $("#scanStreak").textContent = "0";
    makeScanBoard();
    return;
  }

  const elapsed = performance.now() - scan.startedAt;
  scan.streak += 1;
  $("#scanLatest").textContent = formatMs(elapsed);
  $("#scanStreak").textContent = String(scan.streak);
  if (state.best.scan == null || elapsed < state.best.scan) state.best.scan = elapsed;
  pushHistory("Scan", formatMs(elapsed), `${scan.size}x${scan.size} target`);
  makeScanBoard();
}

function initScan() {
  $("#scanSize").addEventListener("input", (event) => {
    scan.size = Number(event.target.value);
    makeScanBoard();
  });
  $("#scanNew").addEventListener("click", makeScanBoard);
  makeScanBoard();
}

function legalRingMoves(stateBits) {
  const moves = [0];
  for (let index = 1; index < 9; index += 1) {
    const previousOn = stateBits[index - 1] === 1;
    const earlierOff = stateBits.slice(0, index - 1).every((bit) => bit === 0);
    if (previousOn && earlierOff) moves.push(index);
  }
  return moves;
}

function buildRingPath() {
  const start = Array(9).fill(1);
  const goal = Array(9).fill(0).join("");
  const queue = [start];
  const seen = new Map([[start.join(""), { parent: null, move: null }]]);

  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const current = queue[cursor];
    const key = current.join("");
    if (key === goal) break;

    for (const move of legalRingMoves(current)) {
      const next = [...current];
      next[move] = next[move] ? 0 : 1;
      const nextKey = next.join("");
      if (!seen.has(nextKey)) {
        seen.set(nextKey, { parent: key, move });
        queue.push(next);
      }
    }
  }

  const states = [];
  const moves = [];
  let key = goal;
  while (key) {
    states.push(key.split("").map(Number));
    const node = seen.get(key);
    if (node?.move != null) moves.push(node.move);
    key = node?.parent;
  }

  states.reverse();
  moves.reverse();
  return { states, moves };
}

function renderRings() {
  const current = rings.path[rings.index] || Array(9).fill(1);
  const nextMove = rings.moves[rings.index];
  const stateWrap = $("#ringsState");
  const controls = $("#ringsControls");
  stateWrap.replaceChildren();
  controls.replaceChildren();

  current.forEach((bit, index) => {
    const slot = document.createElement("div");
    slot.className = "ring-slot";
    const ring = document.createElement("span");
    ring.className = `ring ${bit ? "on" : ""}`;
    const label = document.createElement("span");
    label.className = "ring-index";
    label.textContent = String(index + 1);
    slot.append(ring, label);
    stateWrap.append(slot);
  });

  for (let index = 0; index < 9; index += 1) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = String(index + 1);
    button.addEventListener("click", () => chooseRing(index, button));
    controls.append(button);
  }

  $("#ringsStep").textContent = `${Math.min(rings.index + 1, rings.moves.length)} / ${rings.moves.length}`;
  $("#ringsStreak").textContent = String(rings.streak);
  $("#ringsNext").textContent = nextMove == null ? "Done" : `Ring ${nextMove + 1}`;
}

function chooseRing(index, button) {
  const expected = rings.moves[rings.index];
  const correct = index === expected;
  button.classList.add(correct ? "flash-good" : "flash-bad");
  setTimeout(() => button.classList.remove("flash-good", "flash-bad"), 180);

  if (!correct) {
    rings.streak = 0;
    renderRings();
    return;
  }

  rings.index += 1;
  rings.streak += 1;
  if (rings.streak > state.best.rings) state.best.rings = rings.streak;

  if (rings.index >= rings.moves.length) {
    pushHistory("Rings", `${rings.streak} moves`, "full nine-ring sequence");
    rings.index = 0;
    rings.streak = 0;
  } else if (rings.streak % 25 === 0) {
    pushHistory("Rings", `${rings.streak} streak`, `step ${rings.index} / ${rings.moves.length}`);
  } else {
    saveState();
    renderStats();
  }

  renderRings();
}

function initRings() {
  const result = buildRingPath();
  rings.path = result.states;
  rings.moves = result.moves;
  $("#ringsReset").addEventListener("click", () => {
    rings.index = 0;
    rings.streak = 0;
    renderRings();
  });
  renderRings();
}

function exportCard() {
  const lines = [
    "SpeedCraft Lab",
    `CPS best: ${formatCps(state.best.cps)}`,
    `Reaction best: ${formatMs(state.best.reaction)}`,
    `Scan best: ${formatMs(state.best.scan)}`,
    `Nine Rings streak: ${state.best.rings || 0}`,
    "https://github.com/StaryMoon/SpeedCraftLab",
  ];

  const blob = new Blob([lines.join("\n")], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "speedcraft-card.txt";
  link.click();
  URL.revokeObjectURL(url);
}

function initGlobalActions() {
  $("#exportButton").addEventListener("click", exportCard);
  $("#clearHistory").addEventListener("click", () => {
    state.history = [];
    state.reactionRuns = [];
    saveState();
    renderHistory();
    renderReactionStats();
  });
}

function boot() {
  initTheme();
  initNavigation();
  initGlobalActions();
  initCps();
  initReaction();
  initScan();
  initRings();
  renderStats();
  renderHistory();
}

boot();
