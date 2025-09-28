// scripts/debug-admin-table.js
const { query, pool } = require('../config/database');

async function describeAdmins() {
  console.log("Tentative de description de la table 'admins'...");
  try {
    const [results] = await pool.promise().query('DESCRIBE admins');
    console.log("✅ Succès ! Voici la structure de votre table `admins` :");
    console.table(results);
    console.log("\nMerci de copier tout ce tableau et de me le coller en réponse.");
  } catch (error) {
    console.error("❌ Erreur lors de la description de la table 'admins':", error.message);
  } finally {
    pool.end();
  }
}

describeAdmins();