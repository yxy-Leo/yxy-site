(function () {
  'use strict';

  var config = window.PHOTO_CONFIG;
  var byId = function (id) { return document.getElementById(id); };
  var photoClient = null;
  var currentSession = null;
  var ownerEmail = '';
  var authFlowType = '';
  var invitePromptShown = false;
  var albums = [];
  var ownerPhotos = [];
  var editingAlbum = null;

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

  function formatTimestamp(value) {
    if (!value) return '';
    var date = new Date(value);
    if (isNaN(date.getTime())) return '';
    var year = date.getFullYear();
    var month = String(date.getMonth() + 1).padStart(2, '0');
    var day = String(date.getDate()).padStart(2, '0');
    var hour = String(date.getHours()).padStart(2, '0');
    var minute = String(date.getMinutes()).padStart(2, '0');
    return year + '.' + month + '.' + day + ' ' + hour + ':' + minute;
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

  function makeAlbumStoragePath(albumId, ext) {
    var stamp = Date.now() + '-' + Math.random().toString(36).slice(2, 10);
    return albumId + '/' + stamp + '.' + ext;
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
    return '操作没有完成，请稍后再试。';
  }

  function commentErrorText(error) {
    var message = String((error && (error.message || error.error_description)) || error || '');
    if (/Could not find the function|schema cache|does not exist/i.test(message)) {
      return '评论功能还没有初始化，请站长先运行日志和留言 SQL。';
    }
    if (/row-level security|permission|not allowed|violates/i.test(message)) {
      return '没有权限完成这个评论操作，请确认站长账号和日志评论权限。';
    }
    return '评论操作没有完成，请稍后再试。';
  }

  function albumErrorText(error) {
    var message = String((error && (error.message || error.error_description)) || error || '');
    if (/相册|旧存储|密码/.test(message)) return message;
    if (/Could not find the function|schema cache|does not exist/i.test(message)) {
      return '相册功能还没有初始化，请站长先运行摄影集升级 SQL。';
    }
    if (/anonymous sign/i.test(message)) {
      return '匿名登录还没有启用，请站长在 Supabase 中开启 Anonymous Sign-Ins。';
    }
    if (/bucket/i.test(message)) {
      return '相册存储桶还没有准备好，请确认摄影集升级 SQL 已执行。';
    }
    if (/row-level security|permission|not allowed|violates/i.test(message)) {
      return '没有权限完成这个操作，请确认站长账号和相册权限。';
    }
    return errorText(error);
  }

  async function photoDisplayUrl(photo, expiresIn) {
    if (!photoClient || !photo) return '';
    var bucket = photo.storage_bucket || config.publicBucket;
    if (bucket === config.publicBucket) {
      var publicUrl = photoClient.storage.from(bucket).getPublicUrl(photo.storage_path);
      return publicUrl && publicUrl.data ? publicUrl.data.publicUrl : '';
    }
    var signed = await photoClient.storage.from(bucket).createSignedUrl(photo.storage_path, expiresIn || 3600);
    if (signed.error) throw signed.error;
    return signed.data && signed.data.signedUrl ? signed.data.signedUrl : '';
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
      if (window.YXYVisitorName && window.YXYVisitorName.isReserved(meta.name)) {
        throw validationError(window.YXYVisitorName.message);
      }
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
      var albumId = valueOrNull('ownerAlbum');
      if (!albumId) throw validationError('请先选择要放入的相册。');
      var targetAlbum = albums.filter(function (album) { return album.id === albumId; })[0];
      if (!targetAlbum) throw validationError('所选相册不存在，请刷新页面后再试。');
      var meta = validateMetadata('ownerName', 'ownerDate', 'ownerPhotoTitle', 'ownerCaption');
      var fileInput = byId('ownerFile');
      var prepared = await prepareImage(fileInput && fileInput.files ? fileInput.files[0] : null);
      var path = makeAlbumStoragePath(albumId, prepared.ext);

      setBusy(submit, true, '发布中…');
      setMessage(message, '正在发布照片…', '');

      var upload = await photoClient.storage.from(config.albumBucket).upload(path, prepared.file, {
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
        album_id: albumId,
        storage_bucket: config.albumBucket,
        storage_path: path,
        mime_type: prepared.type,
        width: prepared.width,
        height: prepared.height
      });
      if (insert.error) {
        await photoClient.storage.from(config.albumBucket).remove([path]);
        throw insert.error;
      }

      form.reset();
      setDefaults();
      var albumSelect = byId('ownerAlbum');
      if (albumSelect) albumSelect.value = albumId;
      await loadAlbumManager();
      if (albumSelect) albumSelect.value = albumId;
      setMessage(
        message,
        '已发布到相册「' + targetAlbum.title + '」。' +
          (targetAlbum.visibility === 'private'
            ? '这是私密相册，访客需要输入相册密码才能看到它。'
            : '刷新摄影集就能看到它。'),
        'success'
      );
    } catch (error) {
      setMessage(message, error && error.isValidation ? error.message : errorText(error), 'error');
    } finally {
      setBusy(submit, false);
    }
  }

  var albumManagerPromise = null;
  var albumManagerReloadNeeded = false;

  async function fetchOwnerPhotos() {
    var result = await photoClient
      .from('photography_photos')
      .select('id, album_id, taken_date, title, caption, credit_name, storage_bucket, storage_path, mime_type, width, height, created_at')
      .eq('kind', 'owner')
      .order('taken_date', { ascending: false })
      .order('created_at', { ascending: false });
    if (result.error) throw result.error;
    return result.data || [];
  }

  async function migrateLegacyOwnerPhotos(photos) {
    var mimeExtensions = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/avif': 'avif'
    };

    for (var i = 0; i < photos.length; i++) {
      var photo = photos[i];
      if (!photo.album_id) throw new Error('旧照片还没有指定相册，无法迁移。');
      var ext = String(photo.storage_path || '').split('.').pop().toLowerCase();
      if (!/^(jpg|jpeg|png|webp|avif)$/.test(ext)) {
        ext = mimeExtensions[photo.mime_type] || 'jpg';
      }
      var newPath = makeAlbumStoragePath(photo.album_id, ext);

      var download = await photoClient.storage.from(config.publicBucket).download(photo.storage_path);
      if (download.error) throw download.error;
      var upload = await photoClient.storage.from(config.albumBucket).upload(newPath, download.data, {
        contentType: photo.mime_type || download.data.type || 'image/jpeg',
        cacheControl: '31536000',
        upsert: false
      });
      if (upload.error) throw upload.error;

      var update = await photoClient
        .from('photography_photos')
        .update({ storage_bucket: config.albumBucket, storage_path: newPath })
        .eq('id', photo.id);
      if (update.error) {
        await photoClient.storage.from(config.albumBucket).remove([newPath]);
        throw update.error;
      }

      var removeOld = await photoClient.storage.from(config.publicBucket).remove([photo.storage_path]);
      if (removeOld.error) throw removeOld.error;
    }
  }

  function renderOwnerAlbumSelect() {
    var select = byId('ownerAlbum');
    if (!select) return;
    var previous = select.value;
    select.replaceChildren();

    if (!albums.length) {
      var placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.textContent = '还没有相册，请先在相册管理里新建';
      select.appendChild(placeholder);
      select.disabled = true;
      return;
    }

    select.disabled = false;
    albums.forEach(function (album) {
      var option = document.createElement('option');
      option.value = album.id;
      option.textContent = album.title + '（' + (album.visibility === 'private' ? '私密' : '公开') + '）';
      select.appendChild(option);
    });
    if (previous && albums.some(function (album) { return album.id === previous; })) {
      select.value = previous;
    } else {
      select.value = albums[0].id;
    }
  }

  function syncAlbumPasswordFields() {
    var visibility = byId('albumVisibility');
    var fields = byId('albumPasswordFields');
    var password = byId('albumPassword');
    var passwordConfirm = byId('albumPasswordConfirm');
    var hint = byId('albumPasswordHint');
    if (!visibility || !fields) return;

    var isPrivate = visibility.value === 'private';
    fields.hidden = !isPrivate;
    var keepingPassword = !!(editingAlbum && editingAlbum.visibility === 'private');

    if (password) password.placeholder = keepingPassword ? '留空保持原密码' : '至少 4 位';
    if (passwordConfirm) passwordConfirm.placeholder = keepingPassword ? '留空保持原密码' : '再输入一次';
    if (hint) {
      hint.textContent = keepingPassword
        ? '留空则保持原密码；填写新密码会要求访客重新输入。'
        : '访客要查看这个相册，需要输入这个密码（至少 4 位）。';
    }
  }

  function closeAlbumForm() {
    editingAlbum = null;
    var form = byId('albumForm');
    if (form) form.hidden = true;
    var password = byId('albumPassword');
    if (password) password.value = '';
    var passwordConfirm = byId('albumPasswordConfirm');
    if (passwordConfirm) passwordConfirm.value = '';
  }

  function openAlbumForm(album) {
    editingAlbum = album || null;
    var form = byId('albumForm');
    if (!form) return;
    byId('albumId').value = editingAlbum ? editingAlbum.id : '';
    byId('albumTitle').value = editingAlbum ? editingAlbum.title : '';
    byId('albumDescription').value = editingAlbum && editingAlbum.description ? editingAlbum.description : '';
    byId('albumVisibility').value = editingAlbum ? editingAlbum.visibility : 'public';
    byId('albumPassword').value = '';
    byId('albumPasswordConfirm').value = '';
    var submit = byId('albumSubmit');
    if (submit) {
      submit.textContent = editingAlbum ? '保存设置' : '创建相册';
      submit.dataset.idleText = editingAlbum ? '保存设置' : '创建相册';
    }
    form.hidden = false;
    syncAlbumPasswordFields();
    setMessage(byId('albumManagerMessage'), '', '');
    if (typeof form.scrollIntoView === 'function') form.scrollIntoView({ block: 'nearest' });
    var title = byId('albumTitle');
    if (title) title.focus();
  }

  async function handleAlbumSubmit(event) {
    event.preventDefault();
    var submit = byId('albumSubmit');
    var message = byId('albumManagerMessage');
    if (submit && submit.disabled) return;
    if (!isOwner(currentSession)) {
      setMessage(message, '请先用站长账号登录。', 'error');
      return;
    }

    try {
      setMessage(message, '', '');
      var title = (byId('albumTitle').value || '').trim();
      var description = (byId('albumDescription').value || '').trim();
      var visibility = byId('albumVisibility').value;
      if (!title) throw validationError('请填写相册名。');
      if (title.length > 60) throw validationError('相册名最多 60 个字。');
      if (description.length > 300) throw validationError('相册说明最多 300 个字。');

      var password = byId('albumPassword').value || '';
      var passwordConfirm = byId('albumPasswordConfirm').value || '';
      var keepingPassword = !!(editingAlbum && editingAlbum.visibility === 'private');
      if (visibility === 'private') {
        if (password || passwordConfirm) {
          if (password.length < 4 || password.length > 72) {
            throw validationError('私密相册密码需为 4–72 位。');
          }
          if (password !== passwordConfirm) throw validationError('两次输入的密码不一致。');
        } else if (!keepingPassword) {
          throw validationError('私密相册必须设置密码（至少 4 位）。');
        }
      } else {
        password = '';
        passwordConfirm = '';
      }

      var editing = editingAlbum;
      if (submit) submit.dataset.idleText = editing ? '保存设置' : '创建相册';
      setBusy(submit, true, editing ? '保存中…' : '创建中…');

      var result;
      if (editing) {
        result = await photoClient.rpc('photo_album_update', {
          p_album_id: editing.id,
          p_title: title,
          p_description: description || null,
          p_visibility: visibility,
          p_password: visibility === 'private' && password ? password : null
        });
      } else {
        result = await photoClient.rpc('photo_album_create', {
          p_title: title,
          p_description: description || null,
          p_visibility: visibility,
          p_password: visibility === 'private' ? password : null
        });
      }
      if (result.error) throw result.error;

      var newId = !editing && result.data ? String(result.data) : '';
      closeAlbumForm();
      await loadAlbumManager();
      if (newId) {
        var albumSelect = byId('ownerAlbum');
        if (albumSelect) albumSelect.value = newId;
      }
      setMessage(
        message,
        editing
          ? '相册设置已保存。'
          : '已创建' + (visibility === 'private' ? '私密' : '公开') + '相册「' + title + '」。',
        'success'
      );
    } catch (error) {
      setMessage(message, error && error.isValidation ? error.message : albumErrorText(error), 'error');
    } finally {
      setBusy(submit, false);
    }
  }

  function createManagePhotoRow(photo) {
    var item = document.createElement('li');
    item.className = 'photo-manage-photo';

    var image = document.createElement('img');
    image.className = 'photo-manage-thumb';
    image.alt = '';
    image.loading = 'lazy';
    image.hidden = true;
    photoDisplayUrl(photo).then(function (url) {
      if (!url) return;
      image.src = url;
      image.hidden = false;
    }).catch(function () {});

    var info = document.createElement('div');
    info.className = 'photo-manage-photo-info';

    var title = document.createElement('span');
    title.className = 'photo-manage-photo-title';
    title.textContent = photo.title || '未命名照片';

    var meta = document.createElement('span');
    meta.className = 'photo-manage-photo-meta';
    meta.textContent = formatDate(photo.taken_date) + (photo.credit_name ? ' · ' + photo.credit_name : '');

    info.appendChild(title);
    info.appendChild(meta);

    var remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'demo-btn photo-manage-danger';
    remove.textContent = '删除照片';
    remove.setAttribute('aria-label', '删除照片：' + (photo.title || formatDate(photo.taken_date) || '未命名照片'));
    remove.addEventListener('click', function () {
      handleDeletePhoto(photo);
    });

    item.appendChild(image);
    item.appendChild(info);
    item.appendChild(remove);
    return item;
  }

  function createManageAlbumCard(album, photos) {
    var card = document.createElement('article');
    card.className = 'photo-manage-card';

    var head = document.createElement('div');
    head.className = 'photo-manage-head';

    var details = document.createElement('div');
    var titleRow = document.createElement('div');
    titleRow.className = 'photo-manage-title-row';

    var title = document.createElement('h4');
    title.className = 'photo-manage-title';
    title.textContent = album.title;

    var badge = document.createElement('span');
    badge.className = 'photo-manage-badge' + (album.visibility === 'private' ? ' photo-manage-badge--private' : '');
    badge.textContent = album.visibility === 'private' ? '私密' : '公开';

    titleRow.appendChild(title);
    titleRow.appendChild(badge);
    details.appendChild(titleRow);

    var meta = document.createElement('p');
    meta.className = 'photo-manage-meta';
    meta.textContent = '共 ' + photos.length + ' 张照片' +
      (album.visibility === 'private' ? ' · 访客需要密码查看' : ' · 展示在摄影集里');
    details.appendChild(meta);

    if (album.description) {
      var description = document.createElement('p');
      description.className = 'photo-manage-description';
      description.textContent = album.description;
      details.appendChild(description);
    }

    var actions = document.createElement('div');
    actions.className = 'photo-manage-actions';

    var edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'demo-btn';
    edit.textContent = '编辑设置';
    edit.addEventListener('click', function () {
      openAlbumForm(album);
    });

    var removeAlbum = document.createElement('button');
    removeAlbum.type = 'button';
    removeAlbum.className = 'demo-btn photo-manage-danger';
    removeAlbum.textContent = '删除相册';
    removeAlbum.addEventListener('click', function () {
      handleDeleteAlbum(album);
    });

    actions.appendChild(edit);
    actions.appendChild(removeAlbum);
    head.appendChild(details);
    head.appendChild(actions);
    card.appendChild(head);

    if (photos.length) {
      var list = document.createElement('ul');
      list.className = 'photo-manage-photos';
      photos.forEach(function (photo) {
        list.appendChild(createManagePhotoRow(photo));
      });
      card.appendChild(list);
    } else {
      var empty = document.createElement('p');
      empty.className = 'photo-manage-empty';
      empty.textContent = '这个相册还没有照片。请在上方的“上传我的照片”里添加。';
      card.appendChild(empty);
    }

    return card;
  }

  async function renderAlbumManager() {
    var list = byId('albumManagerList');
    var empty = byId('albumManagerEmpty');
    var count = byId('ownerAlbumCount');
    if (!list) return;

    list.replaceChildren();
    if (!albums.length) {
      if (empty) empty.hidden = false;
      if (count) count.textContent = '0 本';
      return;
    }
    if (empty) empty.hidden = true;
    if (count) count.textContent = albums.length + ' 本';

    albums.forEach(function (album) {
      var photos = ownerPhotos.filter(function (photo) { return photo.album_id === album.id; });
      list.appendChild(createManageAlbumCard(album, photos));
    });
  }

  async function loadAlbumManagerNow() {
    if (!photoClient || !isOwner(currentSession)) return;
    var message = byId('albumManagerMessage');
    var count = byId('ownerAlbumCount');
    var list = byId('albumManagerList');
    var empty = byId('albumManagerEmpty');
    if (count) count.textContent = '加载中…';

    try {
      var albumResult = await photoClient
        .from('photography_albums')
        .select('id, title, description, visibility, sort_order, created_at, updated_at')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true });
      if (albumResult.error) throw albumResult.error;
      albums = albumResult.data || [];
      ownerPhotos = await fetchOwnerPhotos();

      var legacy = ownerPhotos.filter(function (photo) {
        return photo.storage_bucket === config.publicBucket;
      });
      var migrationError = null;
      var migrated = false;
      if (legacy.length) {
        setMessage(message, '正在把旧版照片迁移到相册私有存储…', '');
        try {
          await migrateLegacyOwnerPhotos(legacy);
          ownerPhotos = await fetchOwnerPhotos();
          migrated = true;
        } catch (error) {
          migrationError = error;
        }
      }

      renderOwnerAlbumSelect();
      await renderAlbumManager();

      if (migrationError) {
        setMessage(message, '旧照片迁移没有完成：' + albumErrorText(migrationError), 'error');
      } else if (migrated) {
        setMessage(message, '旧照片已迁移到相册私有存储，现在可以安全地把相册设为私密了。', 'success');
      } else {
        setMessage(message, '', '');
      }
    } catch (error) {
      albums = [];
      ownerPhotos = [];
      if (list) list.replaceChildren();
      if (empty) empty.hidden = true;
      if (count) count.textContent = '暂不可用';
      renderOwnerAlbumSelect();
      setMessage(message, albumErrorText(error), 'error');
    }
  }

  function loadAlbumManager() {
    if (!photoClient || !isOwner(currentSession)) return Promise.resolve();
    if (albumManagerPromise) {
      albumManagerReloadNeeded = true;
      return albumManagerPromise;
    }
    albumManagerPromise = (async function () {
      try {
        do {
          albumManagerReloadNeeded = false;
          await loadAlbumManagerNow();
        } while (albumManagerReloadNeeded);
      } finally {
        albumManagerPromise = null;
      }
    })();
    return albumManagerPromise;
  }

  async function handleDeletePhoto(photo) {
    if (!isOwner(currentSession)) return;
    var label = photo.title || formatDate(photo.taken_date) || '这张照片';
    if (!window.confirm('确定删除照片「' + label + '」吗？此操作无法撤销。')) return;

    var message = byId('albumManagerMessage');
    try {
      setMessage(byId('ownerUploadMessage'), '', '');
      setMessage(message, '正在删除照片…', '');
      var deleteResult = await photoClient.from('photography_photos').delete().eq('id', photo.id);
      if (deleteResult.error) throw deleteResult.error;

      var removeResult = await photoClient.storage.from(photo.storage_bucket).remove([photo.storage_path]);
      if (removeResult.error) {
        await loadAlbumManager();
        setMessage(message, '照片记录已删除，但存储文件没有清理成功。请稍后重试，或到 Supabase Storage 手动清理。', 'error');
        return;
      }
      await loadAlbumManager();
      setMessage(message, '已删除照片。', 'success');
    } catch (error) {
      setMessage(message, albumErrorText(error), 'error');
    }
  }

  async function handleDeleteAlbum(album) {
    if (!isOwner(currentSession)) return;
    var photos = ownerPhotos.filter(function (photo) { return photo.album_id === album.id; });
    var question = '确定删除相册「' + album.title + '」吗？' +
      (photos.length ? '里面的 ' + photos.length + ' 张照片也会一并删除，' : '') +
      '此操作无法撤销。';
    if (!window.confirm(question)) return;

    var message = byId('albumManagerMessage');
    try {
      setMessage(byId('ownerUploadMessage'), '', '');
      setMessage(message, '正在删除相册…', '');
      for (var i = 0; i < photos.length; i++) {
        var removeResult = await photoClient.storage.from(photos[i].storage_bucket).remove([photos[i].storage_path]);
        if (removeResult.error) throw removeResult.error;
      }
      var result = await photoClient.rpc('photo_album_delete', { p_album_id: album.id });
      if (result.error) throw result.error;
      if (editingAlbum && editingAlbum.id === album.id) closeAlbumForm();
      await loadAlbumManager();
      setMessage(message, '已删除相册「' + album.title + '」。', 'success');
    } catch (error) {
      setMessage(message, albumErrorText(error), 'error');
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
      await loadPublishedVisitorPhotos();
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

  async function loadPublishedVisitorPhotos() {
    if (!isOwner(currentSession)) return;
    var list = byId('ownerVisitorList');
    var empty = byId('ownerVisitorEmpty');
    var count = byId('ownerVisitorCount');
    var message = byId('ownerVisitorMessage');
    var refresh = byId('ownerVisitorRefresh');
    if (!list) return;

    if (refresh) refresh.disabled = true;
    if (count) count.textContent = '加载中…';
    setMessage(message, '', '');

    try {
      var result = await photoClient
        .from('photography_photos')
        .select('id, kind, status, credit_name, taken_date, title, caption, storage_bucket, storage_path, mime_type, width, height, created_at')
        .eq('kind', 'visitor')
        .eq('status', 'approved')
        .order('taken_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(200);
      if (result.error) throw result.error;

      var rows = result.data || [];
      var imageUrls = {};
      await Promise.all(rows.map(async function (row) {
        try {
          imageUrls[row.id] = await photoDisplayUrl(row);
        } catch (error) {
          imageUrls[row.id] = '';
        }
      }));

      list.replaceChildren();
      rows.forEach(function (row) {
        list.appendChild(createPublishedVisitorCard(row, imageUrls[row.id], message));
      });
      if (empty) empty.hidden = rows.length !== 0;
      if (count) count.textContent = totalLabel(rows.length);
    } catch (error) {
      if (count) count.textContent = '加载失败';
      if (empty) empty.hidden = true;
      setMessage(message, errorText(error), 'error');
    } finally {
      if (refresh) refresh.disabled = false;
    }
  }

  function createPublishedVisitorCard(row, imageUrl, message) {
    var card = document.createElement('article');
    card.className = 'photo-pending-card';

    if (imageUrl) {
      var image = document.createElement('img');
      image.className = 'photo-pending-image';
      image.src = imageUrl;
      image.alt = '访客照片：' + row.credit_name;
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

    var remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'demo-btn photo-visitor-delete';
    remove.textContent = '删除照片';
    remove.setAttribute('aria-label', '删除访客照片：' + row.credit_name);
    remove.addEventListener('click', function () {
      deletePublishedVisitorPhoto(row, remove, message);
    });

    actions.appendChild(remove);
    body.appendChild(meta);
    body.appendChild(date);
    body.appendChild(title);
    body.appendChild(actions);
    card.appendChild(body);
    return card;
  }

  async function deletePublishedVisitorPhoto(row, button, message) {
    if (button && button.disabled) return;
    if (!window.confirm('确定删除访客「' + row.credit_name + '」的照片吗？删除后会从首页「访客的一帧」和存储中永久移除，无法恢复。')) return;

    if (button) {
      button.disabled = true;
      button.textContent = '删除中…';
    }
    setMessage(message, '', '');

    var sourceBucket = row.storage_bucket || config.publicBucket;
    var rowDeleted = false;
    try {
      var removal = await photoClient.from('photography_photos').delete().eq('id', row.id);
      if (removal.error) throw removal.error;
      rowDeleted = true;

      var objectRemoval = await photoClient.storage.from(sourceBucket).remove([row.storage_path]);
      if (objectRemoval.error) throw objectRemoval.error;

      await loadPublishedVisitorPhotos();
      setMessage(message, '已删除访客「' + row.credit_name + '」的照片。刷新首页后「访客的一帧」会更新。', 'success');
    } catch (error) {
      if (rowDeleted) {
        await loadPublishedVisitorPhotos();
        setMessage(message, '照片已从首页移除，但存储文件没有清理成功。请稍后重试或到 Supabase Storage 清理。', 'error');
      } else {
        if (button) {
          button.disabled = false;
          button.textContent = '删除照片';
        }
        setMessage(message, errorText(error), 'error');
      }
    }
  }

  async function loadOwnerLogs() {
    if (!isOwner(currentSession)) return;
    var list = byId('ownerLogList');
    var empty = byId('ownerLogEmpty');
    var count = byId('ownerLogCount');
    var refresh = byId('ownerLogRefresh');
    if (!list) return;

    if (refresh) refresh.disabled = true;
    if (count) count.textContent = '加载中…';
    setMessage(byId('ownerLogMessage'), '', '');
    try {
      var result = await photoClient
        .from('journal_logs')
        .select('id, title, content, log_date, created_at, updated_at')
        .order('log_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(200);
      if (result.error) throw result.error;

      var rows = result.data || [];
      list.replaceChildren();
      rows.forEach(function (row) {
        list.appendChild(createOwnerLogCard(row));
      });
      if (empty) empty.hidden = rows.length !== 0;
      if (count) count.textContent = rows.length + ' 篇';
    } catch (error) {
      if (count) count.textContent = '加载失败';
      if (empty) empty.hidden = true;
      setMessage(byId('ownerLogMessage'), errorText(error), 'error');
    } finally {
      if (refresh) refresh.disabled = false;
    }
  }

  function createOwnerLogCard(log) {
    var card = document.createElement('article');
    card.className = 'photo-manage-card';

    var head = document.createElement('div');
    head.className = 'photo-manage-head';

    var details = document.createElement('div');
    var titleRow = document.createElement('div');
    titleRow.className = 'photo-manage-title-row';

    var title = document.createElement('h4');
    title.className = 'photo-manage-title';
    title.textContent = log.title;

    var badge = document.createElement('span');
    badge.className = 'photo-manage-badge';
    badge.textContent = '我的日志';

    titleRow.appendChild(title);
    titleRow.appendChild(badge);
    details.appendChild(titleRow);

    var meta = document.createElement('p');
    meta.className = 'photo-manage-meta';
    meta.textContent = '日志日期：' + formatDate(log.log_date);
    details.appendChild(meta);

    var content = document.createElement('p');
    content.className = 'photo-manage-description';
    content.textContent = log.content;
    details.appendChild(content);

    var actions = document.createElement('div');
    actions.className = 'photo-manage-actions';

    var remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'demo-btn photo-manage-danger';
    remove.textContent = '删除日志';
    remove.addEventListener('click', function () {
      deleteOwnerLog(log, remove);
    });

    actions.appendChild(remove);
    head.appendChild(details);
    head.appendChild(actions);
    card.appendChild(head);
    return card;
  }

  async function deleteOwnerLog(log, button) {
    if (button && button.disabled) return;
    if (!isOwner(currentSession)) return;
    if (!window.confirm('确定删除日志「' + log.title + '」吗？删除后首页「我的日志」会将其移除，无法恢复。')) return;

    if (button) {
      button.disabled = true;
      button.textContent = '删除中…';
    }
    var message = byId('ownerLogMessage');
    try {
      var result = await photoClient.from('journal_logs').delete().eq('id', log.id);
      if (result.error) throw result.error;
      await loadOwnerLogs();
      await loadOwnerComments();
      setMessage(message, '已删除日志「' + log.title + '」。', 'success');
    } catch (error) {
      if (button) {
        button.disabled = false;
        button.textContent = '删除日志';
      }
      setMessage(message, errorText(error), 'error');
    }
  }

  async function handleOwnerLogSubmit(event) {
    event.preventDefault();
    var form = event.currentTarget;
    var submit = byId('ownerLogSubmit');
    var message = byId('ownerLogMessage');
    if (submit && submit.disabled) return;
    if (!isOwner(currentSession)) {
      setMessage(message, '请先用站长账号登录。', 'error');
      return;
    }

    try {
      setMessage(message, '', '');
      var title = (byId('ownerLogTitle').value || '').trim();
      var content = (byId('ownerLogContent').value || '').trim();
      var date = (byId('ownerLogDate').value || '').trim();
      if (!date) throw validationError('请选择日志日期。');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw validationError('日志日期格式不正确。');
      if (date > todayString()) throw validationError('日志日期不能晚于今天。');
      if (!title) throw validationError('请填写日志标题。');
      if (title.length > 100) throw validationError('日志标题最多 100 个字。');
      if (!content) throw validationError('请填写日志正文。');
      if (content.length > 8000) throw validationError('日志正文最多 8000 个字。');

      setBusy(submit, true, '发布中…');
      var result = await photoClient.from('journal_logs').insert({
        title: title,
        content: content,
        log_date: date
      });
      if (result.error) throw result.error;

      form.reset();
      setDefaults();
      await loadOwnerLogs();
      setMessage(message, '日志已发布，它会出现在首页「我的日志」里。', 'success');
    } catch (error) {
      setMessage(message, error && error.isValidation ? error.message : errorText(error), 'error');
    } finally {
      setBusy(submit, false);
    }
  }

  async function loadOwnerGuestbook() {
    if (!isOwner(currentSession)) return;
    var list = byId('ownerGuestbookList');
    var empty = byId('ownerGuestbookEmpty');
    var count = byId('ownerGuestbookCount');
    var clear = byId('ownerGuestbookClear');
    var refresh = byId('ownerGuestbookRefresh');
    if (!list) return;

    if (refresh) refresh.disabled = true;
    if (clear) clear.hidden = true;
    if (count) count.textContent = '加载中…';
    setMessage(byId('ownerGuestbookMessage'), '', '');
    try {
      var result = await photoClient
        .from('guestbook_messages')
        .select('id, name, message, created_at')
        .order('created_at', { ascending: false })
        .limit(500);
      if (result.error) throw result.error;

      var rows = result.data || [];
      list.replaceChildren();
      rows.forEach(function (row) {
        list.appendChild(createOwnerGuestbookCard(row));
      });
      if (empty) empty.hidden = rows.length !== 0;
      if (count) count.textContent = rows.length + ' 条';
      if (clear) clear.hidden = rows.length === 0;
    } catch (error) {
      if (count) count.textContent = '加载失败';
      if (empty) empty.hidden = true;
      setMessage(byId('ownerGuestbookMessage'), errorText(error), 'error');
    } finally {
      if (refresh) refresh.disabled = false;
    }
  }

  function createOwnerGuestbookCard(row) {
    var card = document.createElement('article');
    card.className = 'photo-manage-card';

    var head = document.createElement('div');
    head.className = 'photo-manage-head';

    var details = document.createElement('div');
    var titleRow = document.createElement('div');
    titleRow.className = 'photo-manage-title-row';

    var name = document.createElement('h4');
    name.className = 'photo-manage-title';
    name.textContent = row.name;

    var badge = document.createElement('span');
    badge.className = 'photo-manage-badge';
    badge.textContent = '访客留言';

    titleRow.appendChild(name);
    titleRow.appendChild(badge);
    details.appendChild(titleRow);

    var meta = document.createElement('p');
    meta.className = 'photo-manage-meta';
    meta.textContent = formatDateTime(row.created_at);
    details.appendChild(meta);

    var content = document.createElement('p');
    content.className = 'photo-manage-description';
    content.textContent = row.message;
    details.appendChild(content);

    var actions = document.createElement('div');
    actions.className = 'photo-manage-actions';

    var remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'demo-btn photo-manage-danger';
    remove.textContent = '删除留言';
    remove.addEventListener('click', function () {
      deleteGuestbookMessage(row, remove);
    });

    actions.appendChild(remove);
    head.appendChild(details);
    head.appendChild(actions);
    card.appendChild(head);
    return card;
  }

  async function deleteGuestbookMessage(row, button) {
    if (button && button.disabled) return;
    if (!isOwner(currentSession)) return;
    if (!window.confirm('确定删除访客「' + row.name + '」的这条留言吗？删除后首页会立即移除，无法恢复。')) return;

    if (button) {
      button.disabled = true;
      button.textContent = '删除中…';
    }
    var message = byId('ownerGuestbookMessage');
    try {
      var result = await photoClient.from('guestbook_messages').delete().eq('id', row.id);
      if (result.error) throw result.error;
      await loadOwnerGuestbook();
      await loadOwnerComments();
      setMessage(message, '已删除访客「' + row.name + '」的留言。', 'success');
    } catch (error) {
      if (button) {
        button.disabled = false;
        button.textContent = '删除留言';
      }
      setMessage(message, errorText(error), 'error');
    }
  }

  async function clearAllGuestbook() {
    if (!isOwner(currentSession)) return;
    var button = byId('ownerGuestbookClear');
    var message = byId('ownerGuestbookMessage');
    if (button && button.disabled) return;
    if (!window.confirm('确定清空全部访客留言吗？所有留言都会从首页移除，此操作无法恢复。')) return;

    if (button) {
      button.disabled = true;
      button.textContent = '清空中…';
    }
    setMessage(message, '', '');
    try {
      var deletedCount = 0;
      for (var round = 0; round < 20; round++) {
        var batch = await photoClient.from('guestbook_messages').select('id').limit(500);
        if (batch.error) throw batch.error;
        var ids = (batch.data || []).map(function (row) { return row.id; });
        if (!ids.length) break;
        for (var i = 0; i < ids.length; i++) {
          var result = await photoClient.from('guestbook_messages').delete().eq('id', ids[i]);
          if (result.error) throw result.error;
          deletedCount += 1;
        }
        if (ids.length < 500) break;
      }
      await loadOwnerGuestbook();
      await loadOwnerComments();
      setMessage(message, '已清空全部访客留言。' + (deletedCount ? '（' + deletedCount + ' 条）' : ''), 'success');
    } catch (error) {
      setMessage(message, errorText(error), 'error');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = '清空全部';
      }
    }
  }

  function shortenCommentContext(value, maxLength) {
    var text = String(value || '').replace(/\s+/g, ' ').trim();
    if (text.length <= maxLength) return text;
    return text.slice(0, maxLength - 1) + '…';
  }

  function commentTargetContext(row, logsById, messagesById) {
    if (row.target_type === 'log') {
      var log = logsById.get(row.target_id);
      return log
        ? '日志《' + shortenCommentContext(log.title, 40) + '》'
        : '一篇已删除的日志';
    }
    if (row.target_type === 'guestbook') {
      var message = messagesById.get(row.target_id);
      return message
        ? '留言 · ' + shortenCommentContext(message.name, 20) + '：' + shortenCommentContext(message.message, 56)
        : '一条已删除的留言';
    }
    return '未知目标';
  }

  function createOwnerCommentCard(row, context) {
    var card = document.createElement('article');
    card.className = 'photo-manage-card';

    var head = document.createElement('div');
    head.className = 'photo-manage-head';

    var details = document.createElement('div');
    var titleRow = document.createElement('div');
    titleRow.className = 'photo-manage-title-row';

    var name = document.createElement('h4');
    name.className = 'photo-manage-title';
    name.textContent = row.name;

    var badge = document.createElement('span');
    badge.className = 'photo-manage-badge';
    badge.textContent = row.target_type === 'log' ? '日志评论' : '留言评论';

    titleRow.appendChild(name);
    titleRow.appendChild(badge);
    details.appendChild(titleRow);

    var meta = document.createElement('p');
    meta.className = 'photo-manage-meta';
    meta.textContent = formatTimestamp(row.created_at) + ' · ' + context;
    details.appendChild(meta);

    var content = document.createElement('p');
    content.className = 'photo-manage-description';
    content.textContent = row.content;
    details.appendChild(content);

    var actions = document.createElement('div');
    actions.className = 'photo-manage-actions';

    var remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'demo-btn photo-manage-danger';
    remove.textContent = '删除评论';
    remove.addEventListener('click', function () {
      deleteJournalComment(row, remove);
    });

    actions.appendChild(remove);
    head.appendChild(details);
    head.appendChild(actions);
    card.appendChild(head);
    return card;
  }

  async function loadOwnerComments() {
    if (!isOwner(currentSession)) return;
    var list = byId('ownerCommentList');
    var empty = byId('ownerCommentEmpty');
    var count = byId('ownerCommentCount');
    var clear = byId('ownerCommentClear');
    var refresh = byId('ownerCommentRefresh');
    if (!list) return;

    if (refresh) refresh.disabled = true;
    if (clear) clear.hidden = true;
    if (count) count.textContent = '加载中…';
    setMessage(byId('ownerCommentMessage'), '', '');
    try {
      var commentResult = await photoClient
        .from('journal_comments')
        .select('id, target_type, target_id, name, content, created_at')
        .order('created_at', { ascending: false })
        .limit(1000);
      if (commentResult.error) throw commentResult.error;

      var logsResult = await photoClient.from('journal_logs').select('id, title').limit(200);
      if (logsResult.error) throw logsResult.error;

      var messagesResult = await photoClient.from('guestbook_messages').select('id, name, message').limit(500);
      if (messagesResult.error) throw messagesResult.error;

      var logsById = new Map();
      (logsResult.data || []).forEach(function (log) {
        logsById.set(log.id, log);
      });
      var messagesById = new Map();
      (messagesResult.data || []).forEach(function (message) {
        messagesById.set(message.id, message);
      });

      var rows = commentResult.data || [];
      list.replaceChildren();
      rows.forEach(function (row) {
        list.appendChild(createOwnerCommentCard(row, commentTargetContext(row, logsById, messagesById)));
      });
      if (empty) empty.hidden = rows.length !== 0;
      if (count) count.textContent = rows.length + ' 条';
      if (clear) clear.hidden = rows.length === 0;
    } catch (error) {
      list.replaceChildren();
      if (count) count.textContent = '加载失败';
      if (empty) empty.hidden = true;
      setMessage(byId('ownerCommentMessage'), commentErrorText(error), 'error');
    } finally {
      if (refresh) refresh.disabled = false;
    }
  }

  async function deleteJournalComment(row, button) {
    if (button && button.disabled) return;
    if (!isOwner(currentSession)) return;
    if (!window.confirm('确定删除 ' + row.name + ' 的这条评论吗？删除后首页会立即移除，无法恢复。')) return;

    setBusy(button, true, '删除中…');
    var message = byId('ownerCommentMessage');
    try {
      var result = await photoClient.from('journal_comments').delete().eq('id', row.id);
      if (result.error) throw result.error;
      await loadOwnerComments();
      setMessage(message, '已删除 ' + row.name + ' 的评论。', 'success');
    } catch (error) {
      setBusy(button, false);
      setMessage(message, commentErrorText(error), 'error');
    }
  }

  async function clearAllComments() {
    if (!isOwner(currentSession)) return;
    var button = byId('ownerCommentClear');
    var message = byId('ownerCommentMessage');
    if (button && button.disabled) return;
    if (!window.confirm('确定清空全部评论吗？所有日志和留言下的评论都会从首页移除，此操作无法恢复。')) return;

    setBusy(button, true, '清空中…');
    setMessage(message, '', '');
    try {
      var deletedCount = 0;
      for (var round = 0; round < 20; round++) {
        var batch = await photoClient.from('journal_comments').select('id').limit(500);
        if (batch.error) throw batch.error;
        var ids = (batch.data || []).map(function (row) { return row.id; });
        if (!ids.length) break;
        for (var i = 0; i < ids.length; i++) {
          var result = await photoClient.from('journal_comments').delete().eq('id', ids[i]);
          if (result.error) throw result.error;
          deletedCount += 1;
        }
        if (ids.length < 500) break;
      }
      await loadOwnerComments();
      setMessage(message, '已清空全部评论。' + (deletedCount ? '（' + deletedCount + ' 条）' : ''), 'success');
    } catch (error) {
      setMessage(message, commentErrorText(error), 'error');
    } finally {
      setBusy(button, false);
    }
  }

  function qaErrorText(error) {
    var message = String((error && (error.message || error.error_description)) || error || '');
    if (/Could not find the function|schema cache|does not exist/i.test(message)) {
      return '提问箱还没有初始化，请站长先在 Supabase 运行 qa/setup.sql。';
    }
    if (/row-level security|permission|not allowed|violates/i.test(message)) {
      return '没有权限完成这个提问箱操作，请确认站长账号和提问箱权限。';
    }
    return '提问箱操作没有完成，请稍后再试。';
  }

  var qaChunkSize = 40;

  async function fetchQaGrouped(table, columns, ids, orderColumn) {
    var grouped = new Map();
    if (!ids.length) return grouped;
    for (var start = 0; start < ids.length; start += qaChunkSize) {
      var chunk = ids.slice(start, start + qaChunkSize);
      var query = photoClient.from(table).select(columns).in('question_id', chunk);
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

  async function loadOwnerQa() {
    if (!isOwner(currentSession)) return;
    var list = byId('ownerQaList');
    var empty = byId('ownerQaEmpty');
    var count = byId('ownerQaCount');
    var refresh = byId('ownerQaRefresh');
    if (!list) return;

    if (refresh) refresh.disabled = true;
    if (count) count.textContent = '加载中…';
    setMessage(byId('ownerQaMessage'), '', '');
    try {
      var questionResult = await photoClient
        .from('qa_questions')
        .select('id, content, asker_name, created_at')
        .order('created_at', { ascending: false })
        .limit(200);
      if (questionResult.error) throw questionResult.error;

      var questions = questionResult.data || [];
      var ids = questions.map(function (question) { return question.id; });
      var groupedComments = await fetchQaGrouped(
        'qa_comments',
        'id, question_id, name, content, created_at',
        ids,
        'created_at'
      );
      var groupedAnswers = await fetchQaGrouped(
        'qa_answers',
        'id, question_id, content, created_at, updated_at',
        ids
      );

      list.replaceChildren();
      questions.forEach(function (question) {
        list.appendChild(createOwnerQaCard(
          question,
          (groupedAnswers.get(question.id) || [])[0] || null,
          groupedComments.get(question.id) || []
        ));
      });
      if (empty) empty.hidden = questions.length !== 0;
      if (count) count.textContent = questions.length + ' 个提问';
    } catch (error) {
      list.replaceChildren();
      if (count) count.textContent = '加载失败';
      if (empty) empty.hidden = true;
      setMessage(byId('ownerQaMessage'), qaErrorText(error), 'error');
    } finally {
      if (refresh) refresh.disabled = false;
    }
  }

  function createOwnerQaCard(question, answer, comments) {
    var card = document.createElement('article');
    card.className = 'photo-manage-card qa-owner-card';

    var head = document.createElement('div');
    head.className = 'photo-manage-head';

    var details = document.createElement('div');
    details.className = 'qa-owner-details';

    var titleRow = document.createElement('div');
    titleRow.className = 'photo-manage-title-row';

    var asker = document.createElement('h4');
    asker.className = 'photo-manage-title';
    asker.textContent = question.asker_name || '匿名访客';

    var badge = document.createElement('span');
    badge.className = 'photo-manage-badge';
    badge.textContent = question.asker_name ? '署名提问' : '匿名提问';

    titleRow.appendChild(asker);
    titleRow.appendChild(badge);
    details.appendChild(titleRow);

    var meta = document.createElement('p');
    meta.className = 'photo-manage-meta';
    meta.textContent = formatTimestamp(question.created_at);
    details.appendChild(meta);

    var content = document.createElement('p');
    content.className = 'photo-manage-description qa-owner-question';
    content.textContent = question.content;
    details.appendChild(content);

    var actions = document.createElement('div');
    actions.className = 'photo-manage-actions';

    var remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'demo-btn photo-manage-danger';
    remove.textContent = '删除提问';
    remove.addEventListener('click', function () {
      deleteQaQuestion(question, remove);
    });
    actions.appendChild(remove);

    head.appendChild(details);
    head.appendChild(actions);
    card.appendChild(head);

    var answerBox = document.createElement('div');
    answerBox.className = 'qa-owner-answer';

    var answerLabel = document.createElement('label');
    answerLabel.className = 'qa-owner-label';
    answerLabel.htmlFor = 'qaAnswer-' + question.id;
    answerLabel.textContent = answer ? '站长回答（可修改）' : '站长回答';

    var textarea = document.createElement('textarea');
    textarea.className = 'photo-textarea qa-owner-textarea';
    textarea.id = 'qaAnswer-' + question.id;
    textarea.rows = 3;
    textarea.maxLength = 8000;
    textarea.placeholder = '写下你的回答…';
    textarea.value = answer ? answer.content : '';

    answerBox.appendChild(answerLabel);
    answerBox.appendChild(textarea);

    var answerFoot = document.createElement('div');
    answerFoot.className = 'qa-owner-answer-foot';

    var removeAnswer = null;
    if (answer) {
      removeAnswer = document.createElement('button');
      removeAnswer.type = 'button';
      removeAnswer.className = 'demo-btn photo-manage-danger';
      removeAnswer.textContent = '删除回答';
      removeAnswer.addEventListener('click', function () {
        deleteQaAnswer(answer, removeAnswer);
      });
    }

    var save = document.createElement('button');
    save.type = 'button';
    save.className = 'demo-btn demo-btn--primary qa-owner-save';
    save.textContent = answer ? '更新回答' : '发布回答';
    save.addEventListener('click', function () {
      saveQaAnswer(question, answer, textarea, save);
    });

    answerFoot.appendChild(save);
    if (removeAnswer) answerFoot.appendChild(removeAnswer);
    answerBox.appendChild(answerFoot);
    card.appendChild(answerBox);

    var commentsBox = document.createElement('div');
    commentsBox.className = 'qa-owner-comments';

    var commentsTitle = document.createElement('p');
    commentsTitle.className = 'qa-owner-comments-title';
    commentsTitle.textContent = '访客留言 ';
    var commentsCount = document.createElement('span');
    commentsCount.textContent = String(comments.length);
    commentsTitle.appendChild(commentsCount);
    commentsBox.appendChild(commentsTitle);

    if (!comments.length) {
      var noComments = document.createElement('p');
      noComments.className = 'qa-owner-comments-empty';
      noComments.textContent = '还没有访客留言。';
      commentsBox.appendChild(noComments);
    } else {
      var commentList = document.createElement('ul');
      commentList.className = 'qa-owner-comment-list';
      comments.forEach(function (comment) {
        var commentItem = document.createElement('li');
        commentItem.className = 'qa-owner-comment';

        var commentHead = document.createElement('div');
        commentHead.className = 'qa-owner-comment-head';

        var commentName = document.createElement('strong');
        commentName.textContent = comment.name || '匿名访客';

        var commentTime = document.createElement('time');
        commentTime.dateTime = comment.created_at || '';
        commentTime.textContent = formatTimestamp(comment.created_at);

        var commentRemove = document.createElement('button');
        commentRemove.type = 'button';
        commentRemove.className = 'demo-btn photo-manage-danger qa-owner-comment-delete';
        commentRemove.textContent = '删除留言';
        commentRemove.addEventListener('click', function () {
          deleteQaComment(comment, commentRemove);
        });

        commentHead.appendChild(commentName);
        commentHead.appendChild(commentTime);
        commentHead.appendChild(commentRemove);

        var commentText = document.createElement('p');
        commentText.className = 'qa-owner-comment-text';
        commentText.textContent = comment.content;

        commentItem.appendChild(commentHead);
        commentItem.appendChild(commentText);
        commentList.appendChild(commentItem);
      });
      commentsBox.appendChild(commentList);
    }
    card.appendChild(commentsBox);

    return card;
  }

  async function saveQaAnswer(question, answer, textarea, button) {
    if (!isOwner(currentSession)) return;
    if (button && button.disabled) return;
    var message = byId('ownerQaMessage');
    var content = (textarea && textarea.value ? textarea.value : '').trim();
    if (!content) {
      setMessage(message, '请先写下回答内容。', 'error');
      if (textarea) textarea.focus();
      return;
    }
    if (content.length > 8000) {
      setMessage(message, '回答最多 8000 个字。', 'error');
      if (textarea) textarea.focus();
      return;
    }

    setBusy(button, true, '保存中…');
    setMessage(message, '', '');
    try {
      var result;
      if (answer) {
        result = await photoClient
          .from('qa_answers')
          .update({ content: content, updated_at: new Date().toISOString() })
          .eq('id', answer.id);
      } else {
        result = await photoClient
          .from('qa_answers')
          .insert({ question_id: question.id, content: content });
      }
      if (result.error) throw result.error;

      await loadOwnerQa();
      setMessage(byId('ownerQaMessage'), answer ? '回答已更新。' : '回答已发布，会显示在提问箱里。', 'success');
    } catch (error) {
      setBusy(button, false);
      setMessage(message, qaErrorText(error), 'error');
    }
  }

  async function deleteQaAnswer(answer, button) {
    if (button && button.disabled) return;
    if (!isOwner(currentSession)) return;
    if (!window.confirm('确定删除这条回答吗？删除后提问会重新显示为「等待站长回答」。')) return;

    setBusy(button, true, '删除中…');
    var message = byId('ownerQaMessage');
    try {
      var result = await photoClient.from('qa_answers').delete().eq('id', answer.id);
      if (result.error) throw result.error;
      await loadOwnerQa();
      setMessage(byId('ownerQaMessage'), '回答已删除。', 'success');
    } catch (error) {
      setBusy(button, false);
      setMessage(message, qaErrorText(error), 'error');
    }
  }

  async function deleteQaQuestion(question, button) {
    if (button && button.disabled) return;
    if (!isOwner(currentSession)) return;
    if (!window.confirm('确定删除这条提问吗？它下面的回答和访客留言也会一起删除，无法恢复。')) return;

    setBusy(button, true, '删除中…');
    var message = byId('ownerQaMessage');
    try {
      var result = await photoClient.from('qa_questions').delete().eq('id', question.id);
      if (result.error) throw result.error;
      await loadOwnerQa();
      setMessage(byId('ownerQaMessage'), '提问及其回答、留言已删除。', 'success');
    } catch (error) {
      setBusy(button, false);
      setMessage(message, qaErrorText(error), 'error');
    }
  }

  async function deleteQaComment(comment, button) {
    if (button && button.disabled) return;
    if (!isOwner(currentSession)) return;
    if (!window.confirm('确定删除 ' + (comment.name || '匿名访客') + ' 的这条留言吗？删除后无法恢复。')) return;

    setBusy(button, true, '删除中…');
    var message = byId('ownerQaMessage');
    try {
      var result = await photoClient.from('qa_comments').delete().eq('id', comment.id);
      if (result.error) throw result.error;
      await loadOwnerQa();
      setMessage(byId('ownerQaMessage'), '访客留言已删除。', 'success');
    } catch (error) {
      setBusy(button, false);
      setMessage(message, qaErrorText(error), 'error');
    }
  }

  var initialHashScrollHandled = false;
  var ownerLoginFallbackShown = false;

  function scrollToInitialHash() {
    if (initialHashScrollHandled) return;
    initialHashScrollHandled = true;
    var raw = String(window.location.hash || '').slice(1);
    if (!raw || raw.indexOf('=') !== -1) return;
    var id;
    try {
      id = decodeURIComponent(raw);
    } catch (error) {
      return;
    }
    if (!/^[A-Za-z][\w-]*$/.test(id)) return;
    var target = byId(id);
    if (!target) return;
    if (!isOwner(currentSession) && target.closest('#ownerSignedIn')) {
      if (ownerLoginFallbackShown) return;
      ownerLoginFallbackShown = true;
      var loginTarget = byId('owner');
      if (!loginTarget) return;
      window.setTimeout(function () {
        loginTarget.scrollIntoView({ block: 'start' });
      }, 0);
      return;
    }
    if (!target) return;
    initialHashScrollHandled = true;
    window.setTimeout(function () {
      if (target.hidden || target.closest('[hidden]')) {
        initialHashScrollHandled = false;
        return;
      }
      target.scrollIntoView({ block: 'start' });
    }, 0);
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
      Promise.all([
        loadPending(),
        loadAlbumManager(),
        loadPublishedVisitorPhotos(),
        loadOwnerLogs(),
        loadOwnerGuestbook(),
        loadOwnerComments(),
        loadOwnerQa()
      ]).then(scrollToInitialHash, scrollToInitialHash);
      return;
    }

    signedIn.hidden = true;
    signedOut.hidden = false;
    var list = byId('ownerPendingList');
    if (list) list.replaceChildren();
    var count = byId('ownerPendingCount');
    if (count) count.textContent = '加载中…';
    var visitorList = byId('ownerVisitorList');
    if (visitorList) visitorList.replaceChildren();
    var visitorCount = byId('ownerVisitorCount');
    if (visitorCount) visitorCount.textContent = '加载中…';
    var logList = byId('ownerLogList');
    if (logList) logList.replaceChildren();
    var logCount = byId('ownerLogCount');
    if (logCount) logCount.textContent = '加载中…';
    var guestbookList = byId('ownerGuestbookList');
    if (guestbookList) guestbookList.replaceChildren();
    var guestbookCount = byId('ownerGuestbookCount');
    if (guestbookCount) guestbookCount.textContent = '加载中…';
    var guestbookClear = byId('ownerGuestbookClear');
    if (guestbookClear) guestbookClear.hidden = true;
    var commentList = byId('ownerCommentList');
    if (commentList) commentList.replaceChildren();
    var commentCount = byId('ownerCommentCount');
    if (commentCount) commentCount.textContent = '加载中…';
    var commentClear = byId('ownerCommentClear');
    if (commentClear) commentClear.hidden = true;
    var qaList = byId('ownerQaList');
    if (qaList) qaList.replaceChildren();
    var qaCount = byId('ownerQaCount');
    if (qaCount) qaCount.textContent = '加载中…';

    if (session) {
      var loginMessage = byId('ownerLoginMessage');
      setMessage(loginMessage, '当前登录账号不是站长邮箱，已退出。', 'error');
      photoClient.auth.signOut();
    }

    scrollToInitialHash();
  }

  function setDefaults() {
    var today = todayString();
    ['visitorDate', 'ownerDate', 'ownerLogDate'].forEach(function (id) {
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
    var ownerView = document.documentElement.dataset.ownerView || '';
    var ownerViewLabels = {
      albums: '相册管理',
      upload: '上传我的照片',
      pending: '投稿审核',
      published: '已发布访客照片',
      logs: '我的日志',
      guestbook: '访客留言',
      comments: '评论管理',
      qa: '提问箱'
    };
    if (ownerView && ownerViewLabels[ownerView]) {
      document.title = ownerViewLabels[ownerView] + ' · 站长工作台 — yxy-Leo';
      var ownerHeading = byId('ownerTitle');
      if (ownerHeading) ownerHeading.textContent = '站长工作台';
      var ownerViewLinks = document.querySelectorAll('[data-owner-view-link]');
      for (var viewIndex = 0; viewIndex < ownerViewLinks.length; viewIndex++) {
        if (ownerViewLinks[viewIndex].getAttribute('data-owner-view-link') === ownerView) {
          ownerViewLinks[viewIndex].classList.add('is-active');
          ownerViewLinks[viewIndex].setAttribute('aria-current', 'page');
        }
      }
    }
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
    var albumForm = byId('albumForm');
    if (albumForm) albumForm.addEventListener('submit', handleAlbumSubmit);
    var albumNewToggle = byId('albumNewToggle');
    if (albumNewToggle) {
      albumNewToggle.addEventListener('click', function () {
        openAlbumForm(null);
      });
    }
    var albumCancel = byId('albumCancel');
    if (albumCancel) albumCancel.addEventListener('click', closeAlbumForm);
    var albumVisibility = byId('albumVisibility');
    if (albumVisibility) albumVisibility.addEventListener('change', syncAlbumPasswordFields);

    var ownerRefresh = byId('ownerRefresh');
    if (ownerRefresh) ownerRefresh.addEventListener('click', loadPending);
    var ownerVisitorRefresh = byId('ownerVisitorRefresh');
    if (ownerVisitorRefresh) ownerVisitorRefresh.addEventListener('click', loadPublishedVisitorPhotos);
    var ownerLogForm = byId('ownerLogForm');
    if (ownerLogForm) ownerLogForm.addEventListener('submit', handleOwnerLogSubmit);
    var ownerLogRefresh = byId('ownerLogRefresh');
    if (ownerLogRefresh) ownerLogRefresh.addEventListener('click', loadOwnerLogs);
    var ownerGuestbookRefresh = byId('ownerGuestbookRefresh');
    if (ownerGuestbookRefresh) ownerGuestbookRefresh.addEventListener('click', loadOwnerGuestbook);
    var ownerGuestbookClear = byId('ownerGuestbookClear');
    if (ownerGuestbookClear) ownerGuestbookClear.addEventListener('click', clearAllGuestbook);
    var ownerCommentRefresh = byId('ownerCommentRefresh');
    if (ownerCommentRefresh) ownerCommentRefresh.addEventListener('click', loadOwnerComments);
    var ownerCommentClear = byId('ownerCommentClear');
    if (ownerCommentClear) ownerCommentClear.addEventListener('click', clearAllComments);
    var ownerQaRefresh = byId('ownerQaRefresh');
    if (ownerQaRefresh) ownerQaRefresh.addEventListener('click', loadOwnerQa);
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
