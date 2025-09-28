#!/bin/bash

# Script d'installation pour KizPortail
# Usage: ./scripts/install.sh

set -e

echo "🚀 Installation de KizPortail"
echo "=============================="

# Vérifier les prérequis
echo "📋 Vérification des prérequis..."

# Vérifier Node.js
if ! command -v node &> /dev/null; then
    echo "❌ Node.js n'est pas installé. Veuillez installer Node.js 16+"
    exit 1
fi

NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 16 ]; then
    echo "❌ Node.js version 16+ requis. Version actuelle: $(node -v)"
    exit 1
fi

echo "✅ Node.js $(node -v) détecté"

# Vérifier npm
if ! command -v npm &> /dev/null; then
    echo "❌ npm n'est pas installé"
    exit 1
fi

echo "✅ npm $(npm -v) détecté"

# Vérifier MySQL
if ! command -v mysql &> /dev/null; then
    echo "❌ MySQL n'est pas installé. Veuillez installer MySQL 8.0+"
    exit 1
fi

echo "✅ MySQL détecté"

# Installation des dépendances
echo ""
echo "📦 Installation des dépendances..."
npm install

# Configuration de la base de données
echo ""
echo "🗄️ Configuration de la base de données..."

read -p "Nom de la base de données [kizportail]: " DB_NAME
DB_NAME=${DB_NAME:-kizportail}

read -p "Utilisateur MySQL [root]: " DB_USER
DB_USER=${DB_USER:-root}

read -s -p "Mot de passe MySQL: " DB_PASSWORD
echo ""

read -p "Hôte MySQL [localhost]: " DB_HOST
DB_HOST=${DB_HOST:-localhost}

read -p "Port MySQL [3306]: " DB_PORT
DB_PORT=${DB_PORT:-3308}

# Créer la base de données
echo "Création de la base de données..."
mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASSWORD" -e "CREATE DATABASE IF NOT EXISTS $DB_NAME;"

# Importer le schéma
echo "Importation du schéma..."
mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASSWORD" "$DB_NAME" < database/schema.sql

# Configuration des variables d'environnement
echo ""
echo "⚙️ Configuration des variables d'environnement..."

if [ ! -f .env ]; then
    cp config.env.example .env
fi

# Configuration Mikrotik
echo ""
echo "🔧 Configuration Mikrotik..."

read -p "Adresse IP du routeur Mikrotik [192.168.1.1]: " MIKROTIK_HOST
MIKROTIK_HOST=${MIKROTIK_HOST:-192.168.1.1}

read -p "Utilisateur Mikrotik [admin]: " MIKROTIK_USER
MIKROTIK_USER=${MIKROTIK_USER:-admin}

read -s -p "Mot de passe Mikrotik: " MIKROTIK_PASSWORD
echo ""

read -p "Port Mikrotik [8728]: " MIKROTIK_PORT
MIKROTIK_PORT=${MIKROTIK_PORT:-8728}

# Configuration du hotspot
read -p "Nom du réseau WiFi [Connexion_kiznet]: " HOTSPOT_NAME
HOTSPOT_NAME=${HOTSPOT_NAME:-Connexion_kiznet}

read -p "Adresse IP du hotspot [192.168.1.1]: " HOTSPOT_IP
HOTSPOT_IP=${HOTSPOT_IP:-192.168.1.1}

# Configuration Mobile Money
echo ""
echo "💳 Configuration Mobile Money..."

read -p "Clé API Orange Money (optionnel): " ORANGE_API_KEY
read -p "Clé API MTN MoMo (optionnel): " MTN_API_KEY
read -p "Clé API Moov Money (optionnel): " MOOV_API_KEY

# Générer des secrets
SESSION_SECRET=$(openssl rand -base64 32)
JWT_SECRET=$(openssl rand -base64 32)

# Mettre à jour le fichier .env
echo "Mise à jour du fichier .env..."
cat > .env << EOF
# Configuration du serveur
PORT=3000
NODE_ENV=production

# Base de données
DB_HOST=$DB_HOST
DB_PORT=$DB_PORT
DB_NAME=$DB_NAME
DB_USER=$DB_USER
DB_PASSWORD=$DB_PASSWORD

# Configuration Mikrotik
MIKROTIK_HOST=$MIKROTIK_HOST
MIKROTIK_USER=$MIKROTIK_USER
MIKROTIK_PASSWORD=$MIKROTIK_PASSWORD
MIKROTIK_PORT=$MIKROTIK_PORT

# Configuration Mobile Money
ORANGE_MONEY_API_KEY=$ORANGE_API_KEY
MTN_MOMO_API_KEY=$MTN_API_KEY
MOOV_MONEY_API_KEY=$MOOV_API_KEY

# Configuration du hotspot
HOTSPOT_NAME=$HOTSPOT_NAME
HOTSPOT_IP=$HOTSPOT_IP
HOTSPOT_PROFILE=default

# Sécurité
SESSION_SECRET=$SESSION_SECRET
JWT_SECRET=$JWT_SECRET

# Configuration des forfaits (en FCFA)
FORFAIT_1H=200
FORFAIT_4H=500
FORFAIT_1J=1000
FORFAIT_1S=5000
FORFAIT_1M=15000
EOF

# Créer les répertoires nécessaires
echo ""
echo "📁 Création des répertoires..."
mkdir -p logs
mkdir -p uploads
mkdir -p backups

# Configuration des permissions
echo "🔐 Configuration des permissions..."
chmod 755 logs
chmod 755 uploads
chmod 755 backups

# Test de la configuration
echo ""
echo "🧪 Test de la configuration..."

# Test de la base de données
echo "Test de la connexion à la base de données..."
node -e "
const mysql = require('mysql2');
const config = require('./config/database');
config.testConnection().then(result => {
    if (result) {
        console.log('✅ Connexion à la base de données OK');
        process.exit(0);
    } else {
        console.log('❌ Connexion à la base de données échouée');
        process.exit(1);
    }
});
"

# Installation de PM2 pour la production
echo ""
echo "🚀 Installation de PM2 pour la production..."
npm install -g pm2

# Créer le fichier de configuration PM2
cat > ecosystem.config.js << EOF
module.exports = {
  apps: [{
    name: 'kizportail',
    script: 'server.js',
    instances: 1,
    autorestart: true,
    watch: false,
    max_memory_restart: '1G',
    env: {
      NODE_ENV: 'production',
      PORT: 3000
    },
    error_file: './logs/err.log',
    out_file: './logs/out.log',
    log_file: './logs/combined.log',
    time: true
  }]
};
EOF

# Créer le script de démarrage
cat > start.sh << 'EOF'
#!/bin/bash
echo "🚀 Démarrage de KizPortail..."
pm2 start ecosystem.config.js
pm2 save
echo "✅ KizPortail démarré avec PM2"
echo "📊 Utilisez 'pm2 status' pour voir le statut"
echo "📋 Utilisez 'pm2 logs' pour voir les logs"
EOF

chmod +x start.sh

# Créer le script d'arrêt
cat > stop.sh << 'EOF'
#!/bin/bash
echo "🛑 Arrêt de KizPortail..."
pm2 stop kizportail
pm2 delete kizportail
echo "✅ KizPortail arrêté"
EOF

chmod +x stop.sh

# Créer le script de redémarrage
cat > restart.sh << 'EOF'
#!/bin/bash
echo "🔄 Redémarrage de KizPortail..."
pm2 restart kizportail
echo "✅ KizPortail redémarré"
EOF

chmod +x restart.sh

# Créer le script de sauvegarde
cat > backup.sh << 'EOF'
#!/bin/bash
BACKUP_DIR="./backups"
DATE=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="$BACKUP_DIR/kizportail_backup_$DATE.sql"

echo "💾 Sauvegarde de la base de données..."
mysqldump -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASSWORD" "$DB_NAME" > "$BACKUP_FILE"

if [ $? -eq 0 ]; then
    echo "✅ Sauvegarde créée: $BACKUP_FILE"
    # Garder seulement les 7 dernières sauvegardes
    ls -t $BACKUP_DIR/kizportail_backup_*.sql | tail -n +8 | xargs -r rm
else
    echo "❌ Erreur lors de la sauvegarde"
    exit 1
fi
EOF

chmod +x backup.sh

# Finalisation
echo ""
echo "🎉 Installation terminée!"
echo "========================"
echo ""
echo "📋 Informations importantes:"
echo "- Base de données: $DB_NAME sur $DB_HOST:$DB_PORT"
echo "- Routeur Mikrotik: $MIKROTIK_HOST:$MIKROTIK_PORT"
echo "- Réseau WiFi: $HOTSPOT_NAME"
echo "- Port de l'application: 3000"
echo ""
echo "🚀 Pour démarrer KizPortail:"
echo "  ./start.sh"
echo ""
echo "🛑 Pour arrêter KizPortail:"
echo "  ./stop.sh"
echo ""
echo "🔄 Pour redémarrer KizPortail:"
echo "  ./restart.sh"
echo ""
echo "💾 Pour sauvegarder la base de données:"
echo "  ./backup.sh"
echo ""
echo "📊 Pour surveiller l'application:"
echo "  pm2 status"
echo "  pm2 logs"
echo ""
echo "🌐 Accès:"
echo "- Portail captif: http://localhost:3000"
echo "- Administration: http://localhost:3000/admin"
echo "  (Utilisateur: admin, Mot de passe: admin123)"
echo ""
echo "⚠️ N'oubliez pas de:"
echo "1. Changer le mot de passe admin par défaut"
echo "2. Configurer votre routeur Mikrotik"
echo "3. Configurer les APIs Mobile Money"
echo "4. Configurer un reverse proxy (Nginx) pour la production"
echo ""
echo "📚 Documentation: README.md"
echo "🆘 Support: support@kiznet.com"
