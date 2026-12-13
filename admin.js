(function () {
  'use strict';

  var Store = window.HommahStore;
  var Api = window.DivarApi;
  var list = document.getElementById('admin-list');
  var empty = document.getElementById('admin-empty');
  var notice = document.getElementById('admin-notice');
  var dialog = document.getElementById('admin-dialog');
  var form = document.getElementById('editor-form');
  var filter = 'all';
  var editingId = null;
  var items = [];
  var remoteMode = Api && Api.isConfigured();
  var adminPassword = null;
  var number = new Intl.NumberFormat('fa-IR');
  var categories = { digital: 'دیجیتال', home: 'خانه و زندگی', hobby: 'سرگرمی', sport: 'ورزش' };
  var statuses = { pending: 'در انتظار بررسی', approved: 'تأییدشده', rejected: 'ردشده' };
  var visuals = {
    digital: { symbol: '📦', color: '#e7e8f2' },
    home: { symbol: '🪴', color: '#e8e4d8' },
    hobby: { symbol: '✿', color: '#f3e3df' },
    sport: { symbol: '⚽', color: '#e1eee9' }
  };

  function showNotice(message, isError) {
    notice.textContent = message;
    notice.classList.toggle('error', !!isError);
    notice.hidden = false;
  }

  function setConnectionMessage(message, isError) {
    var status = document.getElementById('api-connection-status');
    status.textContent = message;
    status.classList.toggle('error', !!isError);
  }

  function authOptions(method, body) {
    return { method: method, body: body, password: adminPassword };
  }

  function showPrivateContent(visible) {
    document.querySelectorAll('[data-remote-private]').forEach(function (element) {
      element.hidden = remoteMode && !visible;
    });
    document.getElementById('integration-settings').hidden = !remoteMode || !visible;
    document.getElementById('remote-login').hidden = !remoteMode || visible;
  }

  function loadLocal() {
    try {
      items = Store.read();
      return true;
    } catch (error) {
      items = [];
      showNotice('ذخیره‌سازی محلی در دسترس نیست یا داده‌ها آسیب دیده‌اند. تغییرها ثبت نشدند.', true);
      return false;
    }
  }

  function loadRemote() {
    return Api.request('/api/admin/ads', authOptions('GET'))
      .then(function (payload) {
        if (!Array.isArray(payload.ads)) throw new Error('پاسخ آگهی‌های Worker معتبر نیست.');
        items = payload.ads;
        render();
      })
      .catch(function (error) {
        showNotice('دریافت آگهی‌ها ناموفق بود: ' + error.message, true);
      });
  }

  function updateCounts() {
    document.getElementById('count-all').textContent = number.format(items.length);
    ['pending', 'approved', 'rejected'].forEach(function (status) {
      var count = items.filter(function (item) { return item.status === status; }).length;
      document.getElementById('count-' + status).textContent = number.format(count);
    });
  }

  function makeAction(label, className, handler) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'admin-action' + (className ? ' ' + className : '');
    button.textContent = label;
    button.addEventListener('click', handler);
    return button;
  }

  function makeItem(item) {
    var row = document.createElement('article');
    row.className = 'admin-item';

    var main = document.createElement('div');
    main.className = 'admin-item-main';

    var symbol = document.createElement('span');
    symbol.className = 'admin-item-symbol';
    symbol.style.setProperty('--visual-bg', item.color);
    symbol.setAttribute('aria-hidden', 'true');
    symbol.textContent = item.symbol;

    var info = document.createElement('div');
    var title = document.createElement('h3');
    title.className = 'admin-item-title';
    title.textContent = item.title;
    var meta = document.createElement('p');
    meta.className = 'admin-item-meta';
    meta.textContent = categories[item.category] + ' · ' + item.location + ' · ' +
      (item.price ? number.format(item.price) + ' تومان' : 'توافقی');
    var badge = document.createElement('span');
    badge.className = 'admin-item-status';
    badge.dataset.status = item.status;
    badge.textContent = statuses[item.status];
    info.append(title, meta, badge);
    main.append(symbol, info);

    var actions = document.createElement('div');
    actions.className = 'admin-item-actions';
    if (item.status !== 'approved') {
      actions.append(makeAction('تأیید', 'approve', function () { changeStatus(item.id, 'approved'); }));
    }
    if (item.status !== 'rejected') {
      actions.append(makeAction('رد آگهی', 'reject', function () { changeStatus(item.id, 'rejected'); }));
    }
    if (remoteMode && item.status === 'approved') {
      actions.append(makeAction('ارسال به ایتا', '', function () { publishToEitaa(item.id); }));
    }
    actions.append(makeAction('ویرایش', '', function () { openEditor(item); }));
    actions.append(makeAction('حذف', 'delete', function () { remove(item.id); }));
    row.append(main, actions);
    return row;
  }

  function render() {
    updateCounts();
    var shown = items.filter(function (item) {
      return filter === 'all' || item.status === filter;
    });
    list.replaceChildren();
    shown.forEach(function (item) { list.append(makeItem(item)); });
    empty.hidden = shown.length !== 0;
  }

  function persistLocal(nextItems, successMessage) {
    try {
      Store.write(nextItems);
      items = nextItems;
      render();
      showNotice(successMessage, false);
      return true;
    } catch (error) {
      showNotice('ذخیره انجام نشد؛ فضای ذخیره‌سازی مرورگر را بررسی کن.', true);
      return false;
    }
  }

  function changeStatus(id, status) {
    if (remoteMode) {
      var item = items.find(function (entry) { return entry.id === id; });
      if (!item) return;
      Api.request('/api/admin/ads/' + encodeURIComponent(id), authOptions('PATCH', {
        status: status,
        tag: status === 'approved' ? 'تأییدشده' : (status === 'rejected' ? 'ردشده' : 'در انتظار بررسی')
      })).then(function (payload) {
        var message = payload.publication && payload.publication.error
          ? 'وضعیت ذخیره شد، اما ارسال خودکار ایتا ناموفق بود: ' + payload.publication.error
          : 'وضعیت آگهی در سرور به‌روزرسانی شد.';
        return loadRemote().then(function () { showNotice(message, !!(payload.publication && payload.publication.error)); });
      }).catch(function (error) {
        showNotice('به‌روزرسانی وضعیت انجام نشد: ' + error.message, true);
      });
      return;
    }
    var next = items.map(function (entry) {
      if (entry.id !== id) return entry;
      return Object.assign({}, entry, {
        status: status,
        tag: status === 'approved' ? 'تأییدشده' : (status === 'rejected' ? 'ردشده' : 'در انتظار بررسی')
      });
    });
    persistLocal(next, 'وضعیت آگهی در همین مرورگر به‌روزرسانی شد.');
  }

  function remove(id) {
    if (!window.confirm(remoteMode ? 'این آگهی از سرور حذف شود؟' : 'این آگهی از حافظهٔ همین مرورگر حذف شود؟')) return;
    if (remoteMode) {
      Api.request('/api/admin/ads/' + encodeURIComponent(id), authOptions('DELETE'))
        .then(function () {
          return loadRemote().then(function () { showNotice('آگهی از سرور حذف شد.', false); });
        })
        .catch(function (error) { showNotice('حذف آگهی انجام نشد: ' + error.message, true); });
      return;
    }
    persistLocal(items.filter(function (item) { return item.id !== id; }), 'آگهی از همین مرورگر حذف شد.');
  }

  function publishToEitaa(id) {
    Api.request('/api/admin/ads/' + encodeURIComponent(id) + '/publish', authOptions('POST', {}))
      .then(function (payload) {
        showNotice('آگهی برای ' + number.format(payload.destinations) + ' مقصد ایتا ارسال شد.', false);
      })
      .catch(function (error) { showNotice('ارسال به ایتا ناموفق بود: ' + error.message, true); });
  }

  function openEditor(item) {
    editingId = item ? item.id : null;
    document.getElementById('editor-title').textContent = item ? 'ویرایش آگهی' : 'آگهی تازه';
    document.getElementById('edit-title').value = item ? item.title : '';
    document.getElementById('edit-category').value = item ? item.category : 'home';
    document.getElementById('edit-price').value = item ? item.price : '';
    document.getElementById('edit-location').value = item ? item.location : '';
    document.getElementById('edit-status').value = item ? item.status : 'pending';
    dialog.showModal();
  }

  function saveEditor(event) {
    event.preventDefault();
    var data = new FormData(form);
    var title = String(data.get('title') || '').trim();
    var category = String(data.get('category') || 'home');
    var location = String(data.get('location') || '').trim();
    var price = Number(data.get('price'));
    var status = String(data.get('status') || 'pending');
    if (!title || !location || !Number.isFinite(price) || price < 0) return;

    var visual = visuals[category] || visuals.home;
    var old = items.find(function (item) { return item.id === editingId; });
    var updated = {
      id: editingId || Store.newId(),
      title: title,
      category: category,
      location: location,
      price: price,
      symbol: old ? old.symbol : visual.symbol,
      color: old ? old.color : visual.color,
      tag: status === 'approved' ? 'تأییدشده' : (status === 'rejected' ? 'ردشده' : 'در انتظار بررسی'),
      status: status,
      createdAt: old ? old.createdAt : Date.now()
    };

    if (remoteMode) {
      var path = editingId
        ? '/api/admin/ads/' + encodeURIComponent(editingId)
        : '/api/admin/ads';
      Api.request(path, authOptions(editingId ? 'PATCH' : 'POST', updated))
        .then(function () {
          dialog.close();
          form.reset();
          return loadRemote().then(function () { showNotice('آگهی در سرور ذخیره شد.', false); });
        })
        .catch(function (error) { showNotice('ذخیرهٔ آگهی انجام نشد: ' + error.message, true); });
      return;
    }

    var next = editingId
      ? items.map(function (item) { return item.id === editingId ? updated : item; })
      : [updated].concat(items);
    if (persistLocal(next, 'آگهی در همین مرورگر ذخیره شد.')) {
      dialog.close();
      form.reset();
    }
  }

  function populateSettings(settings) {
    document.getElementById('setting-site-title').value = settings.siteTitle || '';
    document.getElementById('setting-welcome').value = settings.welcomeMessage || '';
    document.getElementById('setting-eitaa-link').value = settings.eitaaLink || '';
    document.getElementById('setting-eitaa-chat').value = settings.eitaaChatId || '';
    document.getElementById('setting-eitaa-group').value = settings.eitaaGroupId || '';
    formSettings.elements.eitaaToChannel.checked = settings.eitaaToChannel === true;
    formSettings.elements.eitaaToGroup.checked = settings.eitaaToGroup === true;
    formSettings.elements.notifyNewAds.checked = settings.notifyNewAds === true;
    formSettings.elements.autoPostApproved.checked = settings.autoPostApproved === true;
  }

  var formSettings = document.getElementById('settings-form');

  function loadSettings() {
    return Api.request('/api/admin/settings', authOptions('GET'))
      .then(function (payload) { populateSettings(payload.settings || {}); })
      .catch(function (error) { showNotice('بارگذاری تنظیمات ناموفق بود: ' + error.message, true); });
  }

  function loadIntegrationStatus() {
    return Api.request('/api/admin/integrations/status', authOptions('GET'))
      .then(function (status) {
        var container = document.getElementById('integration-status');
        container.replaceChildren();
        [
          ['JSONBin', status.jsonbinConfigured],
          ['توکن ایتا در Worker', status.eitaaConfigured],
          ['رمز مدیریت', status.adminPasswordConfigured]
        ].forEach(function (entry) {
          var badge = document.createElement('span');
          badge.className = entry[1] ? 'connected' : '';
          badge.textContent = entry[0] + ': ' + (entry[1] ? 'تنظیم‌شده' : 'تنظیم‌نشده');
          container.append(badge);
        });
      })
      .catch(function (error) { showNotice('خواندن وضعیت اتصال‌ها ناموفق بود: ' + error.message, true); });
  }

  function testConnection(path, successMessage) {
    Api.request(path, authOptions('POST', {}))
      .then(function () { showNotice(successMessage, false); })
      .catch(function (error) { showNotice('آزمایش اتصال ناموفق بود: ' + error.message, true); });
  }

  document.querySelectorAll('[data-filter]').forEach(function (button) {
    button.addEventListener('click', function () {
      filter = button.dataset.filter;
      document.querySelectorAll('[data-filter]').forEach(function (tab) {
        var active = tab === button;
        tab.classList.toggle('active', active);
        tab.setAttribute('aria-pressed', String(active));
      });
      render();
    });
  });
  document.getElementById('add-listing').addEventListener('click', function () { openEditor(null); });
  document.getElementById('close-editor').addEventListener('click', function () { dialog.close(); });
  document.getElementById('cancel-editor').addEventListener('click', function () { dialog.close(); });
  dialog.addEventListener('click', function (event) {
    if (event.target === dialog) dialog.close();
  });
  form.addEventListener('submit', saveEditor);
  window.addEventListener('storage', function (event) {
    if (!remoteMode && event.key === Store.key && loadLocal()) render();
  });

  document.getElementById('api-base-url').value = Api ? Api.getBaseUrl() : '';
  var warningText = document.querySelector('#admin-warning p');
  if (remoteMode) {
    warningText.textContent = 'اتصال Worker فعال است. رمز ویرایش فقط در حافظهٔ همین صفحه نگهداری می‌شود؛ کلیدهای سرویس در Cloudflare هستند.';
    Api.request('/api/health')
      .then(function () { setConnectionMessage('Cloudflare Worker در دسترس است.', false); })
      .catch(function (error) { setConnectionMessage('اتصال به Worker ناموفق بود: ' + error.message, true); });
    showPrivateContent(false);
    document.getElementById('remote-login').hidden = false;
  } else {
    warningText.textContent = 'حالت محلی فعال است: آگهی‌ها فقط در همین مرورگر ذخیره می‌شوند و پنل رمز ندارد. برای اتصال امن، URL یک Cloudflare Worker را وارد کن.';
    setConnectionMessage('حالت محلی فعال است؛ Worker هنوز برای این مرورگر تنظیم نشده.', false);
    showPrivateContent(true);
    if (loadLocal()) render();
  }

  document.getElementById('api-url-form').addEventListener('submit', function (event) {
    event.preventDefault();
    try {
      Api.setLocalBaseUrl(document.getElementById('api-base-url').value);
      setConnectionMessage('نشانی ذخیره شد؛ صفحه برای فعال‌کردن پنل متصل دوباره بارگذاری می‌شود.', false);
      window.location.reload();
    } catch (error) {
      setConnectionMessage(error.message, true);
    }
  });
  document.getElementById('clear-api-url').addEventListener('click', function () {
    Api.clearLocalBaseUrl();
    window.location.reload();
  });

  document.getElementById('remote-login-form').addEventListener('submit', function (event) {
    event.preventDefault();
    var password = document.getElementById('remote-password').value;
    Api.request('/api/admin/auth', { method: 'POST', body: { password: password } })
      .then(function () {
        adminPassword = password;
        document.getElementById('remote-password').value = '';
        showPrivateContent(true);
        return Promise.all([loadRemote(), loadSettings(), loadIntegrationStatus()]);
      })
      .catch(function (error) { showNotice(error.message, true); });
  });
  document.getElementById('remote-logout').addEventListener('click', function () {
    adminPassword = null;
    items = [];
    showPrivateContent(false);
    notice.hidden = true;
  });

  formSettings.addEventListener('submit', function (event) {
    event.preventDefault();
    var settings = {
      siteTitle: formSettings.elements.siteTitle.value.trim(),
      welcomeMessage: formSettings.elements.welcomeMessage.value.trim(),
      eitaaLink: formSettings.elements.eitaaLink.value.trim(),
      eitaaChatId: formSettings.elements.eitaaChatId.value.trim(),
      eitaaGroupId: formSettings.elements.eitaaGroupId.value.trim(),
      eitaaToChannel: formSettings.elements.eitaaToChannel.checked,
      eitaaToGroup: formSettings.elements.eitaaToGroup.checked,
      notifyNewAds: formSettings.elements.notifyNewAds.checked,
      autoPostApproved: formSettings.elements.autoPostApproved.checked
    };
    Api.request('/api/admin/settings', authOptions('PUT', settings))
      .then(function () { showNotice('تنظیمات سایت در JSONBin ذخیره شد.', false); })
      .catch(function (error) { showNotice('ذخیرهٔ تنظیمات انجام نشد: ' + error.message, true); });
  });
  document.getElementById('test-jsonbin').addEventListener('click', function () {
    testConnection('/api/admin/integrations/jsonbin/test', 'اتصال JSONBin برقرار است و ساختار داده خوانده شد.');
  });
  document.getElementById('test-eitaa').addEventListener('click', function () {
    testConnection('/api/admin/integrations/eitaa/test', 'پیام آزمایشی به مقصدهای انتخاب‌شده ارسال شد.');
  });
})();
