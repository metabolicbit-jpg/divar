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
  var activeTab = 'dashboard';
  var editingId = null;
  var items = [];
  var needs = [];
  var needFilter = 'all';
  var needsStorageKey = 'hommahalli.needs.v1';
  var remoteMode = Api && Api.isConfigured();
  var adminPassword = null;
  var vaultKey = null;
  var vaultSalt = null;
  var vaultEntries = [];
  var vaultStorageKey = 'hommahalli.vault.v1';
  var number = new Intl.NumberFormat('fa-IR');
  var categories = {
    digital: 'دیجیتال', home: 'خانه و زندگی', hobby: 'سرگرمی', sport: 'ورزش',
    needs: 'نیازمندی', exchange: 'معاوضه'
  };
  var statuses = { pending: 'در انتظار بررسی', approved: 'تأییدشده', rejected: 'ردشده' };
  var visuals = {
    digital: { symbol: '📦', color: '#e7e8f2' },
    home: { symbol: '🪴', color: '#e8e4d8' },
    hobby: { symbol: '✿', color: '#f3e3df' },
    sport: { symbol: '⚽', color: '#e1eee9' },
    needs: { symbol: '⌕', color: '#e6edf2' },
    exchange: { symbol: '⇄', color: '#f1e7d8' }
  };

  function showNotice(message, isError) {
    notice.textContent = message;
    notice.classList.toggle('error', !!isError);
    notice.hidden = false;
  }

  var themeButton = document.getElementById('admin-theme-toggle');
  try {
    if (window.localStorage.getItem('hommahalli.theme') === 'dark') document.body.classList.add('dark-theme');
  } catch (error) {
    showNotice('تنظیم پوستهٔ ذخیره‌شده خوانده نشد.', true);
  }
  themeButton.addEventListener('click', function () {
    var dark = document.body.classList.toggle('dark-theme');
    try { window.localStorage.setItem('hommahalli.theme', dark ? 'dark' : 'light'); } catch (error) {
      showNotice('تنظیم پوسته ذخیره نشد؛ ممکن است پس از تازه‌سازی بازنشانی شود.', true);
    }
  });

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
    document.getElementById('admin-tabs').hidden = remoteMode && !visible;
    document.getElementById('integration-settings').hidden =
      !remoteMode || !visible || activeTab !== 'settings';
    document.getElementById('settings-placeholder').hidden = remoteMode;
    document.getElementById('remote-login').hidden = !remoteMode || visible;
    if (!remoteMode || visible) setActiveTab(activeTab);
  }

  function setActiveTab(tab) {
    activeTab = tab;
    document.querySelectorAll('[data-admin-tab]').forEach(function (button) {
      var selected = button.dataset.adminTab === tab;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-selected', String(selected));
    });
    document.querySelectorAll('[data-admin-panel]').forEach(function (panel) {
      panel.hidden = panel.dataset.adminPanel !== tab;
    });
    document.getElementById('integration-settings').hidden =
      !remoteMode || !adminPassword || tab !== 'settings';
    document.getElementById('settings-placeholder').hidden = remoteMode || tab !== 'settings';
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

  function loadLocalNeeds() {
    try {
      var stored = window.localStorage.getItem(needsStorageKey);
      needs = stored ? JSON.parse(stored) : [];
      if (!Array.isArray(needs)) throw new Error('Stored needs are invalid');
      renderNeeds();
      return true;
    } catch (error) {
      needs = [];
      showNotice('نیازهای محلی خوانده نشدند؛ داده‌ها معتبر نیستند یا فضای ذخیره‌سازی در دسترس نیست.', true);
      renderNeeds();
      return false;
    }
  }

  function loadRemoteNeeds() {
    return Api.request('/api/admin/needs', authOptions('GET'))
      .then(function (payload) {
        if (!Array.isArray(payload.needs)) throw new Error('پاسخ نیازهای Worker معتبر نیست.');
        needs = payload.needs;
        renderNeeds();
      })
      .catch(function (error) {
        showNotice('دریافت درخواست‌های نیاز ناموفق بود: ' + error.message, true);
      });
  }

  function updateCounts() {
    document.getElementById('count-all').textContent = number.format(items.length);
    ['pending', 'approved', 'rejected'].forEach(function (status) {
      var count = items.filter(function (item) { return item.status === status; }).length;
      document.getElementById('count-' + status).textContent = number.format(count);
    });
    document.getElementById('count-needs-pending').textContent =
      number.format(needs.filter(function (need) { return need.status === 'pending'; }).length);
  }

  function matchingNeedAds(need) {
    var title = String(need.title || '').toLocaleLowerCase('fa').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک');
    var location = String(need.location || '').toLocaleLowerCase('fa').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک');
    var words = title.split(/\s+/).filter(function (word) { return word.length > 2; });
    return items.filter(function (ad) {
      if (ad.status !== 'approved' || ad.category !== need.category) return false;
      if (Number(need.maxPrice) > 0 && Number(ad.price) > 0 && Number(ad.price) > Number(need.maxPrice)) return false;
      var adLocation = String(ad.location || '').toLocaleLowerCase('fa').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک');
      if (location && adLocation && !location.includes(adLocation) && !adLocation.includes(location)) return false;
      var adTitle = String(ad.title || '').toLocaleLowerCase('fa').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک');
      return words.some(function (word) { return adTitle.includes(word); });
    });
  }

  function makeNeedRow(need) {
    var row = document.createElement('article');
    row.className = 'admin-item';
    var main = document.createElement('div');
    main.className = 'admin-item-main';
    var symbol = document.createElement('span');
    symbol.className = 'admin-item-symbol';
    symbol.style.setProperty('--visual-bg', '#e5eef3');
    symbol.textContent = '⌕';
    symbol.setAttribute('aria-hidden', 'true');
    var info = document.createElement('div');
    var title = document.createElement('h3');
    title.className = 'admin-item-title';
    title.textContent = need.title;
    var meta = document.createElement('p');
    meta.className = 'admin-item-meta';
    meta.textContent = (categories[need.category] || 'دسته‌بندی نشده') + ' · ' +
      (need.location || 'هر محدوده') + ' · ' +
      (Number(need.maxPrice) > 0 ? 'تا ' + number.format(need.maxPrice) + ' تومان' : 'بودجهٔ آزاد');
    var badge = document.createElement('span');
    badge.className = 'admin-item-status';
    badge.dataset.status = need.status;
    badge.textContent = statuses[need.status];
    var matchCount = document.createElement('p');
    matchCount.className = 'admin-need-matches';
    matchCount.textContent = number.format(matchingNeedAds(need).length) + ' آگهی تأییدشدهٔ منطبق';
    info.append(title, meta, badge, matchCount);
    main.append(symbol, info);

    var actions = document.createElement('div');
    actions.className = 'admin-item-actions';
    if (need.status !== 'approved') {
      actions.append(makeAction('تأیید نیاز', 'approve', function () { changeNeedStatus(need.id, 'approved'); }));
    }
    if (need.status !== 'rejected') {
      actions.append(makeAction('رد نیاز', 'reject', function () { changeNeedStatus(need.id, 'rejected'); }));
    }
    actions.append(makeAction('حذف', 'delete', function () { removeNeed(need.id); }));
    row.append(main, actions);
    return row;
  }

  function renderNeeds() {
    var shown = needs.filter(function (need) {
      return needFilter === 'all' || need.status === needFilter;
    });
    var container = document.getElementById('admin-needs-list');
    container.replaceChildren();
    shown.forEach(function (need) { container.append(makeNeedRow(need)); });
    document.getElementById('admin-needs-empty').hidden = shown.length > 0;
    document.getElementById('admin-needs-count').textContent =
      number.format(needs.length) + ' درخواست';
    document.getElementById('count-needs-pending').textContent =
      number.format(needs.filter(function (need) { return need.status === 'pending'; }).length);
  }

  function changeNeedStatus(id, status) {
    if (remoteMode) {
      Api.request('/api/admin/needs/' + encodeURIComponent(id), authOptions('PATCH', { status: status }))
        .then(function () {
          return loadRemoteNeeds().then(function () {
            showNotice('وضعیت درخواست نیاز در سرور به‌روزرسانی شد.', false);
          });
        })
        .catch(function (error) { showNotice('به‌روزرسانی درخواست انجام نشد: ' + error.message, true); });
      return;
    }
    var updated = needs.map(function (need) {
      if (need.id !== id) return need;
      return Object.assign({}, need, { status: status });
    });
    try {
      window.localStorage.setItem(needsStorageKey, JSON.stringify(updated));
      needs = updated;
      renderNeeds();
      showNotice('وضعیت نیاز در همین مرورگر به‌روزرسانی شد.', false);
    } catch (error) {
      showNotice('ذخیرهٔ وضعیت نیاز انجام نشد: ' + error.message, true);
    }
  }

  function removeNeed(id) {
    if (!window.confirm(remoteMode ? 'این درخواست از سرور حذف شود؟' : 'این درخواست از همین مرورگر حذف شود؟')) return;
    if (remoteMode) {
      Api.request('/api/admin/needs/' + encodeURIComponent(id), authOptions('DELETE'))
        .then(function () {
          return loadRemoteNeeds().then(function () { showNotice('درخواست نیاز حذف شد.', false); });
        })
        .catch(function (error) { showNotice('حذف درخواست انجام نشد: ' + error.message, true); });
      return;
    }
    var remaining = needs.filter(function (need) { return need.id !== id; });
    try {
      window.localStorage.setItem(needsStorageKey, JSON.stringify(remaining));
      needs = remaining;
      renderNeeds();
      showNotice('درخواست از همین مرورگر حذف شد.', false);
    } catch (error) {
      showNotice('حذف درخواست انجام نشد: ' + error.message, true);
    }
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
    var typeLabels = { give: 'ببخش', loan: 'قرض بده', exchange: 'معاوضه کن' };
    var typeLabel = typeLabels[item.listingType] || 'فروشی';
    meta.textContent = categories[item.category] + ' · ' + item.location + ' · ' + typeLabel + ' · ' +
      (item.price ? number.format(item.price) + ' تومان' : 'بدون هزینه');
    var badge = document.createElement('span');
    badge.className = 'admin-item-status';
    badge.dataset.status = item.status;
    badge.textContent = statuses[item.status];
    info.append(title, meta, badge);
    if (item.localDelivery) {
      var localBadge = document.createElement('p');
      localBadge.className = 'local-deal-badge';
      localBadge.textContent = 'تحویل حضوری در محدوده';
      info.append(localBadge);
    }
    var flagLabels = {
      possible_duplicate: 'احتمال آگهی تکراری',
      suspicious_text: 'متن مشکوک یا درخواست اطلاعات حساس',
      unusual_price: 'قیمت نامتعارف نسبت به آگهی‌های مشابه'
    };
    var flags = (Array.isArray(item.reviewFlags) ? item.reviewFlags : []).filter(function (flag) {
      return flagLabels[flag];
    });
    if (flags.length) {
      var warning = document.createElement('p');
      warning.className = 'moderation-warning';
      warning.textContent = 'نیازمند بررسی مدیر: ' + flags.map(function (flag) { return flagLabels[flag]; }).join('، ');
      info.append(warning);
    }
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
      var query = document.getElementById('admin-search').value.trim().toLocaleLowerCase('fa');
      var matchesFilter = filter === 'all' || item.status === filter;
      var matchesQuery = !query || (item.title + ' ' + item.location).toLocaleLowerCase('fa').includes(query);
      return matchesFilter && matchesQuery;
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
      var flags = Array.isArray(item.reviewFlags) ? item.reviewFlags : [];
      var warningText = flags.map(function (flag) {
        return {
          possible_duplicate: 'احتمال تکراری بودن',
          suspicious_text: 'وجود عبارت مشکوک یا درخواست اطلاعات حساس',
          unusual_price: 'نامتعارف بودن قیمت'
        }[flag];
      }).filter(Boolean).join('، ');
      if (status === 'approved' && flags.length &&
          !window.confirm('هشدارهای این آگهی را بررسی کن: ' + warningText + ' . با وجود هشدارها تأیید شود؟')) return;
      var changes = {
        status: status,
        tag: status === 'approved' ? 'تأییدشده' : (status === 'rejected' ? 'ردشده' : 'در انتظار بررسی')
      };
      if (status === 'approved' && flags.length) changes.reviewAcknowledged = true;
      Api.request('/api/admin/ads/' + encodeURIComponent(id), authOptions('PATCH', changes)).then(function (payload) {
        var message = payload.needNotification && payload.needNotification.error
          ? 'وضعیت آگهی ذخیره شد، اما اعلان تطبیق نیاز در ایتا ناموفق بود: ' + payload.needNotification.error
          : payload.matchingNeeds
            ? 'آگهی تأیید شد و با ' + number.format(payload.matchingNeeds) + ' نیاز فعال تطبیق دارد.'
            : payload.publication && payload.publication.error
          ? 'وضعیت ذخیره شد، اما ارسال خودکار ایتا ناموفق بود: ' + payload.publication.error
          : 'وضعیت آگهی در سرور به‌روزرسانی شد.';
        return Promise.all([loadRemote(), loadRemoteNeeds()]).then(function () {
          showNotice(message, !!((payload.publication && payload.publication.error) ||
            (payload.needNotification && payload.needNotification.error)));
        });
      }).catch(function (error) {
        showNotice('به‌روزرسانی وضعیت انجام نشد: ' + error.message, true);
      });
      return;
    }
    var localItem = items.find(function (entry) { return entry.id === id; });
    if (status === 'approved' && localItem && Array.isArray(localItem.reviewFlags) &&
        localItem.reviewFlags.length && !window.confirm('این آگهی هشدار بررسی دارد. پس از بررسی، با وجود هشدارها تأیید شود؟')) return;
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
    document.getElementById('edit-type').value = item ? item.listingType || 'sale' : 'sale';
    document.getElementById('edit-price').value = item ? item.price : '';
    document.getElementById('edit-phone').value = item ? item.phone || '' : '';
    document.getElementById('edit-location').value = item ? item.location : '';
    document.getElementById('edit-description').value = item ? item.description || '' : '';
    document.getElementById('edit-local-delivery').checked = item ? item.localDelivery === true : false;
    document.getElementById('edit-image').value = item ? item.imageUrl || '' : '';
    document.getElementById('edit-status').value = item ? item.status : 'pending';
    document.getElementById('edit-status').disabled = !item;
    updateEditorPrice();
    dialog.showModal();
  }

  function updateEditorPrice() {
    var price = document.getElementById('edit-price');
    var isSale = document.getElementById('edit-type').value === 'sale';
    price.disabled = !isSale;
    price.required = isSale;
    if (!isSale) price.value = '0';
    else if (price.value === '0') price.value = '';
  }

  function saveEditor(event) {
    event.preventDefault();
    var data = new FormData(form);
    var title = String(data.get('title') || '').trim();
    var category = String(data.get('category') || 'home');
    var location = String(data.get('location') || '').trim();
    var listingType = String(data.get('listingType') || 'sale');
    var price = listingType === 'sale' ? Number(data.get('price')) : 0;
    var status = String(data.get('status') || 'pending');
    var imageUrl = String(data.get('imageUrl') || '').trim();
    var phone = String(data.get('phone') || '').trim()
      .replace(/[۰-۹]/g, function (digit) { return String(digit.charCodeAt(0) - 0x06f0); })
      .replace(/[٠-٩]/g, function (digit) { return String(digit.charCodeAt(0) - 0x0660); })
      .replace(/[\s()-]/g, '');
    if (!title || !location || !Number.isFinite(price) || price < 0) return;
    if (phone && !/^(?:\+98|0098|0)?9\d{9}$/.test(phone)) {
      showNotice('شمارهٔ تماس باید شمارهٔ همراه معتبر ایران باشد.', true);
      return;
    }
    if (imageUrl && !isHttpsUrl(imageUrl)) {
      showNotice('پیوند عکس باید با HTTPS شروع شود.', true);
      return;
    }

    var visual = visuals[category] || visuals.home;
    var old = items.find(function (item) { return item.id === editingId; });
    var updated = {
      id: editingId || Store.newId(),
      title: title,
      category: category,
      location: location,
      price: price,
      listingType: listingType,
      description: String(data.get('description') || '').trim(),
      phone: phone,
      localDelivery: document.getElementById('edit-local-delivery').checked,
      imageUrl: imageUrl,
      symbol: old ? old.symbol : visual.symbol,
      color: old ? old.color : visual.color,
      tag: status === 'approved' ? 'تأییدشده' : (status === 'rejected' ? 'ردشده' : 'در انتظار بررسی'),
      status: status,
      createdAt: old ? old.createdAt : Date.now()
    };

    if (!remoteMode) {
      updated.reviewFlags = window.DivarModeration.flagsFor(updated, items);
      if (status === 'approved' && updated.reviewFlags.length &&
          !window.confirm('این آگهی هشدار بررسی دارد. پس از بررسی، با وجود هشدارها تأیید شود؟')) return;
    }

    if (remoteMode) {
      var flags = old && Array.isArray(old.reviewFlags) ? old.reviewFlags : [];
      if (status === 'approved' && flags.length &&
          !window.confirm('این آگهی هشدار بررسی دارد. با وجود هشدارها تأیید شود؟')) return;
      if (status === 'approved' && flags.length) updated.reviewAcknowledged = true;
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
    formSettings.elements.notifyMatchedNeeds.checked = settings.notifyMatchedNeeds === true;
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
          ['کلید imgbb در Worker', status.imgbbConfigured],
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

  function testConnection(path, successMessage, body) {
    Api.request(path, authOptions('POST', body || {}))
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
  document.querySelectorAll('[data-need-filter]').forEach(function (button) {
    button.addEventListener('click', function () {
      needFilter = button.dataset.needFilter;
      document.querySelectorAll('[data-need-filter]').forEach(function (tab) {
        var active = tab === button;
        tab.classList.toggle('active', active);
        tab.setAttribute('aria-pressed', String(active));
      });
      renderNeeds();
    });
  });
  document.querySelectorAll('[data-admin-tab]').forEach(function (button) {
    button.addEventListener('click', function () { setActiveTab(button.dataset.adminTab); });
  });
  document.querySelectorAll('[data-jump-tab]').forEach(function (button) {
    button.addEventListener('click', function () { setActiveTab(button.dataset.jumpTab); });
  });
  document.getElementById('admin-search').addEventListener('input', render);
  document.getElementById('edit-type').addEventListener('change', updateEditorPrice);
  document.getElementById('add-listing').addEventListener('click', function () { openEditor(null); });
  document.getElementById('close-editor').addEventListener('click', function () { dialog.close(); });
  document.getElementById('cancel-editor').addEventListener('click', function () { dialog.close(); });
  dialog.addEventListener('click', function (event) {
    if (event.target === dialog) dialog.close();
  });
  form.addEventListener('submit', saveEditor);
  window.addEventListener('storage', function (event) {
    if (!remoteMode && event.key === Store.key && loadLocal()) render();
    if (!remoteMode && event.key === needsStorageKey) loadLocalNeeds();
  });

  document.getElementById('api-base-url').value = Api ? Api.getBaseUrl() : '';
  var warningText = document.querySelector('#admin-warning p');
  if (remoteMode) {
    warningText.textContent = 'اتصال Worker فعال است. رمز ویرایش فقط در حافظهٔ همین صفحه نگهداری می‌شود؛ کلیدهای سرویس در Cloudflare هستند.';
    Api.request('/api/health')
      .then(function () { setConnectionMessage('Cloudflare Worker در دسترس است.', false); })
      .catch(function (error) { setConnectionMessage('اتصال به Worker ناموفق بود: ' + error.message, true); });
    showPrivateContent(false);
  } else {
    warningText.textContent = 'حالت محلی فعال است: آگهی‌ها فقط در همین مرورگر ذخیره می‌شوند و پنل رمز ندارد. برای اتصال امن، URL یک Cloudflare Worker را وارد کن.';
    setConnectionMessage('حالت محلی فعال است؛ Worker هنوز برای این مرورگر تنظیم نشده.', false);
    showPrivateContent(true);
    setActiveTab('dashboard');
    if (loadLocal()) render();
    loadLocalNeeds();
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
        return Promise.all([loadRemote(), loadRemoteNeeds(), loadSettings(), loadIntegrationStatus()]);
      })
      .catch(function (error) { showNotice(error.message, true); });
  });
  document.getElementById('remote-logout').addEventListener('click', function () {
    adminPassword = null;
    items = [];
    needs = [];
    setActiveTab('dashboard');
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
      autoPostApproved: formSettings.elements.autoPostApproved.checked,
      notifyMatchedNeeds: formSettings.elements.notifyMatchedNeeds.checked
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
  document.getElementById('test-eitaa-channel').addEventListener('click', function () {
    testConnection('/api/admin/integrations/eitaa/test', 'پیام آزمایشی به کانال ایتا ارسال شد.', { target: 'channel' });
  });
  document.getElementById('test-eitaa-group').addEventListener('click', function () {
    testConnection('/api/admin/integrations/eitaa/test', 'پیام آزمایشی به گروه ایتا ارسال شد.', { target: 'group' });
  });
  document.getElementById('test-imgbb').addEventListener('click', function () {
    testConnection('/api/admin/integrations/imgbb/test', 'آزمایش کلید imgbb موفق بود؛ تصویر آزمایشی موقت است.');
  });
  document.getElementById('test-worker').addEventListener('click', function () {
    Api.request('/api/health')
      .then(function () { showNotice('Worker پاسخ می‌دهد. برای بررسی کامل، آزمون‌های JSONBin، ایتا و imgbb را جداگانه اجرا کن.', false); })
      .catch(function (error) { showNotice('عیب‌یابی Worker ناموفق بود: ' + error.message, true); });
  });

  function bytesToBase64(bytes) {
    var binary = '';
    bytes.forEach(function (byte) { binary += String.fromCharCode(byte); });
    return window.btoa(binary);
  }

  function base64ToBytes(value) {
    var binary = window.atob(value);
    return Uint8Array.from(binary, function (character) { return character.charCodeAt(0); });
  }

  function deriveVaultKey(password, salt) {
    if (!window.crypto || !window.crypto.subtle) {
      return Promise.reject(new Error('رمزگذاری گاوصندوق در این مرورگر در دسترس نیست؛ از HTTPS استفاده کن.'));
    }
    return window.crypto.subtle.importKey(
      'raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']
    ).then(function (material) {
      return window.crypto.subtle.deriveKey(
        { name: 'PBKDF2', salt: salt, iterations: 310000, hash: 'SHA-256' },
        material,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
      );
    });
  }

  function saveVault() {
    var iv = window.crypto.getRandomValues(new Uint8Array(12));
    var bytes = new TextEncoder().encode(JSON.stringify(vaultEntries));
    return window.crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, vaultKey, bytes)
      .then(function (encrypted) {
        window.localStorage.setItem(vaultStorageKey, JSON.stringify({
          salt: bytesToBase64(vaultSalt),
          iv: bytesToBase64(iv),
          ciphertext: bytesToBase64(new Uint8Array(encrypted))
        }));
      });
  }

  function renderVault() {
    var container = document.getElementById('vault-list');
    container.replaceChildren();
    vaultEntries.forEach(function (entry, index) {
      var row = document.createElement('div');
      row.className = 'vault-entry';
      var label = document.createElement('b');
      label.textContent = entry.label;
      var actions = document.createElement('div');
      actions.className = 'vault-actions';
      var copy = document.createElement('button');
      copy.type = 'button';
      copy.textContent = 'کپی مقدار';
      copy.addEventListener('click', function () {
        navigator.clipboard.writeText(entry.value)
          .then(function () { setVaultStatus('مقدار در کلیپ‌بورد کپی شد.', false); })
          .catch(function (error) { setVaultStatus('کپی انجام نشد: ' + error.message, true); });
      });
      var removeEntry = document.createElement('button');
      removeEntry.type = 'button';
      removeEntry.textContent = 'حذف';
      removeEntry.addEventListener('click', function () {
        var removed = vaultEntries.splice(index, 1);
        saveVault().then(function () {
          renderVault();
          setVaultStatus('کلید از گاوصندوق حذف شد.', false);
        }).catch(function (error) {
          vaultEntries.splice(index, 0, removed[0]);
          renderVault();
          setVaultStatus('ذخیرهٔ تغییر انجام نشد: ' + error.message, true);
        });
      });
      actions.append(copy, removeEntry);
      row.append(label, actions);
      container.append(row);
    });
  }

  function setVaultStatus(message, isError) {
    var status = document.getElementById('vault-status');
    status.textContent = message;
    status.classList.toggle('error', !!isError);
  }

  document.getElementById('vault-unlock-form').addEventListener('submit', function (event) {
    event.preventDefault();
    var password = document.getElementById('vault-password').value;
    var stored;
    try {
      stored = window.localStorage.getItem(vaultStorageKey);
    } catch (error) {
      setVaultStatus('ذخیره‌سازی محلی در دسترس نیست: ' + error.message, true);
      return;
    }
    var initialize = !stored;
    if (initialize && !window.confirm('گاوصندوق تازه ساخته شود؟ گذرواژه را در جای امن نگه دار؛ بازیابی آن ممکن نیست.')) return;
    var setupVault = initialize
      ? Promise.resolve().then(function () {
        vaultSalt = window.crypto.getRandomValues(new Uint8Array(16));
        return deriveVaultKey(password, vaultSalt);
      }).then(function (key) {
        vaultKey = key;
        vaultEntries = [];
        return saveVault();
      })
      : Promise.resolve().then(function () {
        var parsed = JSON.parse(stored);
        vaultSalt = base64ToBytes(parsed.salt);
        return deriveVaultKey(password, vaultSalt).then(function (key) {
          vaultKey = key;
          return window.crypto.subtle.decrypt(
            { name: 'AES-GCM', iv: base64ToBytes(parsed.iv) },
            vaultKey,
            base64ToBytes(parsed.ciphertext)
          );
        }).then(function (plaintext) {
          vaultEntries = JSON.parse(new TextDecoder().decode(plaintext));
          if (!Array.isArray(vaultEntries) || vaultEntries.some(function (entry) {
            return !entry || typeof entry.label !== 'string' || typeof entry.value !== 'string';
          })) throw new Error('ساختار اطلاعات گاوصندوق معتبر نیست.');
        });
      });
    setupVault.then(function () {
      document.getElementById('vault-password').value = '';
      document.getElementById('vault-add-form').hidden = false;
      document.getElementById('vault-lock').hidden = false;
      document.getElementById('vault-unlock').hidden = true;
      renderVault();
      setVaultStatus(initialize ? 'گاوصندوق ساخته و رمزگذاری شد.' : 'گاوصندوق باز شد.', false);
    }).catch(function () {
      vaultKey = null;
      vaultEntries = [];
      setVaultStatus(initialize ? 'ساخت گاوصندوق ناموفق بود.' : 'گذرواژه نادرست است یا دادهٔ گاوصندوق آسیب دیده است.', true);
    });
  });

  document.getElementById('vault-add-form').addEventListener('submit', function (event) {
    event.preventDefault();
    var label = document.getElementById('vault-label').value.trim();
    var value = document.getElementById('vault-value').value;
    if (!label || !value || !vaultKey) return;
    vaultEntries.push({ label: label, value: value });
    saveVault().then(function () {
      event.target.reset();
      renderVault();
      setVaultStatus('کلید به‌صورت رمزگذاری‌شده ذخیره شد.', false);
    }).catch(function (error) {
      vaultEntries.pop();
      setVaultStatus('ذخیرهٔ گاوصندوق ناموفق بود: ' + error.message, true);
    });
  });

  document.getElementById('vault-lock').addEventListener('click', function () {
    vaultKey = null;
    vaultSalt = null;
    vaultEntries = [];
    document.getElementById('vault-list').replaceChildren();
    document.getElementById('vault-add-form').hidden = true;
    document.getElementById('vault-lock').hidden = true;
    document.getElementById('vault-unlock').hidden = false;
    setVaultStatus('گاوصندوق قفل شد.', false);
  });

  function isHttpsUrl(value) {
    try { return new URL(value).protocol === 'https:'; } catch (error) { return false; }
  }
})();
