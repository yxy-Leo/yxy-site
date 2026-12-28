(function () {
  'use strict';

  var config = window.PHOTO_CONFIG;
  var lightbox = document.getElementById('photoLightbox');
  var lightboxImage = document.getElementById('photoLightboxImage');
  var lightboxCredit = document.getElementById('photoLightboxCredit');
  var lightboxDate = document.getElementById('photoLightboxDate');
  var lightboxTitle = document.getElementById('photoLightboxTitle');
  var lightboxCaption = document.getElementById('photoLightboxCaption');
  var lightboxClose = document.getElementById('photoLightboxClose');

  var albumList = document.getElementById('photoAlbumList');
  var albumEmpty = document.getElementById('photoAlbumEmpty');
  var albumStatus = document.getElementById('photoAlbumStatus');
  var albumCount = document.getElementById('photoAlbumCount');

  var visitor = {
    grid: document.getElementById('photoVisitorGrid'),
    empty: document.getElementById('photoVisitorEmpty'),
    status: document.getElementById('photoVisitorStatus'),
    more: document.getElementById('photoVisitorMore'),
    count: document.getElementById('photoVisitorCount'),
    photos: [],
    shown: 0
  };

  var pageSize = (config && config.pageSize) || 6;
  var photoClient = null;

  function formatDate(value) {
    if (!value) return '';
    var parts = String(value).slice(0, 10).split('-');
    if (parts.length !== 3) return String(value);
    return parts[0] + '.' + parts[1] + '.' + parts[2];
  }

  function setText(element, text) {
    if (element) element.textContent = text || '';
  }

  function setMessage(element, text, kind) {
    if (!element) return;
    element.textContent = text || '';
    element.classList.remove('is-error', 'is-success');
    if (kind === 'error') element.classList.add('is-error');
    if (kind === 'success') element.classList.add('is-success');
  }

  function setAlbumStatus(text) {
    if (!albumStatus) return;
    albumStatus.textContent = text || '';
    albumStatus.hidden = !text;
  }

  function setVisitorStatus(text) {
    if (!visitor.status) return;
    visitor.status.textContent = text || '';
    visitor.status.hidden = !text;
  }

  function privateErrorMessage(error) {
    var message = String((error && (error.message || error.error_description)) || error || '');
    if (/anonymous sign.?in|anonymous.*disabled/i.test(message)) {
      return '私密相册需要站长先在 Supabase 启用 Anonymous Sign-Ins。';
    }
    if (/Could not find the function|does not exist|schema cache/i.test(message)) {
      return '私密相册功能还没有初始化，请站长先运行摄影集升级 SQL。';
    }
    if (/permission|row-level security|not allowed/i.test(message)) {
      return '暂时没有权限查看这个相册。';
    }
    return '暂时无法解锁这个相册，请稍后再试。';
  }

  async function photoDisplayUrl(photo, expiresIn) {
    if (!photoClient || !photo) return '';
    var bucket = photo.storage_bucket || config.publicBucket;
    if (bucket === config.publicBucket) {
      var urlData = photoClient.storage.from(bucket).getPublicUrl(photo.storage_path);
      return urlData && urlData.data ? urlData.data.publicUrl : '';
    }
    var signed = await photoClient.storage.from(bucket).createSignedUrl(photo.storage_path, expiresIn || 3600);
    if (signed.error) throw signed.error;
    return signed.data && signed.data.signedUrl ? signed.data.signedUrl : '';
  }

  function showLightbox(photo, url) {
    if (!url) return;
    var credit = photo.credit_name || '站长';
    if (!lightbox || typeof lightbox.showModal !== 'function') {
      window.open(url, '_blank', 'noopener');
      return;
    }

    if (lightboxImage) {
      lightboxImage.src = url;
      lightboxImage.alt = (photo.title ? photo.title + '，' : '') + credit + ' 摄';
    }
    if (lightboxCredit) lightboxCredit.textContent = credit;
    if (lightboxDate) {
      lightboxDate.dateTime = photo.taken_date || '';
      lightboxDate.textContent = formatDate(photo.taken_date);
    }
    if (lightboxTitle) {
      lightboxTitle.textContent = photo.title || '';
      lightboxTitle.hidden = !photo.title;
    }
    if (lightboxCaption) {
      lightboxCaption.textContent = photo.caption || '';
      lightboxCaption.hidden = !photo.caption;
    }

    if (!lightbox.open) lightbox.showModal();
    document.body.classList.add('modal-open');
  }

  function closeLightbox() {
    if (!lightbox || !lightbox.open) return;
    lightbox.close();
  }

  function createPhotoCard(photo, url) {
    var credit = photo.credit_name || '站长';
    var dateText = formatDate(photo.taken_date);
    var card = document.createElement('figure');
    card.className = 'photo-card';

    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'photo-open';
    button.setAttribute(
      'aria-label',
      '查看大图：' + (photo.title ? photo.title + '，' : '') + credit + ' 摄，' + dateText
    );

    var image = document.createElement('img');
    image.src = url;
    image.alt = (photo.title ? photo.title + '，' : '') + credit + ' 摄，' + dateText;
    image.loading = 'lazy';
    image.decoding = 'async';
    if (photo.width) image.width = photo.width;
    if (photo.height) image.height = photo.height;
    image.addEventListener('error', function () {
      card.hidden = true;
    });
    button.appendChild(image);
    button.addEventListener('click', function () {
      showLightbox(photo, url);
    });

    var caption = document.createElement('figcaption');
    caption.className = 'photo-caption';

    var creditNode = document.createElement('span');
    creditNode.className = 'photo-credit';
    creditNode.textContent = credit;

    var date = document.createElement('time');
    date.className = 'photo-date';
    date.dateTime = photo.taken_date || '';
    date.textContent = dateText;

    caption.appendChild(creditNode);
    caption.appendChild(date);

    if (photo.title) {
      var title = document.createElement('span');
      title.className = 'photo-caption-title';
      title.textContent = photo.title;
      caption.appendChild(title);
    }

    card.appendChild(button);
    card.appendChild(caption);
    return card;
  }

  function createAlbumHeader(album, isPrivate, count) {
    var header = document.createElement('div');
    header.className = 'photo-album-head';

    var info = document.createElement('div');
    var eyebrow = document.createElement('p');
    eyebrow.className = 'photo-group-label';
    eyebrow.textContent = isPrivate ? 'PRIVATE ALBUM / 私密相册' : 'PUBLIC ALBUM / 公开相册';

    var title = document.createElement('h4');
    title.className = 'photo-album-title';
    title.textContent = album.title;

    info.appendChild(eyebrow);
    info.appendChild(title);
    header.appendChild(info);

    if (typeof count === 'number') {
      var note = document.createElement('p');
      note.className = 'photo-album-note';
      note.textContent = '共 ' + count + ' 帧';
      header.appendChild(note);
    } else if (isPrivate) {
      var lockNote = document.createElement('p');
      lockNote.className = 'photo-album-note';
      lockNote.textContent = '需要密码';
      header.appendChild(lockNote);
    }

    return header;
  }

  function createDescription(album) {
    if (!album.description) return null;
    var description = document.createElement('p');
    description.className = 'photo-album-description';
    description.textContent = album.description;
    return description;
  }

  async function fetchAlbumPhotos(albumId) {
    var result = await photoClient
      .from('photography_photos')
      .select('id, kind, album_id, credit_name, taken_date, title, caption, storage_bucket, storage_path, width, height, created_at')
      .eq('album_id', albumId)
      .eq('kind', 'owner')
      .eq('status', 'approved')
      .order('taken_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(500);
    if (result.error) throw result.error;
    return result.data || [];
  }

  async function makeCards(photos) {
    var urls = await Promise.all(photos.map(async function (photo) {
      try {
        return await photoDisplayUrl(photo);
      } catch (error) {
        return '';
      }
    }));
    var fragment = document.createDocumentFragment();
    photos.forEach(function (photo, index) {
      if (urls[index]) fragment.appendChild(createPhotoCard(photo, urls[index]));
    });
    return fragment;
  }

  async function ensureVisitorSession() {
    var sessionResult = await photoClient.auth.getSession();
    if (sessionResult.error) throw sessionResult.error;
    if (sessionResult.data && sessionResult.data.session) return;
    var signIn = await photoClient.auth.signInAnonymously();
    if (signIn.error) throw signIn.error;
  }

  async function unlockAlbum(album, form, input, button, message, content) {
    if (button && button.disabled) return;
    var password = input ? input.value : '';
    if (!password) {
      setMessage(message, '请输入相册密码。', 'error');
      if (input) input.focus();
      return;
    }

    if (button) button.disabled = true;
    if (button) button.textContent = '验证中…';
    setMessage(message, '', '');

    try {
      await ensureVisitorSession();
      var result = await photoClient.rpc('photo_album_unlock', {
        p_album_id: album.id,
        p_password: password
      });
      if (result.error) throw result.error;
      if (!result.data) {
        setMessage(message, '密码不正确。', 'error');
        if (input) input.select();
        return;
      }

      if (input) input.value = '';
      var photos = await fetchAlbumPhotos(album.id);
      content.replaceChildren();
      var description = createDescription(album);
      if (description) content.appendChild(description);
      if (!photos.length) {
        var empty = document.createElement('p');
        empty.className = 'photo-empty';
        empty.textContent = '这个相册还没有照片。';
        content.appendChild(empty);
      } else {
        var grid = document.createElement('div');
        grid.className = 'photo-grid';
        grid.appendChild(await makeCards(photos));
        content.appendChild(grid);
      }
      form.hidden = true;
      content.hidden = false;
    } catch (error) {
      setMessage(message, privateErrorMessage(error), 'error');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = '查看相册';
      }
    }
  }

  function createPrivateAlbum(album) {
    var section = document.createElement('section');
    section.className = 'photo-album-section photo-album-section--private';
    section.dataset.albumId = album.id;
    section.appendChild(createAlbumHeader(album, true));

    var lock = document.createElement('div');
    lock.className = 'photo-album-lock';

    var prompt = document.createElement('p');
    prompt.className = 'photo-album-lock-lead';
    prompt.textContent = '这个相册是私密的。输入站长设置的密码后查看。';
    lock.appendChild(prompt);

    var form = document.createElement('form');
    form.className = 'photo-unlock-form';
    form.noValidate = true;

    var label = document.createElement('label');
    label.className = 'photo-unlock-label';
    label.htmlFor = 'photoUnlock-' + album.id;
    label.textContent = '相册密码';

    var row = document.createElement('div');
    row.className = 'photo-unlock-row';

    var input = document.createElement('input');
    input.type = 'password';
    input.className = 'photo-input';
    input.id = 'photoUnlock-' + album.id;
    input.autocomplete = 'current-password';
    input.placeholder = '输入密码';
    input.maxLength = 72;

    var button = document.createElement('button');
    button.type = 'submit';
    button.className = 'demo-btn demo-btn--primary';
    button.textContent = '查看相册';

    row.appendChild(input);
    row.appendChild(button);

    var message = document.createElement('p');
    message.className = 'photo-message';
    message.setAttribute('role', 'status');
    message.setAttribute('aria-live', 'polite');

    form.appendChild(label);
    form.appendChild(row);
    form.appendChild(message);
    lock.appendChild(form);
    section.appendChild(lock);

    var content = document.createElement('div');
    content.className = 'photo-album-content';
    content.hidden = true;
    section.appendChild(content);

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      unlockAlbum(album, form, input, button, message, content);
    });

    return section;
  }

  function createPublicAlbum(album, photos, cards) {
    var section = document.createElement('section');
    section.className = 'photo-album-section';
    section.dataset.albumId = album.id;
    section.appendChild(createAlbumHeader(album, false, photos.length));

    var description = createDescription(album);
    if (description) section.appendChild(description);

    if (!photos.length) {
      var empty = document.createElement('p');
      empty.className = 'photo-empty';
      empty.textContent = '这个相册还没有照片。';
      section.appendChild(empty);
    } else {
      var grid = document.createElement('div');
      grid.className = 'photo-grid';
      grid.appendChild(cards);
      section.appendChild(grid);
    }
    return section;
  }

  async function loadAlbums() {
    try {
      var albumResult = await photoClient
        .from('photography_albums')
        .select('id, title, description, visibility, sort_order, created_at, updated_at')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true });
      if (albumResult.error) throw albumResult.error;
      var albums = albumResult.data || [];

      var publicAlbums = albums.filter(function (album) { return album.visibility === 'public'; });
      var publicIds = publicAlbums.map(function (album) { return album.id; });
      var photosByAlbum = {};

      if (publicIds.length) {
        var photoResult = await photoClient
          .from('photography_photos')
          .select('id, kind, album_id, credit_name, taken_date, title, caption, storage_bucket, storage_path, width, height, created_at')
          .eq('kind', 'owner')
          .eq('status', 'approved')
          .in('album_id', publicIds)
          .order('taken_date', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(1000);
        if (photoResult.error) throw photoResult.error;
        (photoResult.data || []).forEach(function (photo) {
          if (!photosByAlbum[photo.album_id]) photosByAlbum[photo.album_id] = [];
          photosByAlbum[photo.album_id].push(photo);
        });
      }

      var cardsByAlbum = {};
      await Promise.all(publicAlbums.map(async function (album) {
        cardsByAlbum[album.id] = await makeCards(photosByAlbum[album.id] || []);
      }));

      albumList.replaceChildren();
      albums.forEach(function (album) {
        if (album.visibility === 'private') {
          albumList.appendChild(createPrivateAlbum(album));
        } else {
          albumList.appendChild(createPublicAlbum(album, photosByAlbum[album.id] || [], cardsByAlbum[album.id]));
        }
      });

      var publicCount = publicAlbums.length;
      var privateCount = albums.length - publicCount;
      if (albumCount) {
        albumCount.textContent = albums.length
          ? '共 ' + albums.length + ' 本 · 公开 ' + publicCount + ' · 私密 ' + privateCount
          : '';
      }
      if (albumEmpty) albumEmpty.hidden = albums.length !== 0;
      setAlbumStatus('');
    } catch (error) {
      if (albumList) albumList.replaceChildren();
      if (albumEmpty) albumEmpty.hidden = true;
      if (albumCount) albumCount.textContent = '暂不可用';
      setAlbumStatus(/relation|does not exist|schema cache|albums/i.test(String(error && error.message || error))
        ? '相册功能还没有初始化，请站长运行摄影集升级 SQL。'
        : '相册暂时无法加载，请稍后刷新。');
    }
  }

  function renderVisitor(reset) {
    if (!visitor.grid) return;
    if (reset) {
      visitor.grid.replaceChildren();
      visitor.shown = 0;
    }

    var end = Math.min(visitor.shown + pageSize, visitor.photos.length);
    for (var i = visitor.shown; i < end; i++) {
      var photo = visitor.photos[i];
      if (photo._displayUrl) visitor.grid.appendChild(createPhotoCard(photo, photo._displayUrl));
    }
    visitor.shown = end;

    var isEmpty = visitor.photos.length === 0;
    if (visitor.empty) visitor.empty.hidden = !isEmpty;
    if (visitor.more) visitor.more.hidden = isEmpty || visitor.shown >= visitor.photos.length;
    if (visitor.count) visitor.count.textContent = '共 ' + visitor.photos.length + ' 帧';
  }

  async function loadVisitorPhotos() {
    try {
      var result = await photoClient
        .from('photography_photos')
        .select('id, kind, credit_name, taken_date, title, caption, storage_bucket, storage_path, width, height, created_at')
        .eq('kind', 'visitor')
        .eq('status', 'approved')
        .order('taken_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(1000);
      if (result.error) throw result.error;
      var photos = result.data || [];
      await Promise.all(photos.map(async function (photo) {
        try {
          photo._displayUrl = await photoDisplayUrl(photo);
        } catch (error) {
          photo._displayUrl = '';
        }
      }));
      visitor.photos = photos;
      if (visitor.count) visitor.count.textContent = '';
      setVisitorStatus('');
      renderVisitor(true);
    } catch (error) {
      if (visitor.grid) visitor.grid.replaceChildren();
      if (visitor.empty) visitor.empty.hidden = true;
      if (visitor.more) visitor.more.hidden = true;
      if (visitor.count) visitor.count.textContent = '暂不可用';
      setVisitorStatus('访客照片暂时无法加载，请稍后刷新。');
    }
  }

  if (visitor.more) {
    visitor.more.addEventListener('click', function () {
      renderVisitor(false);
    });
  }

  if (lightbox) {
    if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);
    lightbox.addEventListener('click', function (event) {
      if (event.target === lightbox) closeLightbox();
    });
    lightbox.addEventListener('close', function () {
      document.body.classList.remove('modal-open');
      if (lightboxImage) lightboxImage.removeAttribute('src');
    });
  }

  async function initialize() {
    if (!config || !window.supabase || typeof window.supabase.createClient !== 'function') {
      setAlbumStatus('摄影集暂时无法加载，请稍后刷新。');
      setVisitorStatus('摄影集暂时无法加载，请稍后刷新。');
      return;
    }
    try {
      photoClient = window.supabase.createClient(config.supabaseUrl, config.supabaseKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false
        }
      });
    } catch (error) {
      setAlbumStatus('摄影集暂时无法加载，请稍后刷新。');
      setVisitorStatus('摄影集暂时无法加载，请稍后刷新。');
      return;
    }

    await Promise.all([loadAlbums(), loadVisitorPhotos()]);
  }

  initialize();
})();
