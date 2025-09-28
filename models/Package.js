const { query } = require('../config/database');

class Package {
  constructor(data) {
    this.id = data.id;
    this.name = data.name;
    this.durationHours = data.duration_hours;
    this.priceFcfa = data.price_fcfa;
    this.description = data.description;
    this.isActive = data.is_active;
    this.createdAt = data.created_at;
    this.updatedAt = data.updated_at;
  }

  // Créer un nouveau forfait
  static async create(packageData) {
    try {
      const result = await query(
        'INSERT INTO packages (name, duration_hours, price_fcfa, description, is_active) VALUES (?, ?, ?, ?, ?)',
        [
          packageData.name,
          packageData.durationHours,
          packageData.priceFcfa,
          packageData.description,
          packageData.isActive !== undefined ? packageData.isActive : true
        ]
      );
      
      return result.insertId;
    } catch (error) {
      console.error('Erreur création forfait:', error);
      throw error;
    }
  }

  // Trouver un forfait par ID
  static async findById(id) {
    try {
      const packages = await query(
        'SELECT * FROM packages WHERE id = ?',
        [id]
      );
      
      return packages.length > 0 ? new Package(packages[0]) : null;
    } catch (error) {
      console.error('Erreur recherche forfait par ID:', error);
      throw error;
    }
  }

  // Obtenir tous les forfaits actifs
  static async findActive() {
    try {
      const packages = await query(
        'SELECT * FROM packages WHERE is_active = TRUE ORDER BY duration_hours ASC'
      );
      
      return packages.map(pkg => new Package(pkg));
    } catch (error) {
      console.error('Erreur récupération forfaits actifs:', error);
      throw error;
    }
  }

  // Obtenir tous les forfaits
  static async findAll() {
    try {
      const packages = await query(
        'SELECT * FROM packages ORDER BY duration_hours ASC'
      );
      
      return packages.map(pkg => new Package(pkg));
    } catch (error) {
      console.error('Erreur récupération tous les forfaits:', error);
      throw error;
    }
  }

  // Mettre à jour un forfait
  async update(updateData) {
    try {
      const fields = [];
      const values = [];
      
      Object.keys(updateData).forEach(key => {
        if (updateData[key] !== undefined) {
          const dbKey = key.replace(/([A-Z])/g, '_$1').toLowerCase();
          fields.push(`${dbKey} = ?`);
          values.push(updateData[key]);
        }
      });
      
      if (fields.length === 0) return;
      
      values.push(this.id);
      
      await query(
        `UPDATE packages SET ${fields.join(', ')}, updated_at = NOW() WHERE id = ?`,
        values
      );
      
      // Mettre à jour les propriétés de l'instance
      Object.assign(this, updateData);
    } catch (error) {
      console.error('Erreur mise à jour forfait:', error);
      throw error;
    }
  }

  // Activer/désactiver un forfait
  async setActive(isActive) {
    try {
      await query(
        'UPDATE packages SET is_active = ?, updated_at = NOW() WHERE id = ?',
        [isActive, this.id]
      );
      
      this.isActive = isActive;
    } catch (error) {
      console.error('Erreur changement statut forfait:', error);
      throw error;
    }
  }

  // Obtenir les statistiques d'achat du forfait
  async getPurchaseStats(period = 'today') {
    try {
      let dateFilter = '';
      let params = [this.id];
      
      switch (period) {
        case 'today':
          dateFilter = 'AND DATE(p.created_at) = CURDATE()';
          break;
        case 'week':
          dateFilter = 'AND p.created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)';
          break;
        case 'month':
          dateFilter = 'AND p.created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)';
          break;
        case 'year':
          dateFilter = 'AND p.created_at >= DATE_SUB(NOW(), INTERVAL 365 DAY)';
          break;
        default:
          dateFilter = '';
      }
      
      const stats = await query(`
        SELECT 
          COUNT(*) as total_purchases,
          SUM(p.amount) as total_revenue,
          COUNT(CASE WHEN p.payment_status = 'completed' THEN 1 END) as completed_purchases,
          COUNT(CASE WHEN p.payment_status = 'pending' THEN 1 END) as pending_purchases,
          COUNT(CASE WHEN p.payment_status = 'failed' THEN 1 END) as failed_purchases
        FROM payments p
        WHERE p.package_id = ? ${dateFilter}
      `, params);
      
      return stats[0];
    } catch (error) {
      console.error('Erreur récupération statistiques forfait:', error);
      throw error;
    }
  }

  // Obtenir les utilisateurs qui ont acheté ce forfait
  async getPurchasers(limit = 50) {
    try {
      const purchasers = await query(`
        SELECT 
          u.id,
          u.username,
          u.phone_number,
          u.mac_address,
          p.payment_status,
          p.payment_time,
          p.created_at
        FROM payments p
        JOIN users u ON p.user_id = u.id
        WHERE p.package_id = ?
        ORDER BY p.created_at DESC
        LIMIT ?
      `, [this.id, limit]);
      
      return purchasers;
    } catch (error) {
      console.error('Erreur récupération acheteurs forfait:', error);
      throw error;
    }
  }

  // Supprimer un forfait
  async delete() {
    try {
      // Vérifier s'il y a des paiements associés
      const payments = await query(
        'SELECT COUNT(*) as count FROM payments WHERE package_id = ?',
        [this.id]
      );
      
      if (payments[0].count > 0) {
        throw new Error('Impossible de supprimer un forfait avec des paiements associés');
      }
      
      await query('DELETE FROM packages WHERE id = ?', [this.id]);
    } catch (error) {
      console.error('Erreur suppression forfait:', error);
      throw error;
    }
  }

  // Méthodes statiques pour les statistiques globales
  static async getStats(period = 'today') {
    try {
      let dateFilter = '';
      
      switch (period) {
        case 'today':
          dateFilter = 'AND DATE(p.created_at) = CURDATE()';
          break;
        case 'week':
          dateFilter = 'AND p.created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)';
          break;
        case 'month':
          dateFilter = 'AND p.created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)';
          break;
        case 'year':
          dateFilter = 'AND p.created_at >= DATE_SUB(NOW(), INTERVAL 365 DAY)';
          break;
        default:
          dateFilter = '';
      }
      
      const stats = await query(`
        SELECT 
          COUNT(DISTINCT pkg.id) as total_packages,
          COUNT(p.id) as total_purchases,
          SUM(p.amount) as total_revenue,
          AVG(pkg.price_fcfa) as avg_price,
          COUNT(CASE WHEN p.payment_status = 'completed' THEN 1 END) as completed_purchases
        FROM packages pkg
        LEFT JOIN payments p ON pkg.id = p.package_id ${dateFilter}
        WHERE pkg.is_active = TRUE
      `);
      
      return stats[0];
    } catch (error) {
      console.error('Erreur récupération statistiques globales forfaits:', error);
      throw error;
    }
  }

  static async getPopularPackages(limit = 5, period = 'today') {
    try {
      let dateFilter = '';
      
      switch (period) {
        case 'today':
          dateFilter = 'AND DATE(p.created_at) = CURDATE()';
          break;
        case 'week':
          dateFilter = 'AND p.created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)';
          break;
        case 'month':
          dateFilter = 'AND p.created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)';
          break;
        default:
          dateFilter = '';
      }
      
      const popularPackages = await query(`
        SELECT 
          pkg.id,
          pkg.name,
          pkg.duration_hours,
          pkg.price_fcfa,
          COUNT(p.id) as purchase_count,
          SUM(p.amount) as total_revenue
        FROM packages pkg
        LEFT JOIN payments p ON pkg.id = p.package_id ${dateFilter}
        WHERE pkg.is_active = TRUE
        GROUP BY pkg.id
        ORDER BY purchase_count DESC, total_revenue DESC
        LIMIT ?
      `, [limit]);
      
      return popularPackages.map(pkg => ({
        ...pkg,
        package: new Package(pkg)
      }));
    } catch (error) {
      console.error('Erreur récupération forfaits populaires:', error);
      throw error;
    }
  }

  // Méthodes de validation
  static validateName(name) {
    return name && name.trim().length >= 2 && name.trim().length <= 100;
  }

  static validateDuration(durationHours) {
    return durationHours && durationHours > 0 && durationHours <= 8760; // Max 1 an
  }

  static validatePrice(priceFcfa) {
    return priceFcfa && priceFcfa > 0 && priceFcfa <= 1000000; // Max 1M FCFA
  }

  static validatePackageData(data) {
    const errors = [];
    
    if (!this.validateName(data.name)) {
      errors.push('Le nom du forfait doit contenir entre 2 et 100 caractères');
    }
    
    if (!this.validateDuration(data.durationHours)) {
      errors.push('La durée doit être comprise entre 1 heure et 8760 heures (1 an)');
    }
    
    if (!this.validatePrice(data.priceFcfa)) {
      errors.push('Le prix doit être compris entre 1 et 1,000,000 FCFA');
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
      name: this.name,
      durationHours: this.durationHours,
      priceFcfa: this.priceFcfa,
      description: this.description,
      isActive: this.isActive,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt
    };
  }

  getDurationInMinutes() {
    return this.durationHours * 60;
  }

  getDurationInSeconds() {
    return this.durationHours * 3600;
  }

  getFormattedDuration() {
    if (this.durationHours < 24) {
      return `${this.durationHours}h`;
    } else if (this.durationHours < 168) {
      const days = Math.floor(this.durationHours / 24);
      return `${days} jour${days > 1 ? 's' : ''}`;
    } else if (this.durationHours < 720) {
      const weeks = Math.floor(this.durationHours / 168);
      return `${weeks} semaine${weeks > 1 ? 's' : ''}`;
    } else {
      const months = Math.floor(this.durationHours / 720);
      return `${months} mois`;
    }
  }

  getFormattedPrice() {
    return new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency: 'XOF',
      minimumFractionDigits: 0
    }).format(this.priceFcfa);
  }

  isShortTerm() {
    return this.durationHours <= 24;
  }

  isLongTerm() {
    return this.durationHours > 168; // Plus d'une semaine
  }
}

module.exports = Package;
