# mistral-L-IAna

L'IAna, une assistante IA web : polyvalente, calme, soignée et efficace.

## Ce que c'est

Une application Mistral Studio en trois modules :

- **`apps/web`** — l'interface de chat (TanStack Start) : conversation, réglage du niveau
  d'emojis (aucun · sobre · normal · expressif), reprise de la conversation après un rechargement.
- **`apps/api`** — l'API (FastAPI) : `POST /api/chat` relie l'interface à l'agent.
- **`apps/agent`** — l'agent L'IAna (Agents SDK) : sa persona vit dans
  `apps/agent/src/agent/instructions.md`.

## En local

```bash
mistral login
cp .env.example .env   # puis complétez MISTRAL_API_KEY si besoin
mistral dev            # Docker démarré si une base est ajoutée plus tard
```

## Déployer

```bash
mistral deploy
```
