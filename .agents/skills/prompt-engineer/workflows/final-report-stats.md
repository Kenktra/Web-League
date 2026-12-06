# Workflow 4 — Statistiques et rapport final de modification

Ce workflow définit le protocole déterministe et compact pour produire le rapport statistique final à la clôture de chaque tâche modifiant un projet (code, configuration, documentation ou assets).

---

## 1. Principe et déclenchement

- **Condition de clôture :** aucune tâche ayant modifié des fichiers du projet n'est considérée comme entièrement terminée tant que le **`### Bilan de la tâche`** n'a pas été généré à partir des modifications **réelles** (jamais prévues).
- **Questions / analyses pures sans modification de fichier :** ne pas polluer la réponse avec un tableau de zéros.
- **Modification mineure :** rester ultra-compact (bloc chiffré minimal + résumé court + statut tests/build) sans lister tous les fichiers.
- **Tâche multi-agents :** lorsque plusieurs agents participent, `prompt-engineer` exécute le calcul **une seule fois** sur le diff global consolidé du projet et produit **un seul rapport final global** — ne jamais additionner les chiffres déclarés individuellement par chaque sous-agent.

---

## 2. Protocole de calcul vérifié (outil local prioritaire)

Utiliser en priorité l'utilitaire déterministe local `~/.gemini/config/skills/prompt-engineer/scripts/compute_task_stats.py` (Python stdlib + option C1 TypeScript Compiler API via `ts_ast_extract.mjs` si `typescript` est installé dans le projet + détection C2 des dépendances).

### Étape A — Point de référence au début de la tâche (avant toute écriture)
1. **Dépôt Git propre :** relever le SHA de départ : `git -C "<repo>" rev-parse HEAD` (`<base_sha>`).
2. **Dépôt Git déjà modifié (dirty) ou dossier hors Git :** capturer une baseline initiale dans un fichier temporaire (ex. dossier scratch de la conversation, jamais commité dans le projet) :
   ```powershell
   python "$env:USERPROFILE\.gemini\config\skills\prompt-engineer\scripts\compute_task_stats.py" --repo "<repo>" --init-baseline "<tmp-baseline.json>"
   ```

### Étape B — Calcul consolidé en fin de tâche (après la dernière édition et les tests)
- **Dépôt Git avec `<base_sha>`** (couvre **tous les commits intermédiaires** de la tâche + staged + unstaged + untracked) :
  ```powershell
  python "$env:USERPROFILE\.gemini\config\skills\prompt-engineer\scripts\compute_task_stats.py" --repo "<repo>" --base "<base_sha>" --format markdown
  ```
- **Avec baseline capturée (Git dirty ou hors Git) :**
  ```powershell
  python "$env:USERPROFILE\.gemini\config\skills\prompt-engineer\scripts\compute_task_stats.py" --repo "<repo>" --baseline "<tmp-baseline.json>" --format markdown
  ```
- Ajouter `--format json` uniquement si une inspection machine détaillée est nécessaire.

### Garanties intégrées au script
1. **Exclusions automatiques :** `node_modules/`, `dist/`, `build/`, `out/`, `target/`, `__pycache__/`, `.venv/`, `.git/`, lockfiles (`package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`, `Cargo.lock`, `poetry.lock`, `uv.lock`, `go.sum`), fichiers minifiés (`*.min.*`), sourcemaps (`*.map`), fichiers générés (`*.generated.*`, `*.pb.go`, `*_pb2.py`, `*.g.dart`) et binaires compilés.
2. **Séparation stricte :** code pur vs configuration vs documentation vs assets.
3. **Code pur & déplacements :** exclut commentaires et lignes vides pour les langages supportés (Python AST/`tokenize`, TS/JS, C#/Java/Go/Rust/C/C++/PHP/Kotlin/Swift/Dart/CSS/GLSL, GDScript, Lua/Luau, SQL, Shell/PS1, HTML/Vue/Svelte) et détecte les renommages (`git diff -M -C`) ainsi que les lignes/fonctions déplacées afin de ne pas les compter comme créations complètes. Si un fichier utilise une grammaire non filtrée, le script le signale explicitement.
4. **Analyse réelle des fonctions et classes :**
   - Python : AST officiel (`ast.parse`) avec noms qualifiés (`Classe.methode`).
   - TypeScript / JavaScript : TypeScript Compiler API (`ts_ast_extract.mjs`) si `typescript` est installé localement dans le projet, sinon analyseur structurel Python.
   - C#, GDScript, Lua/Luau, Go, Rust, Java, Kotlin, Swift, PHP, C/C++, SQL : extracteurs structurels dédiés.
   - Langages sans fonctions extractibles (ex. CSS/HTML seul) : retourne `N/D` (zéro approximation).
5. **Distinction stricte :** une fonction existante dont le corps change est comptée dans **Modifiées**, jamais dans **Créées** ; une fonction dont seul un commentaire ou le numéro de ligne change n'est comptée ni créée ni modifiée.

---

## 3. Sélection intelligente des statistiques contextuelles

Ne jamais afficher toutes les catégories à la fois. N'ajouter dans **`Autres statistiques utiles`** que les métriques réellement pertinentes et vérifiables pour le type de projet et la tâche réalisée :

| Profil projet | Métriques contextuelles pertinentes (sélectionner uniquement celles applicables) |
| :--- | :--- |
| **Programmation / logiciels** | Classes (`+X / ~Y / -Z`), Interfaces (`+X / ~Y / -Z`), Modules créés, Dépendances ajoutées/retirées/maj *(auto C2)*, Bugs corrigés, Erreurs de compilation avant/après, Tests réussis/échoués, Couverture si disponible, Complexité si réellement utile. |
| **Jeux vidéo** | Systèmes de jeu ajoutés/modifiés, Mécaniques créées/corrigées, Assets ajoutés/remplacés/supprimés, Scènes créées/modifiées, Ennemis/objets/compétences/événements ajoutés, Bugs gameplay corrigés, FPS/perf avant/après si mesurée, Tests. |
| **Web et UI/UX** | Pages créées/modifiées, Composants UI ajoutés/modifiés/supprimés, Boutons et interactions implémentés, Routes créées/supprimées, Améliorations responsive, Problèmes d'accessibilité corrigés, Erreurs lint/build. |
| **Assets 2D et 3D** | Assets créés/modifiés/supprimés, Sprites/animations, Modèles 3D, Textures/matériaux, Taille totale des nouveaux/modifiés assets, Formats utilisés, Assets intégrés vs restant à intégrer. |
| **Base de données** | Tables créées/modifiées/supprimées, Colonnes ajoutées/retirées, Requêtes créées/modifiées, Index ajoutés/supprimés, Migrations réalisées, Tests de requêtes exécutés. |

---

## 4. Format obligatoire du rapport final

Toujours présenter la clôture dans ce format court et lisible :

```markdown
### Bilan de la tâche

**Modifications du code**
- Lignes ajoutées : `+X`
- Lignes supprimées : `-X`
- Bilan net : `±X`
- Fichiers modifiés : `X`
- Fichiers créés : `X`
- Fichiers supprimés : `X`

**Fonctions**
- Créées : `X`
- Modifiées : `X`
- Supprimées : `X`

**Autres statistiques utiles**
- Classes : `+X / ~Y / -Z`
- Dépendances : `+X / -Y`
- Bugs corrigés : `X`
- Tests : `X réussis / X échoués` *(ou `Tests non exécutés`)*
- Build : `Réussi / Échoué / Non exécuté`

**Changements importants**
- Point 1 (résumé factuel)
- Point 2
- Point 3 (3 à 6 points maximum)

**Validation**
- Tests : `<commande exécutée et résultat réel, ou Tests non exécutés>`
- Fonctionnalités vérifiées : `<résultat factuel>`
- Régressions : `Aucune détectée` *(ou description exacte)*
```

---

## 5. Règles strictes de fiabilité et sobriété

1. **Zéro invention / zéro estimation :** si une métrique ne peut être vérifiée factuellement, indiquer `N/D` ou l'omettre si non pertinente.
2. **Honnêteté sur les tests :**
   - Ne **jamais** écrire `Tous les tests réussis` si toute la suite n'a pas été réellement exécutée après la dernière modification.
   - Si aucun test n'a été lancé, écrire explicitement **`Tests non exécutés`**.
3. **Précision commentaires/doc :** si une mesure brute Git inclut des commentaires ou de la documentation (par exemple en absence du script ou pour un langage non filtré), le préciser brièvement plutôt que de la présenter comme du code pur.
4. **Sobriété tokens :** ne pas répéter le journal d'exécution, ne pas énumérer chaque fichier modifié sauf demande utilisateur, garder les rapports détaillés disponibles uniquement à la demande.
