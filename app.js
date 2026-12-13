(function () {
  'use strict';

  var Store = window.HommahStore;
  var Api = window.DivarApi;
  var grid = document.getElementById('listing-grid');
  var featuredTrack = document.getElementById('featured-track');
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

  function setMobileTab(tab) {
    document.querySelectorAll('[data-mobile-tab]').forEach(function (item) {
      var selected = item.dataset.mobileTab === tab;
      item.classList.toggle('active', selected);
      if (item.tagName === 'BUTTON') item.setAttribute('aria-pressed', String(selected));
      else if (selected) item.setAttribute('aria-current', 'location');
      else item.removeAttribute('aria-current');
    });
  }

  document.querySelectorAll('.mobile-nav [data-mobile-tab]').forEach(function (item) {
    item.addEventListener('click', function () { setMobileTab(item.dataset.mobileTab); });
  });
  var sectionTabs = new Map([
    [document.getElementById('home'), 'home'],
    [document.getElementById('featured'), 'featured'],
    [document.getElementById('listings'), 'listings']
  ]);
  function updateMobileTabOnScroll() {
    if (dialog.open) return;
    var active = 'home';
    var threshold = window.innerHeight * 0.35;
    sectionTabs.forEach(function (tab, section) {
      if (section.getBoundingClientRect().top <= threshold) active = tab;
    });
    setMobileTab(active);
  }
  var scrollUpdatePending = false;
  window.addEventListener('scroll', function () {
    if (scrollUpdatePending) return;
    scrollUpdatePending = true;
    window.requestAnimationFrame(function () {
      scrollUpdatePending = false;
      updateMobileTabOnScroll();
    });
  }, { passive: true });
  window.addEventListener('hashchange', updateMobileTabOnScroll);
  dialog.addEventListener('close', updateMobileTabOnScroll);
  var initialTab = window.location.hash === '#listings' || window.location.hash === '#featured'
    ? window.location.hash.slice(1)
    : 'home';
  setMobileTab(initialTab);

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
    var card = document.createElement('a');
    card.className = 'listing-card';
    card.href = 'listing.html?id=' + encodeURIComponent(item.id);
    card.setAttribute('aria-label', 'مشاهدهٔ آگهی ' + item.title);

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
    if (item.imageUrl) {
      var image = document.createElement('img');
      image.className = 'listing-image';
      image.src = item.imageUrl;
      image.alt = '';
      image.loading = 'lazy';
      image.referrerPolicy = 'no-referrer';
      image.addEventListener('load', function () { symbol.hidden = true; });
      visual.append(image);
    }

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
    var featured = listings.filter(function (item) { return item.status === 'approved'; })
      .slice().sort(function (left, right) { return Number(right.createdAt || 0) - Number(left.createdAt || 0); })
      .slice(0, 8);
    featuredTrack.replaceChildren();
    featured.forEach(function (item) {
      var slide = makeCard(item);
      slide.classList.add('featured-card');
      featuredTrack.append(slide);
    });
    document.getElementById('featured-empty').hidden = featured.length > 0;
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

  function isHttpsUrl(value) {
    try { return new URL(value).protocol === 'https:'; } catch (error) { return false; }
  }
  searchInput.addEventListener('input', render);
  document.getElementById('featured-prev').addEventListener('click', function () {
    featuredTrack.scrollBy({ left: featuredTrack.clientWidth * (document.documentElement.dir === 'rtl' ? 1 : -1), behavior: 'smooth' });
  });
  document.getElementById('featured-next').addEventListener('click', function () {
    featuredTrack.scrollBy({ left: featuredTrack.clientWidth * (document.documentElement.dir === 'rtl' ? -1 : 1), behavior: 'smooth' });
  });

  document.getElementById('theme-toggle').addEventListener('click', function () {
    var dark = document.body.classList.toggle('dark-theme');
    try { window.localStorage.setItem('hommahalli.theme', dark ? 'dark' : 'light'); } catch (error) {
      showNotice('تنظیم پوسته ذخیره نشد؛ ممکن است پس از تازه‌سازی بازنشانی شود.', true);
    }
  });
  try {
    if (window.localStorage.getItem('hommahalli.theme') === 'dark') document.body.classList.add('dark-theme');
  } catch (error) {
    showNotice('تنظیم پوستهٔ ذخیره‌شده خوانده نشد.', true);
  }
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
    var imageUrl = String(data.get('imageUrl') || '').trim();
    if (!title || !location || !Number.isFinite(price) || price < 0) return;
    if (imageUrl && !isHttpsUrl(imageUrl)) {
      showNotice('پیوند عکس باید با HTTPS شروع شود.', true);
      return;
    }

    var styles = {
      digital: { symbol: '📦', color: '#e7e8f2' },
      home: { symbol: '🪴', color: '#e8e4d8' },
      hobby: { symbol: '✿', color: '#f3e3df' },
      sport: { symbol: '⚽', color: '#e1eee9' },
      needs: { symbol: '⌕', color: '#e6edf2' },
      exchange: { symbol: '⇄', color: '#f1e7d8' }
    };
    var visual = styles[category] || styles.home;
    var newListing = {
      id: Store.newId(),
      title: title,
      category: category,
      location: location,
      price: price,
      imageUrl: imageUrl,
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
