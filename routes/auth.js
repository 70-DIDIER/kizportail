const express = require('express');
const router = express.Router();
const { query } = require('../config/database');
const mikrotik = require('../config/mikrotik');
const moment = require('moment');

// Route principale du portail captif
router.get('/', async (req, res) => {
  try {
    // Récupérer l'adresse MAC du client (si disponible)
    const clientMac = req.headers['x-mac-address'] || req.query.mac || 'unknown';
    const clientIP = req.ip || req.connection.remoteAddress;
    
    // Vérifier si l'utilisateur a déjà une session active
    const activeUser = await query(
      'SELECT * FROM users WHERE mac_address = ? AND status = "active"',
      [clientMac]
    );

    if (activeUser.length > 0) {
      // Vérifier si la session n'a pas expiré
      const user = activeUser[0];
      const now = new Date();
      const lastActivity = new Date(user.last_activity);
      
      // Si l'utilisateur est actif depuis moins de 24h, le rediriger vers Internet
      if (now - lastActivity < 24 * 60 * 60 * 1000) {
        return res.render('already-connected', {
          title: 'Déjà connecté',
          user: user,
          hotspotName: process.env.HOTSPOT_NAME || 'Connexion_kiznet'
        });
      }
    }

    // Afficher la page de connexion
    res.render('captive-portal', {
      title: 'Connexion KizNet',
      hotspotName: process.env.HOTSPOT_NAME || 'Connexion_kiznet',
      clientMac: clientMac,
      clientIP: clientIP
    });
  } catch (error) {
    console.error('Erreur portail captif:', error);
    res.render('error', {
      title: 'Erreur',
      message: 'Une erreur s\'est produite lors du chargement de la page'
    });
  }
});

// Route pour afficher les forfaits disponibles
router.get('/packages', async (req, res) => {
  try {
    const packages = await query('SELECT * FROM packages WHERE is_active = TRUE ORDER BY duration_hours ASC');
    
    res.render('packages', {
      title: 'Choisir un forfait',
      packages: packages,
      hotspotName: process.env.HOTSPOT_NAME || 'Connexion_kiznet'
    });
  } catch (error) {
    console.error('Erreur récupération forfaits:', error);
    res.render('error', {
      title: 'Erreur',
      message: 'Impossible de charger les forfaits disponibles'
    });
  }
});

// Route pour traiter la sélection d'un forfait
router.post('/select-package', async (req, res) => {
  try {
    const { packageId, phoneNumber, username } = req.body;
    const clientMac = req.headers['x-mac-address'] || req.query.mac || 'unknown';
    const clientIP = req.ip || req.connection.remoteAddress;

    // Vérifier que le forfait existe
    const packageData = await query('SELECT * FROM packages WHERE id = ? AND is_active = TRUE', [packageId]);
    
    if (packageData.length === 0) {
      return res.render('error', {
        title: 'Erreur',
        message: 'Forfait non trouvé ou non disponible'
      });
    }

    const selectedPackage = packageData[0];

    // Créer ou mettre à jour l'utilisateur
    let userId;
    const existingUser = await query('SELECT id FROM users WHERE mac_address = ?', [clientMac]);
    
    if (existingUser.length > 0) {
      userId = existingUser[0].id;
      // Mettre à jour les informations de l'utilisateur
      await query(
        'UPDATE users SET username = ?, phone_number = ?, ip_address = ?, last_activity = NOW() WHERE id = ?',
        [username, phoneNumber, clientIP, userId]
      );
    } else {
      // Créer un nouvel utilisateur
      const result = await query(
        'INSERT INTO users (mac_address, ip_address, username, phone_number, device_info) VALUES (?, ?, ?, ?, ?)',
        [clientMac, clientIP, username, phoneNumber, req.headers['user-agent'] || '']
      );
      userId = result.insertId;
    }

    // Stocker les informations en session pour le paiement
    req.session.userId = userId;
    req.session.packageId = packageId;
    req.session.clientMac = clientMac;
    req.session.clientIP = clientIP;

    // Rediriger vers la page de paiement
    res.render('payment', {
      title: 'Paiement',
      package: selectedPackage,
      user: { username, phoneNumber },
      hotspotName: process.env.HOTSPOT_NAME || 'Connexion_kiznet'
    });
  } catch (error) {
    console.error('Erreur sélection forfait:', error);
    res.render('error', {
      title: 'Erreur',
      message: 'Une erreur s\'est produite lors de la sélection du forfait'
    });
  }
});

// Route pour traiter le paiement
router.post('/process-payment', async (req, res) => {
  try {
    const { paymentMethod, transactionId } = req.body;
    const userId = req.session.userId;
    const packageId = req.session.packageId;
    const clientMac = req.session.clientMac;

    if (!userId || !packageId || !clientMac) {
      return res.render('error', {
        title: 'Erreur',
        message: 'Session expirée. Veuillez recommencer.'
      });
    }

    // Récupérer les informations du forfait
    const packageData = await query('SELECT * FROM packages WHERE id = ?', [packageId]);
    const selectedPackage = packageData[0];

    // Calculer l'heure d'expiration
    const expiryTime = moment().add(selectedPackage.duration_hours, 'hours').toDate();

    // Créer l'enregistrement de paiement
    const paymentResult = await query(
      'INSERT INTO payments (user_id, package_id, amount, payment_method, transaction_id, payment_status, expiry_time) VALUES (?, ?, ?, ?, ?, "completed", ?)',
      [userId, packageId, selectedPackage.price_fcfa, paymentMethod, transactionId, expiryTime]
    );

    // Mettre à jour le statut de l'utilisateur
    await query(
      'UPDATE users SET status = "active", last_activity = NOW() WHERE id = ?',
      [userId]
    );

    // Créer une session active
    await query(
      'INSERT INTO active_sessions (user_id, mac_address, ip_address, package_id, end_time) VALUES (?, ?, ?, ?, ?)',
      [userId, clientMac, req.session.clientIP, packageId, expiryTime]
    );

    // Configurer l'accès Mikrotik
    try {
      const username = `kiz_${userId}_${Date.now()}`;
      const password = Math.random().toString(36).substring(2, 15);
      
      // Créer un profil temporaire si nécessaire
      const profileName = `temp_${selectedPackage.duration_hours}h`;
      
      // Ajouter l'utilisateur au hotspot Mikrotik
      await mikrotik.addHotspotUser(clientMac, username, password, profileName);
      
      // Activer l'utilisateur
      await mikrotik.enableHotspotUser(username);
      
      console.log(`✅ Accès Internet activé pour ${clientMac} jusqu'à ${expiryTime}`);
    } catch (mikrotikError) {
      console.error('Erreur configuration Mikrotik:', mikrotikError);
      // Continuer même si Mikrotik échoue
    }

    // Nettoyer la session
    req.session.destroy();

    // Afficher la page de succès
    res.render('payment-success', {
      title: 'Paiement réussi',
      package: selectedPackage,
      expiryTime: expiryTime,
      hotspotName: process.env.HOTSPOT_NAME || 'Connexion_kiznet'
    });
  } catch (error) {
    console.error('Erreur traitement paiement:', error);
    res.render('error', {
      title: 'Erreur',
      message: 'Une erreur s\'est produite lors du traitement du paiement'
    });
  }
});

// Route pour vérifier le statut de connexion
router.get('/status', async (req, res) => {
  try {
    const clientMac = req.headers['x-mac-address'] || req.query.mac || 'unknown';
    
    const activeUser = await query(
      'SELECT u.*, p.name as package_name, p.duration_hours, s.end_time FROM users u ' +
      'LEFT JOIN active_sessions s ON u.id = s.user_id AND s.is_active = TRUE ' +
      'LEFT JOIN packages p ON s.package_id = p.id ' +
      'WHERE u.mac_address = ? AND u.status = "active"',
      [clientMac]
    );

    if (activeUser.length > 0) {
      const user = activeUser[0];
      const now = new Date();
      const endTime = new Date(user.end_time);
      
      if (endTime > now) {
        res.json({
          status: 'connected',
          user: user,
          timeRemaining: Math.max(0, endTime - now)
        });
      } else {
        // Session expirée
        await query('UPDATE users SET status = "expired" WHERE id = ?', [user.id]);
        await query('UPDATE active_sessions SET is_active = FALSE WHERE user_id = ?', [user.id]);
        
        res.json({
          status: 'expired',
          message: 'Votre session a expiré'
        });
      }
    } else {
      res.json({
        status: 'disconnected',
        message: 'Aucune session active'
      });
    }
  } catch (error) {
    console.error('Erreur vérification statut:', error);
    res.status(500).json({
      status: 'error',
      message: 'Erreur serveur'
    });
  }
});

module.exports = router;
