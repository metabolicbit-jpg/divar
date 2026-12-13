(function (root) {
  'use strict';

  var LOCAL_BASE_KEY = 'hommahalli.api-base.v1';

  function normalizeBase(value) {
    return String(value || '').trim().replace(/\/+$/, '');
  }

  function getBaseUrl() {
    var localOverride = '';
    try {
      localOverride = root.localStorage.getItem(LOCAL_BASE_KEY) || '';
    } catch (error) {
      localOverride = '';
    }
    return normalizeBase(localOverride || (root.DIVAR_API_CONFIG && root.DIVAR_API_CONFIG.baseUrl));
  }

  function request(path, options) {
    var settings = options || {};
    var headers = { Accept: 'application/json' };
    if (settings.body !== undefined) headers['Content-Type'] = 'application/json';
    if (settings.password) headers.Authorization = 'Bearer ' + settings.password;
    return root.fetch(getBaseUrl() + path, {
      method: settings.method || 'GET',
      headers: headers,
      body: settings.body === undefined ? undefined : JSON.stringify(settings.body)
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (payload) {
        if (!response.ok) {
          throw new Error(payload.error || 'درخواست به سرویس انجام نشد.');
        }
        return payload;
      });
    });
  }

  root.DivarApi = {
    baseKey: LOCAL_BASE_KEY,
    getBaseUrl: getBaseUrl,
    isConfigured: function () { return !!getBaseUrl(); },
    request: request,
    setLocalBaseUrl: function (value) {
      var normalized = normalizeBase(value);
      if (!normalized) throw new Error('نشانی Worker را وارد کن.');
      var parsed = new URL(normalized);
      if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
        throw new Error('نشانی Worker باید با HTTPS شروع شود.');
      }
      root.localStorage.setItem(LOCAL_BASE_KEY, normalized);
    },
    clearLocalBaseUrl: function () {
      root.localStorage.removeItem(LOCAL_BASE_KEY);
    }
  };
})(window);
