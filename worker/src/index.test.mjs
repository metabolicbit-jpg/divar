import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './index.mjs';

const originalFetch = globalThis.fetch;
const secret = 'never-return-this-eitaa-token';

function setup(initial = {}) {
  let record = {
    ads: [],
    settings: {
      siteTitle: 'هم‌محله',
      welcomeMessage: '',
      eitaaLink: '',
      eitaaChatId: '',
      eitaaGroupId: '',
      eitaaToChannel: false,
      eitaaToGroup: false,
      notifyNewAds: false,
      autoPostApproved: false
    },
    ...initial
  };
  const requests = [];
  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(input);
    requests.push({ url, options });
    if (url.hostname === 'api.jsonbin.io') {
      if (options.method === 'PUT') {
        record = JSON.parse(options.body);
        return Response.json({ record });
      }
      return Response.json({ record });
    }
    if (url.hostname === 'eitaayar.ir') return Response.json({ ok: true });
    if (url.hostname === 'api.imgbb.com') return Response.json({ success: true });
    throw new Error('Unexpected mocked request');
  };
  return {
    env: {
      ALLOWED_ORIGINS: 'https://metabolicbit-jpg.github.io',
      ADMIN_PASSWORD: 'a-secure-test-password',
      JSONBIN_BIN_ID: 'test-bin-id',
      JSONBIN_MASTER_KEY: 'test-jsonbin-secret',
      EITAA_BOT_TOKEN: secret
    },
    requests,
    getRecord: () => record
  };
}

function request(path, method = 'GET', body, authorization) {
  const headers = { Origin: 'https://metabolicbit-jpg.github.io' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (authorization) headers.Authorization = authorization;
  return new Request('https://worker.example' + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
}

test.afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('public endpoint returns only approved listings with CORS enabled', async () => {
  const context = setup({
    ads: [
      { id: 'a', title: 'تأییدشده', category: 'home', location: 'تهران', price: 10, status: 'approved' },
      { id: 'b', title: 'در انتظار', category: 'home', location: 'تهران', price: 20, status: 'pending' }
    ]
  });

  const response = await worker.fetch(request('/api/ads'), context.env);
  const payload = await response.json();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), 'https://metabolicbit-jpg.github.io');
  assert.deepEqual(payload.ads.map((item) => item.id), ['a']);
});

test('admin endpoints reject requests without the configured password', async () => {
  const context = setup();
  const response = await worker.fetch(request('/api/admin/ads'), context.env);
  assert.equal(response.status, 401);
});

test('public submissions remain pending until an authenticated admin approves them', async () => {
  const context = setup();
  const submitted = await worker.fetch(request('/api/ads', 'POST', {
    title: 'دوچرخه',
    category: 'sport',
    location: 'شیراز',
    price: 100
  }), context.env);
  const created = await submitted.json();
  assert.equal(submitted.status, 201);
  assert.equal(created.ad.status, 'pending');

  const authorization = 'Bearer a-secure-test-password';
  const approved = await worker.fetch(request(
    '/api/admin/ads/' + encodeURIComponent(created.ad.id),
    'PATCH',
    { status: 'approved' },
    authorization
  ), context.env);
  assert.equal(approved.status, 200);

  const publicResponse = await worker.fetch(request('/api/ads'), context.env);
  const publicPayload = await publicResponse.json();
  assert.deepEqual(publicPayload.ads.map((item) => item.id), [created.ad.id]);
});

test('Eitaa token is used server-side and never returned in API output', async () => {
  const context = setup({
    settings: {
      siteTitle: 'هم‌محله',
      welcomeMessage: '',
      eitaaLink: '',
      eitaaChatId: '@test_channel',
      eitaaGroupId: '',
      eitaaToChannel: true,
      eitaaToGroup: false,
      notifyNewAds: false,
      autoPostApproved: false
    }
  });
  const response = await worker.fetch(request(
    '/api/admin/integrations/eitaa/test',
    'POST',
    {},
    'Bearer a-secure-test-password'
  ), context.env);

  assert.equal(response.status, 200);
  const payload = await response.text();
  assert.equal(payload.includes(secret), false);
  assert.equal(context.requests[1].url.hostname, 'eitaayar.ir');
  assert.equal(context.requests[1].url.pathname.includes(secret), true);
});

test('admin can test a specific configured Eitaa destination without exposing the token', async () => {
  const context = setup({
    settings: {
      siteTitle: 'هم‌محله',
      welcomeMessage: '',
      eitaaLink: '',
      eitaaChatId: '@test_channel',
      eitaaGroupId: '',
      eitaaToChannel: false,
      eitaaToGroup: false,
      notifyNewAds: false,
      autoPostApproved: false
    }
  });
  const response = await worker.fetch(request(
    '/api/admin/integrations/eitaa/test',
    'POST',
    { target: 'channel' },
    'Bearer a-secure-test-password'
  ), context.env);

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { connected: true, destinations: 1 });
});

test('imgbb integration test uses its secret server-side and reports no credential', async () => {
  const context = setup();
  context.env.IMGBB_API_KEY = 'test-imgbb-secret';
  const response = await worker.fetch(request(
    '/api/admin/integrations/imgbb/test',
    'POST',
    {},
    'Bearer a-secure-test-password'
  ), context.env);

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { connected: true });
  assert.equal(context.requests[0].url.searchParams.get('key'), 'test-imgbb-secret');
});

test('listing image URLs require HTTPS and expanded categories are accepted', async () => {
  const context = setup();
  const invalid = await worker.fetch(request('/api/ads', 'POST', {
    title: 'مورد نیاز',
    category: 'needs',
    location: 'شیراز',
    price: 0,
    imageUrl: 'http://example.com/image.jpg'
  }), context.env);
  assert.equal(invalid.status, 400);

  const valid = await worker.fetch(request('/api/ads', 'POST', {
    title: 'مورد نیاز',
    category: 'needs',
    location: 'شیراز',
    price: 0,
    imageUrl: 'https://example.com/image.jpg'
  }), context.env);
  assert.equal(valid.status, 201);
  assert.equal((await valid.json()).ad.category, 'needs');
});
