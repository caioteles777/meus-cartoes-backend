// server.js — API do Meus Cartões, em Node.js puro (módulo http nativo).
// Zero dependências pra rodar: só precisa do Node instalado.
// Pra produção, troque `node server.js` local por deploy no Railway/Render (grátis no plano free).

const http = require('http');
const crypto = require('crypto');
const { readDb, writeDb } = require('./db');

const PORT = process.env.PORT || 3001;

// Conteúdo do script embed, embutido direto aqui (evita depender de outro
// arquivo fora do repositório enviado pro Railway/GitHub — só precisa deste
// server.js + db.js + package.json).
const EMBED_JS = `/**
 * Meus Cartões — Script Embed
 * Vanilla JS, zero dependências.
 */
(function () {
  'use strict';
  var scriptTag = document.currentScript;
  if (!scriptTag) return;
  var CONFIG = {
    siteId: scriptTag.getAttribute('data-site-id'),
    position: scriptTag.getAttribute('data-position') || 'right',
    interval: parseInt(scriptTag.getAttribute('data-interval') || '8', 10) * 1000,
    color: scriptTag.getAttribute('data-color') || scriptTag.getAttribute('data-theme') || '#7c3aed',
    format: scriptTag.getAttribute('data-format') || 'rect',
    count: parseInt(scriptTag.getAttribute('data-count') || '1', 10),
    category: scriptTag.getAttribute('data-category') || 'geral',
    source: scriptTag.getAttribute('data-source') || '',
    api: scriptTag.getAttribute('data-api') || (location.protocol + '//' + location.host),
  };
  if (!CONFIG.siteId) { console.warn('[MeusCartoes] data-site-id não informado.'); return; }
  var NAMED_THEMES = { purple:'#7c3aed', blue:'#3b82f6', pink:'#ec4899', orange:'#f97316', green:'#10b981', red:'#ef4444', yellow:'#eab308', violet:'#8b5cf6' };
  var accentColor = /^#[0-9a-fA-F]{3,6}$/.test(CONFIG.color) ? CONFIG.color : (NAMED_THEMES[CONFIG.color] || NAMED_THEMES.purple);
  var FORMAT_SIZES = { square:{width:160,height:160}, rect:{width:220,height:280}, rectangular:{width:220,height:280}, banner:{width:300,height:100} };
  var size = FORMAT_SIZES[CONFIG.format] || FORMAT_SIZES.rect;
  var POSITION_STYLES = {
    right: 'top:50%; right:16px; transform:translateY(-50%);',
    left: 'top:50%; left:16px; transform:translateY(-50%);',
    top: 'top:16px; left:50%; transform:translateX(-50%);',
    bottom: 'bottom:16px; left:50%; transform:translateX(-50%);',
  };
  var posStyle = POSITION_STYLES[CONFIG.position] || POSITION_STYLES.right;
  var STYLE_ID = 'mc-widget-style';
  if (!document.getElementById(STYLE_ID)) {
    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent =
      '.mc-widget{position:fixed;z-index:999999;' + posStyle + 'width:' + size.width + 'px;' +
      'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;}' +
      '.mc-card{display:block;text-decoration:none;background:#111;border-radius:12px;overflow:hidden;' +
      'box-shadow:0 8px 24px rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.08);' +
      'transition:transform .25s ease, box-shadow .25s ease;opacity:0;animation:mc-fade-in .4s ease forwards;}' +
      '.mc-card:hover{transform:translateY(-4px);box-shadow:0 12px 32px rgba(0,0,0,.45);}' +
      '.mc-card img{width:100%;height:' + Math.round(size.height * 0.65) + 'px;object-fit:cover;display:block;}' +
      '.mc-card-body{padding:10px 12px;}' +
      '.mc-card-title{color:#fff;font-size:13px;font-weight:600;line-height:1.3;margin:0 0 4px;' +
      'display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;}' +
      '.mc-card-tag{display:inline-block;font-size:10px;color:' + accentColor + ';font-weight:700;' +
      'text-transform:uppercase;letter-spacing:.04em;}' +
      '.mc-close{position:absolute;top:4px;right:4px;width:20px;height:20px;border-radius:50%;' +
      'background:rgba(0,0,0,.6);color:#fff;border:none;cursor:pointer;font-size:12px;line-height:20px;' +
      'text-align:center;padding:0;}' +
      '@keyframes mc-fade-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}' +
      '@media (max-width:640px){.mc-widget{display:none;}}';
    document.head.appendChild(style);
  }
  var container = document.createElement('div');
  container.className = 'mc-widget';
  container.style.position = 'relative';
  document.body.appendChild(container);
  var ads = [], currentIndex = 0, rotateTimer = null, trackedImpressions = {};
  function apiUrl(path) { return CONFIG.api.replace(/\\/$/, '') + path; }
  function fetchAds() {
    var url = apiUrl('/api/ads') + '?site_id=' + encodeURIComponent(CONFIG.siteId) + '&count=' + encodeURIComponent(CONFIG.count) + '&category=' + encodeURIComponent(CONFIG.category);
    fetch(url).then(function (res) { if (!res.ok) throw new Error('resposta não-ok'); return res.json(); })
      .then(function (data) {
        if (data && Array.isArray(data.ads) && data.ads.length > 0) {
          ads = data.ads;
          renderCard(ads[0]);
          if (ads.length > 1) startRotation();
        }
      }).catch(function () {});
  }
  function track(type, adId) {
    fetch(apiUrl('/api/track'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: type, site_id: CONFIG.siteId, ad_id: adId }) }).catch(function () {});
  }
  function renderCard(ad) {
    container.innerHTML = '';
    var card = document.createElement('a');
    card.className = 'mc-card';
    card.href = ad.linkUrl;
    card.target = '_blank';
    card.rel = 'noopener sponsored';
    card.setAttribute('data-ad-id', ad.id);
    card.addEventListener('click', function () { track('click', ad.id); });
    var img = document.createElement('img');
    img.src = ad.imageUrl;
    img.alt = ad.title;
    img.loading = 'lazy';
    card.appendChild(img);
    var body = document.createElement('div');
    body.className = 'mc-card-body';
    var tag = document.createElement('span');
    tag.className = 'mc-card-tag';
    tag.textContent = 'Publicidade';
    body.appendChild(tag);
    var title = document.createElement('p');
    title.className = 'mc-card-title';
    title.textContent = ad.title;
    body.appendChild(title);
    card.appendChild(body);
    container.appendChild(card);
    var closeBtn = document.createElement('button');
    closeBtn.className = 'mc-close';
    closeBtn.innerHTML = '&times;';
    closeBtn.setAttribute('aria-label', 'Fechar anúncio');
    closeBtn.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      container.style.display = 'none';
      if (rotateTimer) clearInterval(rotateTimer);
    });
    container.appendChild(closeBtn);
    observeImpression(card, ad.id);
  }
  function startRotation() {
    if (rotateTimer) clearInterval(rotateTimer);
    rotateTimer = setInterval(function () {
      currentIndex = (currentIndex + 1) % ads.length;
      renderCard(ads[currentIndex]);
    }, CONFIG.interval);
  }
  function observeImpression(el, adId) {
    if (trackedImpressions[adId]) return;
    if (!('IntersectionObserver' in window)) { track('impression', adId); trackedImpressions[adId] = true; return; }
    var timer = null;
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          timer = setTimeout(function () {
            track('impression', adId);
            trackedImpressions[adId] = true;
            observer.disconnect();
          }, 1000);
        } else if (timer) { clearTimeout(timer); }
      });
    }, { threshold: 0.5 });
    observer.observe(el);
  }
  fetchAds();
})();
`;

function send(res, status, body) {
  const json = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    // CORS liberado pra qualquer site poder chamar a API a partir do script embed
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(json);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => (data += chunk));
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch (e) {
        reject(e);
      }
    });
  });
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 32).toString('hex');
}

function createUser(db, { name, email, password }) {
  const salt = crypto.randomBytes(8).toString('hex');
  const user = {
    id: 'user-' + crypto.randomBytes(6).toString('hex'),
    name,
    email: email.toLowerCase(),
    passwordHash: hashPassword(password, salt),
    salt,
    plan: 'Free',
    token: crypto.randomBytes(24).toString('hex'),
    createdAt: new Date().toISOString(),
  };
  db.users.push(user);
  return user;
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, plan: user.plan, token: user.token };
}

function getAuthUser(req, db) {
  const auth = req.headers['authorization'] || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token) return null;
  return db.users.find((u) => u.token === token) || null;
}

// Escolhe `count` anúncios ativos, filtrando por categoria quando informada.
// Faz uma seleção pseudo-aleatória simples (embaralha e corta).
function pickAds(ads, category, count) {
  let pool = ads.filter((a) => a.active);
  if (category && category !== 'geral') {
    const filtered = pool.filter((a) => a.category === category);
    if (filtered.length > 0) pool = filtered;
  }
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count).map((a) => ({
    id: a.id,
    title: a.title,
    imageUrl: a.imageUrl,
    linkUrl: a.linkUrl,
    advertiser: a.advertiser,
  }));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const { pathname, searchParams } = url;

  if (req.method === 'OPTIONS') {
    return send(res, 204, {});
  }

  // Serve o script embed direto da string embutida (sem depender de arquivo externo)
  if (req.method === 'GET' && pathname === '/embed.js') {
    res.writeHead(200, {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-cache',
    });
    return res.end(EMBED_JS);
  }

  // Página de teste, pra ver o widget funcionando de verdade
  if (req.method === 'GET' && pathname === '/teste') {
    const html = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="UTF-8"><title>Site de teste</title>
<style>body{background:#0a0a0a;color:#fff;font-family:sans-serif;padding:60px;}
h1{color:#7c3aed}</style></head>
<body>
<h1>Site de exemplo</h1>
<p>Este é um site qualquer. O widget Meus Cartões deve aparecer flutuando na tela.</p>
<p>Abra o console do navegador e a aba Network pra ver as chamadas de API.</p>
<script src="/embed.js"
  data-site-id="demo-site-001"
  data-position="right"
  data-interval="6"
  data-theme="purple"
  data-format="rectangular"
  data-count="3"
  data-api="http://localhost:${PORT}"
  async></script>
</body></html>`;
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(html);
  }

  try {
    // ===== AUTH =====

    // POST /api/auth/register  { name, email, password }
    if (req.method === 'POST' && pathname === '/api/auth/register') {
      const body = await readBody(req);
      const { name, email, password } = body;
      if (!name || !email || !password) {
        return send(res, 400, { error: 'name, email e password são obrigatórios' });
      }
      if (password.length < 6) {
        return send(res, 400, { error: 'senha precisa ter pelo menos 6 caracteres' });
      }
      const db = readDb();
      if (db.users.find((u) => u.email === email.toLowerCase())) {
        return send(res, 409, { error: 'já existe uma conta com esse email' });
      }
      const user = createUser(db, { name, email, password });
      writeDb(db);
      return send(res, 201, { user: publicUser(user) });
    }

    // POST /api/auth/login  { email, password }
    if (req.method === 'POST' && pathname === '/api/auth/login') {
      const body = await readBody(req);
      const { email, password } = body;
      if (!email || !password) return send(res, 400, { error: 'email e password são obrigatórios' });

      const db = readDb();
      const user = db.users.find((u) => u.email === (email || '').toLowerCase());
      if (!user || hashPassword(password, user.salt) !== user.passwordHash) {
        return send(res, 401, { error: 'email ou senha incorretos' });
      }
      // renova o token a cada login
      user.token = crypto.randomBytes(24).toString('hex');
      writeDb(db);
      return send(res, 200, { user: publicUser(user) });
    }

    // GET /api/me  (Authorization: Bearer <token>)
    if (req.method === 'GET' && pathname === '/api/me') {
      const db = readDb();
      const user = getAuthUser(req, db);
      if (!user) return send(res, 401, { error: 'não autenticado' });
      return send(res, 200, { user: publicUser(user) });
    }

    // ===== SITES =====

    // GET /api/sites/mine  (Authorization: Bearer <token>) — sites do usuário logado, com stats
    if (req.method === 'GET' && pathname === '/api/sites/mine') {
      const db = readDb();
      const user = getAuthUser(req, db);
      if (!user) return send(res, 401, { error: 'não autenticado' });

      const mySites = db.sites.filter((s) => s.ownerId === user.id);
      const sitesWithStats = mySites.map((site) => {
        const events = db.events.filter((e) => e.site_id === site.id);
        const impressions = events.filter((e) => e.type === 'impression').length;
        const clicks = events.filter((e) => e.type === 'click').length;
        const revenue = events
          .filter((e) => e.type === 'click')
          .reduce((sum, e) => {
            const ad = db.ads.find((a) => a.id === e.ad_id);
            return sum + (ad ? ad.cpc : 0);
          }, 0);
        return { ...site, impressions, clicks, revenue: Number(revenue.toFixed(2)) };
      });
      return send(res, 200, { sites: sitesWithStats });
    }

    // GET /api/stats/global — números reais da rede inteira (usado no admin panel)
    if (req.method === 'GET' && pathname === '/api/stats/global') {
      const db = readDb();
      const impressions = db.events.filter((e) => e.type === 'impression').length;
      const clicks = db.events.filter((e) => e.type === 'click').length;
      const revenue = db.events
        .filter((e) => e.type === 'click')
        .reduce((sum, e) => {
          const ad = db.ads.find((a) => a.id === e.ad_id);
          return sum + (ad ? ad.cpc : 0);
        }, 0);
      return send(res, 200, {
        users: db.users.length,
        sites: db.sites.length,
        ads: db.ads.length,
        impressions,
        clicks,
        revenue: Number(revenue.toFixed(2)),
      });
    }

    // GET /api/users — lista de usuários com contagem de sites (usado no admin panel)
    if (req.method === 'GET' && pathname === '/api/users') {
      const db = readDb();
      const users = db.users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        plan: u.plan,
        sites: db.sites.filter((s) => s.ownerId === u.id).length,
        createdAt: u.createdAt,
      }));
      return send(res, 200, { users });
    }

    // GET /api/ads/all — lista completa de anúncios (usado no admin e no dashboard de anunciante)
    if (req.method === 'GET' && pathname === '/api/ads/all') {
      const db = readDb();
      const ads = db.ads.map((ad) => {
        const adEvents = db.events.filter((e) => e.ad_id === ad.id);
        const impressions = adEvents.filter((e) => e.type === 'impression').length;
        const clicks = adEvents.filter((e) => e.type === 'click').length;
        return { ...ad, impressions, clicks };
      });
      return send(res, 200, { ads });
    }

    // GET /api/ads?site_id=xxx&count=3&category=saas
    if (req.method === 'GET' && pathname === '/api/ads') {
      const siteId = searchParams.get('site_id');
      const count = Math.min(parseInt(searchParams.get('count') || '1', 10), 5);
      const category = searchParams.get('category') || 'geral';

      if (!siteId) return send(res, 400, { error: 'site_id é obrigatório' });

      const db = readDb();
      const site = db.sites.find((s) => s.id === siteId);
      if (!site) return send(res, 404, { error: 'site não encontrado. Cadastre em POST /api/sites' });

      const ads = pickAds(db.ads, category, count);
      return send(res, 200, { ads });
    }

    // POST /api/sites  { url, category }  — se logado, vincula ao usuário
    if (req.method === 'POST' && pathname === '/api/sites') {
      const body = await readBody(req);
      if (!body.url) return send(res, 400, { error: 'url é obrigatória' });

      const db = readDb();
      const owner = getAuthUser(req, db);
      const id = 'site-' + crypto.randomBytes(6).toString('hex');
      const site = {
        id,
        url: body.url,
        category: body.category || 'geral',
        ownerId: owner ? owner.id : null,
        createdAt: new Date().toISOString(),
      };
      db.sites.push(site);
      writeDb(db);
      return send(res, 201, { site });
    }

    // POST /api/track  { type: 'impression'|'click', site_id, ad_id }
    if (req.method === 'POST' && pathname === '/api/track') {
      const body = await readBody(req);
      const { type, site_id, ad_id } = body;
      if (!['impression', 'click'].includes(type) || !site_id || !ad_id) {
        return send(res, 400, { error: 'campos obrigatórios: type, site_id, ad_id' });
      }
      const db = readDb();
      db.events.push({ type, site_id, ad_id, timestamp: new Date().toISOString() });
      writeDb(db);
      return send(res, 200, { ok: true });
    }

    // GET /api/sites/:id/stats
    const statsMatch = pathname.match(/^\/api\/sites\/([^/]+)\/stats$/);
    if (req.method === 'GET' && statsMatch) {
      const siteId = statsMatch[1];
      const db = readDb();
      const events = db.events.filter((e) => e.site_id === siteId);
      const impressions = events.filter((e) => e.type === 'impression').length;
      const clicks = events.filter((e) => e.type === 'click').length;
      const ctr = impressions > 0 ? ((clicks / impressions) * 100).toFixed(2) : '0.00';
      return send(res, 200, { site_id: siteId, impressions, clicks, ctr: `${ctr}%` });
    }

    // POST /api/ads (admin — cadastrar novo anúncio)
    if (req.method === 'POST' && pathname === '/api/ads') {
      const body = await readBody(req);
      const { title, imageUrl, linkUrl, category, advertiser, cpc } = body;
      if (!title || !imageUrl || !linkUrl) {
        return send(res, 400, { error: 'title, imageUrl e linkUrl são obrigatórios' });
      }
      const db = readDb();
      const id = 'ad-' + crypto.randomBytes(6).toString('hex');
      const ad = {
        id,
        title,
        imageUrl,
        linkUrl,
        category: category || 'geral',
        advertiser: advertiser || 'Anunciante',
        cpc: cpc || 0.1,
        active: true,
      };
      db.ads.push(ad);
      writeDb(db);
      return send(res, 201, { ad });
    }

    return send(res, 404, { error: 'rota não encontrada' });
  } catch (err) {
    console.error(err);
    return send(res, 500, { error: 'erro interno', detail: err.message });
  }
});

server.listen(PORT, () => {
  console.log(`✅ Meus Cartões API rodando em http://localhost:${PORT}`);
  console.log(`   Teste: http://localhost:${PORT}/api/ads?site_id=demo-site-001&count=3`);
});
