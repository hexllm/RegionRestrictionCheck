/*
 * Surge 流媒体解锁检测面板
 * 服务：YouTube Premium / Netflix / HBO Max / TikTok / Disney+ / Prime Video / ChatGPT / Claude / Gemini
 * 检测逻辑参考本仓库 check.sh，改写为 Surge 脚本。
 */

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const BASE_HEADERS = {
  'User-Agent': UA,
  'Accept-Language': 'en-US,en;q=0.9',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
};

const HBO_DEV = 'afbb5daa-c327-461d-9460-d8e4b3ee4a1f';
const HBO_SES = 'da0cdd94-5a39-42ef-aa68-54cbc1b852c3';
const HBO_HEADERS = {
  'x-device-info': 'beam/5.0.0 (desktop/desktop; Windows/10; ' + HBO_DEV + '/' + HBO_SES + ')',
  'x-disco-client': 'WEB:10.15.7:dotcom-hbomax:7.7.0',
  'x-disco-params': 'realm=bolt,bid=beam,features=ar',
};

const DISNEY_TOKEN = 'ZGlzbmV5JmJyb3dzZXImMS4wLjA.Cu56AgSfBTDag5NiRA81oLHkDZfu5L3CKadnefEAY84';
const DISNEY_COOKIE = 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Atoken-exchange&latitude=0&longitude=0&platform=browser&subject_token=DISNEYASSERTION&subject_token_type=urn%3Abamtech%3Aparams%3Aoauth%3Atoken-type%3Adevice';
const DISNEY_GRAPH = '{"query":"mutation refreshToken($input: RefreshTokenInput!) { refreshToken(refreshToken: $input) { activeSession { sessionId } } }","variables":{"input":{"refreshToken":"ILOVEDISNEY"}}}';

const PRIME_API = 'https://ab9f7h23rcdn.eu.api.amazonvideo.com/cdp/appleedge/getDataByTransform/v1/apple/detail/vod/v1.kt?itemId=amzn1.dv.gti.e6b39984-2bb6-f7d0-33e4-08ec574947f0&deviceId=6F97F9CCFA2243F1A3C44BD3C7F7908E&deviceTypeId=A3JTVZS31ZJ340&density=2x&firmware=10.6800.16104.3&format=json&enabledFeatures=denarius.location.gen4.daric.siglos.siglosPartnerBilling.contentDescriptors.contentDescriptorsV2.productPlacement.zeno.seriesSearch.tapsV2.dateTimeLocalization.multiSourcedEvents.mseEventLevelOffers.liveWatchModal.lbv.daapi.maturityRatingDecoration.seasonTrailer.cleanSlate.xbdModalV2.xbdModalVdp.playbackPinV2.exploreTab.reactions.progBadging.atfEpTimeVis.prereleaseCx.vppaConsent.episodicRelease.movieVam.movieVamCatalog&journeyIngressContext=8%7CEgRzdm9k&osLocale=zh_Hans_CN&timeZoneId=Asia%2FShanghai&uxLocale=zh_CN';


function getArg(name, fallback) {
  let raw = '';
  try {
    raw = typeof $argument === 'string' ? $argument : '';
  } catch (e) {
    raw = '';
  }
  let value = fallback;
  raw.split('&').forEach(function (pair) {
    const pos = pair.indexOf('=');
    if (pos > 0 && pair.slice(0, pos) === name) {
      value = pair.slice(pos + 1);
      try {
        value = decodeURIComponent(value);
      } catch (e2) {
        // keep raw value
      }
    }
  });
  return value;
}

const POLICY = getArg('policy', 'current');
const POLICY_NAME = POLICY && POLICY !== 'current' ? POLICY : '';
const POLICY_OPT = POLICY_NAME ? { policy: POLICY_NAME } : {};

function request(method, url, extra) {
  return new Promise(function (resolve) {
    const options = Object.assign(
      { url: url, headers: BASE_HEADERS, timeout: 10 },
      POLICY_OPT,
      extra || {}
    );
    const callback = function (error, response, data) {
      resolve({
        error: error,
        response: response,
        data: data == null ? '' : String(data),
      });
    };
    if (method === 'POST') {
      $httpClient.post(options, callback);
    } else {
      $httpClient.get(options, callback);
    }
  });
}

function httpGet(url, extra) {
  return request('GET', url, extra);
}

function httpPost(url, extra) {
  return request('POST', url, extra);
}

function header(headers, name) {
  if (!headers) return '';
  const target = name.toLowerCase();
  const keys = Object.keys(headers);
  for (let i = 0; i < keys.length; i++) {
    if (keys[i].toLowerCase() === target) return headers[keys[i]];
  }
  return '';
}

function parseJson(text) {
  if (!text || typeof text !== 'string') return null;
  try {
    return JSON.parse(text);
  } catch (e) {
    return null;
  }
}

function errorText(json) {
  if (!json || !Array.isArray(json.errors)) return '';
  return json.errors.map(function (item) {
    return [item.code, item.detail, item.message].filter(Boolean).join(' ');
  }).join(' ');
}

function resolveLocation(base, location) {
  if (/^https?:\/\//i.test(location)) return location;
  if (location.indexOf('//') === 0) return 'https:' + location;
  const origin = (base.match(/^https?:\/\/[^/]+/) || [''])[0];
  if (location.charAt(0) === '/') return origin + location;
  return origin + '/' + location;
}

async function testNetflix() {
  const titles = [
    { id: '70143836', original: false },
    { id: '81280792', original: false },
    { id: '80100172', original: true },
  ];
  const responses = await Promise.all(titles.map(function (item) {
    return httpGet('https://www.netflix.com/title/' + item.id);
  }));

  let reachable = false;
  let licensed = false;
  let originals = false;
  let region = '';

  responses.forEach(function (result, index) {
    if (result.error || !result.response) return;
    reachable = true;
    const body = result.data;
    const playable = body.indexOf('og:video') !== -1;
    if (playable) {
      if (titles[index].original) originals = true;
      else licensed = true;
    }
    if (!region) {
      const match = body.match(/"requestCountry"\s*:\s*\{[^}]*"id"\s*:\s*"([A-Z]{2})"/);
      if (match) region = match[1];
    }
  });

  if (!reachable) return 'Netflix: 检测失败';
  if (licensed) return 'Netflix: 已解锁' + (region ? ' ' + region : '');
  if (originals) return 'Netflix: 仅自制剧' + (region ? ' ' + region : '');
  return 'Netflix: 未解锁' + (region ? ' ' + region : '');
}

async function testYouTube() {
  const cookie = 'YSC=BiCUU3-5Gdk; CONSENT=YES+cb.20220301-11-p0.en+FX+700; GPS=1; VISITOR_INFO1_LIVE=4VwPMkB7W5A; PREF=tz=Asia.Shanghai; _gcl_au=1.1.1809531354.1646633279';
  const withCookie = httpGet('https://www.youtube.com/premium', {
    headers: Object.assign({}, BASE_HEADERS, { Cookie: cookie }),
  });
  const withoutCookie = httpGet('https://www.youtube.com/premium');
  const results = await Promise.all([withCookie, withoutCookie]);

  if ((results[0].error || !results[0].response) && (results[1].error || !results[1].response)) {
    return 'YouTube: 检测失败';
  }

  const body = (results[0].data || '') + ':' + (results[1].data || '');
  if (body.indexOf('www.google.cn') !== -1) return 'YouTube: 不可用 CN';

  const match = body.match(/"countryCode"\s*:\s*"([A-Za-z]{2})"/);
  const region = match ? match[1].toUpperCase() : '';
  const available = body.indexOf('purchaseButtonOverride') !== -1 || body.indexOf('Start trial') !== -1;
  return available
    ? 'YouTube: 已解锁' + (region ? ' ' + region : '')
    : 'YouTube: 不可用' + (region ? ' ' + region : '');
}

async function fetchFinalUrl(url) {
  let current = url;
  for (let hop = 0; hop < 6; hop++) {
    const result = await httpGet(current, { 'auto-redirect': false });
    if (result.error || !result.response) return null;
    const status = Number(result.response.status);
    const location = header(result.response.headers, 'location');
    if (status >= 300 && status < 400 && location) {
      current = resolveLocation(current, location);
      continue;
    }
    return { url: current, status: status };
  }
  return { url: current, status: 0 };
}

async function testTikTok() {
  const pagePromise = fetchFinalUrl('https://www.tiktok.com/');
  const regionPromise = httpPost('https://www.tiktok.com/passport/web/store_region/');
  const results = await Promise.all([pagePromise, regionPromise]);
  const page = results[0];
  const regionResult = results[1];

  if (!page) return 'TikTok: 检测失败';

  const regionJson = parseJson(regionResult.data);
  const region = regionJson && regionJson.data && regionJson.data.store_region
    ? String(regionJson.data.store_region).toUpperCase()
    : '';
  if (!region) return 'TikTok: 检测失败';

  const finalUrl = page.url.toLowerCase();
  const blocked = finalUrl.indexOf('/about') !== -1 ||
    finalUrl.indexOf('/status') !== -1 ||
    finalUrl.indexOf('landing') !== -1;

  if (blocked) {
    return region === 'CN' ? 'TikTok: 抖音 CN' : 'TikTok: 不可用 ' + region;
  }
  return 'TikTok: 已解锁 ' + region;
}

async function testDisneyPlus() {
  const deviceResult = await httpPost('https://disney.api.edge.bamgrid.com/devices', {
    headers: {
      Authorization: 'Bearer ' + DISNEY_TOKEN,
      'Content-Type': 'application/json; charset=UTF-8',
      'Accept-Language': 'en',
      'User-Agent': UA,
    },
    body: JSON.stringify({
      deviceFamily: 'browser',
      applicationRuntime: 'chrome',
      deviceProfile: 'windows',
      attributes: {},
    }),
  });
  if (deviceResult.error || !deviceResult.response) return 'Disney+: 检测失败';
  if (deviceResult.response.status === 403) return 'Disney+: 不可用 (IP被禁)';

  const deviceJson = parseJson(deviceResult.data);
  const assertion = deviceJson && deviceJson.assertion;
  if (!assertion) return 'Disney+: 检测失败';

  const tokenResult = await httpPost('https://disney.api.edge.bamgrid.com/token', {
    headers: {
      Authorization: 'Bearer ' + DISNEY_TOKEN,
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': UA,
    },
    body: DISNEY_COOKIE.replace('DISNEYASSERTION', assertion),
  });
  if (tokenResult.error || !tokenResult.response) return 'Disney+: 检测失败';

  const tokenText = tokenResult.data || '';
  if (/forbidden-location/i.test(tokenText) || tokenResult.response.status === 403 || /403 ERROR/i.test(tokenText)) {
    return 'Disney+: 不可用 (IP被禁)';
  }

  const tokenJson = parseJson(tokenText);
  const refreshToken = tokenJson && tokenJson.refresh_token;
  if (!refreshToken) return 'Disney+: 检测失败';

  const graphResult = await httpPost('https://disney.api.edge.bamgrid.com/graph/v1/device/graphql', {
    headers: {
      Authorization: DISNEY_TOKEN,
      'Content-Type': 'application/json',
      'User-Agent': UA,
    },
    body: DISNEY_GRAPH.replace('ILOVEDISNEY', refreshToken),
  });
  const graphText = graphResult.data || '';

  const regionMatch = graphText.match(/"countryCode"\s*:\s*"([A-Za-z]{2})"/);
  const region = regionMatch ? regionMatch[1].toUpperCase() : '';
  if (!region) return 'Disney+: 未解锁';

  const supportedMatch = graphText.match(/"inSupportedLocation"\s*:\s*(true|false)/);
  const supported = supportedMatch ? supportedMatch[1] === 'true' : null;

  if (region === 'JP') return 'Disney+: 已解锁 JP';
  if (supported === false) return 'Disney+: 即将上线 ' + region;
  if (supported === true) return 'Disney+: 已解锁 ' + region;
  return 'Disney+: 检测失败';
}

async function testPrimeVideo() {
  const pageResult = await httpGet('https://www.primevideo.com');
  if (pageResult.error || !pageResult.response) return 'Prime Video: 检测失败';

  const regionMatch = pageResult.data.match(/"currentTerritory"\s*:\s*"([A-Za-z]{2})"/);
  if (!regionMatch) return 'Prime Video: 不支持';
  const region = regionMatch[1].toUpperCase();

  const apiResult = await httpGet(PRIME_API, {
    headers: {
      'User-Agent': 'PrimeVideo/10.68 (iPad; iOS 18.3.2; Scale/2.00)',
      'Accept-Language': 'zh-CN,zh;q=0.9',
    },
  });
  const apiText = apiResult.data || '';
  const vpnDetected = /您的设备使用了 VPN 或代理服务连接互联网|VPN or proxy/i.test(apiText);

  return vpnDetected
    ? 'Prime Video: VPN拦截 ' + region
    : 'Prime Video: 已解锁 ' + region;
}

async function testChatGPT() {
  const results = await Promise.all([
    httpGet('https://chatgpt.com/api/auth/session'),
    httpGet('https://ios.chat.openai.com'),
    httpGet('https://chatgpt.com/cdn-cgi/trace'),
  ]);
  const session = results[0];
  const ios = results[1];
  const trace = results[2];

  if (session.error || !session.response) return 'ChatGPT: 检测失败';

  const status = Number(session.response.status);
  const body = session.data || '';
  const iosBody = ios.data || '';
  const iosJson = parseJson(iosBody);
  const cfDetails = iosJson && iosJson.cf_details ? iosJson.cf_details : '';
  const locMatch = (trace.data || '').match(/^loc=([A-Z]{2})$/m);
  const region = locMatch ? locMatch[1] : '';

  if (status === 200 && parseJson(body) !== null) {
    if (cfDetails.indexOf('(1)') !== -1) return 'ChatGPT: 仅网页 (ISP1)';
    if (cfDetails.indexOf('(2)') !== -1) return 'ChatGPT: 仅网页 (ISP2)';
    return 'ChatGPT: 可用' + (region ? ' ' + region : '');
  }
  if (iosBody.indexOf('blocked_why_headline') !== -1) return 'ChatGPT: 封锁';
  if (iosBody.indexOf('unsupported_country_region_territory') !== -1 ||
      body.indexOf('unsupported_country_region_territory') !== -1) {
    return 'ChatGPT: 不支持地区';
  }
  if (cfDetails.indexOf('(1)') !== -1) return 'ChatGPT: 不可用 (ISP1)';
  if (cfDetails.indexOf('(2)') !== -1) return 'ChatGPT: 不可用 (ISP2)';
  if (body.indexOf('Just a moment') !== -1 || body.indexOf('challenge-platform') !== -1) {
    return 'ChatGPT: CF验证';
  }
  if (status && status !== 200) return 'ChatGPT: HTTP ' + status;
  return 'ChatGPT: 检测失败';
}

async function testClaude() {
  const page = await fetchFinalUrl('https://claude.ai/');
  if (!page) return 'Claude: 检测失败';
  if (page.url.toLowerCase().indexOf('unavailable') !== -1) return 'Claude: 不可用';
  if (page.status === 200 || page.status === 403) return 'Claude: 可用';
  return 'Claude: HTTP ' + page.status;
}

async function testGemini() {
  const result = await httpPost('https://gemini.google.com/_/BardChatUi/data/batchexecute', {
    headers: Object.assign({}, BASE_HEADERS, {
      'accept-language': 'en-US',
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
    }),
    body: 'f.req=[[["K4WWud","[[0],[\\"en-US\\"]]",null,"generic"]]]',
  });
  if (result.error || !result.response) return 'Gemini: 检测失败';

  const body = result.data || '';
  const line = body.split('\n').filter(function (item) {
    return item.indexOf('K4WWud') !== -1;
  })[0] || body;
  const match = line.match(/\[\[\\"([^"\\]+)\\",\\"SWML/);

  if (match) return 'Gemini: 落地 ' + match[1];
  if (/unsupported|not available in your country|not available in your region/i.test(body)) {
    return 'Gemini: 不可用';
  }
  return 'Gemini: 检测失败';
}



async function testHBOMax() {
  const tokenResult = await httpGet(
    'https://default.any-any.prd.api.hbomax.com/token?realm=bolt&deviceId=' + HBO_DEV,
    { headers: Object.assign({}, BASE_HEADERS, HBO_HEADERS) }
  );
  const tokenJson = parseJson(tokenResult.data);
  const token = tokenJson && tokenJson.data && tokenJson.data.attributes
    ? tokenJson.data.attributes.token
    : '';
  if (!token) return 'HBO Max: 检测失败';

  const authHeaders = Object.assign({}, BASE_HEADERS, HBO_HEADERS, { Cookie: 'st=' + token });

  const bootResult = await httpPost(
    'https://default.any-any.prd.api.hbomax.com/session-context/headwaiter/v1/bootstrap',
    { headers: authHeaders }
  );
  const bootJson = parseJson(bootResult.data);
  const routing = bootJson && bootJson.routing;
  if (!routing || !routing.domain || !routing.tenant || !routing.env || !routing.homeMarket) {
    if (bootResult.response && Number(bootResult.response.status) === 429) return 'HBO Max: 限流 429';
    return 'HBO Max: 检测失败';
  }

  const domain = routing.domain;
  const tenant = routing.tenant;
  const env = routing.env;
  const market = routing.homeMarket;

  const mePromise = httpGet(
    'https://default.' + tenant + '-' + market + '.' + env + '.' + domain + '/users/me',
    { headers: authHeaders }
  );
  const homePromise = httpGet(
    'https://default.any-' + market + '.' + env + '.' + domain + '/cms/routes/home?include=default',
    { headers: authHeaders, timeout: 15 }
  );
  const results = await Promise.all([mePromise, homePromise]);
  const me = results[0];
  const home = results[1];

  const meJson = parseJson(me.data);
  let region = '';
  if (meJson && meJson.data && meJson.data.attributes) {
    region = String(meJson.data.attributes.currentLocationTerritory || '').toUpperCase();
  }
  if (!region) {
    if (/geoblock/i.test(me.data || '')) return 'HBO Max: 未解锁';
    return 'HBO Max: 检测失败';
  }

  const homeJson = parseJson(home.data);
  const homeError = errorText(homeJson);
  if (homeError) {
    if (/vpn|proxy/i.test(homeError)) return 'HBO Max: VPN拦截 ' + region;
    if (/geoblock/i.test(homeError)) return 'HBO Max: 未解锁';
  }

  let editId = '00000000-0000-0000-0000-000000000000';
  if (homeJson && Array.isArray(homeJson.included)) {
    const edit = homeJson.included.find(function (item) {
      return item && item.type === 'edit' && item.id;
    });
    if (edit) editId = edit.id;
  }

  const playbackBody = {
    appBundle: 'beam',
    applicationSessionId: HBO_SES,
    consumptionType: 'streaming',
    capabilities: {
      manifests: { formats: { dash: {} } },
      codecs: { video: { hdrFormats: [], decoders: [] }, audio: { decoders: [] } },
      devicePlatform: {
        network: {
          capabilities: { protocols: { http: { byteRangeRequests: true } } },
          lastKnownStatus: { networkTransportType: 'unknown' },
        },
        videoSink: {
          capabilities: { colorGamuts: ['standard'], hdrFormats: [] },
          lastKnownStatus: { height: 1080, width: 1920 },
        },
      },
    },
    deviceInfo: {
      browser: { name: 'chrome', version: '120.0.0.0' },
      deviceId: HBO_DEV,
      make: 'desktop',
      model: 'desktop',
      os: { name: 'Windows', version: '10' },
      platform: 'web',
      player: {
        mediaEngine: { name: 'shaka', version: '4.0.0' },
        playerView: { height: 1080, width: 1920 },
        sdk: { name: 'beam', version: '5.0.0' },
      },
      type: 'desktop',
    },
    editId: editId,
    firstPlay: false,
    gdpr: false,
    playbackSessionId: HBO_SES,
    userPreferences: {},
  };

  const playResult = await httpPost(
    'https://default.any-' + market + '.' + env + '.' + domain + '/any/playback/v1/playbackInfo',
    {
      headers: Object.assign({}, BASE_HEADERS, HBO_HEADERS, {
        Cookie: 'st=' + token,
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify(playbackBody),
      timeout: 15,
    }
  );
  const playJson = parseJson(playResult.data);
  const playError = errorText(playJson);

  if (playError) {
    if (/vpn|proxy/i.test(playError)) return 'HBO Max: VPN拦截 ' + region;
    if (/geoblock/i.test(playError)) return 'HBO Max: 未解锁';
    if (/not\.found|unauthorized|entitlement/i.test(playError)) return 'HBO Max: 已解锁 ' + region;
    return 'HBO Max: 检测失败';
  }

  if (playJson && playJson.manifest && typeof playJson.manifest.url === 'string' && playJson.manifest.url) {
    return 'HBO Max: 已解锁 ' + region;
  }
  return 'HBO Max: 检测失败';
}

(async function () {
  const results = await Promise.all([
    testYouTube(),
    testNetflix(),
    testHBOMax(),
    testTikTok(),
    testDisneyPlus(),
    testPrimeVideo(),
    testChatGPT(),
    testClaude(),
    testGemini(),
  ]);
  $done({
    title: '解锁检测',
    content: '出口: ' + (POLICY_NAME || '当前规则出口') + '\n' + results.join('\n'),
    icon: 'play.tv.fill',
    'icon-color': '#FF2D55',
  });
})().catch(function (error) {
  $done({
    title: '流媒体解锁',
    content: '检测异常: ' + String(error),
    icon: 'exclamationmark.triangle.fill',
    'icon-color': '#FF9500',
  });
});
