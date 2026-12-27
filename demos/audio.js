(function () {
  'use strict';

  var audio = document.getElementById('audio');
  var playButton = document.getElementById('audioPlay');
  var restartButton = document.getElementById('audioRestart');
  var progress = document.getElementById('audioProgress');
  var currentLabel = document.getElementById('audioCurrent');
  var durationLabel = document.getElementById('audioDuration');
  var statusLabel = document.getElementById('audioStatus');
  var modeButtons = Array.prototype.slice.call(document.querySelectorAll('[data-audio-mode]'));
  var zhVolume = document.getElementById('zhVolume');
  var enVolume = document.getElementById('enVolume');

  if (!audio || !playButton) return;

  var context = null;
  var source = null;
  var splitter = null;
  var leftGain = null;
  var rightGain = null;
  var merger = null;
  var mode = 'both';
  var graphReady = false;
  var fallbackMode = false;

  function formatTime(seconds) {
    if (!isFinite(seconds) || seconds < 0) return '0:00';
    var whole = Math.floor(seconds);
    var minutes = Math.floor(whole / 60);
    var rest = whole % 60;
    return minutes + ':' + (rest < 10 ? '0' : '') + rest;
  }

  function setStatus(text) {
    if (statusLabel) statusLabel.textContent = text;
  }

  function setPlayLabel(isPlaying) {
    playButton.textContent = isPlaying ? '❚❚' : '▶';
    playButton.setAttribute('aria-label', isPlaying ? '暂停' : '播放');
  }

  function setMode(nextMode) {
    mode = nextMode;
    modeButtons.forEach(function (button) {
      button.setAttribute('aria-pressed', button.dataset.audioMode === nextMode ? 'true' : 'false');
    });
    routeGains();
  }

  function applyGains() {
    if (leftGain && zhVolume) leftGain.gain.value = Number(zhVolume.value) / 100;
    if (rightGain && enVolume) rightGain.gain.value = Number(enVolume.value) / 100;
  }

  function routeGains() {
    if (!leftGain || !rightGain || !merger) return;
    try { leftGain.disconnect(); } catch (error) {}
    try { rightGain.disconnect(); } catch (error) {}

    if (mode === 'zh') {
      leftGain.connect(merger, 0, 0);
      leftGain.connect(merger, 0, 1);
    } else if (mode === 'en') {
      rightGain.connect(merger, 0, 0);
      rightGain.connect(merger, 0, 1);
    } else {
      leftGain.connect(merger, 0, 0);
      rightGain.connect(merger, 0, 1);
    }
  }

  function fallbackToNative() {
    fallbackMode = true;
    audio.hidden = false;
    audio.controls = true;
    audio.classList.add('audio-native');
    setStatus('浏览器不支持分声道控制，已切换为原生播放器');
  }

  function setupGraph() {
    if (graphReady || fallbackMode) return graphReady;
    var AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      fallbackToNative();
      return false;
    }

    try {
      context = new AudioContextClass();
      source = context.createMediaElementSource(audio);
      splitter = context.createChannelSplitter(2);
      leftGain = context.createGain();
      rightGain = context.createGain();
      merger = context.createChannelMerger(2);

      source.connect(splitter);
      splitter.connect(leftGain, 0);
      splitter.connect(rightGain, 1);
      merger.connect(context.destination);
      applyGains();
      routeGains();
      graphReady = true;
      return true;
    } catch (error) {
      graphReady = false;
      fallbackToNative();
      return false;
    }
  }

  async function togglePlay() {
    if (!graphReady && !fallbackMode) setupGraph();
    if (context && context.state === 'suspended') {
      try { await context.resume(); } catch (error) {}
    }
    if (audio.paused || audio.ended) {
      if (audio.ended) audio.currentTime = 0;
      try {
        await audio.play();
      } catch (error) {
        setStatus('播放失败，请检查音频文件');
      }
    } else {
      audio.pause();
    }
  }

  async function restart() {
    audio.currentTime = 0;
    updateProgress();
    if (audio.paused) await togglePlay();
  }

  function updateProgress() {
    var duration = audio.duration;
    if (!isFinite(duration) || duration <= 0) return;
    if (!progress.matches(':active')) {
      progress.value = String(Math.round((audio.currentTime / duration) * 1000));
    }
    if (currentLabel) currentLabel.textContent = formatTime(audio.currentTime);
  }

  audio.addEventListener('loadedmetadata', function () {
    if (durationLabel) durationLabel.textContent = formatTime(audio.duration);
    updateProgress();
    if (statusLabel && statusLabel.textContent === '示例音频') setStatus('准备就绪');
  });

  audio.addEventListener('durationchange', function () {
    if (durationLabel) durationLabel.textContent = formatTime(audio.duration);
  });

  audio.addEventListener('timeupdate', updateProgress);
  audio.addEventListener('play', function () {
    setPlayLabel(true);
    setStatus('正在播放');
  });
  audio.addEventListener('pause', function () {
    setPlayLabel(false);
    if (!audio.ended) setStatus('已暂停');
  });
  audio.addEventListener('ended', function () {
    setPlayLabel(false);
    setStatus('播放结束');
  });
  audio.addEventListener('error', function () {
    setStatus('音频加载失败');
  });

  playButton.addEventListener('click', togglePlay);
  if (restartButton) restartButton.addEventListener('click', restart);

  if (progress) {
    progress.addEventListener('input', function () {
      if (!isFinite(audio.duration)) return;
      audio.currentTime = (Number(progress.value) / 1000) * audio.duration;
      if (currentLabel) currentLabel.textContent = formatTime(audio.currentTime);
    });
  }

  modeButtons.forEach(function (button) {
    button.addEventListener('click', function () {
      setMode(button.dataset.audioMode);
    });
  });

  function bindVolume(input) {
    if (!input) return;
    input.addEventListener('input', applyGains);
  }

  bindVolume(zhVolume);
  bindVolume(enVolume);

  document.addEventListener('keydown', function (event) {
    var target = event.target;
    if (target && target.closest && target.closest('input, button, textarea, select')) return;
    if (event.code === 'Space') {
      event.preventDefault();
      togglePlay();
    }
  });

  setMode(mode);
  setPlayLabel(false);
  if (durationLabel) durationLabel.textContent = formatTime(audio.duration);
})();
