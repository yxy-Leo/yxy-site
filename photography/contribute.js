(function () {
  'use strict';

  var config = window.PHOTO_CONFIG;
  var byId = function (id) { return document.getElementById(id); };
  var photoClient = null;
  var currentSession = null;
  var ownerEmail = '';
  var authFlowType = '';
  var invitePromptShown = false;

  var allowedTypes = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/avif': 'avif'
  };
  var extensionTypes = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    avif: 'image/avif'
  };

  function validationError(message) {
    var error = new Error(message);
    error.isValidation = true;
    return error;
  }

  function setMessage(element, text, kind) {
    if (!element) return;
    element.textContent = text || '';
    element.classList.remove('is-error', 'is-success');
    if (kind === 'error') element.classList.add('is-error');
    if (kind === 'success') element.classList.add('is-success');
  }

  function todayString() {
    var now = new Date();
    var year = now.getFullYear();
    var month = String(now.getMonth() + 1).padStart(2, '0');
    var day = String(now.getDate()).padStart(2, '0');
    return year + '-' + month + '-' + day;
  }

  function formatDate(value) {
    if (!value) return '';
    var parts = String(value).slice(0, 10).split('-');
    if (parts.length !== 3) return String(value);
    return parts[0] + '.' + parts[1] + '.' + parts[2];
  }

  function formatDateTime(value) {
    if (!value) return '';
    var date = new Date(value);
    if (isNaN(date.getTime())) return '';
    var year = date.getFullYear();
    var month = String(date.getMonth() + 1).padStart(2, '0');
    var day = String(date.getDate()).padStart(2, '0');
    return year + '.' + month + '.' + day;
  }

  function detectFileType(file) {
    var type = (file.type || '').toLowerCase();
    var name = (file.name || '').toLowerCase();
    var extension = name.split('.').pop();
    if (!type && extensionTypes[extension]) type = extensionTypes[extension];
    if (type === 'image/jpg') type = 'image/jpeg';
    if (!allowedTypes[type]) return null;
    return { type: type, ext: allowedTypes[type] };
  }

  function readImageSize(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var image = new Image();
      image.onload = function () {
        var size = { width: image.naturalWidth || 0, height: image.naturalHeight || 0 };
        URL.revokeObjectURL(url);
        resolve(size);
      };
      image.onerror = function () {
        URL.revokeObjectURL(url);
        reject(validationError('无法读取这张图片，请换一张 JPG / PNG / WebP / AVIF。'));
      };
      image.src = url;
    });
  }

  async function prepareImage(file) {
    if (!file) throw validationError('请先选择一张照片。');
    if (file.size > config.maxFileBytes) {
      throw validationError('照片超过 15 MB，请压缩后再上传。');
    }
    var info = detectFileType(file);
    if (!info) {
      throw validationError('只支持 JPG / PNG / WebP / AVIF 格式的照片。');
    }
    var size = await readImageSize(file);
    if (!size.width || !size.height) {
      throw validationError('无法读取图片尺寸，请换一张照片。');
    }
    return { file: file, type: info.type, ext: info.ext, width: size.width, height: size.height };
  }

  function makeStoragePath(kind, ext) {
    var stamp = Date.now() + '-' + Math.random().toString(36).slice(2, 10);
    return (kind === 'owner' ? 'owner/' : 'visitors/') + stamp + '.' + ext;
  }

  function valueOrNull(id) {
    var element = byId(id);
    if (!element) return null;
    var value = element.value.trim();
    return value || null;
  }

  function validateMetadata(nameId, dateId, titleId, captionId) {
    var name = valueOrNull(nameId);
    var date = valueOrNull(dateId);
    var title = valueOrNull(titleId);
    var caption = valueOrNull(captionId);

    if (!name) throw validationError('请填写署名。');
    if (name.length > 60) throw validationError('署名最多 60 个字。');
    if (!date) throw validationError('请选择拍摄日期。');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw validationError('拍摄日期格式不正确。');
    if (date > todayString()) throw validationError('拍摄日期不能晚于今天。');
    if (title && title.length > 80) throw validationError('标题最多 80 个字。');
    if (caption && caption.length > 300) throw validationError('说明最多 300 个字。');
    return { name: name, date: date, title: title, caption: caption };
  }

  function errorText(error) {
    var message = String((error && (error.message || error.error_description)) || error || '');
    if (/bucket/i.test(message)) {
      return '照片存储桶还没有准备好，请站长先检查 Supabase 的摄影集设置。';
    }
    if (/row-level security|permission|not allowed|violates/i.test(message)) {
      return '没有权限完成这个操作。请站长确认摄影集 SQL 已执行、站长邮箱正确。';
    }
    if (/payload|too large|maximum allowed size|exceed/i.test(message)) {
      return '照片太大或不符合格式限制，请压缩到 15 MB 以内再试。';
    }
    if (/invalid login|invalid credentials/i.test(message)) {
      return '邮箱或密码不正确。';
    }
    if (/password/i.test(message)) {
      return '密码不符合要求，请换一个至少 8 位、未在其他网站用过的密码。';
    }
    return '操作没有完成，请稍后再试。[' + message + ']';
  }

  function setBusy(button, busy, busyText) {
    if (!button) return;
    if (!button.dataset.idleText) button.dataset.idleText = button.textContent;
    button.disabled = !!busy;
    button.textContent = busy ? busyText : button.dataset.idleText;
  }

  function totalLabel(count) {
    return '共 ' + count + ' 帧';
  }

  async function handleVisitorSubmit(event) {
    event.preventDefault();
    var form = event.currentTarget;
    var submit = byId('visitorSubmit');
    var message = byId('visitorMessage');

    if (!photoClient) {
      setMessage(message, '上传服务还没有准备好，请稍后再试。', 'error');
      return;
    }
    if (submit && submit.disabled) return;

    try {
      setMessage(message, '', '');
      var meta = validateMetadata('visitorName', 'visitorDate', 'visitorTitle', 'visitorCaption');
      var consent = byId('visitorConsent');
      if (!consent || !consent.checked) throw validationError('请先勾选分享授权。');
      var fileInput = byId('visitorFile');
      var prepared = await prepareImage(fileInput && fileInput.files ? fileInput.files[0] : null);
      var path = makeStoragePath('visitor', prepared.ext);

      setBusy(submit, true, '上传中…');
      setMessage(message, '正在上传照片…', '');

      var upload = await photoClient.storage.from(config.pendingBucket).upload(path, prepared.file, {
        contentType: prepared.type,
        cacheControl: '31536000',
        upsert: false
      });
      if (upload.error) throw upload.error;

      var insert = await photoClient.from('photography_photos').insert({
        kind: 'visitor',
        status: 'pending',
        credit_name: meta.name,
        taken_date: meta.date,
        title: meta.title,
        caption: meta.caption,
        storage_bucket: config.pendingBucket,
        storage_path: path,
        mime_type: prepared.type,
        width: prepared.width,
        height: prepared.height
      });
      if (insert.error) throw insert.error;

      form.reset();
      setDefaults();
      setMessage(message, '已投递，等待站长审核。审核通过后，照片会和你的署名、日期一起出现在「访客的一帧」。', 'success');
    } catch (error) {
      setMessage(message, error && error.isValidation ? error.message : errorText(error), 'error');
    } finally {
      setBusy(submit, false);
    }
  }

  async function handleOwnerUpload(event) {
    event.preventDefault();
    var form = event.currentTarget;
    var submit = byId('ownerUploadSubmit');
    var message = byId('ownerUploadMessage');

    if (!isOwner(currentSession)) {
      setMessage(message, '请先用站长账号登录。', 'error');
      return;
    }
    if (submit && submit.disabled) return;

    try {
      setMessage(message, '', '');
      var meta = validateMetadata('ownerName', 'ownerDate', 'ownerTitle', 'ownerCaption');
      var fileInput = byId('ownerFile');
      var prepared = await prepareImage(fileInput && fileInput.files ? fileInput.files[0] : null);
      var path = makeStoragePath('owner', prepared.ext);

      setBusy(submit, true, '发布中…');
      setMessage(message, '正在发布照片…', '');

      var upload = await photoClient.storage.from(config.publicBucket).upload(path, prepared.file, {
        contentType: prepared.type,
        cacheControl: '31536000',
        upsert: false
      });
      if (upload.error) throw upload.error;

      var insert = await photoClient.from('photography_photos').insert({
        kind: 'owner',
        status: 'approved',
        credit_name: meta.name,
        taken_date: meta.date,
        title: meta.title,
        caption: meta.caption,
        storage_bucket: config.publicBucket,
        storage_path: path,
        mime_type: prepared.type,
        width: prepared.width,
        height: prepared.height
      });
      if (insert.error) {
        await photoClient.storage.from(config.publicBucket).remove([path]);
        throw insert.error;
      }

      form.reset();
      setDefaults();
      setMessage(message, '已发布到「我的镜头」。刷新摄影集就能看到它。', 'success');
    } catch (error) {
      setMessage(message, error && error.isValidation ? error.message : errorText(error), 'error');
    } finally {
      setBusy(submit, false);
    }
  }

  function isOwner(session) {
    return !!(
      session &&
      session.user &&
      ownerEmail &&
      String(session.user.email || '').toLowerCase() === ownerEmail
    );
  }

  async function handleLogin(event) {
    event.preventDefault();
    var submit = byId('ownerLoginSubmit');
    var message = byId('ownerLoginMessage');
    var emailInput = byId('ownerLoginEmail');
    var passwordInput = byId('ownerLoginPassword');

    if (!photoClient) {
      setMessage(message, '登录服务还没有准备好，请稍后再试。', 'error');
      return;
    }
    if (submit && submit.disabled) return;

    var email = String(emailInput && emailInput.value || '').trim().toLowerCase();
    var password = String(passwordInput && passwordInput.value || '');
    if (!email || !password) {
      setMessage(message, '请输入站长邮箱和密码。', 'error');
      return;
    }
    if (email !== ownerEmail) {
      setMessage(message, '请使用站长邮箱登录。', 'error');
      return;
    }

    setBusy(submit, true, '登录中…');
    setMessage(message, '', '');
    try {
      var result = await photoClient.auth.signInWithPassword({ email: email, password: password });
      if (result.error) throw result.error;
      if (!isOwner(result.data && result.data.session)) {
        await photoClient.auth.signOut();
        setMessage(message, '这个账号不是站长邮箱，已退出。', 'error');
      } else if (passwordInput) {
        passwordInput.value = '';
      }
    } catch (error) {
      setMessage(message, errorText(error), 'error');
    } finally {
      setBusy(submit, false);
    }
  }

  async function handleLogout() {
    if (!photoClient) return;
    await photoClient.auth.signOut();
  }

  async function handleSetPassword(event) {
    event.preventDefault();
    var submit = byId('ownerSetPassword');
    var message = byId('ownerPasswordMessage');
    var passwordInput = byId('ownerNewPassword');
    var confirmInput = byId('ownerNewPasswordConfirm');

    if (!isOwner(currentSession) || !photoClient) {
      setMessage(message, '请先用站长账号登录。', 'error');
      return;
    }
    if (submit && submit.disabled) return;

    var password = String(passwordInput && passwordInput.value || '');
    var confirmation = String(confirmInput && confirmInput.value || '');
    if (password.length < 8) {
      setMessage(message, '密码至少需要 8 位。', 'error');
      return;
    }
    if (password.length > 72) {
      setMessage(message, '密码最多 72 位。', 'error');
      return;
    }
    if (password !== confirmation) {
      setMessage(message, '两次输入的密码不一致。', 'error');
      return;
    }

    setBusy(submit, true, '保存中…');
    setMessage(message, '', '');
    try {
      var result = await photoClient.auth.updateUser({ password: password });
      if (result.error) throw result.error;
      if (passwordInput) passwordInput.value = '';
      if (confirmInput) confirmInput.value = '';
      setMessage(message, '密码已保存。下次可以直接用邮箱和密码登录。', 'success');
    } catch (error) {
      setMessage(message, errorText(error), 'error');
    } finally {
      setBusy(submit, false);
    }
  }

  async function loadPending() {
    if (!isOwner(currentSession)) return;
    var list = byId('ownerPendingList');
    var empty = byId('ownerPendingEmpty');
    var count = byId('ownerPendingCount');
    var message = byId('ownerPendingMessage');
    if (!list) return;

    if (count) count.textContent = '加载中…';
    setMessage(message, '', '');
    try {
      var result = await photoClient
        .from('photography_photos')
        .select('id, kind, status, credit_name, taken_date, title, caption, storage_bucket, storage_path, mime_type, width, height, created_at')
        .eq('status', 'pending')
        .order('created_at', { ascending: true })
        .limit(200);
      if (result.error) throw result.error;

      var rows = result.data || [];
      var signedUrls = {};
      await Promise.all(rows.map(async function (row) {
        try {
          var signed = await photoClient.storage
            .from(row.storage_bucket || config.pendingBucket)
            .createSignedUrl(row.storage_path, 3600);
          signedUrls[row.id] = signed.data && signed.data.signedUrl ? signed.data.signedUrl : '';
        } catch (error) {
          signedUrls[row.id] = '';
        }
      }));

      list.replaceChildren();
      rows.forEach(function (row) {
        list.appendChild(createPendingCard(row, signedUrls[row.id], message));
      });
      if (empty) empty.hidden = rows.length !== 0;
      if (count) count.textContent = totalLabel(rows.length);
    } catch (error) {
      if (count) count.textContent = '加载失败';
      if (empty) empty.hidden = true;
      setMessage(message, errorText(error), 'error');
    }
  }

  function createPendingCard(row, signedUrl, message) {
    var card = document.createElement('article');
    card.className = 'photo-pending-card';

    if (signedUrl) {
      var image = document.createElement('img');
      image.className = 'photo-pending-image';
      image.src = signedUrl;
      image.alt = '待审核照片：' + row.credit_name;
      image.loading = 'lazy';
      image.decoding = 'async';
      card.appendChild(image);
    } else {
      var broken = document.createElement('div');
      broken.className = 'photo-pending-image';
      broken.style.display = 'grid';
      broken.style.placeItems = 'center';
      broken.style.color = 'var(--muted)';
      broken.style.fontSize = '0.75rem';
      broken.textContent = '无法预览照片';
      card.appendChild(broken);
    }

    var body = document.createElement('div');
    body.className = 'photo-pending-body';

    var meta = document.createElement('div');
    meta.className = 'photo-pending-meta';
    meta.textContent = row.credit_name;

    var date = document.createElement('time');
    date.className = 'photo-pending-date';
    date.dateTime = row.taken_date || '';
    date.textContent = formatDate(row.taken_date);

    var title = document.createElement('p');
    title.className = 'photo-pending-title';
    title.textContent = [row.title, row.caption].filter(Boolean).join(' · ') || '（没有附加说明）';

    var actions = document.createElement('div');
    actions.className = 'photo-pending-actions';

    var approve = document.createElement('button');
    approve.type = 'button';
    approve.className = 'demo-btn demo-btn--primary';
    approve.textContent = '通过并发布';

    var reject = document.createElement('button');
    reject.type = 'button';
    reject.className = 'demo-btn';
    reject.textContent = '拒绝';

    approve.addEventListener('click', function () {
      approvePending(row, approve, reject, message);
    });
    reject.addEventListener('click', function () {
      rejectPending(row, approve, reject, message);
    });

    actions.appendChild(approve);
    actions.appendChild(reject);
    body.appendChild(meta);
    body.appendChild(date);
    body.appendChild(title);
    body.appendChild(actions);
    card.appendChild(body);
    return card;
  }

  async function approvePending(row, approveButton, rejectButton, message) {
    if (approveButton.disabled || rejectButton.disabled) return;
    approveButton.disabled = true;
    rejectButton.disabled = true;
    approveButton.textContent = '发布中…';
    setMessage(message, '', '');

    var newPath = 'visitors/' + String(row.storage_path).split('/').pop();
    var sourceBucket = row.storage_bucket || config.pendingBucket;

    try {
      var download = await photoClient.storage.from(sourceBucket).download(row.storage_path);
      if (download.error) throw download.error;

      var upload = await photoClient.storage.from(config.publicBucket).upload(newPath, download.data, {
        contentType: row.mime_type || download.data.type || 'image/jpeg',
        cacheControl: '31536000',
        upsert: false
      });
      if (upload.error) throw upload.error;

      var update = await photoClient
        .from('photography_photos')
        .update({
          status: 'approved',
          storage_bucket: config.publicBucket,
          storage_path: newPath,
          reviewed_at: new Date().toISOString()
        })
        .eq('id', row.id)
        .eq('status', 'pending');
      if (update.error) {
        await photoClient.storage.from(config.publicBucket).remove([newPath]);
        throw update.error;
      }

      await photoClient.storage.from(sourceBucket).remove([row.storage_path]);
      await loadPending();
      setMessage(message, '已通过并发布；它会出现在「访客的一帧」。', 'success');
    } catch (error) {
      approveButton.disabled = false;
      rejectButton.disabled = false;
      approveButton.textContent = '通过并发布';
      setMessage(message, errorText(error), 'error');
    }
  }

  async function rejectPending(row, approveButton, rejectButton, message) {
    if (approveButton.disabled || rejectButton.disabled) return;
    if (!window.confirm('确定拒绝这条访客投稿并删除照片吗？此操作不可恢复。')) return;
    approveButton.disabled = true;
    rejectButton.disabled = true;
    rejectButton.textContent = '删除中…';
    setMessage(message, '', '');

    try {
      var sourceBucket = row.storage_bucket || config.pendingBucket;
      await photoClient.storage.from(sourceBucket).remove([row.storage_path]);
      var removal = await photoClient.from('photography_photos').delete().eq('id', row.id);
      if (removal.error) throw removal.error;
      await loadPending();
      setMessage(message, '已拒绝并删除这条投稿。', 'success');
    } catch (error) {
      approveButton.disabled = false;
      rejectButton.disabled = false;
      rejectButton.textContent = '拒绝';
      setMessage(message, errorText(error), 'error');
    }
  }

  function renderAuth(session) {
    currentSession = session || null;
    var signedOut = byId('ownerSignedOut');
    var signedIn = byId('ownerSignedIn');
    if (!signedOut || !signedIn) return;

    if (isOwner(currentSession)) {
      signedOut.hidden = true;
      signedIn.hidden = false;
      var email = byId('ownerCurrentEmail');
      if (email) email.textContent = currentSession.user.email;
      if ((authFlowType === 'invite' || authFlowType === 'recovery') && !invitePromptShown) {
        invitePromptShown = true;
        var passwordPanel = byId('ownerPasswordPanel');
        if (passwordPanel) passwordPanel.open = true;
        setMessage(byId('ownerPasswordMessage'), '你已通过邮件链接登录。请设置一个登录密码，以后就可以用邮箱和密码登录。', 'success');
      }
      loadPending();
      return;
    }

    signedIn.hidden = true;
    signedOut.hidden = false;
    var list = byId('ownerPendingList');
    if (list) list.replaceChildren();
    var count = byId('ownerPendingCount');
    if (count) count.textContent = '加载中…';

    if (session) {
      var loginMessage = byId('ownerLoginMessage');
      setMessage(loginMessage, '当前登录账号不是站长邮箱，已退出。', 'error');
      photoClient.auth.signOut();
    }
  }

  function setDefaults() {
    var today = todayString();
    ['visitorDate', 'ownerDate'].forEach(function (id) {
      var input = byId(id);
      if (!input) return;
      input.max = today;
      if (!input.value) input.value = today;
    });
    var loginEmail = byId('ownerLoginEmail');
    if (loginEmail && !loginEmail.value) loginEmail.value = config.ownerEmail;
    var ownerName = byId('ownerName');
    if (ownerName && !ownerName.value) ownerName.value = config.ownerName || '';
  }

  function showFatal() {
    ['visitorSubmit', 'ownerUploadSubmit', 'ownerLoginSubmit'].forEach(function (id) {
      var button = byId(id);
      if (button) button.disabled = true;
    });
    setMessage(byId('visitorMessage'), '上传服务暂时没有准备好。', 'error');
    setMessage(byId('ownerLoginMessage'), '登录服务暂时没有准备好。', 'error');
    setMessage(byId('ownerUploadMessage'), '上传服务暂时没有准备好。', 'error');
  }

  function initialize() {
    if (!config || !window.supabase || typeof window.supabase.createClient !== 'function') {
      showFatal();
      return;
    }

    ownerEmail = String(config.ownerEmail || '').trim().toLowerCase();
    try {
      var hashParams = new URLSearchParams(String(window.location.hash || '').replace(/^#/, ''));
      var queryParams = new URLSearchParams(String(window.location.search || ''));
      authFlowType = hashParams.get('type') || queryParams.get('type') || '';
    } catch (error) {
      authFlowType = '';
    }
    try {
      photoClient = window.supabase.createClient(config.supabaseUrl, config.supabaseKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      });
    } catch (error) {
      showFatal();
      return;
    }

    setDefaults();

    var visitorForm = byId('visitorForm');
    if (visitorForm) visitorForm.addEventListener('submit', handleVisitorSubmit);
    var ownerUploadForm = byId('ownerUploadForm');
    if (ownerUploadForm) ownerUploadForm.addEventListener('submit', handleOwnerUpload);
    var ownerLoginForm = byId('ownerLoginForm');
    if (ownerLoginForm) ownerLoginForm.addEventListener('submit', handleLogin);
    var ownerPasswordForm = byId('ownerPasswordForm');
    if (ownerPasswordForm) ownerPasswordForm.addEventListener('submit', handleSetPassword);

    var ownerRefresh = byId('ownerRefresh');
    if (ownerRefresh) ownerRefresh.addEventListener('click', loadPending);
    var ownerLogout = byId('ownerLogout');
    if (ownerLogout) ownerLogout.addEventListener('click', handleLogout);

    photoClient.auth.onAuthStateChange(function (_event, session) {
      window.setTimeout(function () {
        renderAuth(session);
      }, 0);
    });

    photoClient.auth.getSession().then(function (result) {
      renderAuth(result && result.data ? result.data.session : null);
    });
  }

  initialize();
})();
