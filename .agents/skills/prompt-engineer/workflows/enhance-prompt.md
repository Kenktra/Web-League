# Workflow 2 — Amélioration du prompt (Format 14 sections + Séparation A / B / C)

## 1. Règles de rédaction impératives

- Corriger l'orthographe, la grammaire et les formulations vagues **sans jamais perdre, édulcorer ni remplacer** une exigence de l'utilisateur.
- Organiser les besoins par catégories claires et décomposer les fonctionnalités complexes en sous-tâches ordonnées par dépendances.
- Décrire le comportement observable attendu, les cas limites (entrées invalides, états vides, déconnexion, erreurs, multi-résolutions) et les interactions avec l'existant.
- Écrire de façon autonome et sans ambiguïté pour qu'un autre agent puisse exécuter sans deviner les intentions.

## 2. Séparation stricte A / B / C

Dans toute restitution utilisateur et dans le cahier des charges transmis :

- **A. Demandes originales** : liste fidèle et exhaustive des exigences formulées par l'utilisateur (obligatoires).
- **B. Précisions techniques nécessaires** : compléments techniques indispensables pour réaliser A proprement sans bug ni régression (types, gestion d'erreurs, sécurité, nettoyage de listeners, rétrocompatibilité).
- **C. Améliorations facultatives proposées** : idées à valeur ajoutée (UX, performance, ergonomie, refacto, cas particuliers bonus) qui **ne doivent pas** être implémentées silencieusement si elles modifient le comportement demandé. Elles attendent l'accord explicite de l'utilisateur.

## 3. Gabarit obligatoire en 14 sections

Utilise ce modèle complet (si une section ne s'applique pas, indique brièvement « Aucune / Non applicable » plutôt que d'inventer du contenu) :

```markdown
## Prompt amélioré — <Titre court>

### 1. Objectif général
<Résultat final clair et vérifiable.>

### 2. Contexte du projet
<Type de projet, stack, conventions, référence à `.agents/project-context/`.>

### 3. État actuel des fonctionnalités
<Synthèse factuelle de ce qui existe déjà dans les fichiers inspectés.>

### 4. Demandes originales (Bloc A — à respecter intégralement)
- <Exigence utilisateur 1>
- <Exigence utilisateur 2>

### 5. Fonctionnalités à modifier
- <Fonctionnalité existante> : <comportement actuel> → <comportement demandé>

### 6. Fonctionnalités à ajouter
- <Nouvelle fonctionnalité> : <comportement détaillé, entrées, sorties, cas particuliers>

### 7. Contraintes techniques (inclut Bloc B — précisions techniques)
- <Types, versions, sécurité, performance, conventions, gestion d'erreurs>

### 8. Règles à ne pas modifier
- <Invariants issus de `decisions-and-rules.md` et fonctionnalités à préserver>

### 9. Interactions avec les fonctionnalités existantes
- <Modules, événements, données, UI ou tests impactés>

### 10. Plan d'exécution
1. <Sous-tâche 1 — dépendances — fichiers ciblés — agent>
2. <Sous-tâche 2 — ...>

### 11. Agents concernés (et Skills à lire)
- `<agent>` : <périmètre exclusif de fichiers> — Skills : `<skill-1>`, `<skill-2>`

### 12. Critères de réussite
- [ ] <Critère observable et mesurable 1>
- [ ] <Critère observable et mesurable 2>

### 13. Tests obligatoires
- <Compilation / typecheck exact>
- <Tests unitaires / d'intégration existants + nouveaux cas>
- <Vérification UI / console / interactions réelles si applicable>

### 14. Résultats attendus
<Livrables concrets, fichiers attendus et format du compte rendu.>

---
### Propositions facultatives (Bloc C — soumises à validation utilisateur)
- <Proposition 1 — bénéfice et impact, non exécutée sans accord>
```

## 4. Comportement selon le mode actif (`config.json`)

- **Mode `validation` (défaut) :**
  1. Présente le prompt amélioré (14 sections), les éventuelles contradictions/questions, le plan d'exécution et le Bloc C séparé.
  2. Demande explicitement la validation de l'utilisateur (ex. valider le plan tel quel, valider avec certains éléments du Bloc C, ou ajuster un point) **avant** toute modification de code ou délégation d'écriture.
- **Mode `auto` :**
  1. Si une **contradiction véritable** ou une **action destructive / suppression de fonctionnalité** apparaît, demande clarification à l'utilisateur avant d'agir.
  2. Sinon, enchaîne immédiatement sur `workflows/delegate-and-verify.md` en n'exécutant que **A + B** (et en listant **C** séparément dans le rapport final sans l'imposer silencieusement).
