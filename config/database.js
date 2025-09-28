const mysql = require('mysql2');
require('dotenv').config();

// Configuration de la connexion à la base de données
const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 3308,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'kizportail',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  acquireTimeout: 60000,
  timeout: 60000,
  reconnect: true
};

// Création du pool de connexions
const pool = mysql.createPool(dbConfig);

// Fonction pour tester la connexion
const testConnection = async () => {
  try {
    const connection = await pool.promise().getConnection();
    console.log('✅ Connexion à la base de données réussie');
    connection.release();
    return true;
  } catch (error) {
    console.error('❌ Erreur de connexion à la base de données:', error.message);
    return false;
  }
};

// Fonction pour exécuter des requêtes
const query = async (sql, params = []) => {
  try {
    const [results] = await pool.promise().execute(sql, params);
    return results;
  } catch (error) {
    console.error('Erreur SQL:', error.message);
    throw error;
  }
};

// Fonction pour obtenir une connexion
const getConnection = async () => {
  try {
    return await pool.promise().getConnection();
  } catch (error) {
    console.error('Erreur lors de l\'obtention de la connexion:', error.message);
    throw error;
  }
};

// Fonction pour fermer le pool
const closePool = () => {
  pool.end((err) => {
    if (err) {
      console.error('Erreur lors de la fermeture du pool:', err.message);
    } else {
      console.log('Pool de connexions fermé');
    }
  });
};

module.exports = {
  pool,
  query,
  getConnection,
  testConnection,
  closePool
};
