# Détecteur de somnolence

Démo en français de la détection d’une fermeture prolongée des yeux. MediaPipe repère les yeux et le navigateur calcule l’EAR (rapport entre la hauteur et la largeur de l’œil). Une fermeture prolongée déclenche une alerte visuelle et sonore.

## Démarrer

Avec Node.js installé, ouvrez un terminal à la racine du projet.

```sh
npm start
```

Ouvrez [la démo locale](http://127.0.0.1:3000). En mode simulation, maintenez la barre espace ou le bouton prévu à cet effet pour déclencher l’alerte. En mode caméra, autorisez l’accès à la webcam. Le modèle et les fichiers MediaPipe sont téléchargés au premier démarrage de la caméra et nécessitent Internet. Si vous hébergez la démo à distance, utilisez HTTPS pour l’accès à la caméra.

## Organisation

- `frontend/index.html` contient l’interface.
- `frontend/styles.css` définit son apparence.
- `frontend/app.mjs` gère la caméra, la simulation, le graphique et l’alerte sonore.
- `frontend/detection.mjs` calcule l’EAR et suit la durée de fermeture.
- `backend/server.mjs` sert les fichiers du frontend en HTTP, sans dépendance npm. Le port par défaut est 3000 et se règle avec la variable `PORT`.

La vidéo et les mesures sont traitées dans le navigateur. Le serveur sert uniquement les fichiers du projet. Pour un hébergement statique, publiez le contenu de `frontend/`.

## Git

Utilisez ce dossier comme racine de votre dépôt. Les sources, le guide de démarrage et le fichier `.gitignore` sont prêts à être ajoutés au premier commit.
