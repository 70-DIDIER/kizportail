# Configuration Mikrotik pour KizPortail

Ce guide vous explique comment configurer votre routeur Mikrotik pour fonctionner avec KizPortail.

## Prérequis

- Routeur Mikrotik avec RouterOS 6.0+
- Accès administrateur au routeur
- Interface réseau configurée

## Configuration de base

### 1. Configuration de l'interface

```bash
# Vérifier les interfaces disponibles
/interface print

# Configurer l'interface principale (remplacer ether1 par votre interface)
/interface ethernet set ether1 name=wan

# Créer un bridge pour le LAN
/interface bridge add name=lan
/interface bridge port add bridge=lan interface=ether2
/interface bridge port add bridge=lan interface=ether3
/interface bridge port add bridge=lan interface=ether4
/interface bridge port add bridge=lan interface=ether5
```

### 2. Configuration des adresses IP

```bash
# Adresse IP pour le hotspot
/ip address add address=192.168.1.1/24 interface=lan

# Route par défaut (remplacer par votre passerelle)
/ip route add dst-address=0.0.0.0/0 gateway=192.168.1.1
```

### 3. Configuration du hotspot

```bash
# Activer le hotspot
/ip hotspot setup

# Ou configuration manuelle:
/ip hotspot add name=hotspot1 interface=lan address-pool=hotspot-pool profile=hsprof1

# Créer un pool d'adresses pour le hotspot
/ip pool add name=hotspot-pool ranges=192.168.1.10-192.168.1.200

# Créer un profil hotspot
/ip hotspot user profile add name=hsprof1 session-timeout=1d
```

### 4. Configuration des utilisateurs hotspot

```bash
# Créer un utilisateur de test
/ip hotspot user add name=test password=test123 profile=hsprof1

# Créer un profil temporaire pour les forfaits
/ip hotspot user profile add name=temp-1h session-timeout=1h
/ip hotspot user profile add name=temp-4h session-timeout=4h
/ip hotspot user profile add name=temp-1d session-timeout=1d
/ip hotspot user profile add name=temp-1w session-timeout=1w
/ip hotspot user profile add name=temp-1m session-timeout=1m
```

### 5. Configuration du serveur hotspot

```bash
# Configurer le serveur hotspot
/ip hotspot server profile set hsprof1 html-directory=hotspot login-by=http-chap use-radius=no
```

## Configuration avancée

### 1. Limitation de bande passante

```bash
# Créer des queues pour limiter la bande passante
/queue simple add name=hotspot-limit target=192.168.1.0/24 max-limit=10M/10M
```

### 2. Configuration DNS

```bash
# Configurer les serveurs DNS
/ip dns set servers=8.8.8.8,8.8.4.4
```

### 3. Configuration NAT

```bash
# Règle NAT pour le hotspot
/ip firewall nat add chain=srcnat src-address=192.168.1.0/24 action=masquerade
```

## Configuration des APIs

### 1. Activer l'API

```bash
# Activer l'API sur le port 8728
/ip service set api disabled=no port=8728
```

### 2. Configuration des utilisateurs API

```bash
# Créer un utilisateur pour l'API
/user add name=api-user password=api-password group=full
```

### 3. Configuration des certificats SSL (optionnel)

```bash
# Générer un certificat auto-signé
/certificate add name=api-cert common-name=192.168.1.1
/certificate sign api-cert
/ip service set api certificate=api-cert
```

## Configuration des pages hotspot

### 1. Télécharger les pages personnalisées

```bash
# Créer le répertoire des pages hotspot
/file add name=hotspot-pages

# Télécharger les pages depuis votre serveur KizPortail
/tool fetch url=http://votre-serveur-kizportail/hotspot-pages/login.html dst-path=hotspot-pages/login.html
/tool fetch url=http://votre-serveur-kizportail/hotspot-pages/status.html dst-path=hotspot-pages/status.html
```

### 2. Configurer les pages

```bash
# Configurer le profil hotspot pour utiliser les pages personnalisées
/ip hotspot server profile set hsprof1 html-directory=hotspot-pages
```

## Scripts de maintenance

### 1. Script de nettoyage des utilisateurs expirés

```bash
# Script pour supprimer les utilisateurs expirés
:local users [/ip hotspot user find where profile~"temp-"];
:foreach user in=$users do={
    :local userTime [/ip hotspot user get $user uptime];
    :if ($userTime > 3600) do={
        /ip hotspot user remove $user;
    }
}
```

### 2. Script de surveillance

```bash
# Script pour surveiller les connexions
:local activeUsers [/ip hotspot active print count-only];
:if ($activeUsers > 50) do={
    /log info "Nombre élevé d'utilisateurs connectés: $activeUsers";
}
```

## Dépannage

### Problèmes courants

1. **Les utilisateurs ne peuvent pas se connecter**
   - Vérifier la configuration du hotspot
   - Vérifier les règles de firewall
   - Vérifier la configuration DNS

2. **L'API ne répond pas**
   - Vérifier que le service API est activé
   - Vérifier les permissions utilisateur
   - Vérifier la connectivité réseau

3. **Les pages hotspot ne s'affichent pas**
   - Vérifier le répertoire des pages
   - Vérifier les permissions de fichiers
   - Vérifier la configuration du profil

### Commandes de diagnostic

```bash
# Vérifier le statut du hotspot
/ip hotspot print

# Vérifier les utilisateurs actifs
/ip hotspot active print

# Vérifier les utilisateurs hotspot
/ip hotspot user print

# Vérifier les profils
/ip hotspot user profile print

# Vérifier les services
/ip service print

# Vérifier les logs
/log print
```

## Sécurité

### Recommandations

1. **Changer les mots de passe par défaut**
2. **Désactiver les services inutiles**
3. **Configurer un firewall approprié**
4. **Utiliser HTTPS pour l'API**
5. **Surveiller les logs régulièrement**

### Configuration du firewall

```bash
# Règles de base pour le firewall
/ip firewall filter add chain=input action=accept connection-state=established,related
/ip firewall filter add chain=input action=accept src-address=192.168.1.0/24
/ip firewall filter add chain=input action=drop
```

## Intégration avec KizPortail

### Configuration dans KizPortail

1. **Variables d'environnement**
   ```env
   MIKROTIK_HOST=192.168.1.1
   MIKROTIK_USER=api-user
   MIKROTIK_PASSWORD=api-password
   MIKROTIK_PORT=8728
   ```

2. **Test de connexion**
   ```bash
   # Tester la connexion depuis KizPortail
   curl -k https://192.168.1.1/rest/system/identity
   ```

3. **Synchronisation**
   - Utiliser le bouton "Synchroniser" dans l'interface d'administration
   - Vérifier les logs de synchronisation
   - Surveiller les utilisateurs créés

## Support

Pour plus d'aide:
- Documentation Mikrotik: https://help.mikrotik.com/
- Forum Mikrotik: https://forum.mikrotik.com/
- Support KizPortail: support@kiznet.com
