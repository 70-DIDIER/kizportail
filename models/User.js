const { query } = require('../config/database');

class User {
  constructor(data) {
    this.id = data.id;
    this.macAddress = data.mac_address;
    this.ipAddress = data.ip_address;
    this.username = data.username;
    this.phoneNumber = data.phone_number;
    this.email = data.email;
    this.deviceInfo = data.device_info;
    this.connectionTime = data.connection_time;
    this.lastActivity = data.last_activity;
    this.status = data.status;
    this.createdAt = data.created_at;
    this.updatedAt = data.updated_at;
  }

  // Créer un nouvel utilisateur
  static async create(userData) {
    try {
      const result = await query(
        'INSERT INTO users (mac_address, ip_address, username, phone_number, email, device_info) VALUES (?, ?, ?, ?, ?, ?)',
        [
          userData.macAddress,
          userData.ipAddress,
          userData.username,
          userData.phoneNumber,
          userData.email,
          userData.deviceInfo
        ]
      );
      
      return result.insertId;
    } catch (error) {
      console.error('Erreur création utilisateur:', error);
      throw error;
    }
  }

  // Trouver un utilisateur par adresse MAC
  static async findByMacAddress(macAddress) {
    try {
      const users = await query(
        'SELECT * FROM users WHERE mac_address = ?',
        [macAddress]
      );
      
      return users.length > 0 ? new User(users[0]) : null;
    } catch (error) {
      console.error('Erreur recherche utilisateur par MAC:', error);
      throw error;
    }
  }

  // Trouver un utilisateur par ID
  static async findById(id) {
    try {
      const users = await query(
        'SELECT * FROM users WHERE id = ?',
        [id]
      );
      
      return users.length > 0 ? new User(users[0]) : null;
    } catch (error) {
      console.error('Erreur recherche utilisateur par ID:', error);
      throw error;
    }
  }

  // Mettre à jour les informations d'un utilisateur
  async update(updateData) {
    try {
      const fields = [];
      const values = [];
      
      Object.keys(updateData).forEach(key => {
        if (updateData[key] !== undefined) {
          fields.push(`${key} = ?`);
          values.push(updateData[key]);
        }
      });
      
      if (fields.length === 0) return;
      
      values.push(this.id);
      
      await query(
        `UPDATE users SET ${fields.join(', ')}, updated_at = NOW() WHERE id = ?`,
        values
      );
      
      // Mettre à jour les propriétés de l'instance
      Object.assign(this, updateData);
    } catch (error) {
      console.error('Erreur mise à jour utilisateur:', error);
      throw error;
    }
  }

  // Mettre à jour la dernière activité
  async updateLastActivity() {
    try {
      await query(
        'UPDATE users SET last_activity = NOW() WHERE id = ?',
        [this.id]
      );
      
      this.lastActivity = new Date();
    } catch (error) {
      console.error('Erreur mise à jour dernière activité:', error);
      throw error;
    }
  }

  // Changer le statut de l'utilisateur
  async setStatus(status) {
    try {
      await query(
        'UPDATE users SET status = ?, updated_at = NOW() WHERE id = ?',
        [status, this.id]
      );
      
      this.status = status;
    } catch (error) {
      console.error('Erreur changement statut utilisateur:', error);
      throw error;
    }
  }

  // Obtenir les sessions actives de l'utilisateur
  async getActiveSessions() {
    try {
      const sessions = await query(`
        SELECT 
          s.*,
          p.name as package_name,
          p.duration_hours,
          p.price_fcfa
        FROM active_sessions s
        JOIN packages p ON s.package_id = p.id
        WHERE s.user_id = ? AND s.is_active = TRUE
        ORDER BY s.start_time DESC
      `, [this.id]);
      
      return sessions;
    } catch (error) {
      console.error('Erreur récupération sessions actives:', error);
      throw error;
    }
  }

  // Obtenir l'historique des paiements
  async getPaymentHistory() {
    try {
      const payments = await query(`
        SELECT 
          p.*,
          pk.name as package_name,
          pk.duration_hours
        FROM payments p
        JOIN packages pk ON p.package_id = pk.id
        WHERE p.user_id = ?
        ORDER BY p.created_at DESC
      `, [this.id]);
      
      return payments;
    } catch (error) {
      console.error('Erreur récupération historique paiements:', error);
      throw error;
    }
  }

  // Vérifier si l'utilisateur a une session active
  async hasActiveSession() {
    try {
      const sessions = await query(
        'SELECT COUNT(*) as count FROM active_sessions WHERE user_id = ? AND is_active = TRUE AND end_time > NOW()',
        [this.id]
      );
      
      return sessions[0].count > 0;
    } catch (error) {
      console.error('Erreur vérification session active:', error);
      throw error;
    }
  }

  // Obtenir le temps restant de la session active
  async getRemainingTime() {
    try {
      const sessions = await query(
        'SELECT end_time FROM active_sessions WHERE user_id = ? AND is_active = TRUE AND end_time > NOW() ORDER BY end_time DESC LIMIT 1',
        [this.id]
      );
      
      if (sessions.length === 0) return 0;
      
      const endTime = new Date(sessions[0].end_time);
      const now = new Date();
      const remainingMs = endTime.getTime() - now.getTime();
      
      return Math.max(0, remainingMs);
    } catch (error) {
      console.error('Erreur calcul temps restant:', error);
      throw error;
    }
  }

  // Supprimer l'utilisateur
  async delete() {
    try {
      await query('DELETE FROM users WHERE id = ?', [this.id]);
    } catch (error) {
      console.error('Erreur suppression utilisateur:', error);
      throw error;
    }
  }

  // Méthodes statiques pour les statistiques
  static async getStats(date = null) {
    try {
      const dateFilter = date ? 'DATE(created_at) = ?' : '1=1';
      const params = date ? [date] : [];
      
      const stats = await query(`
        SELECT 
          COUNT(*) as total_users,
          COUNT(CASE WHEN status = 'active' THEN 1 END) as active_users,
          COUNT(CASE WHEN status = 'expired' THEN 1 END) as expired_users,
          COUNT(CASE WHEN status = 'blocked' THEN 1 END) as blocked_users
        FROM users 
        WHERE ${dateFilter}
      `, params);
      
      return stats[0];
    } catch (error) {
      console.error('Erreur récupération statistiques utilisateurs:', error);
      throw error;
    }
  }

  static async getActiveUsers() {
    try {
      const users = await query(`
        SELECT 
          u.*,
          s.end_time,
          p.name as package_name
        FROM users u
        JOIN active_sessions s ON u.id = s.user_id
        JOIN packages p ON s.package_id = p.id
        WHERE u.status = 'active' AND s.is_active = TRUE AND s.end_time > NOW()
        ORDER BY u.last_activity DESC
      `);
      
      return users.map(user => new User(user));
    } catch (error) {
      console.error('Erreur récupération utilisateurs actifs:', error);
      throw error;
    }
  }

  static async getUsersByStatus(status) {
    try {
      const users = await query(
        'SELECT * FROM users WHERE status = ? ORDER BY created_at DESC',
        [status]
      );
      
      return users.map(user => new User(user));
    } catch (error) {
      console.error('Erreur récupération utilisateurs par statut:', error);
      throw error;
    }
  }

  // Méthodes de validation
  static validateMacAddress(macAddress) {
    const macRegex = /^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$/;
    return macRegex.test(macAddress);
  }

  static validatePhoneNumber(phoneNumber) {
    const phoneRegex = /^(\+225|225)?[0-9]{8,10}$/;
    return phoneRegex.test(phoneNumber.replace(/\s/g, ''));
  }

  static validateEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  // Méthodes utilitaires
  toJSON() {
    return {
      id: this.id,
      macAddress: this.macAddress,
      ipAddress: this.ipAddress,
      username: this.username,
      phoneNumber: this.phoneNumber,
      email: this.email,
      deviceInfo: this.deviceInfo,
      connectionTime: this.connectionTime,
      lastActivity: this.lastActivity,
      status: this.status,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt
    };
  }

  isActive() {
    return this.status === 'active';
  }

  isExpired() {
    return this.status === 'expired';
  }

  isBlocked() {
    return this.status === 'blocked';
  }
}

module.exports = User;
