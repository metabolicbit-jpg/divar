(function (root) {
  'use strict';

  function normalize(value) {
    return String(value || '').toLocaleLowerCase('fa')
      .replace(/[يى]/g, 'ی')
      .replace(/ك/g, 'ک')
      .replace(/[\u064B-\u065F\u0670]/g, '')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function flagsFor(listing, existing) {
    var flags = new Set();
    var words = new Set(normalize(listing.title).split(' ').filter(function (word) { return word.length > 1; }));
    (existing || []).forEach(function (other) {
      if (flags.has('possible_duplicate') || other.id === listing.id ||
          other.category !== listing.category || !words.size) return;
      var otherWords = new Set(normalize(other.title).split(' ').filter(function (word) { return word.length > 1; }));
      var shared = Array.from(words).filter(function (word) { return otherWords.has(word); }).length;
      if (shared / Math.max(words.size, otherWords.size) >= 0.8) flags.add('possible_duplicate');
    });

    if (/(رمز پویا|کد تایید|کد تأیید|رمز عبور|اطلاعات کارت|بیعانه|واریز قبل از|پرداخت قبل از|لینک پرداخت|ارسال کد)/.test(
      normalize(String(listing.title || '') + ' ' + String(listing.description || ''))
    )) flags.add('suspicious_text');

    if ((listing.listingType || 'sale') === 'sale' && Number(listing.price) > 0) {
      var prices = (existing || []).filter(function (other) {
        return other.id !== listing.id && other.category === listing.category &&
          (other.listingType || 'sale') === 'sale' && other.status === 'approved' && Number(other.price) > 0;
      }).map(function (other) { return Number(other.price); }).sort(function (left, right) { return left - right; });
      if (prices.length >= 4) {
        var middle = Math.floor(prices.length / 2);
        var median = prices.length % 2 ? prices[middle] : (prices[middle - 1] + prices[middle]) / 2;
        if (listing.price < median * 0.2 || listing.price > median * 5) flags.add('unusual_price');
      }
    }
    return Array.from(flags);
  }

  root.DivarModeration = { flagsFor: flagsFor };
})(window);
