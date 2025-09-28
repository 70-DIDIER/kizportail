const express = require('express');
const session = require('express-session');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware de sécurité
app.use(helmet());
app.use(cors());

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 // limite de 100 requêtes par IP
});
app.use(limiter);

// Configuration des sessions
app.use(session({
  secret: process.env.SESSION_SECRET || 'kizportail-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false, maxAge: 24 * 60 * 60 * 1000 } // 24 heures
}));

// Middleware pour parser les données
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Configuration des vues EJS
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Servir les fichiers statiques
app.use(express.static(path.join(__dirname, 'public')));

// Routes principales
app.use('/', require('./routes/auth'));
app.use('/admin', require('./routes/admin'));
app.use('/api', require('./routes/api'));
app.use('/payment', require('./routes/payment'));

// Route de test pour vérifier que le serveur fonctionne
app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    message: 'KizPortail est opérationnel',
    timestamp: new Date().toISOString()
  });
});

// Route de redirection pour le portail captif
app.get('/captive', (req, res) => {
  res.render('captive-portal', {
    title: 'Connexion KizNet',
    hotspotName: process.env.HOTSPOT_NAME || 'Connexion_kiznet'
  });
});

// Gestion des erreurs 404
app.use((req, res) => {
  res.status(404).render('error', {
    title: 'Page non trouvée',
    message: 'La page demandée n\'existe pas'
  });
});

// Gestion des erreurs globales
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).render('error', {
    title: 'Erreur serveur',
    message: 'Une erreur interne s\'est produite'
  });
});

// Démarrage du serveur
app.listen(PORT, () => {
  console.log(`🚀 KizPortail démarré sur le port ${PORT}`);
  console.log(`📱 Portail captif accessible sur: http://localhost:${PORT}/captive`);
  console.log(`⚙️  Administration: http://localhost:${PORT}/admin`);
});

module.exports = app;
