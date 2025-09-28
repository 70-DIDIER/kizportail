# KizPortail - Système de Gestion d'Accès Internet Automatique

## Description

KizPortail est un système complet de gestion d'accès Internet automatique via un portail captif. Il permet aux utilisateurs de se connecter à un réseau WiFi local, choisir un forfait Internet, payer via Mobile Money, et obtenir un accès immédiat à Internet sans mot de passe.

## Fonctionnalités

### 🚀 Portail Captif Web
- Interface de connexion automatique
- Page de choix des forfaits
- Intégration de paiements Mobile Money (Orange Money, MTN MoMo, Moov Money)
- Gestion automatique des accès après paiement
- Interface responsive et moderne

### 📊 Tableau de Bord d'Administration
- Statistiques en temps réel
- Gestion des utilisateurs et sessions
- Gestion des forfaits
- Suivi des paiements
- Logs système
- Synchronisation avec Mikrotik

### 🔧 Intégration Mikrotik
- Configuration automatique des utilisateurs hotspot
- Gestion des sessions actives
- Synchronisation des accès
- Support des profils temporaires

### 💳 Paiements Mobile Money
- Support Orange Money
- Support MTN MoMo
- Support Moov Money
- Traitement automatique des paiements
- Webhooks de confirmation

## Architecture Technique

### Composants
1. **Serveur Web Node.js** - Portail captif et API
2. **Base de données MySQL** - Stockage des données
3. **Routeur Mikrotik** - Gestion du hotspot
4. **APIs Mobile Money** - Traitement des paiements

### Technologies Utilisées
- **Backend**: Node.js, Express.js
- **Base de données**: MySQL
- **Frontend**: EJS, Bootstrap 5, Chart.js
- **APIs**: Mikrotik RouterOS API, Mobile Money APIs
- **Sécurité**: bcryptjs, helmet, express-rate-limit

## Installation

### Prérequis
- Node.js 16+ 
- MySQL 8.0+
- Routeur Mikrotik avec RouterOS
- Accès aux APIs Mobile Money

### 1. Cloner le projet
```bash
git clone https://github.com/votre-repo/kizportail.git
cd kizportail
```

### 2. Installer les dépendances
```bash
npm install
```

### 3. Configuration de la base de données
```bash
# Créer la base de données
mysql -u root -p < database/schema.sql
```

### 4. Configuration des variables d'environnement
```bash
cp config.env.example .env
# Éditer le fichier .env avec vos paramètres
```

### 5. Configuration Mikrotik
- Configurer le routeur en mode Hotspot
- Créer un profil par défaut
- Configurer les paramètres dans `.env`

### 6. Démarrage
```bash
# Mode développement
npm run dev

# Mode production
npm start
```

## Configuration

### Variables d'environnement (.env)

```env
# Serveur
PORT=3000
NODE_ENV=production

# Base de données
DB_HOST=localhost
DB_PORT=3306
DB_NAME=kizportail
DB_USER=root
DB_PASSWORD=votre_mot_de_passe

# Mikrotik
MIKROTIK_HOST=192.168.1.1
MIKROTIK_USER=admin
MIKROTIK_PASSWORD=admin
MIKROTIK_PORT=8728

# Mobile Money
ORANGE_MONEY_API_KEY=votre_cle_api
MTN_MOMO_API_KEY=votre_cle_api
MOOV_MONEY_API_KEY=votre_cle_api

# Hotspot
HOTSPOT_NAME=Connexion_kiznet
HOTSPOT_IP=192.168.1.1
HOTSPOT_PROFILE=default

# Sécurité
SESSION_SECRET=votre_secret_session
JWT_SECRET=votre_secret_jwt
```

### Configuration Mikrotik

1. **Activer le Hotspot**:
```
/ip hotspot setup
```

2. **Créer un profil par défaut**:
```
/ip hotspot user profile add name=default
```

3. **Configurer l'interface**:
```
/ip hotspot interface add interface=ether1
```

## Utilisation

### Portail Captif
1. Les utilisateurs se connectent au WiFi "Connexion_kiznet"
2. Ils sont automatiquement redirigés vers le portail captif
3. Ils choisissent un forfait et saisissent leurs informations
4. Ils paient via Mobile Money
5. L'accès Internet est automatiquement activé

### Administration
1. Accéder à `/admin` avec les identifiants admin
2. Gérer les utilisateurs, forfaits et paiements
3. Surveiller les statistiques en temps réel
4. Synchroniser avec Mikrotik si nécessaire

## API Endpoints

### Authentification
- `GET /` - Portail captif principal
- `GET /packages` - Liste des forfaits
- `POST /select-package` - Sélection d'un forfait
- `POST /process-payment` - Traitement du paiement

### Administration
- `GET /admin` - Tableau de bord
- `GET /admin/users` - Gestion des utilisateurs
- `GET /admin/packages` - Gestion des forfaits
- `GET /admin/payments` - Gestion des paiements
- `GET /admin/mikrotik` - Gestion Mikrotik

### API REST
- `GET /api/stats` - Statistiques générales
- `GET /api/users/active` - Utilisateurs actifs
- `POST /api/users/:id/disconnect` - Déconnecter un utilisateur
- `GET /api/mikrotik/sessions` - Sessions Mikrotik
- `POST /api/mikrotik/sync` - Synchroniser avec Mikrotik

## Sécurité

### Mesures implémentées
- Authentification admin avec bcrypt
- Rate limiting sur les API
- Validation des données d'entrée
- Protection CSRF
- Headers de sécurité avec Helmet
- Sessions sécurisées

### Recommandations
- Utiliser HTTPS en production
- Changer les mots de passe par défaut
- Configurer un firewall
- Surveiller les logs régulièrement
- Mettre à jour les dépendances

## Déploiement

### Production avec PM2
```bash
npm install -g pm2
pm2 start server.js --name kizportail
pm2 startup
pm2 save
```

### Docker (optionnel)
```bash
docker build -t kizportail .
docker run -p 3000:3000 kizportail
```

### Nginx (reverse proxy)
```nginx
server {
    listen 80;
    server_name votre-domaine.com;
    
    location / {
        proxy_pass http://localhost:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

## Monitoring et Maintenance

### Logs
- Logs système dans la base de données
- Logs d'erreur dans la console
- Rotation automatique des logs anciens

### Sauvegarde
```bash
# Sauvegarde de la base de données
mysqldump -u root -p kizportail > backup_$(date +%Y%m%d).sql
```

### Surveillance
- Vérifier la connexion Mikrotik régulièrement
- Surveiller les paiements échoués
- Nettoyer les sessions expirées
- Mettre à jour les forfaits selon les besoins

## Dépannage

### Problèmes courants

1. **Connexion Mikrotik échouée**
   - Vérifier les paramètres dans `.env`
   - Tester la connectivité réseau
   - Vérifier les permissions utilisateur

2. **Paiements non traités**
   - Vérifier les clés API Mobile Money
   - Contrôler les webhooks
   - Vérifier les logs de paiement

3. **Utilisateurs non connectés**
   - Vérifier la configuration hotspot
   - Synchroniser avec Mikrotik
   - Contrôler les sessions actives

### Support
- Consulter les logs système
- Vérifier la configuration
- Tester les composants individuellement

## Contribution

1. Fork le projet
2. Créer une branche feature
3. Commiter les changements
4. Pousser vers la branche
5. Ouvrir une Pull Request

## Licence

Ce projet est sous licence MIT. Voir le fichier `LICENSE` pour plus de détails.

## Contact

- **Email**: support@kiznet.com
- **Site web**: https://kiznet.com
- **Documentation**: https://docs.kiznet.com

---

**KizPortail** - Simplifiez l'accès Internet avec un portail captif intelligent.
