// Simple, solid Tetris implementation (10x20). No libs.
const COLS = 10, ROWS = 20, SIZE = 30; // canvas pixels per cell
const board = document.getElementById('board');
const nextCanvas = document.getElementById('next');
const ctx = board.getContext('2d');
const nctx = nextCanvas.getContext('2d');

ctx.scale(1,1);
nctx.scale(1,1);

const COLORS = {
  I: '#6ee7f9', O: '#fde047', T: '#a78bfa', S: '#34d399',
  Z: '#fb7185', J: '#60a5fa', L: '#fbbf24'
};

const SHAPES = {
  I: [[1,1,1,1]],
  O: [[1,1],[1,1]],
  T: [[1,1,1],[0,1,0]],
  S: [[0,1,1],[1,1,0]],
  Z: [[1,1,0],[0,1,1]],
  J: [[1,1,1],[0,0,1]],
  L: [[1,1,1],[1,0,0]]
};

const PIECES = Object.keys(SHAPES);

let grid, bag, current, nextPiece, score, lines, level, dropCounter, dropInterval, lastTime, paused, running;

function emptyGrid() {
  return Array.from({length: ROWS}, () => Array(COLS).fill(null));
}

function newBag() {
  const b = [...PIECES];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i+1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

function spawn() {
  if (!bag.length) bag = newBag();
  const type = nextPiece ?? bag.pop();
  if (nextPiece == null) nextPiece = bag.pop();
  else nextPiece = bag.pop() ?? (bag = newBag(), bag.pop());
  current = {
    type,
    shape: SHAPES[type].map(r => [...r]),
    x: Math.floor((COLS - SHAPES[type][0].length)/2),
    y: -getHeight(SHAPES[type]),
    color: COLORS[type]
  };
  if (collides(grid, current)) {
    running = false;
    updateUI();
    alert('Game Over');
  }
  drawNext();
}

function getHeight(shape) { return shape.length; }
function getWidth(shape) { return shape[0].length; }

function rotate(matrix, dir=1) {
  const m = matrix.map(r => [...r]);
  // transpose
  for (let y=0; y<m.length; y++) for (let x=0; x<y; x++) [m[x][y], m[y][x]] = [m[y][x], m[x][y]];
  // reverse rows or columns
  if (dir > 0) m.forEach(row => row.reverse()); else m.reverse();
  return m;
}

function collides(g, piece) {
  const {shape, x: px, y: py} = piece;
  for (let y=0; y<shape.length; y++) {
    for (let x=0; x<shape[y].length; x++) {
      if (!shape[y][x]) continue;
      const X = px + x, Y = py + y;
      if (Y >= ROWS || X < 0 || X >= COLS) return true;
      if (Y >= 0 && g[Y][X]) return true;
    }
  }
  return false;
}

function merge(g, piece) {
  piece.shape.forEach((row, y) => {
    row.forEach((v, x) => {
      if (v && piece.y + y >= 0) g[piece.y + y][piece.x + x] = piece.color;
    });
  });
}

function sweep() {
  let cleared = 0;
  for (let y = ROWS-1; y >= 0; ) {
    if (grid[y].every(v => v)) {
      grid.splice(y, 1);
      grid.unshift(Array(COLS).fill(null));
      cleared++;
    } else y--;
  }
  if (cleared) {
    // basic scoring: 1=100, 2=300, 3=500, 4=800
    const table = [0,100,300,500,800];
    score += table[cleared] * (level);
    lines += cleared;
    level = 1 + Math.floor(lines / 10);
    dropInterval = Math.max(80, 1000 - (level-1)*80);
  }
}

function drawCell(x, y, color, context=ctx, cellSize=SIZE) {
  context.fillStyle = color ?? '#0a0d1f';
  context.fillRect(x*cellSize, y*cellSize, cellSize, cellSize);
  if (color) {
    context.strokeStyle = 'rgba(255,255,255,.15)';
    context.strokeRect(x*cellSize+0.5, y*cellSize+0.5, cellSize-1, cellSize-1);
  }
}

function draw() {
  // board
  ctx.clearRect(0,0,board.width, board.height);
  grid.forEach((row, y) => row.forEach((c, x) => c && drawCell(x,y,c)));
  // ghost
  const ghost = {...current, y: current.y};
  while (!collides(grid, {...ghost, y: ghost.y+1})) ghost.y++;
  ghost.shape.forEach((row, y) => row.forEach((v, x) => {
    if (v && ghost.y + y >= 0) drawCell(ghost.x + x, ghost.y + y, 'rgba(255,255,255,.1)');
  }));
  // piece
  current.shape.forEach((row, y) => row.forEach((v, x) => {
    if (v && current.y + y >= 0) drawCell(current.x + x, current.y + y, current.color);
  }));
}

function drawNext() {
  nctx.clearRect(0,0,nextCanvas.width,nextCanvas.height);
  const s = SHAPES[nextPiece];
  const cell = 24;
  const offsetX = Math.floor((nextCanvas.width/cell - getWidth(s))/2);
  const offsetY = Math.floor((nextCanvas.height/cell - getHeight(s))/2);
  s.forEach((row, y)=>row.forEach((v, x)=>{
    if (v) drawCell(offsetX+x, offsetY+y, COLORS[nextPiece], nctx, cell);
  }));
}

function updateUI() {
  document.getElementById('score').textContent = score;
  document.getElementById('lines').textContent = lines;
  document.getElementById('level').textContent = level;
}

function drop() {
  if (!running || paused) return;
  const moved = tryMove(0,1);
  if (!moved) {
    merge(grid, current);
    sweep();
    updateUI();
    spawn();
  }
  draw();
}

function tryMove(dx, dy) {
  const test = {...current, x: current.x + dx, y: current.y + dy};
  if (!collides(grid, test)) { current = test; return true; }
  return false;
}

function hardDrop() {
  while (tryMove(0,1)) {}
  merge(grid, current);
  sweep();
  updateUI();
  spawn();
  draw();
}

function tryRotate(dir) {
  const rotated = rotate(current.shape, dir);
  const test = {...current, shape: rotated};
  // simple wall kick attempts
  const kicks = [0, -1, 1, -2, 2];
  for (const k of kicks) {
    const kicked = {...test, x: current.x + k};
    if (!collides(grid, kicked)) { current = kicked; return; }
  }
}

function loop(time = 0) {
  if (!running) return;
  const delta = time - lastTime;
  lastTime = time;
  if (!paused) {
    dropCounter += delta;
    if (dropCounter >= dropInterval) {
      dropCounter = 0;
      drop();
    }
  }
  requestAnimationFrame(loop);
}

function startGame() {
  grid = emptyGrid();
  bag = newBag();
  score = 0; lines = 0; level = 1;
  dropCounter = 0; dropInterval = 1000; lastTime = 0;
  paused = false; running = true;
  nextPiece = null;
  spawn();
  updateUI();
  draw();
  requestAnimationFrame(loop);
}

// Inputs
document.addEventListener('keydown', (e) => {
  if (!running || paused) return;
  if (e.code === 'ArrowLeft') tryMove(-1,0);
  else if (e.code === 'ArrowRight') tryMove(1,0);
  else if (e.code === 'ArrowDown') tryMove(0,1);
  else if (e.code === 'ArrowUp') tryRotate(1);
  else if (e.code === 'Space') hardDrop();
  draw();
});

document.getElementById('start').onclick = () => { if (!running) startGame(); };
document.getElementById('pause').onclick = () => { if (!running) return; paused = !paused; };
document.getElementById('reset').onclick = () => { running = false; startGame(); };

// Size canvas from constants
board.width = COLS * SIZE;
board.height = ROWS * SIZE;
startGame();
