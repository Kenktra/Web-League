# Dependency Map

## Graphe de dépendances inter-tâches et inter-domaines

```text
T-001 (Architecture / DA / Concept)
  |
  +---> T-002 (Lot A - parallèle) ---+
  |                                   +---> T-004 (Intégration) ---> T-005 (Review / Sécurité / QA)
  +---> T-003 (Lot B - parallèle) ---+
```

## Table des dépendances bloquantes

| ID Dépendance | Tâche Amont (Émetteur) | Tâche Aval (Destinataire) | Livrable / Jalon requis | Bloquant | État vérifié |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `D-001` | `T-001` (`<agent>`) | `T-002` (`<agent>`) | `<ex. Contrat API figé / Gel géométrique / Gel armature>` | `Oui` | `En attente` |

## Règles de parallélisme actif
- Les tâches sans dépendance non satisfaite et portant sur des fichiers strictement disjoints passent à `ready` et peuvent s'exécuter en parallèle (`invoke_subagent`, `run_workflow` `parallel()`, ou `swarm` avec `workspace: "share"`/`"branch"`).
- Aucune tâche aval ne démarre sur supposition : le livrable amont doit être reçu et vérifié sur disque.
