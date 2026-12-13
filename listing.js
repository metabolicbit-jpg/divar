(function () {
  'use strict';

  var Store = window.HommahStore;
  var Api = window.DivarApi;
  var number = new Intl.NumberFormat('fa-IR');
  var categories = {
    digital: 'دیجیتال',
    home: 'خانه و زندگی',
    hobby: 'سرگرمی',
    sport: 'ورزش',
    needs: 'نیازمندی',
    exchange: 'معاوضه'
  };
  var listingId = new URLSearchParams(window.location.search).get('id');
  var status = document.getElementById('detail-status');
  var card = document.getElementById('listing-detail');

  function showError(message) {
    status.textContent = message;
    status.classList.add('error');
    status.hidden = false;
    card.hidden = true;
  }

  function showListing(item) {
    if (!item || item.status !== 'approved') {
      showError('این آگهی پیدا نشد یا هنوز تأیید نشده است.');
      return;
    }

    document.title = item.title + ' | هم‌محله';
    document.getElementById('detail-title').textContent = item.title;
    document.getElementById('detail-category').textContent = categories[item.category] || 'آگهی محلی';
    document.getElementById('detail-tag').textContent = item.tag || 'آگهی محلی';
    document.getElementById('detail-location-text').textContent = item.location;
    document.getElementById('detail-price').textContent = item.price
      ? number.format(item.price) + ' تومان'
      : 'توافقی';

    var visual = document.getElementById('detail-visual');
    visual.replaceChildren();
    visual.style.setProperty('--visual-bg', item.color || '#e8e4d8');
    if (item.imageUrl) {
      var image = document.createElement('img');
      image.src = item.imageUrl;
      image.alt = item.title;
      image.referrerPolicy = 'no-referrer';
      image.addEventListener('error', function () {
        image.remove();
        addSymbol(visual, item.symbol);
      });
      visual.append(image);
    } else {
      addSymbol(visual, item.symbol);
    }

    document.getElementById('share-listing').addEventListener('click', function () {
      var shareData = {
        title: item.title,
        text: item.title + ' · ' + item.location + ' · ' + (item.price ? number.format(item.price) + ' تومان' : 'توافقی'),
        url: window.location.href
      };
      if (navigator.share) {
        navigator.share(shareData).catch(function (error) {
          if (error.name !== 'AbortError') showError('اشتراک‌گذاری انجام نشد: ' + error.message);
        });
        return;
      }
      window.open(
        'https://eitaa.com/share/url?url=' + encodeURIComponent(shareData.url) +
          '&text=' + encodeURIComponent(shareData.text),
        '_blank',
        'noopener,noreferrer'
      );
    }, { once: true });

    status.hidden = true;
    card.hidden = false;
  }

  function addSymbol(container, value) {
    var symbol = document.createElement('span');
    symbol.className = 'detail-symbol';
    symbol.setAttribute('aria-hidden', 'true');
    symbol.textContent = value || '✿';
    container.append(symbol);
  }

  if (!listingId) {
    showError('شناسهٔ آگهی در پیوند وجود ندارد.');
    return;
  }

  if (Api && Api.isConfigured()) {
    Api.request('/api/ads')
      .then(function (payload) {
        if (!Array.isArray(payload.ads)) throw new Error('پاسخ آگهی‌های Worker معتبر نیست.');
        showListing(payload.ads.find(function (item) { return item.id === listingId; }));
      })
      .catch(function (error) {
        showError('دریافت آگهی از سرور ناموفق بود: ' + error.message);
      });
    return;
  }

  try {
    showListing(Store.read().find(function (item) { return item.id === listingId; }));
  } catch (error) {
    showError('آگهی محلی خوانده نشد؛ فضای ذخیره‌سازی مرورگر را بررسی کن.');
  }
})();
