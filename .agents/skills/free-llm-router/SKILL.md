---
name: free-llm-router
description: "Utilise l'infrastructure centralisée Free LLM Hub (`free-llm`) pour router des tâches secondaires vers des API LLM strictement gratuites (Groq, Google Gemini AI Studio Free Tier, OpenRouter :free) avec gestion des quotas, fallback gratuit et cache, sans jamais exposer de clés API."
---

# Free LLM Router (`free-llm-router`)

Ce Skill décrit comment utiliser l'outil local centralisé `free-llm` installé dans `C:\Users\artas\.local\bin\free-llm.exe` (configuration unique : `C:\Users\artas\.free-llm\config.json`).

## Limites de compatibilité Antigravity (transparence obligatoire)

- Les agents et sous-agents natifs Antigravity conservent leur modèle natif géré par Antigravity — `free-llm` **ne remplace pas** le modèle interne d'Antigravity.
- `free-llm` est un **outil complémentaire** appelable via `run_command` (ou via le proxy local authentifié `http://127.0.0.1:8787/v1` pour Graphify et `google-antigravity` SDK `LocalOpenAIAgentConfig`).

## Quand l'utiliser

- Déléguer un second avis de code review, un résumé de documentation publique, une classification ou une génération auxiliaire sur un modèle externe **100 % gratuit** (`$0`).
- Vérifier l'état des fournisseurs gratuits, les quotas locaux, les erreurs ou synchroniser le catalogue `:free` d'OpenRouter.
- Alimenter Graphify (`graphify label` / `graphify extract`) via `free-router` (seul backend enregistré par défaut dans `~/.graphify/providers.json`).

## Commandes essentielles

```powershell
# Vérifier l'état des fournisseurs, clés (sans jamais afficher les valeurs) et quotas
free-llm status

# Lancer une requête routée par catégorie — privilégier stdin (pipe) plutôt qu'un argument CLI pour les extraits de code
"Résume en 3 puces : ..." | free-llm ask -c lightweight
Get-Content .\extrait.py -Raw | free-llm ask -c review --json

# Vérifier les quotas restants et le cache anti-doublons
free-llm quotas
free-llm cache stats

# Vérifier les modèles OpenRouter :free réellement actifs à $0/$0
free-llm models sync-openrouter

# Surveillance du contexte (30% vigilance / 20% préparation / 15% bascule), sélection secours $0, handoff 11 sections et failback stabilisé
free-llm failover status
free-llm failover check-context --used 85000 --max 100000 --source estimated -c coding --dry-run
free-llm failover select-backup -c coding --required-prompt 4000 --require-tools
free-llm failover handoff-save --session-id <id> --input handoff.json
free-llm failover handoff-show --session-id <id>
free-llm ask -c coding --handoff-id <ho-id> --require-tools --session-id <id> "Poursuis l'étape suivante"
free-llm failover set-critical on --session-id <id> --label "migration BDD"
free-llm failover failback-check available --session-id <id> --remaining-steps 2
```

> **Note sur C1 (en-têtes temps réel) :** les en-têtes `x-ratelimit-remaining-requests` et `x-ratelimit-remaining-tokens` renvoyés par les API gratuites sont automatiquement mémorisés dans `~/.free-llm/state.db` et pris en compte avant tout nouvel appel et lors du choix du modèle de secours.

## Règles de sécurité, confidentialité et gratuité stricte

1. **Ne jamais lire, afficher, journaliser ou demander une clé API dans le chat.** Si une clé manque, indiquer à l'utilisateur d'exécuter `free-llm key set <provider>` (stockage DPAPI `wincred` par défaut) directement dans son propre terminal.
2. **Confidentialité :** ne jamais envoyer de secrets, données personnelles ou code propriétaire confidentiel vers des offres gratuites publiques (Google AI Studio Free Tier et certains hôtes OpenRouter `:free` peuvent réutiliser les prompts).
3. **Ne jamais configurer un modèle payant ni contourner `StrictFreePolicy`.** Si tous les quotas gratuits sont atteints, `free-llm` s'arrête proprement avec le code de sortie `3` et la raison exacte.
4. **Ne pas dupliquer la configuration dans les agents.** Toute modification passe par `free-llm providers` / `free-llm models` / `free-llm routes`.
