const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { query } = require('../config/database');
const User = require('../models/User');
const Package = require('../models/Package');
const Payment = require('../models/Payment');
const mikrotik = require('../config/mikrotik');

// Middleware d'authentification admin
const requireAuth = async (req, res, next) => {
  try {
    if (!req.session.adminId) {
      return res.redirect('/admin/login');
    }
    
    const admin = await query('SELECT * FROM admins WHERE id = ? AND is_active = TRUE', [req.session.adminId]);
    
    if (admin.length === 0) {
      req.session.destroy();
      return res.redirect('/admin/login');
    }
    
    req.admin = admin[0];
    next();
  } catch (error) {
    console.error('Erreur authentification admin:', error);
    res.redirect('/admin/login');
  }
};

// Page de connexion admin
router.get('/login', (req, res) => {
  if (req.session.adminId) {
    return res.redirect('/admin');
  }
  
  res.render('admin/login', {
    title: 'Connexion Administration',
    error: req.query.error
  });
});

// Traitement de la connexion admin
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    
    const admin = await query(
      'SELECT * FROM admins WHERE username = ? AND is_active = TRUE',
      [username]
    );
    
    if (admin.length === 0) {
      return res.redirect('/admin/login?error=invalid_credentials');
    }
    
    const isValidPassword = await bcrypt.compare(password, admin[0].password_hash);
    
    if (!isValidPassword) {
      return res.redirect('/admin/login?error=invalid_credentials');
    }
    
    // Mettre à jour la dernière connexion
    await query(
      'UPDATE admins SET last_login = NOW() WHERE id = ?',
      [admin[0].id]
    );
    
    req.session.adminId = admin[0].id;
    req.session.adminRole = admin[0].role;
    
    res.redirect('/admin');
  } catch (error) {
    console.error('Erreur connexion admin:', error);
    res.redirect('/admin/login?error=server_error');
  }
});

// Déconnexion admin
router.get('/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/admin/login');
});

// Tableau de bord principal
router.get('/', requireAuth, async (req, res) => {
  try {
    // Statistiques générales
    const userStats = await User.getStats();
    const paymentStats = await Payment.getStats();
    const packageStats = await Package.getStats();
    
    // Utilisateurs actifs
    const activeUsers = await User.getActiveUsers();
    
    // Paiements récents
    const recentPayments = await Payment.findByStatus('completed', 10);
    
    // Forfaits populaires
    const popularPackages = await Package.getPopularPackages(5);
    
    // Statistiques Mikrotik
    let mikrotikStats = null;
    try {
      const mikrotikSessions = await mikrotik.getActiveSessions();
      mikrotikStats = {
        connected: true,
        activeSessions: mikrotikSessions.length
      };
    } catch (error) {
      mikrotikStats = {
        connected: false,
        error: error.message
      };
    }
    
    res.render('admin/dashboard', {
      title: 'Tableau de bord',
      admin: req.admin,
      stats: {
        users: userStats,
        payments: paymentStats,
        packages: packageStats
      },
      activeUsers: activeUsers,
      recentPayments: recentPayments,
      popularPackages: popularPackages,
      mikrotikStats: mikrotikStats
    });
  } catch (error) {
    console.error('Erreur tableau de bord:', error);
    res.render('admin/error', {
      title: 'Erreur',
      message: 'Erreur lors du chargement du tableau de bord'
    });
  }
});

// Gestion des utilisateurs
router.get('/users', requireAuth, async (req, res) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    
    let whereClause = '1=1';
    let params = [];
    
    if (status) {
      whereClause += ' AND status = ?';
      params.push(status);
    }
    
    const offset = (page - 1) * limit;
    
    const users = await query(`
      SELECT 
        u.*,
        COUNT(s.id) as active_sessions_count,
        COUNT(p.id) as total_payments,
        SUM(CASE WHEN p.payment_status = 'completed' THEN p.amount ELSE 0 END) as total_spent
      FROM users u
      LEFT JOIN active_sessions s ON u.id = s.user_id AND s.is_active = TRUE
      LEFT JOIN payments p ON u.id = p.user_id
      WHERE ${whereClause}
      GROUP BY u.id
      ORDER BY u.created_at DESC
      LIMIT ? OFFSET ?
    `, [...params, parseInt(limit), parseInt(offset)]);
    
    const totalUsers = await query(`SELECT COUNT(*) as count FROM users WHERE ${whereClause}`, params);
    
    res.render('admin/users', {
      title: 'Gestion des utilisateurs',
      admin: req.admin,
      users: users,
      currentPage: parseInt(page),
      totalPages: Math.ceil(totalUsers[0].count / limit),
      currentStatus: status
    });
  } catch (error) {
    console.error('Erreur gestion utilisateurs:', error);
    res.render('admin/error', {
      title: 'Erreur',
      message: 'Erreur lors du chargement des utilisateurs'
    });
  }
});

// Détails d'un utilisateur
router.get('/users/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    
    const user = await User.findById(id);
    if (!user) {
      return res.render('admin/error', {
        title: 'Erreur',
        message: 'Utilisateur non trouvé'
      });
    }
    
    const activeSessions = await user.getActiveSessions();
    const paymentHistory = await user.getPaymentHistory();
    
    res.render('admin/user-details', {
      title: `Utilisateur: ${user.username}`,
      admin: req.admin,
      user: user,
      activeSessions: activeSessions,
      paymentHistory: paymentHistory
    });
  } catch (error) {
    console.error('Erreur détails utilisateur:', error);
    res.render('admin/error', {
      title: 'Erreur',
      message: 'Erreur lors du chargement des détails de l\'utilisateur'
    });
  }
});

// Actions sur les utilisateurs
router.post('/users/:id/action', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { action, reason } = req.body;
    
    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Utilisateur non trouvé' });
    }
    
    switch (action) {
      case 'disconnect':
        await user.setStatus('expired');
        await query('UPDATE active_sessions SET is_active = FALSE WHERE user_id = ?', [id]);
        break;
        
      case 'block':
        await user.setStatus('blocked');
        await query('UPDATE active_sessions SET is_active = FALSE WHERE user_id = ?', [id]);
        await query(
          'INSERT INTO system_logs (level, message, user_id) VALUES ("warning", ?, ?)',
          [`Utilisateur bloqué: ${reason || 'Aucune raison spécifiée'}`, id]
        );
        break;
        
      case 'unblock':
        await user.setStatus('active');
        break;
        
      default:
        return res.status(400).json({ success: false, message: 'Action non valide' });
    }
    
    res.json({ success: true, message: 'Action effectuée avec succès' });
  } catch (error) {
    console.error('Erreur action utilisateur:', error);
    res.status(500).json({ success: false, message: 'Erreur serveur' });
  }
});

// Gestion des forfaits
router.get('/packages', requireAuth, async (req, res) => {
  try {
    const packages = await Package.findAll();
    
    res.render('admin/packages', {
      title: 'Gestion des forfaits',
      admin: req.admin,
      packages: packages
    });
  } catch (error) {
    console.error('Erreur gestion forfaits:', error);
    res.render('admin/error', {
      title: 'Erreur',
      message: 'Erreur lors du chargement des forfaits'
    });
  }
});

// Créer un nouveau forfait
router.post('/packages', requireAuth, async (req, res) => {
  try {
    const { name, durationHours, priceFcfa, description, isActive } = req.body;
    
    const validation = Package.validatePackageData({
      name,
      durationHours: parseInt(durationHours),
      priceFcfa: parseFloat(priceFcfa)
    });
    
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        errors: validation.errors
      });
    }
    
    const packageId = await Package.create({
      name,
      durationHours: parseInt(durationHours),
      priceFcfa: parseFloat(priceFcfa),
      description,
      isActive: isActive === 'true'
    });
    
    res.json({ success: true, packageId: packageId });
  } catch (error) {
    console.error('Erreur création forfait:', error);
    res.status(500).json({ success: false, message: 'Erreur serveur' });
  }
});

// Modifier un forfait
router.put('/packages/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, durationHours, priceFcfa, description, isActive } = req.body;
    
    const packageData = await Package.findById(id);
    if (!packageData) {
      return res.status(404).json({ success: false, message: 'Forfait non trouvé' });
    }
    
    const validation = Package.validatePackageData({
      name,
      durationHours: parseInt(durationHours),
      priceFcfa: parseFloat(priceFcfa)
    });
    
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        errors: validation.errors
      });
    }
    
    await packageData.update({
      name,
      durationHours: parseInt(durationHours),
      priceFcfa: parseFloat(priceFcfa),
      description,
      isActive: isActive === 'true'
    });
    
    res.json({ success: true });
  } catch (error) {
    console.error('Erreur modification forfait:', error);
    res.status(500).json({ success: false, message: 'Erreur serveur' });
  }
});

// Supprimer un forfait
router.delete('/packages/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    
    const packageData = await Package.findById(id);
    if (!packageData) {
      return res.status(404).json({ success: false, message: 'Forfait non trouvé' });
    }
    
    await packageData.delete();
    
    res.json({ success: true });
  } catch (error) {
    console.error('Erreur suppression forfait:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Gestion des paiements
router.get('/payments', requireAuth, async (req, res) => {
  try {
    const { status, method, page = 1, limit = 20 } = req.query;
    
    let whereClause = '1=1';
    let params = [];
    
    if (status) {
      whereClause += ' AND p.payment_status = ?';
      params.push(status);
    }
    
    if (method) {
      whereClause += ' AND p.payment_method = ?';
      params.push(method);
    }
    
    const offset = (page - 1) * limit;
    
    const payments = await query(`
      SELECT 
        p.*,
        pk.name as package_name,
        pk.duration_hours,
        u.username,
        u.phone_number,
        u.mac_address
      FROM payments p
      JOIN packages pk ON p.package_id = pk.id
      JOIN users u ON p.user_id = u.id
      WHERE ${whereClause}
      ORDER BY p.created_at DESC
      LIMIT ? OFFSET ?
    `, [...params, parseInt(limit), parseInt(offset)]);
    
    const totalPayments = await query(`SELECT COUNT(*) as count FROM payments p WHERE ${whereClause}`, params);
    
    res.render('admin/payments', {
      title: 'Gestion des paiements',
      admin: req.admin,
      payments: payments,
      currentPage: parseInt(page),
      totalPages: Math.ceil(totalPayments[0].count / limit),
      currentStatus: status,
      currentMethod: method
    });
  } catch (error) {
    console.error('Erreur gestion paiements:', error);
    res.render('admin/error', {
      title: 'Erreur',
      message: 'Erreur lors du chargement des paiements'
    });
  }
});

// Statistiques Mikrotik
router.get('/mikrotik', requireAuth, async (req, res) => {
  try {
    const mikrotikUsers = await mikrotik.getHotspotUsers();
    const mikrotikSessions = await mikrotik.getActiveSessions();
    const connectionStatus = await mikrotik.testConnection();
    
    res.render('admin/mikrotik', {
      title: 'Gestion Mikrotik',
      admin: req.admin,
      mikrotikUsers: mikrotikUsers,
      mikrotikSessions: mikrotikSessions,
      connectionStatus: connectionStatus
    });
  } catch (error) {
    console.error('Erreur gestion Mikrotik:', error);
    res.render('admin/error', {
      title: 'Erreur',
      message: 'Erreur lors du chargement des informations Mikrotik'
    });
  }
});

// Synchroniser avec Mikrotik
router.post('/mikrotik/sync', requireAuth, async (req, res) => {
  try {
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
    
    const syncResults = [];
    
    for (const session of activeSessions) {
      try {
        const username = `kiz_${session.mac_address.replace(/:/g, '')}`;
        const password = Math.random().toString(36).substring(2, 15);
        
        await mikrotik.addHotspotUser(session.mac_address, username, password, 'default');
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
      message: 'Erreur lors de la synchronisation'
    });
  }
});

// Logs système
router.get('/logs', requireAuth, async (req, res) => {
  try {
    const { level, page = 1, limit = 50 } = req.query;
    
    let whereClause = '1=1';
    let params = [];
    
    if (level) {
      whereClause += ' AND level = ?';
      params.push(level);
    }
    
    const offset = (page - 1) * limit;
    
    const logs = await query(`
      SELECT 
        l.*,
        u.username
      FROM system_logs l
      LEFT JOIN users u ON l.user_id = u.id
      WHERE ${whereClause}
      ORDER BY l.created_at DESC
      LIMIT ? OFFSET ?
    `, [...params, parseInt(limit), parseInt(offset)]);
    
    const totalLogs = await query(`SELECT COUNT(*) as count FROM system_logs WHERE ${whereClause}`, params);
    
    res.render('admin/logs', {
      title: 'Logs système',
      admin: req.admin,
      logs: logs,
      currentPage: parseInt(page),
      totalPages: Math.ceil(totalLogs[0].count / limit),
      currentLevel: level
    });
  } catch (error) {
    console.error('Erreur logs système:', error);
    res.render('admin/error', {
      title: 'Erreur',
      message: 'Erreur lors du chargement des logs'
    });
  }
});

// Statistiques détaillées
router.get('/statistics', requireAuth, async (req, res) => {
  try {
    const { period = 'week' } = req.query;
    
    const userStats = await User.getStats();
    const paymentStats = await Payment.getStats(period);
    const packageStats = await Package.getStats(period);
    const paymentMethodStats = await Payment.getStatsByMethod(period);
    const revenueByDay = await Payment.getRevenueByDay(30);
    
    res.render('admin/statistics', {
      title: 'Statistiques détaillées',
      admin: req.admin,
      period: period,
      stats: {
        users: userStats,
        payments: paymentStats,
        packages: packageStats,
        paymentMethods: paymentMethodStats,
        revenueByDay: revenueByDay
      }
    });
  } catch (error) {
    console.error('Erreur statistiques:', error);
    res.render('admin/error', {
      title: 'Erreur',
      message: 'Erreur lors du chargement des statistiques'
    });
  }
});

module.exports = router;
