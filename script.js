'use strict';

/* ==========================================================================
   Site configuration
   --------------------------------------------------------------------------
   联系入口在这里配置；留空的项目会自动隐藏。
   ========================================================================== */

const SITE_CONFIG = {
  email: 'yangxinyu20070912@qq.com',
  github: 'https://github.com/yxy-Leo',
  wechat: ''
};

/* ==========================================================================
   Project notes
   ========================================================================== */

const PROJECTS = {
  audio: {
    kicker: '01 / 双语音频播放器',
    title: '把一段英文音频，变成可以跟读的双语素材。',
    summary: '这是为了一个很小的问题做的：练习英语精听时，总在「听不清」和「找不到对应中文」之间来回切换。于是，我把它做成了一个单文件分发的桌面工具。',
    points: [
      '用本地 Whisper 识别英文音频',
      '生成中文翻译，并合成左右声道的双语音频',
      '支持跟读与句末两种模式，可调节中文滞后时间',
      '导出 WAV / MP3 和双语 SRT 字幕',
      '提供命令行批处理模式，方便一次处理多段音频'
    ],
    tags: ['C#', 'WinForms', 'Whisper', '双语 TTS', 'SRT'],
    demo: 'demos/audio.html'
  },
  wallpaper: {
    kicker: '02 / 林间光灵 · 动态壁纸',
    title: '给桌面种一片会呼吸的森林。',
    summary: '这是一次关于「循环」和「氛围」的练习：把 16 秒的画面做成没有接缝的循环，让光、影子和一只黑猫都有各自的节奏。',
    points: [
      '1920 × 1080、30fps、16 秒无缝循环',
      '白色光灵漂浮，萤火与叶影轻轻明灭',
      '黑猫藏在草丛里，会缓慢眨眼',
      '作为动态壁纸播放，不修改系统的静态壁纸文件'
    ],
    tags: ['2D 动画', 'Electron', '无缝循环', '1920×1080'],
    demo: 'demos/wallpaper.html'
  },
  life: {
    kicker: '03 / 生命游戏',
    title: '在一百乘一百的培养皿里，让细胞自己长出秩序。',
    summary: '这是 C 语言课程里的一次作业。我把它当成一个小实验：在最多 100 × 100 的棋盘上随机播下约一半活细胞，然后按规则一代代演化。除了基础要求，还顺手做了环绕边界、逐代可视化和周期检测。',
    points: [
      '支持 1–100 行/列、0–1000 代的演化',
      '每个格子只统计上下左右四个邻居：活细胞有 2 或 3 个邻居时存活，死细胞有 3 个邻居时出生',
      '用两块缓冲区保存上下两代，避免原地更新污染规则',
      '宏开关 WRAP：开启后边界外的邻居从另一侧绕回来',
      '宏开关 VISUAL：开启后清屏逐代刷新，每代暂停 100ms',
      '自动检测周期为 1 或 2 的稳定状态，并记录到达稳定态的代数',
      'Windows 使用 Sleep、POSIX 使用 usleep，做了跨平台处理',
      '已知取舍：逐代可视化与周期检测目前不能同时开启，下一版想把它们拆成独立开关'
    ],
    tags: ['C 语言', '细胞自动机', '四邻域', '周期检测'],
    demo: 'demos/life.html'
  },
  snake: {
    kicker: '04 / 贪吃蛇 · 同学头像版',
    title: '把 23 位同学的头像，塞进一只贪吃蛇。',
    summary: '想做一个只属于班里的桌面小游戏：一开始，蛇只有「白眼吐舌头」那一个方块；吃掉金色边框的同学头像后，他的脸就会接到蛇尾上。红色边框的危险方块会越飞越快，所以每一口都吃得提心吊胆。',
    points: [
      '全屏 Windows 小游戏，23 张同学头像直接打包进 exe，双击就能运行',
      '金色边框的食物是同学头像，吃掉后接到蛇尾；红色边框是危险方块，碰到直接 GAME OVER',
      '时间越久，危险方块越多、移动越快',
      '23 位同学按固定顺序依次出现，全部出现后才开始随机重复',
      '方向键移动，P 暂停 / 继续，R 重开，ESC 退出',
      'Windows 10 及以上，未签名程序；系统提示时点「更多信息 → 仍要运行」'
    ],
    tags: ['23 位同学头像', '全屏游戏', '动态难度', 'Windows 10+'],
    demo: 'demos/snake.html'
  },
  creview: {
    kicker: '05 / C语言复习平台',
    title: '把 700 道真题，变成一个随时能打开的复习平台。',
    summary: '期末复习时，真题散落在好几份 PDF 和扫描件里，想刷几道题都要翻半天。我把它们整理成结构化题库，做了一个零依赖、离线可用的纯前端复习平台：不用安装、不用后端，打开网页就能刷题。',
    points: [
      '内置 700 道题：2020–2025 历年期末真题、2026 版模拟题和两份补充选择题库',
      '六种题型板块专练：单选、多选、填空、读程序、程序填空、流程图，即时判分并给出解析',
      '流程图板块：读流程图自动判分，画流程图对照 SVG 参考图自评',
      '全卷模拟按笔试题型自动组卷：单选 10×2 + 多选 5×2 + 填空 4×4 + 读程序 4×6 + 程序填空 3×6 + 流程图 2×6 = 100 分，120 分钟，含倒计时、答题卡和逐题解析',
      '答错自动进错题本，可单题重做或全部重做，答对后自动移出',
      '学习统计：各板块正确率与全卷历史成绩',
      '题库管理：查看全部题目、导入 / 导出 JSON、下载导入模板',
      '纯前端零依赖，双击 index.html 就能离线使用，也可以部署到任意静态托管'
    ],
    tags: ['700 道真题', '纯前端', '离线可用', '错题本'],
    demo: 'https://yxy-leo.github.io/c-review-platform/'
  }
};

/* ==========================================================================
   Helpers
   ========================================================================== */

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
const isChineseTime = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23'
});

let toastTimer = 0;

function showToast(message) {
  const toast = $('#toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 2600);
}

/* ==========================================================================
   Theme
   ========================================================================== */

function initTheme() {
  const root = document.documentElement;
  const button = $('#themeToggle');
  const themeMeta = $('meta[name="theme-color"]');

  function syncTheme() {
    const isDark = root.dataset.theme === 'dark';
    if (button) {
      button.setAttribute('aria-label', isDark ? '切换到浅色模式' : '切换到深色模式');
      button.setAttribute('title', isDark ? '切换到浅色模式' : '切换到深色模式');
    }
    if (themeMeta) themeMeta.setAttribute('content', isDark ? '#0e0e0c' : '#f1eee4');
  }

  syncTheme();

  if (button) {
    button.addEventListener('click', () => {
      root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem('yxy-theme', root.dataset.theme);
      } catch (error) {
        /* localStorage 不可用时，主题切换依然生效。 */
      }
      syncTheme();
    });
  }
}

/* ==========================================================================
   Contact details
   ========================================================================== */

function initContact() {
  const email = (SITE_CONFIG.email || '').trim();

  if (email) {
    $$('[data-contact-email]').forEach((element) => {
      element.hidden = false;
    });
    $$('[data-email]').forEach((element) => {
      element.dataset.email = email;
    });
    $$('[data-email-text]').forEach((element) => {
      element.textContent = email;
    });
    const emailButton = $('#emailButton');
    const emailText = $('#emailText');
    if (emailButton) emailButton.href = `mailto:${email}`;
    if (emailText) emailText.href = `mailto:${email}`;
  }

  const github = (SITE_CONFIG.github || '').trim();
  if (github) {
    const row = $('[data-social="github"]');
    const link = $('#githubLink');
    if (row) row.hidden = false;
    if (link) {
      const clean = github.replace(/^https?:\/\//, '').replace(/\/$/, '');
      link.href = /^https?:\/\//.test(github) ? github : `https://${clean}`;
      link.textContent = clean;
    }
  }

  const wechat = (SITE_CONFIG.wechat || '').trim();
  if (wechat) {
    const row = $('[data-social="wechat"]');
    const text = $('#wechatText');
    if (row) row.hidden = false;
    if (text) text.textContent = wechat;
  }

  const copyButton = $('#copyEmailButton');
  if (copyButton) {
    copyButton.addEventListener('click', async () => {
      if (!email) {
        showToast('邮箱还没有配置好，请稍后再试');
        return;
      }
      try {
        await navigator.clipboard.writeText(email);
        showToast(`邮箱已复制：${email}`);
      } catch (error) {
        const helper = document.createElement('textarea');
        helper.value = email;
        helper.setAttribute('readonly', '');
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        try {
          document.execCommand('copy');
          showToast(`邮箱已复制：${email}`);
        } catch (fallbackError) {
          showToast(`复制失败，请手动记下：${email}`);
        }
        helper.remove();
      }
    });
  }
}

/* ==========================================================================
   Mobile navigation
   ========================================================================== */

function initMenu() {
  const toggle = $('#menuToggle');
  const nav = $('#mainNav');
  if (!toggle || !nav) return;

  const isOpen = () => toggle.getAttribute('aria-expanded') === 'true';

  function setOpen(open) {
    nav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    toggle.setAttribute('aria-label', open ? '关闭菜单' : '打开菜单');
  }

  toggle.addEventListener('click', (event) => {
    event.stopPropagation();
    setOpen(!isOpen());
  });

  nav.addEventListener('click', (event) => {
    if (event.target.closest('a')) setOpen(false);
  });

  document.addEventListener('click', (event) => {
    if (!isOpen()) return;
    if (nav.contains(event.target) || toggle.contains(event.target)) return;
    setOpen(false);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen()) {
      setOpen(false);
      toggle.focus();
    }
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth > 960) setOpen(false);
  });
}

/* ==========================================================================
   Scroll UI: header state, reading progress, year
   ========================================================================== */

function initScrollUi() {
  const header = $('#siteHeader');
  const progress = $('#scrollProgress');
  const year = $('#year');
  let scheduled = false;

  if (year) year.textContent = String(new Date().getFullYear());

  function update() {
    scheduled = false;
    const scrollTop = window.scrollY || document.documentElement.scrollTop;
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;

    if (header) header.classList.toggle('is-scrolled', scrollTop > 24);
    if (progress) {
      const ratio = scrollable > 0 ? Math.min(1, Math.max(0, scrollTop / scrollable)) : 0;
      progress.style.width = `${(ratio * 100).toFixed(2)}%`;
    }
  }

  function requestUpdate() {
    if (scheduled) return;
    scheduled = true;
    window.requestAnimationFrame(update);
  }

  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate);
  update();
}

function initClock() {
  const clock = $('#localTime');
  if (!clock) return;

  function tick() {
    clock.textContent = isChineseTime.format(new Date());
  }

  tick();
  window.setInterval(tick, 15000);
}

/* ==========================================================================
   Scroll reveals + active navigation
   ========================================================================== */

function initReveal() {
  const items = $$('[data-reveal]');
  if (!items.length) return;

  if (!('IntersectionObserver' in window) || prefersReducedMotion.matches) {
    items.forEach((element) => element.classList.add('in-view'));
    return;
  }

  const observer = new IntersectionObserver((entries, instance) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('in-view');
      instance.unobserve(entry.target);
    });
  }, { threshold: 0.08, rootMargin: '0px 0px -6% 0px' });

  items.forEach((element) => observer.observe(element));
}

function initActiveNav() {
  const links = $$('.main-nav a[data-nav]');
  if (!links.length) return;

  const page = document.body.dataset.page || '';
  if (page) {
    links.forEach((link) => {
      const active = link.dataset.nav === page;
      link.classList.toggle('is-active', active);
      if (active) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    });
    return;
  }

  if (!('IntersectionObserver' in window)) return;

  const visible = new Map();
  const sections = links
    .map((link) => document.getElementById(link.dataset.nav))
    .filter(Boolean);

  function setActive(id) {
    links.forEach((link) => {
      const active = link.dataset.nav === id;
      link.classList.toggle('is-active', active);
      if (active) {
        link.setAttribute('aria-current', 'location');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        visible.set(entry.target.id, entry.boundingClientRect.top);
      } else {
        visible.delete(entry.target.id);
      }
    });

    if (!visible.size) return;
    const [topId] = Array.from(visible.entries()).sort((a, b) => a[1] - b[1])[0];
    setActive(topId);
  }, { rootMargin: '-35% 0px -55% 0px', threshold: 0 });

  sections.forEach((section) => observer.observe(section));
}

/* ==========================================================================
   Hero: cursor glow + gentle 3D tilt
   ========================================================================== */

function initHeroMotion() {
  const hero = $('.hero');
  const tilt = $('#heroTilt');
  if (!hero) return;

  const canAnimate = finePointer.matches && !prefersReducedMotion.matches;
  if (!canAnimate) return;

  let scheduled = false;
  let pointerX = 0;
  let pointerY = 0;

  hero.addEventListener('pointermove', (event) => {
    pointerX = event.clientX;
    pointerY = event.clientY;
    if (scheduled) return;
    scheduled = true;
    window.requestAnimationFrame(() => {
      scheduled = false;
      const rect = hero.getBoundingClientRect();
      const x = ((pointerX - rect.left) / rect.width) * 100;
      const y = ((pointerY - rect.top) / rect.height) * 100;
      hero.style.setProperty('--mx', `${Math.max(0, Math.min(100, x)).toFixed(1)}%`);
      hero.style.setProperty('--my', `${Math.max(0, Math.min(100, y)).toFixed(1)}%`);
    });
  });

  if (tilt) {
    tilt.addEventListener('pointermove', (event) => {
      const rect = tilt.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      tilt.style.transform = `perspective(1000px) rotateX(${(-y * 4.5).toFixed(2)}deg) rotateY(${(x * 6).toFixed(2)}deg) translateY(-2px)`;
    });

    tilt.addEventListener('pointerleave', () => {
      tilt.style.transform = '';
    });
  }
}

/* ==========================================================================
   Project dialog
   ========================================================================== */

function initProjectDialog() {
  const dialog = $('#projectDialog');
  const triggers = $$('[data-project]');
  if (!dialog || !triggers.length) return;

  if (typeof dialog.showModal !== 'function') {
    triggers.forEach((trigger) => {
      trigger.addEventListener('click', () => {
        window.location.href = 'contact.html';
      });
    });
    return;
  }

  const kicker = $('#dialogKicker');
  const title = $('#dialogTitle');
  const summary = $('#dialogSummary');
  const list = $('#dialogList');
  const tags = $('#dialogTags');
  const closeButton = $('#dialogClose');
  const contactLink = $('#dialogContact');
  const demoLink = $('#dialogDemo');

  function fillList(element, values) {
    if (!element) return;
    element.replaceChildren();
    values.forEach((value) => {
      const item = document.createElement('li');
      item.textContent = value;
      element.appendChild(item);
    });
  }

  function fillTags(element, values) {
    if (!element) return;
    element.replaceChildren();
    values.forEach((value) => {
      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = value;
      element.appendChild(tag);
    });
  }

  function openDialog(key) {
    const project = PROJECTS[key];
    if (!project) return;

    if (kicker) kicker.textContent = project.kicker;
    if (title) title.textContent = project.title;
    if (summary) summary.textContent = project.summary;
    fillList(list, project.points);
    fillTags(tags, project.tags);
    if (demoLink) {
      if (project.demo) {
        demoLink.href = project.demo;
        demoLink.hidden = false;
      } else {
        demoLink.hidden = true;
      }
    }

    dialog.showModal();
    document.body.classList.add('modal-open');
    if (dialog.scrollTo) dialog.scrollTo(0, 0);
  }

  triggers.forEach((trigger) => {
    trigger.addEventListener('click', () => openDialog(trigger.dataset.project));
  });

  if (closeButton) {
    closeButton.addEventListener('click', () => dialog.close());
  }

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });

  dialog.addEventListener('close', () => {
    document.body.classList.remove('modal-open');
  });

  if (contactLink) {
    contactLink.addEventListener('click', (event) => {
      const contact = $('#contact');
      if (!contact) return;
      event.preventDefault();
      dialog.close();
      window.setTimeout(() => {
        if (contact) {
          contact.scrollIntoView({
            behavior: prefersReducedMotion.matches ? 'auto' : 'smooth',
            block: 'start'
          });
        }
      }, 60);
    });
  }
}

/* ==========================================================================
   Boot
   ========================================================================== */

function initSite() {
  initTheme();
  initContact();
  initMenu();
  initScrollUi();
  initClock();
  initReveal();
  initActiveNav();
  initHeroMotion();
  initProjectDialog();

  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      document.body.classList.add('is-loaded');
    });
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initSite);
} else {
  initSite();
}
