# Wordle français

Jeu quotidien de type Wordle, avec frontend HTML/CSS/JavaScript natif et backend Node.js/Express. Aucun framework frontend et aucune base de données.

## Fonctionnement

- Un mot de cinq lettres est sélectionné pour chaque date civile à Paris (`Europe/Paris`).
- Le mot du jour est déterministe pour une date et un secret serveur donnés : un redémarrage ne change donc pas le mot.
- Chaque navigateur reçoit un identifiant aléatoire dans un cookie `HttpOnly`. Une partie quotidienne est conservée en mémoire côté serveur pour cet identifiant.
- Le joueur dispose de six propositions. Une proposition invalide ou absente du dictionnaire ne consomme pas d'essai.
- Le mot secret et le calcul des couleurs restent côté serveur. Le secret n'est inclus dans la réponse API qu'après une victoire ou la sixième tentative perdante.
- Il n'existe pas de route pour recommencer une partie.
- À la date suivante à Paris, la partie précédente est réinitialisée. Le navigateur interroge le serveur périodiquement et lors du retour sur l'onglet.
- Le clavier virtuel fonctionne sur mobile. Les touches physiques sont également prises en charge.

## Prérequis

- Node.js 20 ou plus récent (testé ici avec Node.js 22).
- npm.

## Installation

1. Décompresser l'archive du projet.
2. Ouvrir un terminal dans le dossier `wordle-fr`.
3. Installer Express :

   ```bash
   npm install
   ```

4. Créer un secret serveur d'au moins 16 caractères. Exemple avec OpenSSL :

   ```bash
   openssl rand -hex 32
   ```

5. Définir la variable `WORDLE_SECRET` dans le terminal, en remplaçant la valeur par le résultat de la commande précédente.

   Linux / macOS :

   ```bash
   export WORDLE_SECRET="COLLER_ICI_LE_SECRET_GENERE"
   ```

   PowerShell :

   ```powershell
   $env:WORDLE_SECRET="COLLER_ICI_LE_SECRET_GENERE"
   ```

6. Démarrer le serveur :

   ```bash
   npm start
   ```

7. Ouvrir <http://localhost:3000> dans le navigateur.

Le port peut être modifié avec la variable d'environnement `PORT`.

### Pourquoi `WORDLE_SECRET` ?

Ce n'est pas le mot du jour : c'est une clé privée utilisée par HMAC-SHA256 pour choisir de façon déterministe un mot à partir de la date parisienne. Elle permet de garder le même mot après un redémarrage tout en rendant les futurs mots difficiles à prédire à partir du code et du fichier de solutions. Elle n'est pas envoyée au navigateur. Cette configuration est un choix technique de sécurité, pas une règle du jeu.

### Important concernant le secret

- Ne jamais envoyer `WORDLE_SECRET` au navigateur.
- Ne pas publier ce secret ni le déposer dans un dépôt Git.
- Garder le même secret entre les redémarrages et les déploiements, sinon la sélection du mot pour une date donnée peut changer.

## Dictionnaire

Le fichier fourni `data/Lexique382.tsv` est conservé sans modification. Le serveur lit uniquement la première colonne, intitulée `ortho`, puis retient les entrées de cinq lettres ASCII (`a` à `z`) pour lesquelles les propositions sont autorisées.

Le fichier `data/solutions.txt` contient exactement 100 mots distincts. Chaque solution doit également exister dans le dictionnaire `ortho`. Le serveur vérifie ces contraintes au démarrage.

Pour remplacer le dictionnaire, remplacer `data/Lexique382.tsv` par un TSV dont la première colonne s'appelle `ortho`. Il est également possible de définir `DICTIONARY_PATH` et `SOLUTIONS_PATH`.

## API

### `GET /api/game`

Retourne la date parisienne, le statut, le nombre d'essais et les propositions déjà jouées. Le mot secret n'est pas transmis tant que la partie est en cours.

### `POST /api/game/guess`

Corps JSON :

```json
{ "guess": "pelle" }
```

- `200` : proposition acceptée ; retourne les couleurs et l'état de la partie.
- `400` : format invalide (autre que cinq lettres ASCII).
- `422` : mot absent du dictionnaire.
- `409 GAME_OVER` : partie terminée ; aucun essai supplémentaire n'est accepté.
- `409 DAY_CHANGED` : la date a changé depuis le dernier état connu ; la partie a été réinitialisée et la proposition n'est pas comptabilisée.

Couleurs retournées : `green`, `yellow`, `red`. Les cases non jouées restent côté interface avec leur état neutre.

## Tests

Lancer :

```bash
npm test
```

Les tests utilisent `node:test` et couvrent notamment :

- l'exemple `LAMPE` / `PELLE` donnant jaune, rouge, jaune, rouge, vert ;
- les propositions mal formées et les mots inconnus sans consommation d'essai ;
- l'équivalence majuscules/minuscules ;
- l'absence de fuite du mot avant la fin ;
- la révélation du mot après victoire et défaite ;
- le blocage explicite d'une septième proposition après six essais ;
- le changement de date et la réinitialisation ;
- la persistance de la partie lors d'une actualisation avec le même cookie ;
- l'absence de route de nouvelle partie.

## Limites connues

- Les parties sont stockées en mémoire serveur, conformément au choix sans base de données. Un redémarrage du processus conserve le mot quotidien (si `WORDLE_SECRET` ne change pas), mais efface les essais et l'état des parties en cours. Une persistance dans un fichier JSON serait nécessaire pour survivre aux redémarrages sans base de données.
- L'identifiant de cookie limite le recommencement ordinaire dans le même navigateur, mais sans compte utilisateur il ne permet pas de garantir une partie unique par personne : supprimer le cookie ou utiliser un autre navigateur crée une nouvelle identité.
- Le renouvellement est calculé avec le fuseau `Europe/Paris`, qui gère les changements d'heure été/hiver.
- La sélection des 100 solutions est une liste éditoriale. Le lexique fournit les catégories morphosyntaxiques, mais certaines ambiguïtés de sens ne peuvent pas être tranchées automatiquement avec certitude.

### État connu de la suite de tests pour cette livraison

Le test de doublons `PEEEE` avec le secret `LAMPE` a été corrigé après validation : le résultat attendu est `yellow, red, red, red, green`, car la case verte en dernière position réserve l'unique `E` avant l'attribution des jaunes.

Les tests d'API utilisent **Express lui-même** : `test-support/helpers.js` importe `createApp` depuis `src/app.js`, démarre un vrai serveur HTTP local et envoie des requêtes HTTP avec `fetch`. Il n'y a pas de remplaçant/mock d'Express dans cette suite.

Lors de la préparation de cette livraison, les 7 tests de `test/logic.test.js` ont réussi. L'exécution de `npm test` a échoué avant de lancer les tests d'API, car le paquet `express` n'était pas installé (`MODULE_NOT_FOUND`). La tentative `npm install` a expiré dans cet environnement. Il faut donc exécuter `npm install`, puis `npm test`, pour obtenir le résultat complet sur Express réel. Aucun test d'API n'est présenté comme réussi dans cet environnement.
