const bcrypt = require('bcryptjs');
const { query, pool } = require('../config/database');
require('dotenv').config();

async function createAdmin(username, password) {
  if (!username || !password) {
    console.error('Usage: node scripts/create-admin.js <username> <password>');
    return;
  }

  try {
    // Vérifier si l'admin existe déjà
    const existingAdmin = await query('SELECT * FROM admins WHERE username = ?', [username]);
    if (existingAdmin.length > 0) {
      console.error(`L'administrateur "${username}" existe déjà.`);
      return;
    }

    // Hasher le mot de passe
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // Insérer le nouvel admin avec le rôle "operator"
    const result = await query(
      'INSERT INTO admins (username, password_hash, role, is_active) VALUES (?, ?, ?, ?)',
      [username, passwordHash, 'operator', true]
    );

    if (result.affectedRows === 1) {
      console.log(`✅ Administrateur "${username}" créé avec succès !`);
    } else {
      console.error('❌ Erreur lors de la création de l\'administrateur.');
    }
  } catch (error) {
    console.error('❌ Erreur lors de l\'exécution du script:', error.message);
  } finally {
    // Fermer la connexion à la base de données
    pool.end();
  }
}

// Récupérer les arguments de la ligne de commande
const [,, username, password] = process.argv;

createAdmin(username, password);