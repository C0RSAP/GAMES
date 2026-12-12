'use strict';
const GAMES = [
  ['billiards-3d', 'Бильярд 3D', 'Пул 8-ball · вид от кия', 'local ai', 'billiards3d', '#d3fa74', '1P / 2P'],
  ['billiards', 'Бильярд', 'Классический пул 8-ball', 'local ai', 'billiards', '#78daa0', '1P / 2P'],
  ['chess', 'Шахматы', 'С роботом или вдвоём', 'logic local ai', 'chess', '#d3fa74', '1P / 2P'],
  ['checkers', 'Шашки', 'Русские шашки · робот / 2P', 'logic local ai', 'checkers', '#f0ce99', '1P / 2P'],
  ['airhockey', 'Аэрохоккей', 'Шайба на двоих до 7 голов', 'arcade local ai', 'airhockey', '#78e4ff', '1P / 2P'],
  ['battleship', 'Морской бой', 'С роботом или вдвоём', 'logic local ai', 'battleship', '#76c5ff', '1P / 2P'],
  ['pong', 'Понг+', 'Ракетки на двоих', 'arcade local', 'pong', '#78e4ff', '2P'],
  ['sumo', 'Сумо', 'Арена на 2–4 игроков', 'arcade local', 'sumo', '#f897c6', '2–4P'],
  ['duel', 'Дуэль', 'Поединок на реакцию', 'arcade local', 'duel', '#ff9388', '2P'],
  ['hangman', 'Виселица', 'Угадай слово', 'logic local ai', 'hangmanLoop', '#c4aeff', '1P / 2P'],
  ['wordle', 'Wordle', 'Слова из 5–6 букв', 'logic', 'wordle', '#89efd0', '1P'],
  ['race', 'Гонка', 'Скоростной раннер', 'arcade', 'race', '#ff8ac6', '1P'],
  ['flappy', 'Флаппи', 'Прыгающий куб', 'arcade', 'flappy', '#ffe48b', '1P'],
  ['pacman', 'Пэкмен', 'Лабиринт с призраками', 'arcade', 'pacman', '#ffdf74', '1P'],
  ['mines', 'Сапёр', 'Минное поле', 'logic', 'mines', '#ffaa92', '1P'],
  ['slots', 'Слоты', 'Демо с игровыми монетами', 'arcade', 'slots', '#f8aac9', '1P'],
  ['tictactoe', 'Крестики-нолики', '3×3 или 5×5', 'logic local ai', 'tictactoe', '#f0ce99', '1P / 2P']
];
const GAME_MAP = new Map(GAMES.map(game => [game[0], game]));
const WORD_LISTS = ['words/words5.js', 'words/words6.js'];
const lobby = document.querySelector('#lobby');
const grid = document.querySelector('#game-grid');
const sound = document.querySelector('#sound');
const searchInput = document.querySelector('#search');
const emptySearch = document.querySelector('#empty-search');
const recentBar = document.querySelector('#recent-bar');
const recentList = document.querySelector('#recent-list');
const totalStats = document.querySelector('#total-stats');
const statusLine = document.querySelector('#load-status');
const filters = [...document.querySelectorAll('[data-filter]')];
const scripts = new Map();
let activeFilter = 'all';
let busy = false;
let currentGameId = null;

function loadScript(path) {
  if (scripts.has(path)) return scripts.get(path);
  const loaded = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = path;
    script.onload = resolve;
    script.onerror = () => { script.remove(); reject(new Error(path)); };
    document.head.append(script);
  }).catch(error => { scripts.delete(path); throw error; });
  scripts.set(path, loaded);
  return loaded;
}

function setGameHash(id) {
  const target = id ? `#${id}` : '';
  if (location.hash === target) return;
  try {
    if (id) history.pushState({ game: id }, '', target);
    else history.replaceState(null, '', location.pathname + location.search);
  } catch (_) {
    if (id) location.hash = target;
  }
}

async function startGame(game, trigger, fromHash = false) {
  if (busy) return;
  busy = true;
  const [id, title, , , entry] = game;
  currentGameId = id;
  statusLine.hidden = false;
  statusLine.textContent = `Загрузка: ${title}…`;
  try {
    if (id === 'wordle' || id === 'hangman') {
      await Promise.all(WORD_LISTS.map(loadScript));
      await loadScript('words/loader.js');
    }
    if (id === 'billiards-3d') await loadScript('js/billiards.js');
    await loadScript(`js/${id}.js`);
    statusLine.hidden = true;
    lobby.hidden = true;
    stage.hidden = false;
    document.body.classList.add('playing');
    document.querySelector('#play-title').textContent = title;
    document.querySelector('#open-pool').hidden = id !== 'billiards-3d';
    if (!fromHash) setGameHash(id);
    document.querySelector('#back').focus({ preventScroll: true });
    await runGame(window[entry], id);
  } catch (error) {
    console.error(error);
    statusLine.hidden = false;
    statusLine.textContent = `Не удалось запустить «${title}». Попробуй ещё раз.`;
  } finally {
    stage.hidden = true;
    lobby.hidden = false;
    document.body.classList.remove('playing');
    currentGameId = null;
    busy = false;
    if (location.hash && GAME_MAP.has(location.hash.slice(1))) {
      setGameHash(null);
    }
    refreshCatalogStats();
    (trigger && document.contains(trigger) ? trigger : cards[0])?.focus({ preventScroll: true });
    if (!statusLine.hidden) statusLine.scrollIntoView({ block: 'nearest' });
  }
}

drawFeatureArt(document.querySelector('#feature-art'), true);
const cards = GAMES.map(game => {
  const [id, title, description, , , color, modeLabel] = game;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'game-card';
  button.style.setProperty('--card-accent', color);
  const art = document.createElement('canvas');
  art.width = 270;
  art.height = 110;
  art.setAttribute('aria-hidden', 'true');
  drawGameArt(art, id, color);
  const info = document.createElement('span');
  info.className = 'card-info';
  const name = document.createElement('span');
  name.className = 'card-name';
  name.textContent = title;
  const desc = document.createElement('span');
  desc.className = 'card-description';
  desc.textContent = description;
  const badges = document.createElement('span');
  badges.className = 'card-badges';
  const modeBadge = document.createElement('span');
  modeBadge.className = 'card-badge';
  modeBadge.textContent = modeLabel;
  const recordBadge = document.createElement('span');
  recordBadge.className = 'card-badge card-record';
  recordBadge.hidden = true;
  badges.append(modeBadge, recordBadge);
  info.append(name, desc, badges);
  button.append(art, info);
  button.addEventListener('click', () => startGame(game, button));
  grid.append(button);
  return button;
});

function refreshCatalogStats() {
  const stats = loadStats();
  let playsTotal = 0;
  let winsTotal = 0;
  cards.forEach((card, i) => {
    const [id] = GAMES[i];
    const entry = stats.games[id];
    const recordBadge = card.querySelector('.card-record');
    if (entry) {
      playsTotal += entry.plays || 0;
      winsTotal += entry.wins || 0;
    }
    if (entry?.best !== undefined) {
      recordBadge.hidden = false;
      recordBadge.textContent = `🏆 ${entry.bestLabel || entry.best}`;
    } else if (entry?.wins > 0) {
      recordBadge.hidden = false;
      recordBadge.textContent = `Побед: ${entry.wins}`;
    } else {
      recordBadge.hidden = true;
    }
  });
  if (playsTotal > 0) {
    totalStats.hidden = false;
    totalStats.textContent = winsTotal > 0
      ? `Игр: ${playsTotal} · Побед: ${winsTotal}`
      : `Сыграно: ${playsTotal}`;
  } else {
    totalStats.hidden = true;
  }
  const recentGames = stats.recent.map(id => GAME_MAP.get(id)).filter(Boolean);
  recentList.innerHTML = '';
  recentBar.hidden = recentGames.length === 0;
  for (const game of recentGames) {
    const [id, title, , , , color] = game;
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'recent-chip';
    const dot = document.createElement('span');
    dot.className = 'recent-dot';
    dot.style.background = color;
    chip.append(dot, document.createTextNode(title));
    chip.addEventListener('click', () => startGame(game, chip));
    recentList.append(chip);
  }
}

function applyFilters() {
  const query = (searchInput?.value || '').trim().toLowerCase();
  let visibleCount = 0;
  cards.forEach((card, i) => {
    const [, title, description, tags] = GAMES[i];
    const matchesTag = activeFilter === 'all' || tags.split(' ').includes(activeFilter);
    const matchesSearch = !query || title.toLowerCase().includes(query) || description.toLowerCase().includes(query);
    const show = matchesTag && matchesSearch;
    card.hidden = !show;
    if (show) visibleCount++;
  });
  document.querySelector('#game-count').textContent = visibleCount;
  if (emptySearch) emptySearch.hidden = visibleCount > 0;
}

function filterGames(filter) {
  activeFilter = filter.dataset.filter;
  filters.forEach(button => button.setAttribute('aria-pressed', String(button === filter)));
  applyFilters();
}
filters.forEach(filter => filter.addEventListener('click', () => filterGames(filter)));
searchInput?.addEventListener('input', applyFilters);
filterGames(filters[0]);
refreshCatalogStats();
window.addEventListener('arcada:stats', refreshCatalogStats);

document.querySelector('#featured').addEventListener('click', event => startGame(GAMES[0], event.currentTarget));
document.querySelector('#random-game')?.addEventListener('click', event => {
  const visibleGames = GAMES.filter((_, i) => !cards[i].hidden);
  const pool = visibleGames.length ? visibleGames : GAMES;
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  startGame(chosen, event.currentTarget);
});
document.querySelector('#fullscreen').addEventListener('click', toggleFull);
sound.addEventListener('click', toggleSound);

addEventListener('keydown', event => {
  if (busy || event.ctrlKey || event.metaKey || event.altKey) return;
  if (document.activeElement === searchInput) {
    if (event.code === 'Escape') {
      if (searchInput.value) { searchInput.value = ''; applyFilters(); }
      else searchInput.blur();
    } else if (event.code === 'Enter') {
      const first = cards.find(card => !card.hidden);
      if (first) first.click();
    }
    return;
  }
  if (event.key === '/' && searchInput) {
    event.preventDefault();
    searchInput.focus();
    searchInput.select();
    return;
  }
  if (event.code === 'Enter' && document.activeElement === document.body) {
    cards.find(card => !card.hidden)?.click();
  }
  const visible = cards.filter(card => !card.hidden);
  const index = visible.indexOf(document.activeElement);
  const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
  const step = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1, ArrowUp: -columns, KeyW: -columns, ArrowDown: columns, KeyS: columns }[event.code];
  if (!step || !visible.length) return;
  event.preventDefault();
  const next = index < 0 ? 0 : (index + step + visible.length) % visible.length;
  visible[next].focus();
});

function syncFromHash() {
  const hashId = location.hash.slice(1);
  if (busy) {
    if (hashId !== currentGameId) {
      if (paused) closePause(true);
      else document.querySelector('#back')?.click();
    }
    return;
  }
  const hashedGame = GAME_MAP.get(hashId);
  if (hashedGame) startGame(hashedGame, cards[GAMES.indexOf(hashedGame)], true);
}
window.addEventListener('hashchange', syncFromHash);
syncFromHash();

if ('serviceWorker' in navigator && (location.protocol === 'http:' || location.protocol === 'https:')) {
  navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => { });
}
