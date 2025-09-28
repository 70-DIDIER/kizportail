const { query } = require('../config/database');
const moment = require('moment');

class Payment {
  constructor(data) {
    this.id = data.id;
    this.userId = data.user_id;
    this.packageId = data.package_id;
    this.amount = data.amount;
    this.currency = data.currency;
    this.paymentMethod = data.payment_method;
    this.transactionId = data.transaction_id;
    this.paymentStatus = data.payment_status;
    this.paymentTime = data.payment_time;
    this.expiryTime = data.expiry_time;
    this.createdAt = data.created_at;
    this.updatedAt = data.updated_at;
  }

  // Créer un nouveau paiement
  static async create(paymentData) {
    try {
      const result = await query(
        'INSERT INTO payments (user_id, package_id, amount, currency, payment_method, transaction_id, payment_status, expiry_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [
          paymentData.userId,
          paymentData.packageId,
          paymentData.amount,
          paymentData.currency || 'FCFA',
          paymentData.paymentMethod,
          paymentData.transactionId,
          paymentData.paymentStatus || 'pending',
          paymentData.expiryTime
        ]
      );
      
      return result.insertId;
    } catch (error) {
      console.error('Erreur création paiement:', error);
      throw error;
    }
  }

  // Trouver un paiement par ID
  static async findById(id) {
    try {
      const payments = await query(
        'SELECT * FROM payments WHERE id = ?',
        [id]
      );
      
      return payments.length > 0 ? new Payment(payments[0]) : null;
    } catch (error) {
      console.error('Erreur recherche paiement par ID:', error);
      throw error;
    }
  }

  // Trouver un paiement par transaction ID
  static async findByTransactionId(transactionId) {
    try {
      const payments = await query(
        'SELECT * FROM payments WHERE transaction_id = ?',
        [transactionId]
      );
      
      return payments.length > 0 ? new Payment(payments[0]) : null;
    } catch (error) {
      console.error('Erreur recherche paiement par transaction ID:', error);
      throw error;
    }
  }

  // Obtenir les paiements d'un utilisateur
  static async findByUserId(userId, limit = 50) {
    try {
      const payments = await query(`
        SELECT 
          p.*,
          pk.name as package_name,
          pk.duration_hours,
          u.username,
          u.phone_number
        FROM payments p
        JOIN packages pk ON p.package_id = pk.id
        JOIN users u ON p.user_id = u.id
        WHERE p.user_id = ?
        ORDER BY p.created_at DESC
        LIMIT ?
      `, [userId, limit]);
      
      return payments.map(payment => new Payment(payment));
    } catch (error) {
      console.error('Erreur récupération paiements utilisateur:', error);
      throw error;
    }
  }

  // Obtenir les paiements par statut
  static async findByStatus(status, limit = 100) {
    try {
      // Ensure limit is an integer for the SQL query
      const intLimit = parseInt(limit, 10);
      const payments = await query(`
        SELECT 
          p.*,
          pk.name as package_name,
          u.username,
          u.phone_number,
          u.mac_address
        FROM payments p
        JOIN packages pk ON p.package_id = pk.id
        JOIN users u ON p.user_id = u.id
        WHERE p.payment_status = ?
        ORDER BY p.created_at DESC
        LIMIT ?
      `, [status, intLimit]);
      
      return payments.map(payment => new Payment(payment));
    } catch (error) {
      console.error('Erreur récupération paiements par statut:', error);
      throw error;
    }
  }

  // Mettre à jour le statut d'un paiement
  async updateStatus(status, paymentTime = null) {
    try {
      const updateData = {
        payment_status: status,
        updated_at: new Date()
      };
      
      if (paymentTime) {
        updateData.payment_time = paymentTime;
      }
      
      await query(
        'UPDATE payments SET payment_status = ?, payment_time = ?, updated_at = NOW() WHERE id = ?',
        [status, paymentTime, this.id]
      );
      
      this.paymentStatus = status;
      if (paymentTime) {
        this.paymentTime = paymentTime;
      }
    } catch (error) {
      console.error('Erreur mise à jour statut paiement:', error);
      throw error;
    }
  }

  // Confirmer un paiement
  async confirm() {
    try {
      await this.updateStatus('completed', new Date());
      
      // Activer l'accès Internet pour l'utilisateur
      await this.activateInternetAccess();
      
      return true;
    } catch (error) {
      console.error('Erreur confirmation paiement:', error);
      throw error;
    }
  }

  // Marquer un paiement comme échoué
  async fail() {
    try {
      await this.updateStatus('failed');
      return true;
    } catch (error) {
      console.error('Erreur échec paiement:', error);
      throw error;
    }
  }

  // Annuler un paiement
  async cancel() {
    try {
      await this.updateStatus('cancelled');
      return true;
    } catch (error) {
      console.error('Erreur annulation paiement:', error);
      throw error;
    }
  }

  // Activer l'accès Internet après paiement
  async activateInternetAccess() {
    try {
      // Récupérer les informations du forfait
      const packageData = await query(
        'SELECT * FROM packages WHERE id = ?',
        [this.packageId]
      );
      
      if (packageData.length === 0) {
        throw new Error('Forfait non trouvé');
      }
      
      const packageInfo = packageData[0];
      
      // Calculer l'heure d'expiration
      const expiryTime = moment().add(packageInfo.duration_hours, 'hours').toDate();
      
      // Mettre à jour le statut de l'utilisateur
      await query(
        'UPDATE users SET status = "active", last_activity = NOW() WHERE id = ?',
        [this.userId]
      );
      
      // Créer une session active
      await query(
        'INSERT INTO active_sessions (user_id, mac_address, ip_address, package_id, end_time) VALUES (?, ?, ?, ?, ?)',
        [this.userId, this.macAddress, this.ipAddress, this.packageId, expiryTime]
      );
      
      // Mettre à jour l'heure d'expiration du paiement
      await query(
        'UPDATE payments SET expiry_time = ? WHERE id = ?',
        [expiryTime, this.id]
      );
      
      this.expiryTime = expiryTime;
      
      console.log(`✅ Accès Internet activé pour l'utilisateur ${this.userId} jusqu'à ${expiryTime}`);
    } catch (error) {
      console.error('Erreur activation accès Internet:', error);
      throw error;
    }
  }

  // Obtenir les détails complets du paiement
  async getDetails() {
    try {
      const details = await query(`
        SELECT 
          p.*,
          pk.name as package_name,
          pk.duration_hours,
          pk.description as package_description,
          u.username,
          u.phone_number,
          u.mac_address,
          u.email
        FROM payments p
        JOIN packages pk ON p.package_id = pk.id
        JOIN users u ON p.user_id = u.id
        WHERE p.id = ?
      `, [this.id]);
      
      return details[0];
    } catch (error) {
      console.error('Erreur récupération détails paiement:', error);
      throw error;
    }
  }

  // Supprimer un paiement
  async delete() {
    try {
      await query('DELETE FROM payments WHERE id = ?', [this.id]);
    } catch (error) {
      console.error('Erreur suppression paiement:', error);
      throw error;
    }
  }

  // Méthodes statiques pour les statistiques
  static async getStats(period = 'today') {
    try {
      let dateFilter = '';
      
      switch (period) {
        case 'today':
          dateFilter = 'AND DATE(created_at) = CURDATE()';
          break;
        case 'week':
          dateFilter = 'AND created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)';
          break;
        case 'month':
          dateFilter = 'AND created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)';
          break;
        case 'year':
          dateFilter = 'AND created_at >= DATE_SUB(NOW(), INTERVAL 365 DAY)';
          break;
        default:
          dateFilter = '';
      }
      
      const stats = await query(`
        SELECT 
          COUNT(*) as total_payments,
          SUM(amount) as total_revenue,
          COUNT(CASE WHEN payment_status = 'completed' THEN 1 END) as completed_payments,
          COUNT(CASE WHEN payment_status = 'pending' THEN 1 END) as pending_payments,
          COUNT(CASE WHEN payment_status = 'failed' THEN 1 END) as failed_payments,
          COUNT(CASE WHEN payment_status = 'cancelled' THEN 1 END) as cancelled_payments,
          AVG(amount) as avg_amount
        FROM payments 
        WHERE 1=1 ${dateFilter}
      `);
      
      return stats[0];
    } catch (error) {
      console.error('Erreur récupération statistiques paiements:', error);
      throw error;
    }
  }

  static async getStatsByMethod(period = 'today') {
    try {
      let dateFilter = '';
      
      switch (period) {
        case 'today':
          dateFilter = 'AND DATE(created_at) = CURDATE()';
          break;
        case 'week':
          dateFilter = 'AND created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)';
          break;
        case 'month':
          dateFilter = 'AND created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)';
          break;
        default:
          dateFilter = '';
      }
      
      const stats = await query(`
        SELECT 
          payment_method,
          COUNT(*) as count,
          SUM(amount) as total_amount,
          COUNT(CASE WHEN payment_status = 'completed' THEN 1 END) as completed_count,
          AVG(amount) as avg_amount
        FROM payments 
        WHERE payment_status = 'completed' ${dateFilter}
        GROUP BY payment_method
        ORDER BY total_amount DESC
      `);
      
      return stats;
    } catch (error) {
      console.error('Erreur récupération statistiques par méthode:', error);
      throw error;
    }
  }

  static async getRevenueByDay(days = 30) {
    try {
      const revenue = await query(`
        SELECT 
          DATE(created_at) as date,
          COUNT(*) as payment_count,
          SUM(amount) as daily_revenue,
          COUNT(CASE WHEN payment_status = 'completed' THEN 1 END) as completed_count
        FROM payments 
        WHERE created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
        GROUP BY DATE(created_at)
        ORDER BY date DESC
      `, [days]);
      
      return revenue;
    } catch (error) {
      console.error('Erreur récupération revenus par jour:', error);
      throw error;
    }
  }

  // Méthodes de validation
  static validateAmount(amount) {
    return amount && amount > 0 && amount <= 1000000; // Max 1M FCFA
  }

  static validatePaymentMethod(method) {
    const validMethods = ['orange_money', 'mtn_momo', 'moov_money'];
    return validMethods.includes(method);
  }

  static validateTransactionId(transactionId) {
    return transactionId && transactionId.trim().length >= 10;
  }

  static validatePaymentData(data) {
    const errors = [];
    
    if (!this.validateAmount(data.amount)) {
      errors.push('Le montant doit être compris entre 1 et 1,000,000 FCFA');
    }
    
    if (!this.validatePaymentMethod(data.paymentMethod)) {
      errors.push('Méthode de paiement non valide');
    }
    
    if (!this.validateTransactionId(data.transactionId)) {
      errors.push('ID de transaction invalide');
    }
    
    if (!data.userId || !data.packageId) {
      errors.push('ID utilisateur et forfait requis');
    }
    
    return {
      isValid: errors.length === 0,
      errors: errors
    };
  }

  // Méthodes utilitaires
  toJSON() {
    return {
      id: this.id,
      userId: this.userId,
      packageId: this.packageId,
      amount: this.amount,
      currency: this.currency,
      paymentMethod: this.paymentMethod,
      transactionId: this.transactionId,
      paymentStatus: this.paymentStatus,
      paymentTime: this.paymentTime,
      expiryTime: this.expiryTime,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt
    };
  }

  isCompleted() {
    return this.paymentStatus === 'completed';
  }

  isPending() {
    return this.paymentStatus === 'pending';
  }

  isFailed() {
    return this.paymentStatus === 'failed';
  }

  isCancelled() {
    return this.paymentStatus === 'cancelled';
  }

  isExpired() {
    return this.expiryTime && new Date() > new Date(this.expiryTime);
  }

  getFormattedAmount() {
    return new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency: 'XOF',
      minimumFractionDigits: 0
    }).format(this.amount);
  }

  getPaymentMethodDisplayName() {
    const methodNames = {
      'orange_money': 'Orange Money',
      'mtn_momo': 'MTN MoMo',
      'moov_money': 'Moov Money'
    };
    
    return methodNames[this.paymentMethod] || this.paymentMethod;
  }

  getStatusDisplayName() {
    const statusNames = {
      'pending': 'En attente',
      'completed': 'Terminé',
      'failed': 'Échoué',
      'cancelled': 'Annulé'
    };
    
    return statusNames[this.paymentStatus] || this.paymentStatus;
  }
}

module.exports = Payment;
