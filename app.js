(function () {
  'use strict';

  var Store = window.HommahStore;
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

  reloadListings();
  render();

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
    try {
      var updated = Store.read();
      updated.unshift({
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
      });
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
