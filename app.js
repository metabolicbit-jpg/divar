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
  var needs = [];
  var NEEDS_KEY = 'hommahalli.needs.v1';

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
    [document.getElementById('needs'), 'needs'],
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
  var initialTab = ['#listings', '#featured', '#needs'].includes(window.location.hash)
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

  function reloadLocalNeeds() {
    try {
      var stored = window.localStorage.getItem(NEEDS_KEY);
      needs = stored ? JSON.parse(stored) : [];
      if (!Array.isArray(needs)) throw new Error('Stored needs are invalid');
      return true;
    } catch (error) {
      needs = [];
      showNotice('نیازهای محلی خوانده نشدند. فضای ذخیره‌سازی مرورگر را بررسی کن.', true);
      return false;
    }
  }

  function loadRemoteListings() {
    return Api.request('/api/needs')
      .then(function (payload) {
        if (!Array.isArray(payload.ads) || !Array.isArray(payload.needs)) {
          throw new Error('پاسخ آگهی‌ها و نیازهای Worker معتبر نیست.');
        }
        listings = payload.ads;
        needs = payload.needs;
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

  function normalizeMatchText(value) {
    return String(value || '').toLocaleLowerCase('fa')
      .replace(/[يى]/g, 'ی')
      .replace(/ك/g, 'ک')
      .replace(/[\u064B-\u065F\u0670]/g, '')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function matchesNeed(need, ad) {
    if (need.category !== ad.category) return false;
    if (Number(need.maxPrice) > 0 && Number(ad.price) > 0 && Number(ad.price) > Number(need.maxPrice)) return false;
    var requestedLocation = normalizeMatchText(need.location);
    var listingLocation = normalizeMatchText(ad.location);
    if (requestedLocation && listingLocation &&
        !requestedLocation.includes(listingLocation) && !listingLocation.includes(requestedLocation)) return false;
    return normalizeMatchText(need.title).split(' ')
      .filter(function (word) { return word.length > 2; })
      .some(function (word) { return normalizeMatchText(ad.title).includes(word); });
  }

  function makeNeedCard(need) {
    var card = document.createElement('article');
    card.className = 'need-card';
    var header = document.createElement('div');
    header.className = 'need-card-heading';
    var title = document.createElement('h3');
    title.textContent = need.title;
    var category = document.createElement('span');
    category.textContent = {
      digital: 'دیجیتال', home: 'خانه و زندگی', hobby: 'سرگرمی', sport: 'ورزش'
    }[need.category] || 'نیاز محلی';
    header.append(title, category);

    var description = document.createElement('p');
    description.className = 'need-card-meta';
    var details = [];
    if (need.location) details.push(need.location);
    if (Number(need.maxPrice) > 0) details.push('تا ' + faNumber.format(need.maxPrice) + ' تومان');
    description.textContent = details.length ? details.join(' · ') : 'محدوده و بودجهٔ دلخواه آزاد است';

    var matches = listings.filter(function (ad) {
      return ad.status === 'approved' && matchesNeed(need, ad);
    });
    var matchesHeading = document.createElement('p');
    matchesHeading.className = 'need-match-count';
    matchesHeading.textContent = matches.length
      ? faNumber.format(matches.length) + ' آگهی مشابه پیدا شد'
      : 'هنوز آگهی مشابهی پیدا نشده؛ این بخش با آگهی‌های تازه به‌روز می‌شود.';
    card.append(header, description, matchesHeading);
    if (matches.length) {
      var links = document.createElement('div');
      links.className = 'need-match-links';
      matches.slice(0, 3).forEach(function (ad) {
        var link = document.createElement('a');
        link.href = 'listing.html?id=' + encodeURIComponent(ad.id);
        link.textContent = ad.title + ' · ' + (ad.price ? faNumber.format(ad.price) + ' تومان' : 'توافقی');
        links.append(link);
      });
      card.append(links);
    }
    return card;
  }

  function renderNeeds() {
    var visibleNeeds = needs.filter(function (need) { return need.status === 'approved'; });
    var container = document.getElementById('needs-list');
    container.replaceChildren();
    visibleNeeds.forEach(function (need) { container.append(makeNeedCard(need)); });
    document.getElementById('needs-count').textContent = visibleNeeds.length
      ? faNumber.format(visibleNeeds.length) + ' نیاز فعال'
      : '';
    document.getElementById('needs-empty').hidden = visibleNeeds.length > 0;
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
    renderNeeds();
  }

  if (Api && Api.isConfigured()) {
    loadRemoteListings();
    loadSiteSettings();
    window.setInterval(loadRemoteListings, 30000);
  } else {
    reloadListings();
    reloadLocalNeeds();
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

  document.getElementById('need-form').addEventListener('submit', function (event) {
    event.preventDefault();
    var needForm = event.currentTarget;
    var data = new FormData(needForm);
    var title = String(data.get('title') || '').trim();
    var category = String(data.get('category') || '');
    var location = String(data.get('location') || '').trim();
    var maxPrice = Number(data.get('maxPrice') || 0);
    if (!title || !Number.isFinite(maxPrice) || maxPrice < 0) return;
    var need = {
      id: Store.newId(),
      title: title,
      category: category,
      location: location,
      maxPrice: maxPrice,
      status: 'pending',
      createdAt: Date.now()
    };

    function finishSubmission(message) {
      needForm.reset();
      showNotice(message, false);
      document.getElementById('needs').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    if (Api && Api.isConfigured()) {
      Api.request('/api/needs', { method: 'POST', body: need })
        .then(function () { finishSubmission('درخواست نیاز ثبت شد و پس از تأیید مدیر در سایت نمایش داده می‌شود.'); })
        .catch(function (error) { showNotice('ثبت نیاز انجام نشد: ' + error.message, true); });
      return;
    }

    try {
      var stored = window.localStorage.getItem(NEEDS_KEY);
      var localNeeds = stored ? JSON.parse(stored) : [];
      if (!Array.isArray(localNeeds)) throw new Error('Stored needs are invalid');
      localNeeds.unshift(need);
      window.localStorage.setItem(NEEDS_KEY, JSON.stringify(localNeeds));
      needs = localNeeds;
      renderNeeds();
      finishSubmission('درخواست نیاز در همین مرورگر ثبت شد و پس از تأیید مدیر نمایش داده می‌شود.');
    } catch (error) {
      showNotice('ثبت نیاز انجام نشد؛ فضای ذخیره‌سازی مرورگر را بررسی کن.', true);
    }
  });

  window.addEventListener('storage', function (event) {
    if (event.key === Store.key) {
      if (reloadListings()) render();
    }
    if (event.key === NEEDS_KEY && reloadLocalNeeds()) renderNeeds();
  });
})();
