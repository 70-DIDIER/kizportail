const express = require('express');
const router = express.Router();
const { query } = require('../config/database');
const mikrotik = require('../config/mikrotik');
const moment = require('moment');

// Route pour obtenir les statistiques générales
router.get('/stats', async (req, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    
    // Statistiques des utilisateurs
    const userStats = await query(`
      SELECT 
        COUNT(*) as total_users,
        COUNT(CASE WHEN status = 'active' THEN 1 END) as active_users,
        COUNT(CASE WHEN status = 'expired' THEN 1 END) as expired_users,
        COUNT(CASE WHEN status = 'blocked' THEN 1 END) as blocked_users
      FROM users 
      WHERE DATE(created_at) = ?
    `, [today]);
    
    // Statistiques des paiements
    const paymentStats = await query(`
      SELECT 
        COUNT(*) as total_payments,
        SUM(amount) as total_revenue,
        COUNT(CASE WHEN payment_status = 'completed' THEN 1 END) as completed_payments
      FROM payments 
      WHERE DATE(created_at) = ?
    `, [today]);
    
    // Statistiques des sessions actives
    const sessionStats = await query(`
      SELECT 
        COUNT(*) as active_sessions,
        SUM(data_used_mb) as total_data_used
      FROM active_sessions 
      WHERE is_active = TRUE
    `);
    
    // Statistiques des forfaits les plus populaires
    const popularPackages = await query(`
      SELECT 
        p.name,
        p.duration_hours,
        p.price_fcfa,
        COUNT(pay.id) as purchase_count,
        SUM(pay.amount) as total_revenue
      FROM packages p
      LEFT JOIN payments pay ON p.id = pay.package_id AND pay.payment_status = 'completed'
      WHERE DATE(pay.created_at) = ?
      GROUP BY p.id
      ORDER BY purchase_count DESC
      LIMIT 5
    `, [today]);
    
    res.json({
      success: true,
      data: {
        users: userStats[0],
        payments: paymentStats[0],
        sessions: sessionStats[0],
        popularPackages: popularPackages
      }
    });
  } catch (error) {
    console.error('Erreur récupération statistiques:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la récupération des statistiques'
    });
  }
});

// Route pour obtenir la liste des utilisateurs actifs
router.get('/users/active', async (req, res) => {
  try {
    const activeUsers = await query(`
      SELECT 
        u.id,
        u.username,
        u.phone_number,
        u.mac_address,
        u.ip_address,
        u.last_activity,
        p.name as package_name,
        p.duration_hours,
        s.end_time,
        s.data_used_mb
      FROM users u
      JOIN active_sessions s ON u.id = s.user_id
      JOIN packages p ON s.package_id = p.id
      WHERE u.status = 'active' AND s.is_active = TRUE
      ORDER BY u.last_activity DESC
    `);
    
    res.json({
      success: true,
      users: activeUsers
    });
  } catch (error) {
    console.error('Erreur récupération utilisateurs actifs:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la récupération des utilisateurs actifs'
    });
  }
});

// Route pour déconnecter un utilisateur
router.post('/users/:userId/disconnect', async (req, res) => {
  try {
    const { userId } = req.params;
    
    // Récupérer les informations de l'utilisateur
    const user = await query(
      'SELECT * FROM users WHERE id = ?',
      [userId]
    );
    
    if (user.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Utilisateur non trouvé'
      });
    }
    
    // Mettre à jour le statut de l'utilisateur
    await query(
      'UPDATE users SET status = "expired" WHERE id = ?',
      [userId]
    );
    
    // Désactiver la session active
    await query(
      'UPDATE active_sessions SET is_active = FALSE WHERE user_id = ? AND is_active = TRUE',
      [userId]
    );
    
    // Déconnecter l'utilisateur du Mikrotik
    try {
      await mikrotik.disconnectUser(user[0].mac_address);
    } catch (mikrotikError) {
      console.error('Erreur déconnexion Mikrotik:', mikrotikError);
    }
    
    res.json({
      success: true,
      message: 'Utilisateur déconnecté avec succès'
    });
  } catch (error) {
    console.error('Erreur déconnexion utilisateur:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la déconnexion de l\'utilisateur'
    });
  }
});

// Route pour bloquer un utilisateur
router.post('/users/:userId/block', async (req, res) => {
  try {
    const { userId } = req.params;
    const { reason } = req.body;
    
    // Mettre à jour le statut de l'utilisateur
    await query(
      'UPDATE users SET status = "blocked" WHERE id = ?',
      [userId]
    );
    
    // Désactiver la session active
    await query(
      'UPDATE active_sessions SET is_active = FALSE WHERE user_id = ? AND is_active = TRUE',
      [userId]
    );
    
    // Enregistrer le log
    await query(
      'INSERT INTO system_logs (level, message, user_id) VALUES ("warning", ?, ?)',
      [`Utilisateur bloqué: ${reason || 'Aucune raison spécifiée'}`, userId]
    );
    
    res.json({
      success: true,
      message: 'Utilisateur bloqué avec succès'
    });
  } catch (error) {
    console.error('Erreur blocage utilisateur:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors du blocage de l\'utilisateur'
    });
  }
});

// Route pour obtenir les sessions Mikrotik actives
router.get('/mikrotik/sessions', async (req, res) => {
  try {
    const sessions = await mikrotik.getActiveSessions();
    
    res.json({
      success: true,
      sessions: sessions
    });
  } catch (error) {
    console.error('Erreur récupération sessions Mikrotik:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la récupération des sessions Mikrotik'
    });
  }
});

// Route pour obtenir les utilisateurs hotspot Mikrotik
router.get('/mikrotik/users', async (req, res) => {
  try {
    const users = await mikrotik.getHotspotUsers();
    
    res.json({
      success: true,
      users: users
    });
  } catch (error) {
    console.error('Erreur récupération utilisateurs Mikrotik:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la récupération des utilisateurs Mikrotik'
    });
  }
});

// Route pour tester la connexion Mikrotik
router.get('/mikrotik/test', async (req, res) => {
  try {
    const isConnected = await mikrotik.testConnection();
    
    res.json({
      success: true,
      connected: isConnected,
      message: isConnected ? 'Connexion Mikrotik OK' : 'Connexion Mikrotik échouée'
    });
  } catch (error) {
    console.error('Erreur test connexion Mikrotik:', error);
    res.status(500).json({
      success: false,
      connected: false,
      message: 'Erreur lors du test de connexion Mikrotik'
    });
  }
});

// Route pour synchroniser les données avec Mikrotik
router.post('/mikrotik/sync', async (req, res) => {
  try {
    // Récupérer les sessions actives de la base de données
    const activeSessions = await query(`
      SELECT 
        u.mac_address,
        u.username,
        p.duration_hours,
        s.end_time
      FROM active_sessions s
      JOIN users u ON s.user_id = u.id
      JOIN packages p ON s.package_id = p.id
      WHERE s.is_active = TRUE AND s.end_time > NOW()
    `);
    
    // Synchroniser avec Mikrotik
    const syncResults = [];
    
    for (const session of activeSessions) {
      try {
        const username = `kiz_${session.mac_address.replace(/:/g, '')}`;
        const password = Math.random().toString(36).substring(2, 15);
        
        // Créer un profil temporaire si nécessaire
        const profileName = `temp_${session.duration_hours}h`;
        
        // Ajouter l'utilisateur au hotspot
        await mikrotik.addHotspotUser(session.mac_address, username, password, profileName);
        await mikrotik.enableHotspotUser(username);
        
        syncResults.push({
          mac: session.mac_address,
          username: username,
          status: 'synced'
        });
      } catch (error) {
        syncResults.push({
          mac: session.mac_address,
          status: 'error',
          error: error.message
        });
      }
    }
    
    res.json({
      success: true,
      message: 'Synchronisation terminée',
      results: syncResults
    });
  } catch (error) {
    console.error('Erreur synchronisation Mikrotik:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la synchronisation avec Mikrotik'
    });
  }
});

// Route pour obtenir les logs système
router.get('/logs', async (req, res) => {
  try {
    const { level, limit = 100, offset = 0 } = req.query;
    
    let queryStr = 'SELECT * FROM system_logs';
    let params = [];
    
    if (level) {
      queryStr += ' WHERE level = ?';
      params.push(level);
    }
    
    queryStr += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(parseInt(limit), parseInt(offset));
    
    const logs = await query(queryStr, params);
    
    res.json({
      success: true,
      logs: logs
    });
  } catch (error) {
    console.error('Erreur récupération logs:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la récupération des logs'
    });
  }
});

// Route pour nettoyer les sessions expirées
router.post('/cleanup/expired-sessions', async (req, res) => {
  try {
    const now = new Date();
    
    // Marquer les sessions expirées comme inactives
    const expiredSessions = await query(
      'UPDATE active_sessions SET is_active = FALSE WHERE end_time < ? AND is_active = TRUE',
      [now]
    );
    
    // Marquer les utilisateurs avec sessions expirées comme expirés
    await query(`
      UPDATE users u 
      SET status = 'expired' 
      WHERE u.id IN (
        SELECT DISTINCT user_id 
        FROM active_sessions 
        WHERE end_time < ? AND is_active = FALSE
      ) AND u.status = 'active'
    `, [now]);
    
    // Supprimer les anciens logs (plus de 30 jours)
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    await query(
      'DELETE FROM system_logs WHERE created_at < ?',
      [thirtyDaysAgo]
    );
    
    res.json({
      success: true,
      message: 'Nettoyage terminé',
      expiredSessions: expiredSessions.affectedRows
    });
  } catch (error) {
    console.error('Erreur nettoyage sessions:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors du nettoyage des sessions expirées'
    });
  }
});

// Route pour obtenir les statistiques de données utilisées
router.get('/data-usage', async (req, res) => {
  try {
    const { period = 'today' } = req.query;
    
    let dateFilter = '';
    let params = [];
    
    switch (period) {
      case 'today':
        dateFilter = 'DATE(created_at) = CURDATE()';
        break;
      case 'week':
        dateFilter = 'created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)';
        break;
      case 'month':
        dateFilter = 'created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)';
        break;
      default:
        dateFilter = 'DATE(created_at) = CURDATE()';
    }
    
    const dataUsage = await query(`
      SELECT 
        DATE(created_at) as date,
        SUM(data_used_mb) as total_data_mb,
        COUNT(*) as total_sessions,
        AVG(data_used_mb) as avg_data_per_session
      FROM active_sessions 
      WHERE ${dateFilter}
      GROUP BY DATE(created_at)
      ORDER BY date DESC
    `, params);
    
    res.json({
      success: true,
      dataUsage: dataUsage
    });
  } catch (error) {
    console.error('Erreur récupération usage données:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la récupération des statistiques d\'usage des données'
    });
  }
});

module.exports = router;
