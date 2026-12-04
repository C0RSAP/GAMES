'use strict';
const GAMES = [
  ['billiards-3d', 'Бильярд 3D', 'Пул 8-ball · вид от кия', 'local', 'billiards3d', '#d3fa74'],
  ['billiards', 'Бильярд', 'Классический пул 8-ball', 'local', 'billiards', '#78daa0'],
  ['chess', 'Шахматы', 'С роботом или вдвоём', 'logic local', 'chess', '#d3fa74'],
  ['checkers', 'Шашки', 'Русские шашки · робот / 2P', 'logic local', 'checkers', '#f0ce99'],
  ['airhockey', 'Аэрохоккей', 'Шайба на двоих до 7 голов', 'arcade local', 'airhockey', '#78e4ff'],
  ['battleship', 'Морской бой', 'С роботом или вдвоём', 'logic local', 'battleship', '#76c5ff'],
  ['pong', 'Понг+', 'Ракетки на двоих', 'arcade local', 'pong', '#78e4ff'],
  ['sumo', 'Сумо', 'Арена на 2–4 игроков', 'arcade local', 'sumo', '#f897c6'],
  ['duel', 'Дуэль', 'Поединок на реакцию', 'arcade local', 'duel', '#ff9388'],
  ['hangman', 'Виселица', 'Угадай слово', 'logic local', 'hangmanLoop', '#c4aeff'],
  ['wordle', 'Wordle', 'Слова из 5–6 букв', 'logic', 'wordle', '#89efd0'],
  ['race', 'Гонка', 'Скоростной раннер', 'arcade', 'race', '#ff8ac6'],
  ['flappy', 'Флаппи', 'Прыгающий куб', 'arcade', 'flappy', '#ffe48b'],
  ['pacman', 'Пэкмен', 'Лабиринт с призраками', 'arcade', 'pacman', '#ffdf74'],
  ['mines', 'Сапёр', 'Минное поле', 'logic', 'mines', '#ffaa92'],
  ['slots', 'Слоты', 'Демо с игровыми монетами', 'arcade', 'slots', '#f8aac9'],
  ['tictactoe', 'Крестики-нолики', '3×3 или 5×5', 'logic local', 'tictactoe', '#f0ce99']
];
const WORD_LISTS = ['words/words5.js', 'words/words6.js'];
const lobby = document.querySelector('#lobby');
const grid = document.querySelector('#game-grid');
const sound = document.querySelector('#sound');
const statusLine = document.querySelector('#load-status');
const filters = [...document.querySelectorAll('[data-filter]')];
const scripts = new Map();
let busy = false;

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

async function startGame(game, trigger) {
  if (busy) return;
  busy = true;
  const [id, title, , , entry] = game;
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
    document.querySelector('#back').focus({ preventScroll: true });
    await runGame(window[entry]);
  } catch (error) {
    console.error(error);
    statusLine.hidden = false;
    statusLine.textContent = `Не удалось запустить «${title}». Попробуй ещё раз.`;
  } finally {
    stage.hidden = true;
    lobby.hidden = false;
    document.body.classList.remove('playing');
    busy = false;
    trigger.focus({ preventScroll: true });
    if (!statusLine.hidden) statusLine.scrollIntoView({ block: 'nearest' });
  }
}

drawFeatureArt(document.querySelector('#feature-art'), true);
const cards = GAMES.map(game => {
  const [id, title, description, , , color] = game;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'game-card';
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
  info.append(name, desc);
  button.append(art, info);
  button.addEventListener('click', () => startGame(game, button));
  grid.append(button);
  return button;
});
function filterGames(filter) {
  const name = filter.dataset.filter;
  filters.forEach(button => button.setAttribute('aria-pressed', String(button === filter)));
  cards.forEach((card, i) => { card.hidden = name !== 'all' && !GAMES[i][3].split(' ').includes(name); });
  document.querySelector('#game-count').textContent = cards.filter(card => !card.hidden).length;
}
filters.forEach(filter => filter.addEventListener('click', () => filterGames(filter)));
filterGames(filters[0]);

document.querySelector('#featured').addEventListener('click', event => startGame(GAMES[0], event.currentTarget));
document.querySelector('#fullscreen').addEventListener('click', toggleFull);
function toggleSound() {
  STATE.mute = !STATE.mute;
  sound.setAttribute('aria-pressed', String(!STATE.mute));
  sound.textContent = STATE.mute ? 'Звук выключен' : 'Звук включён';
}
sound.addEventListener('click', toggleSound);

addEventListener('keydown', event => {
  if (busy || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.code === 'KeyM' && !event.repeat) toggleSound();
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
