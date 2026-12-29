(function () {
  'use strict';

  var config = window.PHOTO_CONFIG;
  var logList = document.getElementById('journalLogList');
  var logEmpty = document.getElementById('journalLogEmpty');
  var logStatus = document.getElementById('journalLogStatus');
  var logCount = document.getElementById('journalLogCount');
  var guestList = document.getElementById('journalGuestList');
  var guestEmpty = document.getElementById('journalGuestEmpty');
  var guestStatus = document.getElementById('journalGuestStatus');
  var guestCount = document.getElementById('journalGuestCount');
  var guestForm = document.getElementById('journalGuestForm');
  var guestName = document.getElementById('journalGuestName');
  var guestMessage = document.getElementById('journalGuestMessage');
  var guestSubmit = document.getElementById('journalGuestSubmit');
  var guestFormMessage = document.getElementById('journalGuestMessageBox');

  var client = null;

  function formatDate(value) {
    if (!value) return '';
    var parts = String(value).slice(0, 10).split('-');
    if (parts.length !== 3) return String(value);
    return parts[0] + '.' + parts[1] + '.' + parts[2];
  }

  function formatDateTime(value) {
    if (!value) return '';
    var date = new Date(value);
    if (isNaN(date.getTime())) return formatDate(String(value));
    try {
      return new Intl.DateTimeFormat('zh-CN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).format(date);
    } catch (error) {
      return date.toLocaleString();
    }
  }

  function setStatus(element, text) {
    if (!element) return;
    element.textContent = text || '';
    element.hidden = !text;
  }

  function setFormMessage(text, kind) {
    if (!guestFormMessage) return;
    guestFormMessage.textContent = text || '';
    guestFormMessage.classList.remove('is-error', 'is-success');
    if (kind === 'error') guestFormMessage.classList.add('is-error');
    if (kind === 'success') guestFormMessage.classList.add('is-success');
  }

  function createLogCard(log) {
    var card = document.createElement('article');
    card.className = 'journal-log';

    var meta = document.createElement('div');
    meta.className = 'journal-log-meta';

    var badge = document.createElement('span');
    badge.className = 'journal-log-badge';
    badge.textContent = '我的日志';

    var date = document.createElement('time');
    date.dateTime = log.log_date || '';
    date.textContent = formatDate(log.log_date);

    meta.appendChild(badge);
    meta.appendChild(date);

    var title = document.createElement('h5');
    title.className = 'journal-log-title';
    title.textContent = log.title;

    var content = document.createElement('p');
    content.className = 'journal-log-content';
    content.textContent = log.content;

    card.appendChild(meta);
    card.appendChild(title);
    card.appendChild(content);
    return card;
  }

  function createGuestCard(message) {
    var card = document.createElement('article');
    card.className = 'journal-guest';

    var meta = document.createElement('div');
    meta.className = 'journal-guest-meta';

    var name = document.createElement('span');
    name.className = 'journal-guest-name';
    name.textContent = message.name;

    var time = document.createElement('time');
    time.className = 'journal-guest-time';
    time.dateTime = message.created_at || '';
    time.textContent = formatDateTime(message.created_at);

    meta.appendChild(name);
    meta.appendChild(time);

    var text = document.createElement('p');
    text.className = 'journal-guest-text';
    text.textContent = message.message;

    card.appendChild(meta);
    card.appendChild(text);
    return card;
  }

  async function loadLogs() {
    if (!logList || !client) return;
    setStatus(logStatus, '正在加载日志…');
    try {
      var result = await client
        .from('journal_logs')
        .select('id, title, content, log_date, created_at')
        .order('log_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(100);
      if (result.error) throw result.error;

      var logs = result.data || [];
      logList.replaceChildren();
      logs.forEach(function (log) {
        logList.appendChild(createLogCard(log));
      });
      if (logEmpty) logEmpty.hidden = logs.length !== 0;
      if (logCount) logCount.textContent = '共 ' + logs.length + ' 篇';
      setStatus(logStatus, '');
    } catch (error) {
      if (logList) logList.replaceChildren();
      if (logEmpty) logEmpty.hidden = true;
      if (logCount) logCount.textContent = '暂不可用';
      setStatus(logStatus, '日志暂时无法加载，请稍后再试。');
    }
  }

  async function loadGuestbook() {
    if (!guestList || !client) return;
    setStatus(guestStatus, '正在加载留言…');
    try {
      var result = await client
        .from('guestbook_messages')
        .select('id, name, message, created_at')
        .order('created_at', { ascending: false })
        .limit(200);
      if (result.error) throw result.error;

      var messages = result.data || [];
      guestList.replaceChildren();
      messages.forEach(function (message) {
        guestList.appendChild(createGuestCard(message));
      });
      if (guestEmpty) guestEmpty.hidden = messages.length !== 0;
      if (guestCount) guestCount.textContent = '共 ' + messages.length + ' 条';
      setStatus(guestStatus, '');
    } catch (error) {
      if (guestList) guestList.replaceChildren();
      if (guestEmpty) guestEmpty.hidden = true;
      if (guestCount) guestCount.textContent = '暂不可用';
      setStatus(guestStatus, '留言暂时无法加载，请稍后再试。');
    }
  }

  async function handleGuestSubmit(event) {
    event.preventDefault();
    if (!client || !guestForm || !guestSubmit || guestSubmit.disabled) return;

    var name = guestName ? guestName.value.trim() : '';
    var text = guestMessage ? guestMessage.value.trim() : '';

    setFormMessage('', '');
    if (!name) {
      setFormMessage('请先填写你的称呼。', 'error');
      if (guestName) guestName.focus();
      return;
    }
    if (name.length > 40) {
      setFormMessage('称呼最多 40 个字。', 'error');
      if (guestName) guestName.focus();
      return;
    }
    if (!text) {
      setFormMessage('请写下留言内容。', 'error');
      if (guestMessage) guestMessage.focus();
      return;
    }
    if (text.length > 1000) {
      setFormMessage('留言最多 1000 个字。', 'error');
      if (guestMessage) guestMessage.focus();
      return;
    }

    var originalLabel = guestSubmit.textContent;
    guestSubmit.disabled = true;
    guestSubmit.textContent = '发布中…';
    try {
      var result = await client
        .from('guestbook_messages')
        .insert({ name: name, message: text });
      if (result.error) throw result.error;

      guestForm.reset();
      setFormMessage('留言已发布，直接显示在下方。', 'success');
      await loadGuestbook();
    } catch (error) {
      var details = String((error && error.message) || error || '');
      setFormMessage(
        /does not exist|schema cache|Could not find/i.test(details)
          ? '留言功能还没有初始化，请稍后再试。'
          : '留言暂时无法发布，请稍后再试。',
        'error'
      );
    } finally {
      guestSubmit.disabled = false;
      guestSubmit.textContent = originalLabel;
    }
  }

  function initialize() {
    if (!config || !window.supabase || typeof window.supabase.createClient !== 'function') {
      setStatus(logStatus, '日志暂时无法加载，请稍后再试。');
      setStatus(guestStatus, '留言暂时无法加载，请稍后再试。');
      return;
    }
    try {
      client = window.supabase.createClient(config.supabaseUrl, config.supabaseKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false
        }
      });
    } catch (error) {
      setStatus(logStatus, '日志暂时无法加载，请稍后再试。');
      setStatus(guestStatus, '留言暂时无法加载，请稍后再试。');
      return;
    }

    if (guestForm) guestForm.addEventListener('submit', handleGuestSubmit);
    loadLogs();
    loadGuestbook();
  }

  initialize();
})();
