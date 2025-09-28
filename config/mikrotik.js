const axios = require('axios');
require('dotenv').config();

// Configuration Mikrotik
const mikrotikConfig = {
  host: process.env.MIKROTIK_HOST || '192.168.1.1',
  port: process.env.MIKROTIK_PORT || 8728,
  username: process.env.MIKROTIK_USER || 'admin',
  password: process.env.MIKROTIK_PASSWORD || 'admin',
  timeout: 10000
};

class MikrotikAPI {
  constructor() {
    this.baseURL = `http://${mikrotikConfig.host}:${mikrotikConfig.port}`;
    this.auth = {
      username: mikrotikConfig.username,
      password: mikrotikConfig.password
    };
  }

  // Méthode pour exécuter une commande Mikrotik
  async executeCommand(command, params = {}) {
    try {
      const response = await axios.post(`${this.baseURL}/rest`, {
        command: command,
        ...params
      }, {
        auth: this.auth,
        timeout: mikrotikConfig.timeout,
        headers: {
          'Content-Type': 'application/json'
        }
      });
      
      return response.data;
    } catch (error) {
      console.error('Erreur API Mikrotik:', error.message);
      throw error;
    }
  }

  // Ajouter un utilisateur au hotspot
  async addHotspotUser(macAddress, username, password, profile = 'default') {
    try {
      const command = '/ip/hotspot/user/add';
      const params = {
        'name': username,
        'password': password,
        'profile': profile,
        'mac-address': macAddress,
        'comment': `KizPortail-${new Date().toISOString()}`
      };

      const result = await this.executeCommand(command, params);
      console.log(`✅ Utilisateur hotspot ajouté: ${username} (${macAddress})`);
      return result;
    } catch (error) {
      console.error('Erreur lors de l\'ajout de l\'utilisateur hotspot:', error.message);
      throw error;
    }
  }

  // Supprimer un utilisateur du hotspot
  async removeHotspotUser(username) {
    try {
      const command = '/ip/hotspot/user/remove';
      const params = {
        'numbers': username
      };

      const result = await this.executeCommand(command, params);
      console.log(`✅ Utilisateur hotspot supprimé: ${username}`);
      return result;
    } catch (error) {
      console.error('Erreur lors de la suppression de l\'utilisateur hotspot:', error.message);
      throw error;
    }
  }

  // Activer un utilisateur hotspot
  async enableHotspotUser(username) {
    try {
      const command = '/ip/hotspot/user/enable';
      const params = {
        'numbers': username
      };

      const result = await this.executeCommand(command, params);
      console.log(`✅ Utilisateur hotspot activé: ${username}`);
      return result;
    } catch (error) {
      console.error('Erreur lors de l\'activation de l\'utilisateur hotspot:', error.message);
      throw error;
    }
  }

  // Désactiver un utilisateur hotspot
  async disableHotspotUser(username) {
    try {
      const command = '/ip/hotspot/user/disable';
      const params = {
        'numbers': username
      };

      const result = await this.executeCommand(command, params);
      console.log(`✅ Utilisateur hotspot désactivé: ${username}`);
      return result;
    } catch (error) {
      console.error('Erreur lors de la désactivation de l\'utilisateur hotspot:', error.message);
      throw error;
    }
  }

  // Obtenir la liste des utilisateurs hotspot
  async getHotspotUsers() {
    try {
      const command = '/ip/hotspot/user/print';
      const result = await this.executeCommand(command);
      return result;
    } catch (error) {
      console.error('Erreur lors de la récupération des utilisateurs hotspot:', error.message);
      throw error;
    }
  }

  // Obtenir les sessions actives
  async getActiveSessions() {
    try {
      const command = '/ip/hotspot/active/print';
      const result = await this.executeCommand(command);
      return result;
    } catch (error) {
      console.error('Erreur lors de la récupération des sessions actives:', error.message);
      throw error;
    }
  }

  // Déconnecter un utilisateur
  async disconnectUser(sessionId) {
    try {
      const command = '/ip/hotspot/active/remove';
      const params = {
        'numbers': sessionId
      };

      const result = await this.executeCommand(command, params);
      console.log(`✅ Utilisateur déconnecté: ${sessionId}`);
      return result;
    } catch (error) {
      console.error('Erreur lors de la déconnexion de l\'utilisateur:', error.message);
      throw error;
    }
  }

  // Créer un profil hotspot avec limite de temps
  async createTimeLimitedProfile(profileName, timeLimit) {
    try {
      const command = '/ip/hotspot/user/profile/add';
      const params = {
        'name': profileName,
        'session-timeout': timeLimit,
        'comment': `Profil limité dans le temps - ${timeLimit}`
      };

      const result = await this.executeCommand(command, params);
      console.log(`✅ Profil créé: ${profileName} (limite: ${timeLimit})`);
      return result;
    } catch (error) {
      console.error('Erreur lors de la création du profil:', error.message);
      throw error;
    }
  }

  // Tester la connexion au Mikrotik
  async testConnection() {
    try {
      const result = await this.executeCommand('/system/identity/print');
      console.log('✅ Connexion Mikrotik réussie');
      return true;
    } catch (error) {
      console.error('❌ Erreur de connexion Mikrotik:', error.message);
      return false;
    }
  }
}

module.exports = new MikrotikAPI();
