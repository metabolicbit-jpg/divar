(function () {
  'use strict';

  var Store = window.HommahStore;
  var Api = window.DivarApi;
  var grid = document.getElementById('listing-grid');
  var searchInput = document.getElementById('search-input');
  var resultsCount = document.getElementById('results-count');
  var emptyState = document.getElementById('empty-state');
  var dialog = document.getElementById('listing-dialog');
  var form = document.getElementById('listing-form');
  var notice = document.getElementById('site-notice');
  var activeCategory = 'all';
  var faNumber = new Intl.NumberFormat('fa-IR');
  var listings = [];

  function showNotice(message, isError) {
    notice.textContent = message;
    notice.classList.toggle('error', !!isError);
    notice.hidden = false;
  }

  function reloadListings() {
    try {
      listings = Store.read();
      return true;
    } catch (error) {
      listings = [];
      showNotice('داده‌های محلی خوانده نشدند. فضای ذخیره‌سازی مرورگر را بررسی کن.', true);
      return false;
    }
  }

  function loadRemoteListings() {
    Api.request('/api/ads')
      .then(function (payload) {
        if (!Array.isArray(payload.ads)) throw new Error('پاسخ آگهی‌های Worker معتبر نیست.');
        listings = payload.ads;
        render();
      })
      .catch(function (error) {
        listings = [];
        render();
        showNotice('دریافت آگهی‌ها از سرور ناموفق بود: ' + error.message, true);
      });
  }

  function loadSiteSettings() {
    Api.request('/api/site')
      .then(function (settings) {
        var title = String(settings.siteTitle || '').trim();
        if (title) {
          document.title = title + ' | بازار آگهی‌های محلی';
          document.querySelectorAll('.brand span:last-child').forEach(function (element) {
            element.textContent = title;
          });
        }
        var welcome = document.getElementById('welcome-message');
        if (settings.welcomeMessage) welcome.textContent = settings.welcomeMessage;
        var eitaaLink = document.getElementById('footer-eitaa');
        if (settings.eitaaLink) {
          eitaaLink.href = settings.eitaaLink;
          eitaaLink.target = '_blank';
          eitaaLink.rel = 'noopener noreferrer';
          eitaaLink.hidden = false;
        }
      })
      .catch(function (error) {
        showNotice('دریافت تنظیمات سایت از سرور ناموفق بود: ' + error.message, true);
      });
  }

  function makeCard(item) {
    var card = document.createElement('article');
    card.className = 'listing-card';

    var visual = document.createElement('div');
    visual.className = 'listing-visual';
    visual.style.setProperty('--visual-bg', item.color);

    var tag = document.createElement('span');
    tag.className = 'listing-tag';
    tag.textContent = item.tag;

    var symbol = document.createElement('span');
    symbol.className = 'visual-emoji';
    symbol.setAttribute('aria-hidden', 'true');
    symbol.textContent = item.symbol;
    visual.append(tag, symbol);

    var content = document.createElement('div');
    content.className = 'listing-content';
    var title = document.createElement('h3');
    title.className = 'listing-title';
    title.textContent = item.title;

    var location = document.createElement('p');
    location.className = 'listing-location';
    var pin = document.createElement('span');
    pin.setAttribute('aria-hidden', 'true');
    pin.textContent = '⌖';
    location.append(pin, document.createTextNode(item.location));

    var price = document.createElement('p');
    price.className = 'listing-price';
    price.textContent = item.price ? faNumber.format(item.price) + ' ' : 'توافقی ';
    if (item.price) {
      var currency = document.createElement('small');
      currency.textContent = 'تومان';
      price.append(currency);
    }

    content.append(title, location, price);
    card.append(visual, content);
    return card;
  }

  function render() {
    var query = searchInput.value.trim().toLocaleLowerCase('fa');
    var filtered = listings.filter(function (item) {
      var categoryMatches = activeCategory === 'all' || item.category === activeCategory;
      var textMatches = !query || (item.title + ' ' + item.location + ' ' + item.tag).toLocaleLowerCase('fa').includes(query);
      return item.status === 'approved' && categoryMatches && textMatches;
    });

    grid.replaceChildren();
    filtered.forEach(function (item) { grid.append(makeCard(item)); });
    resultsCount.textContent = faNumber.format(filtered.length) + ' آگهی';
    emptyState.hidden = filtered.length !== 0;
  }

  if (Api && Api.isConfigured()) {
    loadRemoteListings();
    loadSiteSettings();
  } else {
    reloadListings();
    render();
  }

  document.querySelectorAll('[data-category]').forEach(function (button) {
    button.addEventListener('click', function () {
      activeCategory = button.dataset.category;
      document.querySelectorAll('[data-category]').forEach(function (chip) {
        var selected = chip === button;
        chip.classList.toggle('selected', selected);
        chip.setAttribute('aria-pressed', String(selected));
      });
      render();
    });
  });

  document.getElementById('search-form').addEventListener('submit', function (event) {
    event.preventDefault();
    render();
    document.getElementById('listings').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  searchInput.addEventListener('input', render);

  document.querySelectorAll('[data-open-dialog]').forEach(function (button) {
    button.addEventListener('click', function () { dialog.showModal(); });
  });
  document.querySelectorAll('[data-close-dialog]').forEach(function (button) {
    button.addEventListener('click', function () { dialog.close(); });
  });
  dialog.addEventListener('click', function (event) {
    if (event.target === dialog) dialog.close();
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var data = new FormData(form);
    var title = String(data.get('title') || '').trim();
    var location = String(data.get('location') || '').trim();
    var price = Number(data.get('price'));
    var category = String(data.get('category') || 'home');
    if (!title || !location || !Number.isFinite(price) || price < 0) return;

    var styles = {
      digital: { symbol: '📦', color: '#e7e8f2' },
      home: { symbol: '🪴', color: '#e8e4d8' },
      hobby: { symbol: '✿', color: '#f3e3df' },
      sport: { symbol: '⚽', color: '#e1eee9' }
    };
    var visual = styles[category] || styles.home;
    var newListing = {
      id: Store.newId(),
      title: title,
      category: category,
      location: location,
      price: price,
      symbol: visual.symbol,
      color: visual.color,
      tag: 'در انتظار بررسی',
      status: 'pending',
      createdAt: Date.now()
    };

    if (Api && Api.isConfigured()) {
      Api.request('/api/ads', { method: 'POST', body: newListing })
        .then(function (payload) {
          activeCategory = 'all';
          document.querySelectorAll('[data-category]').forEach(function (chip) {
            var selected = chip.dataset.category === 'all';
            chip.classList.toggle('selected', selected);
            chip.setAttribute('aria-pressed', String(selected));
          });
          searchInput.value = '';
          form.reset();
          dialog.close();
          loadRemoteListings();
          var message = payload.notification && payload.notification.error
            ? 'آگهی ثبت شد، اما اطلاع‌رسانی ایتا ناموفق بود: ' + payload.notification.error
            : 'آگهی برای بررسی مدیر ثبت شد.';
          showNotice(message, !!(payload.notification && payload.notification.error));
          document.getElementById('listings').scrollIntoView({ behavior: 'smooth', block: 'start' });
        })
        .catch(function (error) {
          showNotice('آگهی ثبت نشد: ' + error.message, true);
        });
      return;
    }

    try {
      var updated = Store.read();
      updated.unshift(newListing);
      Store.write(updated);
      listings = updated;
    } catch (error) {
      showNotice('آگهی ذخیره نشد؛ فضای ذخیره‌سازی مرورگر را بررسی کن.', true);
      return;
    }

    activeCategory = 'all';
    document.querySelectorAll('[data-category]').forEach(function (chip) {
      var selected = chip.dataset.category === 'all';
      chip.classList.toggle('selected', selected);
      chip.setAttribute('aria-pressed', String(selected));
    });
    searchInput.value = '';
    form.reset();
    dialog.close();
    render();
    showNotice('آگهی در همین مرورگر ذخیره شد و پس از تأیید مدیر نمایش داده می‌شود.', false);
    document.getElementById('listings').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  window.addEventListener('storage', function (event) {
    if (event.key === Store.key) {
      if (reloadListings()) render();
    }
  });
})();
