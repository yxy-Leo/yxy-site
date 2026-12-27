(function () {
  'use strict';

  var video = document.getElementById('wallpaperVideo');
  var stage = document.getElementById('wallpaperStage');
  var toggle = document.getElementById('wallpaperToggle');
  var replay = document.getElementById('wallpaperReplay');
  var fullButton = document.getElementById('wallpaperFull');
  var status = document.getElementById('wallpaperStatus');
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var started = false;

  if (!video || !toggle || !stage) return;

  function setStatus(text) {
    if (status) status.textContent = text;
  }

  function sync() {
    var paused = video.paused;
    toggle.textContent = paused ? '播放' : '暂停';
    toggle.setAttribute('aria-label', paused ? '播放壁纸' : '暂停壁纸');
    var isFull = document.fullscreenElement === stage;
    if (fullButton) fullButton.textContent = isFull ? '退出全屏' : '全屏';
  }

  function play() {
    if (reducedMotion.matches) {
      setStatus('系统开启了“减少动态效果”，请手动点击播放。');
      return;
    }
    var promise = video.play();
    if (promise && promise.catch) {
      promise.catch(function () {
        setStatus('浏览器阻止了自动播放，点击「播放」即可开始。');
      });
    }
  }

  function togglePlay() {
    if (video.paused) {
      video.play().catch(function () {});
    } else {
      video.pause();
    }
  }

  video.addEventListener('play', sync);
  video.addEventListener('pause', sync);
  video.addEventListener('error', function () {
    setStatus('视频加载失败，请稍后再试。');
  });

  toggle.addEventListener('click', togglePlay);
  stage.addEventListener('click', togglePlay);

  if (replay) {
    replay.addEventListener('click', function () {
      video.currentTime = 0;
      var promise = video.play();
      if (promise && promise.catch) promise.catch(function () {});
    });
  }

  if (fullButton) {
    fullButton.addEventListener('click', function () {
      if (document.fullscreenElement === stage) {
        document.exitFullscreen().catch(function () {});
      } else if (stage.requestFullscreen) {
        stage.requestFullscreen().catch(function () {});
      } else {
        setStatus('当前浏览器不支持全屏播放。');
      }
    });
  }

  document.addEventListener('fullscreenchange', sync);

  // Start as soon as the page has loaded, unless the visitor prefers reduced motion.
  if (!reducedMotion.matches) {
    if (video.readyState >= 2) {
      play();
    } else {
      video.addEventListener('loadeddata', function () {
        if (!started) {
          started = true;
          play();
        }
      }, { once: true });
    }
  } else {
    setStatus('系统开启了“减少动态效果”，视频默认暂停。点击「播放」可以开始。');
  }

  sync();
})();
