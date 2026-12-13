(function () {
  'use strict';

  var listings = [
    { title: 'دوچرخهٔ شهری سبک و سالم', category: 'sport', location: 'تهران، مرکز شهر', price: 4850000, symbol: '🚲', color: '#e4eee1', tag: 'تمیز و سالم' },
    { title: 'چراغ مطالعهٔ مینیمال', category: 'home', location: 'تهران، شرق', price: 620000, symbol: '💡', color: '#f4ead5', tag: 'کم‌کارکرد' },
    { title: 'هدفون بی‌سیم، همراه با جعبه', category: 'digital', location: 'تهران، غرب', price: 1750000, symbol: '🎧', color: '#e7e8f2', tag: 'با جعبه' },
    { title: 'مجموعه کتاب‌های داستانی', category: 'hobby', location: 'تهران، شمال', price: 390000, symbol: '📚', color: '#f3e3df', tag: 'خوانده‌شده' },
    { title: 'صندلی چوبی برای اتاق کار', category: 'home', location: 'کرج، مرکز', price: 1280000, symbol: '🪑', color: '#e8e4d8', tag: 'ساخت محکم' },
    { title: 'توپ تمرینی در وضعیت خوب', category: 'sport', location: 'شیراز، معالی‌آباد', price: 540000, symbol: '⚽', color: '#e1eee9', tag: 'استفاده کم' },
    { title: 'پایهٔ رومیزی نگهدارندهٔ موبایل', category: 'digital', location: 'اصفهان، مرکز', price: 210000, symbol: '📱', color: '#e4e9ec', tag: 'کاربردی' },
    { title: 'گلدان سرامیکی دست‌ساز', category: 'hobby', location: 'رشت، گلسار', price: 330000, symbol: '🪴', color: '#e9eadb', tag: 'دست‌ساز' }
  ];

  var grid = document.getElementById('listing-grid');
  var searchInput = document.getElementById('search-input');
  var resultsCount = document.getElementById('results-count');
  var emptyState = document.getElementById('empty-state');
  var dialog = document.getElementById('listing-dialog');
  var form = document.getElementById('listing-form');
  var activeCategory = 'all';
  var faNumber = new Intl.NumberFormat('fa-IR');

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
    location.innerHTML = '<span aria-hidden="true">⌖</span>';
    location.append(document.createTextNode(item.location));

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
      return categoryMatches && textMatches;
    });

    grid.replaceChildren();
    filtered.forEach(function (item) { grid.append(makeCard(item)); });
    resultsCount.textContent = faNumber.format(filtered.length) + ' آگهی';
    emptyState.hidden = filtered.length !== 0;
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
    listings.unshift({
      title: title,
      category: category,
      location: location,
      price: price,
      symbol: visual.symbol,
      color: visual.color,
      tag: 'آگهی جدید'
    });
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
    document.getElementById('listings').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  render();
})();
