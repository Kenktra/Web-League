# Quality Report — `<Domaine : Logiciel | 2D | 3D | Audio | Global>`

- **Date :** `<YYYY-MM-DD>`
- **Auditeur / Testeur :** `<qa-tester | code-reviewer | security-auditor | performance-engineer>`
- **Coordinateur :** `<directeur>`
- **Verdict global :** `VALIDÉ | CORRECTIONS REQUISES | BLOQUÉ`

## 1. Périmètre vérifié
- `<Modules, assets, endpoints ou scènes réellement contrôlés>`

## 2. Vérifications exécutées (avec sorties réelles)
| Contrôle | Commande / Méthode exacte | Résultat réel | Statut |
| :--- | :--- | :--- | :--- |
| Compilation / Typecheck | `npx tsc --noEmit` | `<0 erreur / détail>` | `PASS / FAIL` |
| Tests automatisés | `<commande exacte>` | `<X/X passés>` | `PASS / FAIL` |
| Sécurité / Revue / Assets | `<outil ou inspection>` | `<constat factuel>` | `PASS / FAIL` |

## 3. Anomalies et bugs détectés
| ID | Sévérité | Fichier / Asset | Résultat attendu vs observé | Agent propriétaire | Statut |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `Q-001` | `Critique/Bloquant` | `<fichier:ligne>` | `<détail reproductible>` | `<agent>` | `Ouvert` |

## 4. Non-régression & conformité Bloc A
- [ ] Toutes les exigences du Bloc A vérifiées individuellement.
- [ ] Zéro régression constatée sur les fonctionnalités existantes.
- [ ] Toutes les anomalies bloquantes corrigées et revérifiées après la dernière édition.
