# Workflow 5 — Surveillance du contexte, résilience API et bascule Free LLM (`$0`)

Ce guide définit la gestion proactive du contexte, la résilience aux erreurs API, la préservation de l'état par résumé de reprise (11 sections) et le retour stabilisé au modèle principal, en s'appuyant sur l'infrastructure centralisée `free-llm` (`~/.free-llm/config.json` + `~/.free-llm/state.db`).

---

## 1. Limites techniques réelles d'Antigravity (transparence absolue)

| Capacité | Flux routé via `free-llm` (CLI / proxy `127.0.0.1:8787`) | Session interactive Antigravity native |
| :--- | :--- | :--- |
| **Mesure exacte des tokens / contexte** | **Réelle** (`usage.total_tokens` / `context_length` + `safe_prompt_tokens`). | **Non exposée** aux outils de l'agent → utiliser uniquement une **estimation** clairement étiquetée `(estimation)`, jamais une fausse mesure exacte. |
| **Quotas & rate limits API** | **Réels** (`state.db` RPM/RPD/TPM/TPD + en-têtes temps réel `x-ratelimit-remaining-*` C1 + `retry-after`). | **Non exposés** (quota compte Antigravity inaccessible à l'agent). Toujours distinguer contexte de conversation vs quota API. |
| **Bascule automatique de modèle** | **Automatique à 100 %** (retry borné + sélection multicritères `$0` + bascule + notification `[ALERTE — SWITCH LLM]`). | **Non automatisable** par l'agent (le sélecteur de modèle de la session IDE reste manuel). Ne jamais prétendre avoir changé le modèle natif de la session. |
| **Préservation de tâche (11 sections)** | **Automatique** (`handoff_checkpoints` dans `state.db`, réinjectable via `free-llm ask --handoff-id`). | **Automatique** (génération + sauvegarde du résumé de reprise prêt pour `/compact`, bascule manuelle ou délégation `free-llm`). |

---

## 2. Seuils configurables de surveillance du contexte (`~/.free-llm/config.json`)

Valeurs centralisées par défaut (`free-llm failover status` / modifiables via `free-llm failover config`) :

- **`<= 30 %` restant — Niveau de vigilance :** limiter les lectures volumineuses, privilégier les lectures ciblées par plages de lignes, éviter toute surcharge de contexte.
- **`<= 20 %` restant — Préparation de la bascule :** générer et sauvegarder immédiatement le **résumé de reprise structuré (11 sections)** (`free-llm failover handoff-save`) et pré-évaluer les modèles gratuits compatibles (`free-llm failover select-backup`).
- **`<= 15 %` restant — Déclenchement de la bascule :** ne jamais attendre `0 %`.
  - Pour les sous-tâches/flux exécutables via `free-llm` : basculer automatiquement vers le modèle gratuit `$0` sélectionné avec le `--handoff-id` sauvegardé et émettre `[ALERTE — SWITCH LLM]`.
  - Si aucun modèle gratuit compatible n'est disponible : alerter l'utilisateur et arrêter proprement (**jamais** de modèle payant).
  - Pour la session interactive Antigravity : présenter l'alerte honnête (estimation), fournir le résumé de reprise 11 sections sauvegardé et inviter à `/compact` ou à un changement manuel de modèle dans l'UI.

---

## 3. Critères de sélection du modèle gratuit de secours (`$0` strict)

`BackupModelSelector` (`free-llm failover select-backup`) filtre et classe automatiquement les candidats gratuits configurés dans `~/.free-llm/config.json` selon 7 critères :
1. **Coût nul strict (`$0 / $0`)** — validé par `StrictFreePolicy` (aucun modèle payant, aucun crédit d'essai à carte bancaire).
2. **Disponibilité réelle** — fournisseur/modèle activés, clé présente dans `wincred`/env (jamais affichée), hors cooldown/blocage permanent.
3. **Quota restant** — compteurs locaux `RPM/RPD/TPM/TPD` + plafonds partagés fournisseur + **en-têtes temps réel `x-ratelimit-remaining-*` (C1)**.
4. **Limite de contexte & safe prompt** — `context_length >= min_context_tokens` et `safe_prompt_tokens >= required_prompt_tokens`.
5. **Compatibilité outils** — `supports_tools == True` lorsque `--require-tools` est demandé.
6. **Capacité & qualité pour la tâche** — priorité de la catégorie (`coding`, `debug`, `planning`, `research`, `review`, `lightweight`, `fallback`) et adéquation des `capabilities`.

---

## 4. Résilience API (retry borné anti-boucle)

- Erreurs détectées : `quota_exceeded` (`429`), `billing_blocked` (`402` → blocage permanent du fournisseur), `auth_error` (`401/403`), `api_unavailable` (`500/502/503/504`), `timeout`, `connection_error`, `model_unavailable` (`404`/retiré/déprécié), `context_too_large` (`400/413`).
- Stratégie : jusqu'à `max_attempts` (`2` par défaut) par candidat et `max_total_attempts` (`12`) global avec backoff borné (`1s..8s`) sur erreurs transitoires (`5xx`, `timeout`, `connection_error`, ou `429` à `Retry-After <= 8s`). Si l'erreur persiste ou si `Retry-After > 8s`, passage en cooldown et bascule immédiate au fournisseur gratuit suivant.

---

## 5. Résumé de reprise obligatoire (11 sections)

Avant toute bascule (ou dès le seuil `20 %`), enregistrer un checkpoint contenant impérativement :
1. Objectif initial de la tâche · 2. Instructions importantes · 3. Plan de travail actuel · 4. Étapes terminées · 5. Étapes restantes · 6. Fichiers analysés · 7. Fichiers modifiés · 8. Décisions prises · 9. Erreurs en cours · 10. Résultats des tests · 11. Prochaines actions.

---

## 6. Notifications obligatoires & retour stabilisé au modèle principal

- **Switch réel uniquement :** émettre `[ALERTE — SWITCH LLM]` (motif, cause `contexte | quota | erreur API`, modèle précédent, nouveau modèle, fournisseur gratuit, contexte restant mesuré ou estimé). Ne jamais prétendre avoir basculé si le switch n'a pas eu lieu.
- **Retour au modèle principal (`free-llm failover failback-check`) :**
  - Jamais au milieu d'une opération critique (`free-llm failover set-critical on --label "..."`).
  - Exige la disponibilité vérifiée du modèle principal **pendant le délai de stabilisation** (`300 s` par défaut) + intervalle minimal anti-flapping (`60 s`) + utilité (`remaining_steps > 0`).
  - Émet `[INFO — RETOUR MODÈLE PRINCIPAL]` uniquement lorsque le retour est effectif.
