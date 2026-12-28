(function () {
  'use strict';

  var canvas = document.getElementById('snakeCanvas');
  var collectedLabel = document.getElementById('snakeCollected');
  var lengthLabel = document.getElementById('snakeLength');
  var dangerLabel = document.getElementById('snakeDanger');
  var statusLabel = document.getElementById('snakeStatus');
  var primaryButton = document.getElementById('snakePrimary');
  var restartButton = document.getElementById('snakeRestart');
  var overlay = document.getElementById('snakeOverlay');
  var overlayTitle = document.getElementById('snakeOverlayTitle');
  var overlayText = document.getElementById('snakeOverlayText');
  var dpadButtons = Array.prototype.slice.call(document.querySelectorAll('[data-dir]'));

  if (!canvas || !primaryButton) return;
  var ctx = canvas.getContext('2d');
  if (!ctx) return;

  var COLS = 35;
  var ROWS = 21;
  var CELL = 32;
  var W = COLS * CELL;
  var H = ROWS * CELL;
  var TAU = Math.PI * 2;

  var BG = '#11161d';
  var GRID = 'rgba(241, 238, 228, 0.07)';
  var PAPER = '#f4f0e5';
  var INK = '#151512';
  var LIME = '#c9f23f';
  var ORANGE = '#ff6b35';
  var BLUE = '#b9e4ef';
  var PINK = '#ffb3c7';
  var YELLOW = '#ffd84d';
  var GOLD = '#e7b83e';
  var RED = '#ff4d3d';
  var DANGER_BG = '#ffd9d2';

  var BG_COLORS = [PAPER, ORANGE, BLUE, LIME, PINK, YELLOW];
  var HAIRS = ['cap', 'fringe', 'side', 'buns', 'none'];
  var KINDS = ['smile', 'wink', 'grin', 'glasses', 'flat', 'calm', 'o', 'tongue', 'happy', 'blush'];
  var HEAD_STYLE = { bg: PAPER, hair: 'cap', kind: 'head' };

  function makeAvatar(index) {
    var i = Math.abs(index) % 23;
    return {
      bg: BG_COLORS[(i * 5 + 1) % BG_COLORS.length],
      hair: HAIRS[(i * 2 + 1) % HAIRS.length],
      kind: KINDS[(i * 3 + 2) % KINDS.length]
    };
  }

  function makeDangerStyle(index) {
    return {
      bg: DANGER_BG,
      hair: HAIRS[Math.abs(index) % HAIRS.length],
      kind: 'alarmed'
    };
  }

  function roundRectPath(x, y, w, h, r) {
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, r);
      return;
    }
    r = Math.min(r, w / 2, h / 2);
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawHair(style) {
    ctx.fillStyle = INK;
    if (style === 'cap') {
      ctx.beginPath();
      ctx.moveTo(7, 23);
      ctx.quadraticCurveTo(32, 2, 57, 23);
      ctx.quadraticCurveTo(48, 14, 32, 14);
      ctx.quadraticCurveTo(16, 14, 7, 23);
      ctx.fill();
    } else if (style === 'fringe') {
      ctx.beginPath();
      ctx.moveTo(8, 23);
      ctx.quadraticCurveTo(30, 4, 56, 21);
      ctx.lineTo(48, 14);
      ctx.quadraticCurveTo(35, 7, 15, 16);
      ctx.closePath();
      ctx.fill();
    } else if (style === 'side') {
      ctx.beginPath();
      ctx.moveTo(9, 24);
      ctx.quadraticCurveTo(15, 6, 38, 8);
      ctx.quadraticCurveTo(30, 13, 24, 25);
      ctx.closePath();
      ctx.fill();
    } else if (style === 'buns') {
      ctx.beginPath();
      ctx.arc(15, 11, 7, 0, TAU);
      ctx.arc(49, 11, 7, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(8, 23);
      ctx.quadraticCurveTo(32, 4, 56, 23);
      ctx.quadraticCurveTo(46, 14, 32, 14);
      ctx.quadraticCurveTo(18, 14, 8, 23);
      ctx.fill();
    }
  }

  function drawEyes(kind) {
    ctx.lineCap = 'round';
    if (kind === 'head') {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(21, 28, 8.5, 0, TAU);
      ctx.arc(43, 28, 8.5, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(21, 24.5, 2.4, 0, TAU);
      ctx.arc(43, 24.5, 2.4, 0, TAU);
      ctx.fill();
    } else if (kind === 'wink') {
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(21, 28, 3.4, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(39, 29);
      ctx.quadraticCurveTo(43, 23, 47, 29);
      ctx.stroke();
    } else if (kind === 'happy') {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(16, 29);
      ctx.quadraticCurveTo(21, 22, 26, 29);
      ctx.moveTo(38, 29);
      ctx.quadraticCurveTo(43, 22, 48, 29);
      ctx.stroke();
    } else if (kind === 'glasses') {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(20, 28, 8, 0, TAU);
      ctx.moveTo(51, 28);
      ctx.arc(44, 28, 8, 0, TAU);
      ctx.moveTo(28, 27);
      ctx.lineTo(36, 27);
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(20, 28, 2.3, 0, TAU);
      ctx.arc(44, 28, 2.3, 0, TAU);
      ctx.fill();
    } else if (kind === 'calm') {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(17, 28);
      ctx.lineTo(25, 28);
      ctx.moveTo(39, 28);
      ctx.lineTo(47, 28);
      ctx.stroke();
    } else if (kind === 'alarmed') {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(21, 27, 7.5, 0, TAU);
      ctx.arc(43, 27, 7.5, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(21, 27, 1.8, 0, TAU);
      ctx.arc(43, 27, 1.8, 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(21, 28, 3.4, 0, TAU);
      ctx.arc(43, 28, 3.4, 0, TAU);
      ctx.fill();
    }
  }

  function drawMouth(kind) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    if (kind === 'head') {
      ctx.beginPath();
      ctx.moveTo(24, 43);
      ctx.quadraticCurveTo(32, 47, 40, 43);
      ctx.stroke();
      ctx.fillStyle = ORANGE;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(30, 45);
      ctx.quadraticCurveTo(33, 58, 36, 45);
      ctx.fill();
      ctx.stroke();
    } else if (kind === 'grin') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(22, 41);
      ctx.quadraticCurveTo(32, 54, 42, 41);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (kind === 'o') {
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(32, 44, 5.5, 0, TAU);
      ctx.fill();
    } else if (kind === 'alarmed') {
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(32, 45, 5.2, 6.8, 0, 0, TAU);
      ctx.fill();
    } else if (kind === 'tongue') {
      ctx.beginPath();
      ctx.moveTo(24, 42);
      ctx.quadraticCurveTo(32, 48, 40, 42);
      ctx.stroke();
      ctx.fillStyle = ORANGE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(31, 46);
      ctx.quadraticCurveTo(32, 55, 36, 46);
      ctx.fill();
      ctx.stroke();
    } else if (kind === 'flat') {
      ctx.beginPath();
      ctx.moveTo(25, 44);
      ctx.lineTo(39, 44);
      ctx.stroke();
    } else if (kind === 'calm') {
      ctx.beginPath();
      ctx.moveTo(26, 44);
      ctx.quadraticCurveTo(32, 47, 38, 44);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(24, 42);
      ctx.quadraticCurveTo(32, 50, 40, 42);
      ctx.stroke();
    }
  }

  function drawFace(style) {
    if (style.hair !== 'none') drawHair(style.hair);
    if (['smile', 'wink', 'blush', 'calm', 'happy'].indexOf(style.kind) !== -1) {
      ctx.fillStyle = PINK;
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      ctx.arc(14, 39, 3.2, 0, TAU);
      ctx.arc(50, 39, 3.2, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    drawEyes(style.kind);
    drawMouth(style.kind);
  }

  function drawTile(px, py, size, style, borderColor, borderWidth) {
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(size / 64, size / 64);

    roundRectPath(0, 0, 64, 64, 13);
    ctx.fillStyle = style.bg;
    ctx.fill();

    ctx.save();
    ctx.clip();
    drawFace(style);
    ctx.restore();

    roundRectPath(0.75, 0.75, 62.5, 62.5, 12.5);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = borderWidth;
    ctx.stroke();
    ctx.restore();
  }

  var snake = [];
  var direction = null;
  var directionQueue = [];
  var collectedAvatars = [];
  var collectedTotal = 0;
  var food = null;
  var foodAvatarIndex = 0;
  var dangers = [];
  var elapsed = 0;
  var snakeAccumulator = 0;
  var dangerAccumulator = 0;
  var lastFrame = 0;
  var rafId = 0;
  var running = false;
  var started = false;
  var paused = false;
  var over = false;
  var stateText = '等待开始';

  var DIRS = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 }
  };
  var DIR_LIST = [DIRS.up, DIRS.down, DIRS.left, DIRS.right];

  function cloneDirection(dir) {
    return { x: dir.x, y: dir.y };
  }

  function directionFromKeyEvent(event) {
    var key = typeof event.key === 'string' ? event.key.toLowerCase() : '';
    switch (key) {
      case 'arrowup':
      case 'up':
      case 'w':
        return DIRS.up;
      case 'arrowdown':
      case 'down':
      case 's':
        return DIRS.down;
      case 'arrowleft':
      case 'left':
      case 'a':
        return DIRS.left;
      case 'arrowright':
      case 'right':
      case 'd':
        return DIRS.right;
      default:
        break;
    }

    switch (event.code) {
      case 'ArrowUp':
      case 'KeyW':
        return DIRS.up;
      case 'ArrowDown':
      case 'KeyS':
        return DIRS.down;
      case 'ArrowLeft':
      case 'KeyA':
        return DIRS.left;
      case 'ArrowRight':
      case 'KeyD':
        return DIRS.right;
      default:
        break;
    }

    switch (event.keyCode || event.which) {
      case 38:
      case 87:
        return DIRS.up;
      case 40:
      case 83:
        return DIRS.down;
      case 37:
      case 65:
        return DIRS.left;
      case 39:
      case 68:
        return DIRS.right;
      default:
        return null;
    }
  }

  function keyOf(x, y) {
    return y * COLS + x;
  }

  function sameCell(a, b) {
    return !!a && !!b && a.x === b.x && a.y === b.y;
  }

  function isFoodCell(x, y) {
    return !!food && food.x === x && food.y === y;
  }

  function isDangerCell(x, y) {
    for (var i = 0; i < dangers.length; i++) {
      if (dangers[i].x === x && dangers[i].y === y) return true;
    }
    return false;
  }

  function findEmptyCell(avoidFood) {
    var occupied = Object.create(null);
    var i;
    for (i = 0; i < snake.length; i++) occupied[keyOf(snake[i].x, snake[i].y)] = true;
    for (i = 0; i < dangers.length; i++) occupied[keyOf(dangers[i].x, dangers[i].y)] = true;
    if (avoidFood && food) occupied[keyOf(food.x, food.y)] = true;

    var free = [];
    for (var y = 0; y < ROWS; y++) {
      for (var x = 0; x < COLS; x++) {
        if (!occupied[keyOf(x, y)]) free.push({ x: x, y: y });
      }
    }
    if (!free.length) return null;
    return free[Math.floor(Math.random() * free.length)];
  }

  function spawnFood() {
    food = findEmptyCell(false);
  }

  function spawnDanger() {
    var pos = findEmptyCell(true);
    if (!pos) return;
    dangers.push({
      x: pos.x,
      y: pos.y,
      dir: cloneDirection(DIR_LIST[Math.floor(Math.random() * DIR_LIST.length)]),
      style: makeDangerStyle(dangers.length + Math.floor(Math.random() * 23))
    });
  }

  function showOverlay(title, text) {
    if (!overlay) return;
    overlayTitle.textContent = title;
    overlayText.textContent = text;
    overlay.hidden = false;
  }

  function hideOverlay() {
    if (overlay) overlay.hidden = true;
  }

  function updateHud() {
    if (collectedLabel) collectedLabel.textContent = Math.min(collectedTotal, 23) + ' / 23';
    if (lengthLabel) lengthLabel.textContent = String(snake.length);
    if (dangerLabel) dangerLabel.textContent = String(dangers.length);
    if (statusLabel) statusLabel.textContent = stateText;
    primaryButton.textContent = over ? '重新开始' : running ? '暂停' : paused ? '继续' : '开始游戏';
  }

  function drawBoard() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = GRID;
    ctx.lineWidth = 1;
    for (var c = 1; c < COLS; c++) {
      var x = c * CELL + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (var r = 1; r < ROWS; r++) {
      var y = r * CELL + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
  }

  function render() {
    drawBoard();

    if (food) {
      drawTile(food.x * CELL, food.y * CELL, CELL, makeAvatar(foodAvatarIndex), GOLD, 4.2);
    }

    for (var d = 0; d < dangers.length; d++) {
      drawTile(
        dangers[d].x * CELL,
        dangers[d].y * CELL,
        CELL,
        dangers[d].style,
        RED,
        4.2
      );
    }

    for (var i = snake.length - 1; i >= 1; i--) {
      var avatar = collectedAvatars[i - 1];
      drawTile(
        snake[i].x * CELL,
        snake[i].y * CELL,
        CELL,
        makeAvatar(avatar === undefined ? 0 : avatar),
        INK,
        3.2
      );
    }

    drawTile(snake[0].x * CELL, snake[0].y * CELL, CELL, HEAD_STYLE, INK, 3.4);
  }

  function resetGame() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    snake = [{ x: Math.floor(COLS / 2), y: Math.floor(ROWS / 2) }];
    direction = null;
    directionQueue = [];
    collectedAvatars = [];
    collectedTotal = 0;
    food = null;
    foodAvatarIndex = 0;
    dangers = [];
    elapsed = 0;
    snakeAccumulator = 0;
    dangerAccumulator = 0;
    lastFrame = 0;
    running = false;
    started = false;
    paused = false;
    over = false;
    stateText = '等待开始';
    spawnFood();
    spawnDanger();
    hideOverlay();
    showOverlay('按方向键开始', '点按或按方向键开始 · 滑动棋盘转向 · P 暂停 · R 重开');
    updateHud();
    render();
  }

  function startGame(initialDirection) {
    if (over) return;
    if (!started) {
      started = true;
      running = true;
      paused = false;
      direction = cloneDirection(initialDirection || DIRS.right);
      directionQueue = [];
      elapsed = 0;
      snakeAccumulator = 0;
      dangerAccumulator = 0;
      lastFrame = performance.now();
      stateText = '运行中';
      hideOverlay();
      updateHud();
      rafId = requestAnimationFrame(frame);
    }
  }

  function pauseGame() {
    if (!running) return;
    running = false;
    paused = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    stateText = '已暂停';
    showOverlay('已暂停', '按 P、方向键或点「继续」回到游戏');
    updateHud();
  }

  function resumeGame() {
    if (!paused || over) return;
    paused = false;
    running = true;
    stateText = '运行中';
    hideOverlay();
    lastFrame = performance.now();
    snakeAccumulator = 0;
    dangerAccumulator = 0;
    updateHud();
    rafId = requestAnimationFrame(frame);
  }

  function gameOver(reason) {
    if (over) return;
    over = true;
    running = false;
    paused = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    stateText = 'GAME OVER';
    showOverlay('GAME OVER', reason + ' · 按 R 或点「重新开始」');
    updateHud();
  }

  function restartGame() {
    resetGame();
    startGame(DIRS.right);
  }

  function setDirection(dir) {
    if (over || !dir) return;
    if (!started) {
      startGame(dir);
      return;
    }
    var base = directionQueue.length ? directionQueue[directionQueue.length - 1] : direction;
    var sameDirection = base && base.x === dir.x && base.y === dir.y;
    var oppositeDirection = base && base.x === -dir.x && base.y === -dir.y;
    if (paused) {
      if (!sameDirection && !oppositeDirection && directionQueue.length < 2) {
        directionQueue.push(cloneDirection(dir));
      }
      resumeGame();
      return;
    }
    if (sameDirection || oppositeDirection) return;
    if (!running) return;
    if (directionQueue.length >= 2) return;
    directionQueue.push(cloneDirection(dir));
  }

  function stepSnake() {
    if (!running || over) return;
    if (directionQueue.length) {
      direction = directionQueue.shift();
    }
    if (!direction) return;

    var head = snake[0];
    var nx = head.x + direction.x;
    var ny = head.y + direction.y;
    if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) {
      gameOver('撞到了边界');
      return;
    }

    var eating = food && food.x === nx && food.y === ny;
    var checkLength = eating ? snake.length : snake.length - 1;
    for (var i = 0; i < checkLength; i++) {
      if (snake[i].x === nx && snake[i].y === ny) {
        gameOver('撞到了自己');
        return;
      }
    }
    if (isDangerCell(nx, ny)) {
      gameOver('撞上了危险方块');
      return;
    }

    snake.unshift({ x: nx, y: ny });
    if (!eating) {
      snake.pop();
      return;
    }

    collectedAvatars.push(foodAvatarIndex);
    collectedTotal += 1;
    foodAvatarIndex = collectedTotal < 23 ? collectedTotal : Math.floor(Math.random() * 23);
    food = null;
    spawnFood();
  }

  function stepDangers() {
    for (var i = 0; i < dangers.length && running && !over; i++) {
      var d = dangers[i];
      if (Math.random() < 0.18) {
        d.dir = cloneDirection(DIR_LIST[Math.floor(Math.random() * DIR_LIST.length)]);
      }
      var dx = d.dir.x;
      var dy = d.dir.y;
      var nx = d.x + dx;
      var ny = d.y + dy;
      if (nx < 0 || nx >= COLS) {
        dx = -dx;
        nx = d.x + dx;
      }
      if (ny < 0 || ny >= ROWS) {
        dy = -dy;
        ny = d.y + dy;
      }
      d.dir = { x: dx, y: dy };
      d.x = nx;
      d.y = ny;
      if (sameCell(d, snake[0])) {
        gameOver('撞上了危险方块');
        return;
      }
    }
  }

  function frame(now) {
    if (!running || paused || over) return;
    var dt = Math.min(now - lastFrame, 80);
    if (!isFinite(dt) || dt < 0) dt = 16;
    lastFrame = now;
    elapsed += dt;
    snakeAccumulator += dt;
    dangerAccumulator += dt;

    var changed = false;
    var snakeInterval = 155;
    while (snakeAccumulator >= snakeInterval && running && !over) {
      snakeAccumulator -= snakeInterval;
      stepSnake();
      changed = true;
    }

    if (running && !over) {
      var targetDangers = 1 + Math.floor(elapsed / 9000);
      while (dangers.length < targetDangers) {
        spawnDanger();
        changed = true;
      }

      var dangerInterval = Math.max(130, 380 - elapsed * 0.013);
      while (dangerAccumulator >= dangerInterval && running && !over) {
        dangerAccumulator -= dangerInterval;
        stepDangers();
        changed = true;
      }
    }

    if (changed) {
      render();
      updateHud();
    }
    if (running && !over) rafId = requestAnimationFrame(frame);
    else rafId = 0;
  }

  primaryButton.addEventListener('click', function () {
    if (over) {
      restartGame();
    } else if (running) {
      pauseGame();
    } else if (paused) {
      resumeGame();
    } else {
      startGame(DIRS.right);
    }
  });

  if (restartButton) restartButton.addEventListener('click', resetGame);

  if (overlay) {
    overlay.addEventListener('click', function () {
      if (over) {
        restartGame();
      } else if (paused) {
        resumeGame();
      } else if (!running && !started) {
        startGame(DIRS.right);
      }
    });
  }

  var swipeStart = null;
  if (overlay) {
    overlay.parentElement.addEventListener('touchstart', function (event) {
      if (event.touches.length !== 1) return;
      swipeStart = { x: event.touches[0].clientX, y: event.touches[0].clientY };
    }, { passive: true });

    overlay.parentElement.addEventListener('touchend', function (event) {
      if (!swipeStart || !event.changedTouches.length) return;
      var touch = event.changedTouches[0];
      var dx = touch.clientX - swipeStart.x;
      var dy = touch.clientY - swipeStart.y;
      swipeStart = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      if (Math.abs(dx) > Math.abs(dy)) {
        setDirection(dx > 0 ? DIRS.right : DIRS.left);
      } else {
        setDirection(dy > 0 ? DIRS.down : DIRS.up);
      }
    }, { passive: true });
  }

  dpadButtons.forEach(function (button) {
    button.addEventListener('click', function () {
      setDirection(DIRS[button.dataset.dir]);
    });
  });

  document.addEventListener('keydown', function (event) {
    var target = event.target;
    if (target && target.closest && target.closest('input, textarea, select')) return;
    var key = typeof event.key === 'string' ? event.key.toLowerCase() : '';
    var keyCode = event.keyCode || event.which;
    var dir = directionFromKeyEvent(event);
    if (dir) {
      event.preventDefault();
      // 长按方向键会产生 repeat 事件；它只是系统重复，不是新的转向意图。
      if (!event.repeat) setDirection(dir);
      return;
    }
    if (key === 'p' || event.code === 'KeyP' || keyCode === 80) {
      event.preventDefault();
      if (event.repeat) return;
      if (running) pauseGame();
      else if (paused) resumeGame();
      return;
    }
    if (key === 'r' || event.code === 'KeyR' || keyCode === 82) {
      event.preventDefault();
      if (event.repeat) return;
      restartGame();
    }
  });

  resetGame();
})();
