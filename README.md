# PrepCoach

An AI interview-preparation tutor for software roles, with Learn, Practice, Mock interview and Ask a doubt modes.

## Run locally

Needs Node.js 20 or later. There are no packages to install.

1. Copy `.env.example` to `.env` (`cp .env.example .env`, or `copy .env.example .env` in Windows Command Prompt).
2. Put your key after `OPENAI_API_KEY=` in `.env`. Create one at https://platform.openai.com/api-keys
3. Run `npm run dev` and open http://localhost:3000
4. Run `npm test` for the server tests. They do not call OpenAI.

Without a key the app opens in demo mode with one built-in question per topic.

## Push to GitHub

Create an empty repository named `prepcoach` at https://github.com/new (no README, licence or .gitignore), then:

```
git init -b main
git add .
git status
git commit -m "Add PrepCoach AI tutor"
git remote add origin https://github.com/YOUR-USERNAME/prepcoach.git
git push -u origin main
```

`.env` must not appear in the `git status` output. Never commit an API key.

## Deploy on Vercel

1. Sign in at https://vercel.com with GitHub, choose New Project and import `prepcoach`.
2. Keep the detected settings. `vercel.json` sets them.
3. Add the environment variable `OPENAI_API_KEY`.
4. Select Deploy, then open the production URL.

Every push to `main` redeploys. After changing an environment variable, redeploy for it to take effect.
GitHub Pages cannot run `api/chat.js`, so it cannot host the AI version.

The public site spends your OpenAI credit and has no login or rate limit. Use a low spending limit and remove the key after evaluation.

## Files

- `public/index.html`: interface and session progress
- `api/chat.js`: server function that calls OpenAI
- `lib/prompt.js`: system prompt, topics and modes
- `scripts/dev.js`: local server only
- `test/api.test.js`: server tests

Optional variable: `OPENAI_MODEL` (default `gpt-6-luna`).
