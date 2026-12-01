# ROMY

Pilotez votre aspirateur robot **ROMY** (C5, L6 Performance, L6 Animal…) depuis Gladys, **en local** : démarrage, arrêt, retour à la base, niveau de batterie et mode d'aspiration. Gladys parle directement au robot sur votre réseau, sans passer par le cloud ROMY.

## Avant de commencer

- Le robot et Gladys doivent être sur le **même réseau local**.
- Donnez au robot une **adresse IP fixe** dans votre box (réservation DHCP) : c'est par elle que Gladys le retrouve.
- L'interface locale du robot peut être **verrouillée**. Son mot de passe de **8 caractères** est imprimé sous forme de QR code sur l'étiquette placée **sous le bac à poussière**, à l'intérieur du robot.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **ROMY** et cliquez sur **Installer**.
3. Attendez que le conteneur démarre : l'intégration apparaît dans la liste.

## Configuration

Dans l'onglet **Configuration** de l'intégration :

| Champ                              | Rôle                                                                                                             |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Adresse IP du robot                | Par exemple `192.168.1.50`. Ajoutez `:port` seulement si le robot n'écoute ni sur 8080, ni sur 10009, ni sur 80. |
| Mot de passe de l'interface locale | Les 8 caractères de l'étiquette sous le bac à poussière. Laissez vide si l'interface est déjà ouverte.           |
| Intervalle de rafraîchissement (s) | Fréquence de lecture de l'état du robot (15 s par défaut, de 5 à 600 s).                                         |
| Seuil de batterie faible (%)       | Niveau sous lequel le déclencheur « Batterie faible » se lance (20 % par défaut, 0 pour le désactiver).          |

Enregistrez, puis cliquez sur **Tester la connexion** : le nom du robot, son firmware, son état et sa batterie s'affichent. Sinon, le message indique quoi vérifier (adresse, mot de passe, robot allumé).

## Utilisation

Le robot apparaît dans l'onglet **Découverte** de l'intégration : cliquez sur **Ajouter**. L'appareil Gladys regroupe :

- **État** : à l'arrêt, nettoyage, retour à la base, sur sa base, en pause, a besoin d'aide ;
- **Nettoyage** : démarrer (ou reprendre) et arrêter le nettoyage ;
- **Mode d'aspiration** : par défaut, normal, silencieux, intensif, très silencieux, fort, auto ;
- **Retour à la base** ;
- **Batterie** (%) et **En charge** ;
- les compteurs du robot : temps de nettoyage total (h), surface nettoyée (m²), distance parcourue (m), nombre de nettoyages.

## Scènes et tableaux de bord

**Déclencheurs de scène**

- **État du ROMY modifié** : le robot change d'état. Filtrez sur le nouvel état et/ou l'état précédent ; variables `state`, `previous_state`, `battery`.
- **Nettoyage terminé** : le robot a fini de nettoyer (il rentre à sa base ou attend) ; variables `duration_minutes` et `battery`.
- **Batterie faible** : la batterie passe sous le seuil de la configuration ; variable `battery`.
- **Alerte du robot** : robot bloqué ou soulevé, bac à poussière retiré, réservoir d'eau vide (modèles laveurs). Filtrez sur l'alerte ; variables `alert` et `mode`.
- **Robot injoignable** : le robot ne répond plus sur le réseau local ; variable `reason`.

**Actions de scène**

- **Lancer le nettoyage**, avec un mode d'aspiration au choix (ou le mode actuel) ; sortie `started`.
- **Arrêter le robot** ; sortie `stopped`.
- **Retour à la base** ; sortie `sent`.
- **Régler l'aspiration** ; sortie `suction_mode`.
- **Lire l'état du robot** : sorties `reachable`, `state`, `battery`, `charging`, `suction_mode`, pour conditionner les actions suivantes (par exemple « seulement si la batterie dépasse 50 % »).

**Widget de tableau de bord « Aspirateur ROMY »** : la batterie en direct, l'état, le mode d'aspiration, la charge, le bac à poussière, le réservoir d'eau et la connexion, avec les boutons **Démarrer**, **Arrêter**, **Base** et **Aspiration** (choix du mode).

## Aide

Une question ou un problème ? Posez-la sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/prohand/gladys-romy/issues).
