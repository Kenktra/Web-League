# PHONK LEAGUE — Turbo Car Soccer

Un jeu de football automobile 3D, jouable dans le navigateur. 1 contre 1, cinq minutes, buts, boosts et tirs supersoniques.

Direction artistique inspirée de phonkleague.onrender.com : arène sombre, cyan et orange, typographie condensée. Tous les modèles, textures et sons sont créés par le projet ; aucun asset du site de référence n'est copié.

## Lancer le jeu

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # build de production dans dist/
npm run preview  # sert le build
```

## Commandes

| Action | Clavier | Manette |
| --- | --- | --- |
| Accélérer | W / ↑ | RT |
| Freiner / reculer | S / ↓ | LT |
| Diriger | A / D | stick gauche |
| Sauter | ESPACE | A |
| Double saut / flip | ESPACE ×2 + direction | A ×2 |
| Boost | SHIFT | B |
| Drift | CTRL | X |
| Roulade aérienne | Q / E | LB / RB |
| Caméra balle | C | Y |
| Réinitialiser la voiture | R | — |
| Pause | ESC | START |

## Ce qui est jouable

- **Physique maison** à pas fixe 120 Hz : accélération, freinage, marche arrière, grip, drift, saut, double saut, flip directionnel, rotation et contrôle aériens, boost, supersonique.
- **Collisions réelles** : voiture / balle, voiture / voiture, murs et plafond courbes (champ de distance signé), rebonds du ballon, démos à haute vitesse.
- **Match complet** : compte à rebours, chronomètre, buts avec détection dans la cage, tableau des scores, prolongation au but en or, fin au temps ou au nombre de buts.
- **IA** : trois niveaux (rookie, pro, legend). Elle prédit la balle, se place derrière elle, défend, boost et tente des aériens.
- **Caméra** : poursuite voiture, caméra balle, orbite de but, transitions lissées, secousses réglables.
- **Trois arènes** (Neon Docks, Sunset Freeway, Cryo Dome), quatre châssis, personnalisation peinture, finition, jantes et flamme de boost.
- **Effets** : traînées de boost, particules d'impact, ondes de choc, étincelles, éclairage des buts, foule instanciée, ciel et ville en fond.
- **Qualité graphique** low / medium / high / ultra, résolution adaptative sous 45 FPS.
- Sauvegarde locale de la voiture, des réglages et du dernier score.

## Architecture

```
src/
  engine/
    core/     moteur de rendu, boucle à pas fixe, caméra, entrées
    game/     physique voiture et balle, arène SDF, match, IA, réglages
    render/   voitures, ballon, stade, matériaux, textures, FX
    audio/    moteur audio procédural (WebAudio)
  ui/         menu, garage, réglages, HUD, pause, résultat
  data/       châssis et thèmes d'arène
```

Le stade visuel et la collision partagent la même forme : une boîte arrondie analytique. Les modèles de voiture sont loftés depuis des profils de carrosserie, pas des cubes.

## Mécaniques avancées

Le **flip cancel** est actif : pendant un flip avant ou arrière, pousse le stick dans le sens opposé pour arrêter la rotation. L'impulsion et le flip restent consommés, seule la rotation s'arrête. C'est la base du half flip, du musty flick et du breezi flick. Le plafond est praticable (force d'adhérence + plaquage des roues), les murs se conduisent, et les poteaux, la barre et le filet des cages ont leurs propres collisions.

Les réglages exposent la zone morte, la courbe de stick, la sensibilité aérienne et le remappage des touches (saut, boost, drift, air roll gauche/droite, caméra balle, reset). Le stick droit de la manette fait l'air roll.

## Entraînement et laboratoire physique

Le menu `TRAINING` lance l'arène sans bot ni chrono : le ballon revient au centre après chaque but et la touche `R` recentre voiture et ballon. Le panneau `PHYSICS LAB` s'ouvre automatiquement (touche `F3`) : vitesse, boost, état sol/mur/air, sauts, flip, dodge, vitesse angulaire, contacts des quatre roues, ballon, et un banc de tests déterministes (`RUN TESTS`, 25 vérifications : accélération, freinage, boost, sauts, flip, speed flip, flip cancel, powerslide, air roll, flip reset, impact, dribble sur le toit, repos du ballon et de la voiture, montée au mur et au plafond, poteau, bump/démo, énergie de rebond, pinch, kickoff, pads, dribble lancé, réglage live).

Le panneau `TUNING` agit en direct sur dix paramètres (vitesses, accélérations, saut, flip, grip, rebonds) et affiche la valeur de référence Rocket League ramenée à l'échelle de l'arène. Les valeurs sont conservées dans le navigateur.

Les mêmes tests tournent sans navigateur : `npm run test:physics` (exécuté automatiquement avant `npm run build`).

## Contrôles de développement

`window.__PL__` expose le moteur (`matchRef`, `cameraRig`, `renderInfo`) pour inspecter une partie depuis la console.
