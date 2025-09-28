# Utiliser Node.js 18 Alpine comme image de base
FROM node:18-alpine

# Définir le répertoire de travail
WORKDIR /app

# Copier les fichiers package
COPY package*.json ./

# Installer les dépendances
RUN npm ci --only=production

# Copier le code source
COPY . .

# Créer un utilisateur non-root
RUN addgroup -g 1001 -S nodejs
RUN adduser -S kizportail -u 1001

# Changer la propriété des fichiers
RUN chown -R kizportail:nodejs /app
USER kizportail

# Exposer le port
EXPOSE 3000

# Créer le répertoire des logs
RUN mkdir -p /app/logs

# Commande de démarrage
CMD ["node", "server.js"]
