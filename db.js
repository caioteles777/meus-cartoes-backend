// db.js — "banco de dados" em arquivo JSON.
// Simples de propósito: zero setup, zero conta externa, roda em qualquer lugar.
// Quando quiser escalar de verdade, troque isso por Postgres/Prisma — a API não muda.

const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'data.json');

const DEFAULT_DB = {
  users: [],
  sites: [
    // Site de exemplo já cadastrado pra você testar sem precisar cadastrar nada
    {
      id: 'demo-site-001',
      url: 'https://exemplo.com',
      category: 'geral',
      createdAt: new Date().toISOString(),
    },
  ],
  ads: [
    {
      id: 'ad-001',
      title: '21 Dias de Prosperidade — E-book Devocional',
      imageUrl: 'https://images.unsplash.com/photo-1544216428-1d2b6de6d2f6?w=400&h=400&fit=crop',
      linkUrl: 'https://pay.cakto.com.br/21diasdeprosperidade',
      category: 'geral',
      advertiser: 'Caio Digital',
      cpc: 0.15,
      active: true,
    },
    {
      id: 'ad-002',
      title: 'Curso: Do Zero ao Primeiro Pagamento',
      imageUrl: 'https://images.unsplash.com/photo-1521790945508-bf2bfffa9762?w=400&h=400&fit=crop',
      linkUrl: 'https://pay.cakto.com.br/dozeroaoprimeiropagamento',
      category: 'geral',
      advertiser: 'Caio Digital',
      cpc: 0.20,
      active: true,
    },
    {
      id: 'ad-003',
      title: 'RenovaFit — Gestão pra Academias',
      imageUrl: 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=400&h=400&fit=crop',
      linkUrl: 'https://renovafit.example.com',
      category: 'saas',
      advertiser: 'RenovaFit',
      cpc: 0.30,
      active: true,
    },
  ],
  events: [], // impressões e cliques
};

function ensureDb() {
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, JSON.stringify(DEFAULT_DB, null, 2));
  }
}

function readDb() {
  ensureDb();
  const raw = fs.readFileSync(DB_PATH, 'utf-8');
  return JSON.parse(raw);
}

function writeDb(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

module.exports = { readDb, writeDb, ensureDb };
