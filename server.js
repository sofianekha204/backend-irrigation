// ============================================
// BACKEND API - IRRIGATION ESP32
// Fichier: server.js
// ============================================

require('dotenv').config();
const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
// Headers CORS explicites pour le dashboard
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});
app.use(express.json());

// ============================================
// ⚠️ CONNEXION À NEON - VERSION CORRIGÉE
// ============================================
const pool = new Pool({
  connectionString: process.env.NEON_DATABASE_URL,
  ssl: {
    rejectUnauthorized: false  // OBLIGATOIRE pour Neon
  }
});

// Test de connexion au démarrage
pool.connect((err, client, release) => {
  if (err) {
    console.error('❌ Erreur connexion Neon:', err.message);
    console.error('🔍 NEON_DATABASE_URL =', process.env.NEON_DATABASE_URL ? 'Définie ✅' : 'NON DÉFINIE ❌');
    return;
  }
  console.log('✅ Connecté à Neon Database !');
  console.log('🔗 URL utilisée:', process.env.NEON_DATABASE_URL?.substring(0, 30) + '...');
  release();
});

// ============================================
// ROUTE TEST: Page d'accueil
// ============================================
app.get('/', (req, res) => {
  res.json({
    message: '🌱 API Irrigation ESP32 - En ligne !',
    version: '2.0.0',
    neon_connected: true,
    endpoints: {
      'POST /api/sensors': 'Envoyer données capteurs',
      'GET /api/sensors': 'Lire toutes les données',
      'GET /api/sensors/latest': 'Dernière mesure',
      'GET /api/sensors/stats': 'Statistiques 24h'
    }
  });
});

// ============================================
// ROUTE 1: RECEVOIR DONNÉES ESP32 (POST)
// ============================================
app.post('/api/sensors', async (req, res) => {
  try {
    const { 
      temperature, 
      humidite_air, 
      humidite_sol, 
      niveau_eau, 
      pluie, 
      pompe_statut 
    } = req.body;

    if (temperature === undefined || humidite_sol === undefined) {
      return res.status(400).json({ 
        success: false, 
        error: 'Données manquantes' 
      });
    }

    const result = await pool.query(
      `INSERT INTO sensor_readings 
       (temperature, humidite_air, humidite_sol, niveau_eau, pluie, pompe_statut)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, created_at`,
      [temperature, humidite_air, humidite_sol, niveau_eau, pluie, pompe_statut]
    );

    console.log(`✅ Donnée enregistrée ID: ${result.rows[0].id}`);

    res.status(201).json({
      success: true,
      id: result.rows[0].id,
      timestamp: result.rows[0].created_at
    });

  } catch (error) {
    console.error('❌ Erreur INSERT:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTE 2: LIRE DERNIÈRES DONNÉES (GET)
// ============================================
app.get('/api/sensors', async (req, res) => {
  try {
    const limit = req.query.limit || 100;
    
    const result = await pool.query(
      `SELECT * FROM sensor_readings 
       ORDER BY created_at DESC 
       LIMIT $1`,
      [limit]
    );

    res.json({
      success: true,
      count: result.rows.length,
      data: result.rows
    });

  } catch (error) {
    console.error('❌ Erreur SELECT:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTE 3: DERNIÈRE LECTURE SEULEMENT
// ============================================
app.get('/api/sensors/latest', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT * FROM sensor_readings 
       ORDER BY created_at DESC 
       LIMIT 1`
    );

    if (result.rows.length === 0) {
      return res.json({ success: true, data: null });
    }

    res.json({
      success: true,
      data: result.rows[0]
    });

  } catch (error) {
    console.error('❌ Erreur:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTE 4: STATISTIQUES 24H
// ============================================
app.get('/api/sensors/stats', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT 
         COUNT(*) as total_readings,
         AVG(temperature) as avg_temp,
         MIN(temperature) as min_temp,
         MAX(temperature) as max_temp,
         AVG(humidite_sol) as avg_soil,
         AVG(niveau_eau) as avg_water
       FROM sensor_readings
       WHERE created_at >= NOW() - INTERVAL '24 hours'`
    );

    res.json({
      success: true,
      stats: result.rows[0]
    });

  } catch (error) {
    console.error('❌ Erreur stats:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// DÉMARRAGE DU SERVEUR
// ============================================
app.listen(PORT, () => {
  console.log('');
  console.log('🚀 Serveur démarré !');
  console.log(`📡 Port: ${PORT}`);
  console.log(`🌐 URL: http://localhost:${PORT}`);
  console.log(`🔗 Neon URL définie: ${process.env.NEON_DATABASE_URL ? '✅ OUI' : '❌ NON'}`);
  console.log('');
});