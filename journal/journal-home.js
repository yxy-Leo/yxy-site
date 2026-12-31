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
  var commentsByType = { log: new Map(), guestbook: new Map() };
  var commentChunkSize = 40;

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

  function commentErrorText(error) {
    var details = String((error && (error.message || error.error_description)) || error || '');
    if (/does not exist|schema cache|Could not find/i.test(details)) {
      return '评论功能还没有初始化，请稍后再试。';
    }
    if (/row-level security|permission|violates/i.test(details)) {
      return '评论暂时无法发布，请检查内容，或刷新后再试。';
    }
    return '评论暂时无法发布，请稍后再试。';
  }

  function createCommentItem(item) {
    var entry = document.createElement('li');
    entry.className = 'journal-comment';

    var meta = document.createElement('div');
    meta.className = 'journal-comment-meta';

    var name = document.createElement('strong');
    name.className = 'journal-comment-name';
    name.textContent = item.name;

    var time = document.createElement('time');
    time.className = 'journal-comment-time';
    time.dateTime = item.created_at || '';
    time.textContent = formatDateTime(item.created_at);

    meta.appendChild(name);
    meta.appendChild(time);

    var content = document.createElement('p');
    content.className = 'journal-comment-text';
    content.textContent = item.content;

    entry.appendChild(meta);
    entry.appendChild(content);
    return entry;
  }

  function createCommentField(captionText, multiline) {
    var field = document.createElement('label');
    field.className = 'journal-comment-field';

    var caption = document.createElement('span');
    caption.className = 'journal-comment-caption';
    caption.textContent = captionText;

    var star = document.createElement('span');
    star.className = 'journal-comment-star';
    star.setAttribute('aria-hidden', 'true');
    star.textContent = '*';
    caption.appendChild(star);

    var control = document.createElement(multiline ? 'textarea' : 'input');
    control.className = multiline ? 'journal-textarea' : 'journal-input';
    if (multiline) {
      control.rows = 2;
      control.maxLength = 600;
      control.placeholder = '写下你的评论…';
    } else {
      control.type = 'text';
      control.maxLength = 40;
      control.autocomplete = 'name';
      control.placeholder = '怎么称呼你？';
    }
    control.required = true;

    field.appendChild(caption);
    field.appendChild(control);
    return { field: field, control: control };
  }

  function createCommentForm(targetType, targetId, onPosted) {
    var form = document.createElement('form');
    form.className = 'journal-comment-form';
    form.noValidate = true;

    var nameField = createCommentField('你的称呼', false);
    var contentField = createCommentField('评论内容', true);
    var foot = document.createElement('div');
    foot.className = 'journal-comment-foot';

    var submit = document.createElement('button');
    submit.type = 'submit';
    submit.className = 'btn btn-accent journal-comment-submit';
    submit.textContent = '发布评论';
    var arrow = document.createElement('span');
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = ' ↗';
    submit.appendChild(arrow);

    var hint = document.createElement('span');
    hint.className = 'journal-comment-hint';
    hint.textContent = '评论直接公开，无需审核。请使用你自己的称呼。';

    foot.appendChild(submit);
    foot.appendChild(hint);

    var message = document.createElement('p');
    message.className = 'journal-comment-message';
    message.setAttribute('role', 'status');
    message.setAttribute('aria-live', 'polite');

    form.appendChild(nameField.field);
    form.appendChild(contentField.field);
    form.appendChild(foot);
    form.appendChild(message);

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (!client || submit.disabled) return;

      var name = nameField.control.value.trim();
      var content = contentField.control.value.trim();
      message.textContent = '';
      message.classList.remove('is-error', 'is-success');

      if (!name) {
        message.textContent = '请先填写你的称呼。';
        message.classList.add('is-error');
        nameField.control.focus();
        return;
      }
      if (name.length > 40) {
        message.textContent = '称呼最多 40 个字。';
        message.classList.add('is-error');
        nameField.control.focus();
        return;
      }
      if (window.YXYVisitorName && window.YXYVisitorName.isReserved(name)) {
        message.textContent = window.YXYVisitorName.message;
        message.classList.add('is-error');
        nameField.control.focus();
        return;
      }
      if (!content) {
        message.textContent = '请写下评论内容。';
        message.classList.add('is-error');
        contentField.control.focus();
        return;
      }
      if (content.length > 600) {
        message.textContent = '评论最多 600 个字。';
        message.classList.add('is-error');
        contentField.control.focus();
        return;
      }

      submit.disabled = true;
      submit.textContent = '发布中…';
      try {
        var result = await client
          .from('journal_comments')
          .insert({
            target_type: targetType,
            target_id: targetId,
            name: name,
            content: content
          })
          .select('id, target_type, target_id, name, content, created_at')
          .single();
        if (result.error) throw result.error;

        var existing = commentsByType[targetType].get(targetId);
        if (!Array.isArray(existing)) existing = [];
        existing.push(result.data);
        commentsByType[targetType].set(targetId, existing);
        onPosted();
      } catch (error) {
        message.textContent = commentErrorText(error);
        message.classList.add('is-error');
        submit.disabled = false;
        submit.textContent = '发布评论';
        var arrowAgain = document.createElement('span');
        arrowAgain.setAttribute('aria-hidden', 'true');
        arrowAgain.textContent = ' ↗';
        submit.appendChild(arrowAgain);
      }
    });

    return form;
  }

  function createCommentThread(targetType, targetId) {
    var details = document.createElement('details');
    details.className = 'journal-thread';
    details.dataset.targetType = targetType;
    details.dataset.targetId = targetId;

    var summary = document.createElement('summary');
    summary.className = 'journal-thread-toggle';

    var label = document.createElement('span');
    label.textContent = '评论';

    var count = document.createElement('span');
    count.className = 'journal-thread-count';

    summary.appendChild(label);
    summary.appendChild(count);
    details.appendChild(summary);

    var body = document.createElement('div');
    body.className = 'journal-thread-body';
    details.appendChild(body);

    var pendingNotice = '';

    function render() {
      var items = commentsByType[targetType].get(targetId);
      var loaded = Array.isArray(items);
      count.textContent = loaded ? String(items.length) : '—';

      body.replaceChildren();

      if (!loaded) {
        var unavailable = document.createElement('p');
        unavailable.className = 'journal-thread-empty';
        unavailable.textContent = '评论暂时无法加载，请刷新后再试。';
        body.appendChild(unavailable);
        return;
      }

      if (!items.length) {
        var empty = document.createElement('p');
        empty.className = 'journal-thread-empty';
        empty.textContent = '还没有评论，来写第一条。';
        body.appendChild(empty);
      } else {
        var list = document.createElement('ol');
        list.className = 'journal-thread-list';
        items.forEach(function (item) {
          list.appendChild(createCommentItem(item));
        });
        body.appendChild(list);
      }

      body.appendChild(createCommentForm(targetType, targetId, function () {
        pendingNotice = '评论已发布，直接显示在上方。';
        render();
      }));

      if (pendingNotice) {
        var postedMessage = body.querySelector('.journal-comment-message');
        if (postedMessage) {
          postedMessage.textContent = pendingNotice;
          postedMessage.classList.add('is-success');
        }
        pendingNotice = '';
      }
    }

    render();
    return details;
  }

  async function fetchComments(targetType, ids) {
    var grouped = new Map();
    if (!ids.length) return grouped;
    for (var start = 0; start < ids.length; start += commentChunkSize) {
      var chunk = ids.slice(start, start + commentChunkSize);
      var result = await client
        .from('journal_comments')
        .select('id, target_type, target_id, name, content, created_at')
        .eq('target_type', targetType)
        .in('target_id', chunk)
        .order('created_at', { ascending: true });
      if (result.error) throw result.error;
      (result.data || []).forEach(function (row) {
        if (!grouped.has(row.target_id)) grouped.set(row.target_id, []);
        grouped.get(row.target_id).push(row);
      });
    }
    return grouped;
  }

  async function loadTypeComments(targetType, ids) {
    commentsByType[targetType] = new Map();
    try {
      var grouped = await fetchComments(targetType, ids);
      ids.forEach(function (id) {
        commentsByType[targetType].set(id, grouped.get(id) || []);
      });
    } catch (error) {
      ids.forEach(function (id) {
        commentsByType[targetType].set(id, null);
      });
    }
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
    card.appendChild(createCommentThread('log', log.id));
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
    card.appendChild(createCommentThread('guestbook', message.id));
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
      await loadTypeComments('log', logs.map(function (log) { return log.id; }));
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
      await loadTypeComments('guestbook', messages.map(function (message) { return message.id; }));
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
    if (window.YXYVisitorName && window.YXYVisitorName.isReserved(name)) {
      setFormMessage(window.YXYVisitorName.message, 'error');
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
