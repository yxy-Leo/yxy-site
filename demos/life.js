(function () {
  'use strict';

  var canvas = document.getElementById('lifeCanvas');
  var toggleButton = document.getElementById('lifeToggle');
  var stepButton = document.getElementById('lifeStep');
  var randomButton = document.getElementById('lifeRandom');
  var clearButton = document.getElementById('lifeClear');
  var wrapInput = document.getElementById('lifeWrap');
  var speedInput = document.getElementById('lifeSpeed');
  var speedOut = document.getElementById('lifeSpeedOut');
  var genLabel = document.getElementById('lifeGen');
  var liveLabel = document.getElementById('lifeLive');
  var stateLabel = document.getElementById('lifeState');

  if (!canvas || !toggleButton) return;
  var ctx = canvas.getContext('2d');
  if (!ctx) return;

  var COLS = 30;
  var ROWS = 18;
  var CELL = 24;
  var width = COLS * CELL;
  var height = ROWS * CELL;
  var board = new Uint8Array(COLS * ROWS);
  var oldBoard = null;
  var generation = 0;
  var running = false;
  var timer = 0;
  var wrap = false;
  var speed = 8;
  var stateText = '暂停';

  var COLOR_BOARD = '#11161d';
  var COLOR_GRID = 'rgba(241, 238, 228, 0.07)';
  var COLOR_LIVE = '#c9f23f';
  var COLOR_LIVE_EDGE = '#e9ff93';

  canvas.width = width;
  canvas.height = height;

  function indexOf(row, col) {
    return row * COLS + col;
  }

  function randomizeBoard() {
    for (var i = 0; i < board.length; i++) {
      board[i] = Math.random() < 0.5 ? 1 : 0;
    }
    oldBoard = null;
    generation = 0;
  }

  function liveCount() {
    var count = 0;
    for (var i = 0; i < board.length; i++) count += board[i];
    return count;
  }

  function neighborCount(row, col, grid) {
    var total = 0;
    var positions = [
      [row - 1, col],
      [row + 1, col],
      [row, col - 1],
      [row, col + 1]
    ];
    for (var i = 0; i < positions.length; i++) {
      var r = positions[i][0];
      var c = positions[i][1];
      if (wrap) {
        r = (r + ROWS) % ROWS;
        c = (c + COLS) % COLS;
      } else if (r < 0 || r >= ROWS || c < 0 || c >= COLS) {
        continue;
      }
      total += grid[indexOf(r, c)];
    }
    return total;
  }

  function sameBoard(a, b) {
    if (!a || !b) return false;
    for (var i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }

  function nextBoard() {
    var next = new Uint8Array(board.length);
    for (var row = 0; row < ROWS; row++) {
      for (var col = 0; col < COLS; col++) {
        var idx = indexOf(row, col);
        var neighbors = neighborCount(row, col, board);
        next[idx] = (board[idx] && (neighbors === 2 || neighbors === 3)) || (!board[idx] && neighbors === 3) ? 1 : 0;
      }
    }
    return next;
  }

  function roundRect(x, y, w, h, radius) {
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, radius);
    } else {
      ctx.rect(x, y, w, h);
    }
  }

  function render() {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = COLOR_BOARD;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = COLOR_GRID;
    ctx.lineWidth = 1;
    for (var c = 1; c < COLS; c++) {
      var x = c * CELL + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (var r = 1; r < ROWS; r++) {
      var y = r * CELL + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    for (var row = 0; row < ROWS; row++) {
      for (var col = 0; col < COLS; col++) {
        if (!board[indexOf(row, col)]) continue;
        var px = col * CELL + 3;
        var py = row * CELL + 3;
        var size = CELL - 6;
        ctx.fillStyle = COLOR_LIVE;
        roundRect(px, py, size, size, 5);
        ctx.fill();
        ctx.strokeStyle = COLOR_LIVE_EDGE;
        ctx.lineWidth = 1;
        roundRect(px + 0.5, py + 0.5, size - 1, size - 1, 5);
        ctx.stroke();
      }
    }
  }

  function updateHud() {
    if (genLabel) genLabel.textContent = String(generation);
    if (liveLabel) liveLabel.textContent = String(liveCount());
    if (stateLabel) stateLabel.textContent = stateText;
    if (toggleButton) toggleButton.textContent = running ? '暂停演化' : '开始演化';
  }

  function stop(message) {
    running = false;
    if (timer) {
      clearInterval(timer);
      timer = 0;
    }
    if (message) stateText = message;
    updateHud();
  }

  function step() {
    var next = nextBoard();
    var period = 0;
    if (sameBoard(next, board)) period = 1;
    else if (sameBoard(next, oldBoard)) period = 2;
    oldBoard = board;
    board = next;
    generation += 1;

    if (period > 0) {
      stateText = '周期 ' + period;
      stop();
    } else {
      stateText = running ? '运行中' : '暂停';
    }
    render();
    updateHud();
    return period;
  }

  function tick() {
    if (!running) return;
    var period = step();
    if (period > 0) stop('周期 ' + period);
  }

  function start() {
    if (running) return;
    running = true;
    stateText = '运行中';
    timer = window.setInterval(tick, 1000 / speed);
    updateHud();
  }

  function resetRandom() {
    stop();
    randomizeBoard();
    stateText = '已重置';
    render();
    updateHud();
  }

  function clearBoard() {
    stop();
    board = new Uint8Array(COLS * ROWS);
    oldBoard = null;
    generation = 0;
    stateText = '已清空';
    render();
    updateHud();
  }

  toggleButton.addEventListener('click', function () {
    if (running) {
      stop('暂停');
    } else {
      start();
    }
  });

  if (stepButton) {
    stepButton.addEventListener('click', function () {
      stop('暂停');
      step();
    });
  }

  if (randomButton) randomButton.addEventListener('click', resetRandom);
  if (clearButton) clearButton.addEventListener('click', clearBoard);

  if (wrapInput) {
    wrapInput.addEventListener('change', function () {
      wrap = wrapInput.checked;
      oldBoard = null;
    });
  }

  if (speedInput) {
    speedInput.addEventListener('input', function () {
      speed = Number(speedInput.value);
      if (speedOut) speedOut.textContent = speed + ' 代/秒';
      if (running) {
        clearInterval(timer);
        timer = window.setInterval(tick, 1000 / speed);
      }
    });
  }

  randomizeBoard();
  render();
  updateHud();
})();
