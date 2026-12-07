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
app.use(express.json());

// ============================================
// CONNEXION À NEON DATABASE
// ============================================
const pool = new Pool({
  connectionString: process.env.NEON_DATABASE_URL,
  ssl: {
    rejectUnauthorized: false  // Requis pour Neon
  }
});

// Test de connexion au démarrage
pool.connect((err, client, release) => {
  if (err) {
    console.error('❌ Erreur connexion Neon:', err.message);
    return;
  }
  console.log('✅ Connecté à Neon Database !');
  release();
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

    // Validation basique
    if (temperature === undefined || humidite_sol === undefined) {
      return res.status(400).json({ 
        success: false, 
        error: 'Données manquantes' 
      });
    }

    // Insertion dans Neon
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
// ROUTE 5: SUPPRIMER ANCIENNES DONNÉES (> 30 jours)
// ============================================
app.delete('/api/sensors/cleanup', async (req, res) => {
  try {
    const result = await pool.query(
      `DELETE FROM sensor_readings 
       WHERE created_at < NOW() - INTERVAL '30 days'`
    );

    res.json({
      success: true,
      deleted: result.rowCount
    });

  } catch (error) {
    console.error('❌ Erreur cleanup:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTE TEST: Vérifier que le serveur marche
// ============================================
app.get('/', (req, res) => {
  res.json({
    message: '🌱 API Irrigation ESP32 - En ligne !',
    version: '1.0.0',
    endpoints: {
      'POST /api/sensors': 'Envoyer données capteurs',
      'GET /api/sensors': 'Lire toutes les données',
      'GET /api/sensors/latest': 'Dernière mesure',
      'GET /api/sensors/stats': 'Statistiques 24h',
      'DELETE /api/sensors/cleanup': 'Nettoyer anciennes données'
    }
  });
});

// ============================================
// DÉMARRAGE DU SERVEUR
// ============================================
app.listen(PORT, () => {
  console.log('');
  console.log('🚀 Serveur démarré !');
  console.log(`📡 URL locale: http://localhost:${PORT}`);
  console.log(`🌐 Test: http://localhost:${PORT}/`);
  console.log('');
});