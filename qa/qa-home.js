(function () {
  'use strict';

  var config = window.PHOTO_CONFIG;
  var list = document.getElementById('qaList');
  var empty = document.getElementById('qaEmpty');
  var status = document.getElementById('qaStatus');
  var count = document.getElementById('qaCount');
  var askForm = document.getElementById('qaAskForm');
  var askNameField = document.getElementById('qaAskNameField');
  var askName = document.getElementById('qaAskName');
  var askContent = document.getElementById('qaAskContent');
  var askSubmit = document.getElementById('qaAskSubmit');
  var askMessage = document.getElementById('qaAskMessage');
  var askIdentityRadios = document.querySelectorAll('input[name="qaAskIdentity"]');

  var client = null;
  var answersByQuestion = new Map();
  var commentsByQuestion = new Map();
  var chunkSize = 40;

  function formatDateTime(value) {
    if (!value) return '';
    var date = new Date(value);
    if (isNaN(date.getTime())) return '';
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
    if (!askMessage) return;
    askMessage.textContent = text || '';
    askMessage.classList.remove('is-error', 'is-success');
    if (kind === 'error') askMessage.classList.add('is-error');
    if (kind === 'success') askMessage.classList.add('is-success');
  }

  function setButtonBusy(button, busy, busyText) {
    if (!button) return;
    if (!button.dataset.idleText) button.dataset.idleText = button.textContent;
    button.disabled = !!busy;
    button.textContent = busy ? busyText : button.dataset.idleText;
  }

  function errorDetails(error) {
    return String((error && (error.message || error.error_description)) || error || '');
  }

  function isMissingSchema(error) {
    return /does not exist|schema cache|Could not find|could not find/i.test(errorDetails(error));
  }

  function askErrorText(error) {
    if (isMissingSchema(error)) return '提问箱还没有准备好，请稍后再试。';
    if (/row-level security|permission|violates|not allowed/i.test(errorDetails(error))) {
      return '提问没有发布成功，请检查问题内容后再试。';
    }
    return '提问暂时无法发布，请稍后再试。';
  }

  function commentErrorText(error) {
    if (isMissingSchema(error)) return '提问箱还没有准备好，请稍后再试。';
    if (/row-level security|permission|violates|not allowed/i.test(errorDetails(error))) {
      return '留言没有发布成功，请检查留言内容后再试。';
    }
    return '留言暂时无法发布，请稍后再试。';
  }

  function askIdentityMode() {
    var mode = 'anonymous';
    for (var i = 0; i < askIdentityRadios.length; i++) {
      if (askIdentityRadios[i].checked) mode = askIdentityRadios[i].value;
    }
    return mode;
  }

  function syncAskIdentity() {
    if (!askNameField || !askName) return;
    var named = askIdentityMode() === 'named';
    askNameField.hidden = !named;
    askName.required = named;
  }

  function createStar() {
    var star = document.createElement('span');
    star.className = 'qa-star';
    star.setAttribute('aria-hidden', 'true');
    star.textContent = ' *';
    return star;
  }

  function createLabel(text, htmlFor, required) {
    var label = document.createElement('label');
    label.setAttribute('for', htmlFor);
    label.textContent = text;
    if (required) label.appendChild(createStar());
    return label;
  }

  function createCommentItem(item) {
    var entry = document.createElement('li');
    entry.className = 'qa-comment';

    var meta = document.createElement('div');
    meta.className = 'qa-comment-meta';

    var name = document.createElement('strong');
    name.className = 'qa-comment-name' + (item.name ? '' : ' is-anonymous');
    name.textContent = item.name || '匿名访客';

    var time = document.createElement('time');
    time.className = 'qa-comment-time';
    time.dateTime = item.created_at || '';
    time.textContent = formatDateTime(item.created_at);

    meta.appendChild(name);
    meta.appendChild(time);

    var content = document.createElement('p');
    content.className = 'qa-comment-text';
    content.textContent = item.content;

    entry.appendChild(meta);
    entry.appendChild(content);
    return entry;
  }

  function createCommentForm(questionId, onPosted) {
    var form = document.createElement('form');
    form.className = 'qa-comment-form';
    form.noValidate = true;

    var identity = document.createElement('div');
    identity.className = 'qa-identity qa-identity--compact';
    identity.setAttribute('role', 'radiogroup');
    var identityLabelId = 'qaCommentIdentityLabel-' + questionId;
    identity.setAttribute('aria-labelledby', identityLabelId);

    var identityLabel = document.createElement('span');
    identityLabel.className = 'qa-identity-label';
    identityLabel.id = identityLabelId;
    identityLabel.textContent = '留言身份';
    identity.appendChild(identityLabel);

    var radioName = 'qaCommentIdentity-' + questionId;
    function makeRadio(value, text, checked) {
      var label = document.createElement('label');
      label.className = 'qa-radio';
      var input = document.createElement('input');
      input.type = 'radio';
      input.name = radioName;
      input.value = value;
      input.checked = checked;
      var caption = document.createElement('span');
      caption.textContent = text;
      label.appendChild(input);
      label.appendChild(caption);
      identity.appendChild(label);
      return input;
    }
    var anonymousRadio = makeRadio('anonymous', '匿名', true);
    var namedRadio = makeRadio('named', '署名', false);

    var nameId = 'qaCommentName-' + questionId;
    var nameWrap = document.createElement('div');
    nameWrap.className = 'qa-field qa-name-field';
    nameWrap.hidden = true;
    var nameLabel = createLabel('你的署名', nameId, true);
    var nameInput = document.createElement('input');
    nameInput.className = 'qa-input';
    nameInput.id = nameId;
    nameInput.type = 'text';
    nameInput.maxLength = 40;
    nameInput.autocomplete = 'name';
    nameInput.placeholder = '怎么称呼你？';
    nameWrap.appendChild(nameLabel);
    nameWrap.appendChild(nameInput);

    function syncIdentity() {
      nameWrap.hidden = !namedRadio.checked;
    }
    anonymousRadio.addEventListener('change', syncIdentity);
    namedRadio.addEventListener('change', syncIdentity);

    var contentId = 'qaCommentContent-' + questionId;
    var contentWrap = document.createElement('div');
    contentWrap.className = 'qa-field';
    var contentLabel = createLabel('留言内容', contentId, true);
    var contentInput = document.createElement('textarea');
    contentInput.className = 'qa-textarea';
    contentInput.id = contentId;
    contentInput.rows = 2;
    contentInput.maxLength = 600;
    contentInput.placeholder = '写几句留言…';
    contentInput.required = true;
    contentWrap.appendChild(contentLabel);
    contentWrap.appendChild(contentInput);

    var foot = document.createElement('div');
    foot.className = 'qa-comment-foot';

    var submit = document.createElement('button');
    submit.type = 'submit';
    submit.className = 'btn btn-accent qa-comment-submit';
    submit.textContent = '发布留言';

    var hint = document.createElement('span');
    hint.className = 'qa-hint';
    hint.textContent = '留言直接公开，请使用自己的称呼。';

    foot.appendChild(submit);
    foot.appendChild(hint);

    var message = document.createElement('p');
    message.className = 'qa-comment-message';
    message.setAttribute('role', 'status');
    message.setAttribute('aria-live', 'polite');

    form.appendChild(identity);
    form.appendChild(nameWrap);
    form.appendChild(contentWrap);
    form.appendChild(foot);
    form.appendChild(message);

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (!client || submit.disabled) return;

      var named = namedRadio.checked;
      var name = named ? nameInput.value.trim() : null;
      var content = contentInput.value.trim();
      message.textContent = '';
      message.classList.remove('is-error', 'is-success');

      if (named) {
        if (!name) {
          message.textContent = '请填写你的署名，或者改为匿名留言。';
          message.classList.add('is-error');
          nameInput.focus();
          return;
        }
        if (name.length > 40) {
          message.textContent = '署名最多 40 个字。';
          message.classList.add('is-error');
          nameInput.focus();
          return;
        }
        if (window.YXYVisitorName && window.YXYVisitorName.isReserved(name)) {
          message.textContent = window.YXYVisitorName.message;
          message.classList.add('is-error');
          nameInput.focus();
          return;
        }
      }
      if (!content) {
        message.textContent = '请写下留言内容。';
        message.classList.add('is-error');
        contentInput.focus();
        return;
      }
      if (content.length > 600) {
        message.textContent = '留言最多 600 个字。';
        message.classList.add('is-error');
        contentInput.focus();
        return;
      }

      submit.disabled = true;
      submit.textContent = '发布中…';
      try {
        var result = await client
          .from('qa_comments')
          .insert({ question_id: questionId, name: name, content: content })
          .select('id, question_id, name, content, created_at')
          .single();
        if (result.error) throw result.error;

        var existing = commentsByQuestion.get(questionId);
        if (!Array.isArray(existing)) existing = [];
        existing.push(result.data);
        commentsByQuestion.set(questionId, existing);
        onPosted();
      } catch (error) {
        message.textContent = commentErrorText(error);
        message.classList.add('is-error');
        submit.disabled = false;
        submit.textContent = '发布留言';
      }
    });

    return form;
  }

  function createCommentThread(questionId) {
    var details = document.createElement('details');
    details.className = 'qa-thread';
    details.dataset.questionId = questionId;

    var summary = document.createElement('summary');
    summary.className = 'qa-thread-toggle';

    var label = document.createElement('span');
    label.textContent = '留言';

    var countBadge = document.createElement('span');
    countBadge.className = 'qa-thread-count';

    summary.appendChild(label);
    summary.appendChild(countBadge);
    details.appendChild(summary);

    var body = document.createElement('div');
    body.className = 'qa-thread-body';
    details.appendChild(body);

    var pendingNotice = '';

    function render() {
      var items = commentsByQuestion.get(questionId);
      var loaded = Array.isArray(items);
      countBadge.textContent = loaded ? String(items.length) : '—';

      body.replaceChildren();

      if (!loaded) {
        var unavailable = document.createElement('p');
        unavailable.className = 'qa-thread-empty';
        unavailable.textContent = '留言暂时无法加载，请刷新后再试。';
        body.appendChild(unavailable);
        return;
      }

      if (!items.length) {
        var noComments = document.createElement('p');
        noComments.className = 'qa-thread-empty';
        noComments.textContent = '还没有留言，来说两句。';
        body.appendChild(noComments);
      } else {
        var commentList = document.createElement('ol');
        commentList.className = 'qa-thread-list';
        items.forEach(function (item) {
          commentList.appendChild(createCommentItem(item));
        });
        body.appendChild(commentList);
      }

      body.appendChild(createCommentForm(questionId, function () {
        pendingNotice = '留言已发布，直接显示在上方。';
        render();
      }));

      if (pendingNotice) {
        var postedMessage = body.querySelector('.qa-comment-message');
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

  function createQuestionCard(question) {
    var card = document.createElement('article');
    card.className = 'qa-card';

    var head = document.createElement('div');
    head.className = 'qa-card-head';

    var badge = document.createElement('span');
    badge.className = 'qa-badge ' + (question.asker_name ? 'qa-badge--named' : 'qa-badge--anonymous');
    badge.textContent = question.asker_name ? '署名提问' : '匿名提问';
    head.appendChild(badge);

    if (question.asker_name) {
      var asker = document.createElement('span');
      asker.className = 'qa-asker';
      asker.textContent = question.asker_name;
      head.appendChild(asker);
    }

    var time = document.createElement('time');
    time.className = 'qa-card-time';
    time.dateTime = question.created_at || '';
    time.textContent = formatDateTime(question.created_at);
    head.appendChild(time);

    var content = document.createElement('p');
    content.className = 'qa-question';
    content.textContent = question.content;

    card.appendChild(head);
    card.appendChild(content);

    var answer = answersByQuestion.get(question.id) || null;
    var answerBox = document.createElement('div');
    answerBox.className = 'qa-answer' + (answer ? ' is-answered' : ' is-pending');

    if (answer) {
      var answerHead = document.createElement('div');
      answerHead.className = 'qa-answer-head';

      var answerBadge = document.createElement('span');
      answerBadge.className = 'qa-answer-badge';
      answerBadge.textContent = '站长回答';

      var answerTime = document.createElement('time');
      answerTime.className = 'qa-answer-time';
      answerTime.dateTime = answer.updated_at || answer.created_at || '';
      answerTime.textContent = formatDateTime(answer.updated_at || answer.created_at);

      answerHead.appendChild(answerBadge);
      answerHead.appendChild(answerTime);

      var answerText = document.createElement('p');
      answerText.className = 'qa-answer-text';
      answerText.textContent = answer.content;

      answerBox.appendChild(answerHead);
      answerBox.appendChild(answerText);
    } else {
      var pending = document.createElement('p');
      pending.className = 'qa-answer-pending';
      pending.textContent = '等待站长回答…';
      answerBox.appendChild(pending);
    }

    card.appendChild(answerBox);
    card.appendChild(createCommentThread(question.id));
    return card;
  }

  async function fetchGrouped(table, columns, ids, orderColumn) {
    var grouped = new Map();
    if (!ids.length) return grouped;
    for (var start = 0; start < ids.length; start += chunkSize) {
      var chunk = ids.slice(start, start + chunkSize);
      var query = client.from(table).select(columns).in('question_id', chunk);
      if (orderColumn) query = query.order(orderColumn, { ascending: true });
      var result = await query;
      if (result.error) throw result.error;
      (result.data || []).forEach(function (row) {
        if (!grouped.has(row.question_id)) grouped.set(row.question_id, []);
        grouped.get(row.question_id).push(row);
      });
    }
    return grouped;
  }

  async function loadQa() {
    if (!list || !client) return;
    setStatus(status, '正在加载提问…');
    try {
      var result = await client
        .from('qa_questions')
        .select('id, content, asker_name, created_at')
        .order('created_at', { ascending: false })
        .limit(200);
      if (result.error) throw result.error;

      var questions = result.data || [];
      var ids = questions.map(function (question) { return question.id; });
      var groupedComments = await fetchGrouped(
        'qa_comments',
        'id, question_id, name, content, created_at',
        ids,
        'created_at'
      );
      var groupedAnswers = await fetchGrouped(
        'qa_answers',
        'id, question_id, content, created_at, updated_at',
        ids
      );

      commentsByQuestion = new Map();
      answersByQuestion = new Map();
      ids.forEach(function (id) {
        commentsByQuestion.set(id, groupedComments.get(id) || []);
        answersByQuestion.set(id, (groupedAnswers.get(id) || [])[0] || null);
      });

      list.replaceChildren();
      questions.forEach(function (question) {
        list.appendChild(createQuestionCard(question));
      });
      if (empty) empty.hidden = questions.length !== 0;
      if (count) count.textContent = '共 ' + questions.length + ' 个提问';
      setStatus(status, '');
    } catch (error) {
      if (list) list.replaceChildren();
      if (empty) empty.hidden = true;
      if (count) count.textContent = '暂不可用';
      setStatus(status, '提问箱暂时无法加载，请稍后再试。');
    }
  }

  async function handleAskSubmit(event) {
    event.preventDefault();
    if (!askSubmit || askSubmit.disabled) return;

    if (!client) {
      setFormMessage('提问箱还没有准备好，请稍后再试。', 'error');
      return;
    }

    var named = askIdentityMode() === 'named';
    var name = named && askName ? askName.value.trim() : null;
    var content = askContent ? askContent.value.trim() : '';

    setFormMessage('', '');

    if (named) {
      if (!name) {
        setFormMessage('请填写你的署名，或者改为匿名提问。', 'error');
        if (askName) askName.focus();
        return;
      }
      if (name.length > 40) {
        setFormMessage('署名最多 40 个字。', 'error');
        if (askName) askName.focus();
        return;
      }
      if (window.YXYVisitorName && window.YXYVisitorName.isReserved(name)) {
        setFormMessage(window.YXYVisitorName.message, 'error');
        if (askName) askName.focus();
        return;
      }
    }
    if (!content) {
      setFormMessage('请写下你的问题。', 'error');
      if (askContent) askContent.focus();
      return;
    }
    if (content.length > 1000) {
      setFormMessage('问题最多 1000 个字。', 'error');
      if (askContent) askContent.focus();
      return;
    }

    setButtonBusy(askSubmit, true, '提交中…');
    try {
      var result = await client
        .from('qa_questions')
        .insert({ content: content, asker_name: name });
      if (result.error) throw result.error;

      if (askForm) askForm.reset();
      syncAskIdentity();
      setFormMessage('提问已发布，直接显示在提问列表里。', 'success');
      await loadQa();
    } catch (error) {
      setFormMessage(askErrorText(error), 'error');
    } finally {
      setButtonBusy(askSubmit, false);
    }
  }

  function initialize() {
    if (askForm) askForm.addEventListener('submit', handleAskSubmit);
    for (var i = 0; i < askIdentityRadios.length; i++) {
      askIdentityRadios[i].addEventListener('change', syncAskIdentity);
    }
    syncAskIdentity();

    if (!config || !window.supabase || typeof window.supabase.createClient !== 'function') {
      setStatus(status, '提问箱暂时无法加载，请稍后再试。');
      if (count) count.textContent = '暂不可用';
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
      setStatus(status, '提问箱暂时无法加载，请稍后再试。');
      if (count) count.textContent = '暂不可用';
      return;
    }

    loadQa();
  }

  initialize();
})();
