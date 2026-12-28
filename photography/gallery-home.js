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

  var groups = {
    owner: {
      grid: document.getElementById('photoOwnerGrid'),
      empty: document.getElementById('photoOwnerEmpty'),
      status: document.getElementById('photoOwnerStatus'),
      more: document.getElementById('photoOwnerMore'),
      count: document.getElementById('photoOwnerCount'),
      photos: [],
      shown: 0
    },
    visitor: {
      grid: document.getElementById('photoVisitorGrid'),
      empty: document.getElementById('photoVisitorEmpty'),
      status: document.getElementById('photoVisitorStatus'),
      more: document.getElementById('photoVisitorMore'),
      count: document.getElementById('photoVisitorCount'),
      photos: [],
      shown: 0
    }
  };

  var pageSize = (config && config.pageSize) || 6;
  var photoClient = null;

  function formatDate(value) {
    if (!value) return '';
    var parts = String(value).slice(0, 10).split('-');
    if (parts.length !== 3) return String(value);
    return parts[0] + '.' + parts[1] + '.' + parts[2];
  }

  function getPublicUrl(photo) {
    if (!photoClient || !photo) return '';
    var urlData = photoClient.storage
      .from(photo.storage_bucket || config.publicBucket)
      .getPublicUrl(photo.storage_path);
    return urlData && urlData.data ? urlData.data.publicUrl : '';
  }

  function setGroupStatus(kind, text) {
    var group = groups[kind];
    if (!group || !group.status) return;
    group.status.textContent = text;
    group.status.hidden = !text;
  }

  function showLightbox(photo) {
    var url = getPublicUrl(photo);
    if (!url) return;

    if (!lightbox || typeof lightbox.showModal !== 'function') {
      window.open(url, '_blank', 'noopener');
      return;
    }

    if (lightboxImage) {
      lightboxImage.src = url;
      lightboxImage.alt = (photo.title || '摄影作品') + '，' + photo.credit_name + ' 摄';
    }
    if (lightboxCredit) lightboxCredit.textContent = photo.credit_name;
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

  function createPhotoCard(photo) {
    var card = document.createElement('figure');
    card.className = 'photo-card';

    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'photo-open';
    var dateText = formatDate(photo.taken_date);
    button.setAttribute(
      'aria-label',
      '查看大图：' + (photo.title ? photo.title + '，' : '') + photo.credit_name + ' 摄，' + dateText
    );

    var image = document.createElement('img');
    image.src = getPublicUrl(photo);
    image.alt = (photo.title ? photo.title + '，' : '') + photo.credit_name + ' 摄，' + dateText;
    image.loading = 'lazy';
    image.decoding = 'async';
    if (photo.width) image.width = photo.width;
    if (photo.height) image.height = photo.height;
    image.addEventListener('error', function () {
      card.hidden = true;
    });
    button.appendChild(image);
    button.addEventListener('click', function () {
      showLightbox(photo);
    });

    var caption = document.createElement('figcaption');
    caption.className = 'photo-caption';

    var credit = document.createElement('span');
    credit.className = 'photo-credit';
    credit.textContent = photo.credit_name;

    var date = document.createElement('time');
    date.className = 'photo-date';
    date.dateTime = photo.taken_date || '';
    date.textContent = dateText;

    caption.appendChild(credit);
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

  function renderGroup(kind, reset) {
    var group = groups[kind];
    if (!group || !group.grid) return;

    if (reset) {
      group.grid.replaceChildren();
      group.shown = 0;
    }

    var end = Math.min(group.shown + pageSize, group.photos.length);
    for (var i = group.shown; i < end; i++) {
      group.grid.appendChild(createPhotoCard(group.photos[i]));
    }
    group.shown = end;

    var isEmpty = group.photos.length === 0;
    if (group.empty) group.empty.hidden = !isEmpty;
    if (group.more) {
      group.more.hidden = isEmpty || group.shown >= group.photos.length;
    }
    if (group.count) {
      group.count.textContent = '共 ' + group.photos.length + ' 帧';
    }
  }

  function splitPhotos(photos) {
    groups.owner.photos = photos.filter(function (photo) { return photo.kind === 'owner'; });
    groups.visitor.photos = photos.filter(function (photo) { return photo.kind === 'visitor'; });
  }

  function showLoadError() {
    ['owner', 'visitor'].forEach(function (kind) {
      var group = groups[kind];
      if (!group) return;
      if (group.grid) group.grid.replaceChildren();
      if (group.empty) group.empty.hidden = true;
      if (group.more) group.more.hidden = true;
      if (group.count) group.count.textContent = '暂不可用';
      setGroupStatus(kind, '摄影集暂时无法加载，请稍后刷新。');
    });
  }

  async function loadPhotos() {
    if (!config || !window.supabase || typeof window.supabase.createClient !== 'function') {
      showLoadError();
      return;
    }

    try {
      photoClient = window.supabase.createClient(config.supabaseUrl, config.supabaseKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false
        }
      });
    } catch (error) {
      showLoadError();
      return;
    }

    try {
      var result = await photoClient
        .from('photography_photos')
        .select('id, kind, credit_name, taken_date, title, caption, storage_bucket, storage_path, width, height, created_at')
        .eq('status', 'approved')
        .order('taken_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(1000);

      if (result.error) throw result.error;

      splitPhotos(result.data || []);
      ['owner', 'visitor'].forEach(function (kind) {
        setGroupStatus(kind, '');
        renderGroup(kind, true);
      });
    } catch (error) {
      showLoadError();
    }
  }

  ['owner', 'visitor'].forEach(function (kind) {
    var group = groups[kind];
    if (group && group.more) {
      group.more.addEventListener('click', function () {
        renderGroup(kind, false);
      });
    }
  });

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

  loadPhotos();
})();
