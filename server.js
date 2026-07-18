// server.js — API do Meus Cartões, em Node.js puro (módulo http nativo).
// Zero dependências pra rodar: só precisa do Node instalado.
// Pra produção, troque `node server.js` local por deploy no Railway/Render (grátis no plano free).

const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { readDb, writeDb } = require('./db');

const PORT = process.env.PORT || 3001;
const EMBED_JS_PATH = path.join(__dirname, '..', 'embed.js');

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

  // Serve o script embed direto (em produção isso normalmente fica num CDN)
  if (req.method === 'GET' && pathname === '/embed.js') {
    try {
      const js = fs.readFileSync(EMBED_JS_PATH, 'utf-8');
      res.writeHead(200, {
        'Content-Type': 'application/javascript; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-cache',
      });
      return res.end(js);
    } catch (e) {
      res.writeHead(404);
      return res.end('não encontrado');
    }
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
