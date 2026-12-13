(function (root) {
  'use strict';

  var KEY = 'hommahalli.ads.v1';
  var CATEGORIES = ['digital', 'home', 'hobby', 'sport', 'needs', 'exchange'];
  var STATUSES = ['pending', 'approved', 'rejected'];
  var SEED = [
    { id: 'demo-1', title: 'دوچرخهٔ شهری سبک و سالم', category: 'sport', location: 'تهران، مرکز شهر', price: 4850000, symbol: '🚲', color: '#e4eee1', tag: 'تمیز و سالم', status: 'approved', createdAt: 1 },
    { id: 'demo-2', title: 'چراغ مطالعهٔ مینیمال', category: 'home', location: 'تهران، شرق', price: 620000, symbol: '💡', color: '#f4ead5', tag: 'کم‌کارکرد', status: 'approved', createdAt: 2 },
    { id: 'demo-3', title: 'هدفون بی‌سیم، همراه با جعبه', category: 'digital', location: 'تهران، غرب', price: 1750000, symbol: '🎧', color: '#e7e8f2', tag: 'با جعبه', status: 'approved', createdAt: 3 },
    { id: 'demo-4', title: 'مجموعه کتاب‌های داستانی', category: 'hobby', location: 'تهران، شمال', price: 390000, symbol: '📚', color: '#f3e3df', tag: 'خوانده‌شده', status: 'approved', createdAt: 4 },
    { id: 'demo-5', title: 'صندلی چوبی برای اتاق کار', category: 'home', location: 'کرج، مرکز', price: 1280000, symbol: '🪑', color: '#e8e4d8', tag: 'ساخت محکم', status: 'approved', createdAt: 5 },
    { id: 'demo-6', title: 'توپ تمرینی در وضعیت خوب', category: 'sport', location: 'شیراز، معالی‌آباد', price: 540000, symbol: '⚽', color: '#e1eee9', tag: 'استفاده کم', status: 'approved', createdAt: 6 },
    { id: 'demo-7', title: 'پایهٔ رومیزی نگهدارندهٔ موبایل', category: 'digital', location: 'اصفهان، مرکز', price: 210000, symbol: '📱', color: '#e4e9ec', tag: 'کاربردی', status: 'approved', createdAt: 7 },
    { id: 'demo-8', title: 'گلدان سرامیکی دست‌ساز', category: 'hobby', location: 'رشت، گلسار', price: 330000, symbol: '🪴', color: '#e9eadb', tag: 'دست‌ساز', status: 'approved', createdAt: 8 }
  ];

  function isListing(item) {
    return !!item &&
      typeof item.id === 'string' &&
      typeof item.title === 'string' &&
      CATEGORIES.indexOf(item.category) !== -1 &&
      typeof item.location === 'string' &&
      (item.imageUrl === undefined || item.imageUrl === '' ||
        (typeof item.imageUrl === 'string' && isSafeImageUrl(item.imageUrl))) &&
      Number.isFinite(item.price) &&
      item.price >= 0 &&
      typeof item.symbol === 'string' &&
      typeof item.color === 'string' &&
      typeof item.tag === 'string' &&
      STATUSES.indexOf(item.status) !== -1;
  }

  function write(items) {
    if (!Array.isArray(items) || items.some(function (item) { return !isListing(item); })) {
      throw new Error('Invalid listings data');
    }
    root.localStorage.setItem(KEY, JSON.stringify(items));
  }

  function read() {
    var raw = root.localStorage.getItem(KEY);
    if (raw === null) {
      write(SEED);
      return JSON.parse(JSON.stringify(SEED));
    }
    var items = JSON.parse(raw);
    if (!Array.isArray(items) || items.some(function (item) { return !isListing(item); })) {
      throw new Error('Stored listings are invalid');
    }
    return items;
  }

  function newId() {
    return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
  }

  function isHttpsUrl(value) {
    try { return new URL(value).protocol === 'https:'; } catch (error) { return false; }
  }

  function isSafeImageUrl(value) {
    return isHttpsUrl(value) ||
      (value.length <= 1_100_000 && /^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/.test(value));
  }

  root.HommahStore = {
    key: KEY,
    read: read,
    write: write,
    newId: newId
  };
})(window);
