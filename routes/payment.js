const express = require('express');
const router = express.Router();
const axios = require('axios');
const { query } = require('../config/database');
require('dotenv').config();

// Configuration des APIs Mobile Money
const mobileMoneyConfig = {
  orange: {
    apiKey: process.env.ORANGE_MONEY_API_KEY,
    baseURL: 'https://api.orange.com/orange-money-webpay',
    merchantId: process.env.ORANGE_MERCHANT_ID
  },
  mtn: {
    apiKey: process.env.MTN_MOMO_API_KEY,
    baseURL: 'https://sandbox.momodeveloper.mtn.com',
    subscriptionKey: process.env.MTN_SUBSCRIPTION_KEY
  },
  moov: {
    apiKey: process.env.MOOV_MONEY_API_KEY,
    baseURL: 'https://api.moov.ci',
    merchantId: process.env.MOOV_MERCHANT_ID
  }
};

// Route pour initier un paiement Orange Money
router.post('/orange-money', async (req, res) => {
  try {
    const { amount, phoneNumber, orderId } = req.body;
    
    if (!mobileMoneyConfig.orange.apiKey) {
      return res.status(500).json({
        success: false,
        message: 'Configuration Orange Money manquante'
      });
    }

    // Simulation d'un paiement Orange Money
    // En production, vous devrez utiliser l'API réelle d'Orange Money
    const paymentData = {
      amount: amount,
      currency: 'XOF',
      phoneNumber: phoneNumber,
      orderId: orderId,
      merchantId: mobileMoneyConfig.orange.merchantId,
      timestamp: new Date().toISOString()
    };

    // Simuler une réponse de paiement
    const mockResponse = {
      success: true,
      transactionId: `OM_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`,
      status: 'pending',
      message: 'Paiement initié avec succès'
    };

    // Enregistrer le paiement en base
    await query(
      'INSERT INTO payments (user_id, package_id, amount, payment_method, transaction_id, payment_status) VALUES (?, ?, ?, "orange_money", ?, "pending")',
      [req.session.userId, req.session.packageId, amount, mockResponse.transactionId]
    );

    res.json(mockResponse);
  } catch (error) {
    console.error('Erreur paiement Orange Money:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors du traitement du paiement Orange Money'
    });
  }
});

// Route pour initier un paiement MTN MoMo
router.post('/mtn-momo', async (req, res) => {
  try {
    const { amount, phoneNumber, orderId } = req.body;
    
    if (!mobileMoneyConfig.mtn.apiKey) {
      return res.status(500).json({
        success: false,
        message: 'Configuration MTN MoMo manquante'
      });
    }

    // Simulation d'un paiement MTN MoMo
    const paymentData = {
      amount: amount,
      currency: 'XOF',
      payer: {
        partyIdType: 'MSISDN',
        partyId: phoneNumber
      },
      externalId: orderId,
      payerMessage: `Paiement KizNet - ${amount} FCFA`,
      payeeNote: 'Accès Internet'
    };

    // Simuler une réponse de paiement
    const mockResponse = {
      success: true,
      transactionId: `MTN_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`,
      status: 'pending',
      message: 'Paiement MTN MoMo initié avec succès'
    };

    // Enregistrer le paiement en base
    await query(
      'INSERT INTO payments (user_id, package_id, amount, payment_method, transaction_id, payment_status) VALUES (?, ?, ?, "mtn_momo", ?, "pending")',
      [req.session.userId, req.session.packageId, amount, mockResponse.transactionId]
    );

    res.json(mockResponse);
  } catch (error) {
    console.error('Erreur paiement MTN MoMo:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors du traitement du paiement MTN MoMo'
    });
  }
});

// Route pour initier un paiement Moov Money
router.post('/moov-money', async (req, res) => {
  try {
    const { amount, phoneNumber, orderId } = req.body;
    
    if (!mobileMoneyConfig.moov.apiKey) {
      return res.status(500).json({
        success: false,
        message: 'Configuration Moov Money manquante'
      });
    }

    // Simulation d'un paiement Moov Money
    const paymentData = {
      amount: amount,
      currency: 'XOF',
      phoneNumber: phoneNumber,
      orderId: orderId,
      merchantId: mobileMoneyConfig.moov.merchantId,
      description: `Paiement KizNet - ${amount} FCFA`
    };

    // Simuler une réponse de paiement
    const mockResponse = {
      success: true,
      transactionId: `MOOV_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`,
      status: 'pending',
      message: 'Paiement Moov Money initié avec succès'
    };

    // Enregistrer le paiement en base
    await query(
      'INSERT INTO payments (user_id, package_id, amount, payment_method, transaction_id, payment_status) VALUES (?, ?, ?, "moov_money", ?, "pending")',
      [req.session.userId, req.session.packageId, amount, mockResponse.transactionId]
    );

    res.json(mockResponse);
  } catch (error) {
    console.error('Erreur paiement Moov Money:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors du traitement du paiement Moov Money'
    });
  }
});

// Route pour vérifier le statut d'un paiement
router.get('/status/:transactionId', async (req, res) => {
  try {
    const { transactionId } = req.params;
    
    const payment = await query(
      'SELECT * FROM payments WHERE transaction_id = ?',
      [transactionId]
    );

    if (payment.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Paiement non trouvé'
      });
    }

    const paymentData = payment[0];
    
    // Simuler la vérification du statut
    // En production, vous devrez interroger l'API du fournisseur Mobile Money
    let status = paymentData.payment_status;
    
    // Simuler une confirmation de paiement après quelques secondes
    if (status === 'pending' && Date.now() - new Date(paymentData.created_at).getTime() > 10000) {
      status = 'completed';
      
      // Mettre à jour le statut en base
      await query(
        'UPDATE payments SET payment_status = "completed", payment_time = NOW() WHERE transaction_id = ?',
        [transactionId]
      );
    }

    res.json({
      success: true,
      transactionId: transactionId,
      status: status,
      amount: paymentData.amount,
      paymentMethod: paymentData.payment_method,
      createdAt: paymentData.created_at
    });
  } catch (error) {
    console.error('Erreur vérification statut paiement:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la vérification du statut du paiement'
    });
  }
});

// Route pour traiter les webhooks de paiement
router.post('/webhook/:provider', async (req, res) => {
  try {
    const { provider } = req.params;
    const webhookData = req.body;
    
    console.log(`Webhook reçu de ${provider}:`, webhookData);
    
    // Traiter le webhook selon le fournisseur
    switch (provider) {
      case 'orange':
        await handleOrangeWebhook(webhookData);
        break;
      case 'mtn':
        await handleMTNWebhook(webhookData);
        break;
      case 'moov':
        await handleMoovWebhook(webhookData);
        break;
      default:
        return res.status(400).json({
          success: false,
          message: 'Fournisseur non supporté'
        });
    }
    
    res.json({
      success: true,
      message: 'Webhook traité avec succès'
    });
  } catch (error) {
    console.error('Erreur traitement webhook:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors du traitement du webhook'
    });
  }
});

// Fonction pour traiter les webhooks Orange Money
async function handleOrangeWebhook(webhookData) {
  const { transactionId, status, amount } = webhookData;
  
  if (status === 'completed') {
    await query(
      'UPDATE payments SET payment_status = "completed", payment_time = NOW() WHERE transaction_id = ?',
      [transactionId]
    );
    
    // Activer l'accès Internet
    await activateInternetAccess(transactionId);
  } else if (status === 'failed') {
    await query(
      'UPDATE payments SET payment_status = "failed" WHERE transaction_id = ?',
      [transactionId]
    );
  }
}

// Fonction pour traiter les webhooks MTN MoMo
async function handleMTNWebhook(webhookData) {
  const { transactionId, status, amount } = webhookData;
  
  if (status === 'SUCCESSFUL') {
    await query(
      'UPDATE payments SET payment_status = "completed", payment_time = NOW() WHERE transaction_id = ?',
      [transactionId]
    );
    
    // Activer l'accès Internet
    await activateInternetAccess(transactionId);
  } else if (status === 'FAILED') {
    await query(
      'UPDATE payments SET payment_status = "failed" WHERE transaction_id = ?',
      [transactionId]
    );
  }
}

// Fonction pour traiter les webhooks Moov Money
async function handleMoovWebhook(webhookData) {
  const { transactionId, status, amount } = webhookData;
  
  if (status === 'completed') {
    await query(
      'UPDATE payments SET payment_status = "completed", payment_time = NOW() WHERE transaction_id = ?',
      [transactionId]
    );
    
    // Activer l'accès Internet
    await activateInternetAccess(transactionId);
  } else if (status === 'failed') {
    await query(
      'UPDATE payments SET payment_status = "failed" WHERE transaction_id = ?',
      [transactionId]
    );
  }
}

// Fonction pour activer l'accès Internet après paiement
async function activateInternetAccess(transactionId) {
  try {
    // Récupérer les informations du paiement
    const payment = await query(
      'SELECT p.*, u.mac_address, u.ip_address FROM payments p ' +
      'JOIN users u ON p.user_id = u.id ' +
      'WHERE p.transaction_id = ?',
      [transactionId]
    );

    if (payment.length === 0) return;

    const paymentData = payment[0];
    
    // Calculer l'heure d'expiration
    const expiryTime = new Date(Date.now() + paymentData.duration_hours * 60 * 60 * 1000);
    
    // Mettre à jour le statut de l'utilisateur
    await query(
      'UPDATE users SET status = "active", last_activity = NOW() WHERE id = ?',
      [paymentData.user_id]
    );
    
    // Créer une session active
    await query(
      'INSERT INTO active_sessions (user_id, mac_address, ip_address, package_id, end_time) VALUES (?, ?, ?, ?, ?)',
      [paymentData.user_id, paymentData.mac_address, paymentData.ip_address, paymentData.package_id, expiryTime]
    );
    
    console.log(`✅ Accès Internet activé pour ${paymentData.mac_address} jusqu'à ${expiryTime}`);
  } catch (error) {
    console.error('Erreur activation accès Internet:', error);
  }
}

// Route pour obtenir l'historique des paiements d'un utilisateur
router.get('/history/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    
    const payments = await query(
      'SELECT p.*, pk.name as package_name, pk.duration_hours FROM payments p ' +
      'JOIN packages pk ON p.package_id = pk.id ' +
      'WHERE p.user_id = ? ORDER BY p.created_at DESC',
      [userId]
    );
    
    res.json({
      success: true,
      payments: payments
    });
  } catch (error) {
    console.error('Erreur récupération historique paiements:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la récupération de l\'historique des paiements'
    });
  }
});

// Route pour obtenir les statistiques de paiement
router.get('/stats', async (req, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    
    const stats = await query(`
      SELECT 
        COUNT(*) as total_payments,
        SUM(amount) as total_amount,
        COUNT(CASE WHEN payment_status = 'completed' THEN 1 END) as completed_payments,
        COUNT(CASE WHEN payment_status = 'pending' THEN 1 END) as pending_payments,
        COUNT(CASE WHEN payment_status = 'failed' THEN 1 END) as failed_payments
      FROM payments 
      WHERE DATE(created_at) = ?
    `, [today]);
    
    const methodStats = await query(`
      SELECT 
        payment_method,
        COUNT(*) as count,
        SUM(amount) as total_amount
      FROM payments 
      WHERE DATE(created_at) = ? AND payment_status = 'completed'
      GROUP BY payment_method
    `, [today]);
    
    res.json({
      success: true,
      stats: stats[0],
      methodStats: methodStats
    });
  } catch (error) {
    console.error('Erreur récupération statistiques paiements:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la récupération des statistiques'
    });
  }
});

module.exports = router;
