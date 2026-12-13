(function () {
  'use strict';

  var Store = window.HommahStore;
  var list = document.getElementById('admin-list');
  var empty = document.getElementById('admin-empty');
  var notice = document.getElementById('admin-notice');
  var dialog = document.getElementById('admin-dialog');
  var form = document.getElementById('editor-form');
  var filter = 'all';
  var editingId = null;
  var items = [];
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

  function load() {
    try {
      items = Store.read();
      return true;
    } catch (error) {
      items = [];
      showNotice('ذخیره‌سازی محلی در دسترس نیست یا داده‌ها آسیب دیده‌اند. تغییرها ثبت نشدند.', true);
      return false;
    }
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

  function persist(nextItems, successMessage) {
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
    var next = items.map(function (item) {
      if (item.id !== id) return item;
      return Object.assign({}, item, {
        status: status,
        tag: status === 'approved' ? 'تأییدشده' : (status === 'rejected' ? 'ردشده' : 'در انتظار بررسی')
      });
    });
    persist(next, 'وضعیت آگهی در همین مرورگر به‌روزرسانی شد.');
  }

  function remove(id) {
    if (!window.confirm('این آگهی از حافظهٔ همین مرورگر حذف شود؟')) return;
    persist(items.filter(function (item) { return item.id !== id; }), 'آگهی از همین مرورگر حذف شد.');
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
    var next = editingId
      ? items.map(function (item) { return item.id === editingId ? updated : item; })
      : [updated].concat(items);

    if (persist(next, 'آگهی در همین مرورگر ذخیره شد.')) {
      dialog.close();
      form.reset();
    }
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
    if (event.key === Store.key && load()) render();
  });

  load();
  render();
})();
