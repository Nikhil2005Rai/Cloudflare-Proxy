# cf-glm-relay

A tiny relay server that sits between Janitor AI (or any browser-based app)
and Cloudflare Workers AI. It exists because Cloudflare's API generally
doesn't allow direct browser (CORS) requests, but Janitor AI's proxy config
calls the URL directly from your browser. This relay makes a normal
server-to-server call to Cloudflare and adds the CORS headers back in.

Your Cloudflare **API token** is never stored on the server — it's only
forwarded through, per-request, from whatever Janitor AI sends in the
`Authorization` header. Your Cloudflare **Account ID** is also not stored —
it's part of the URL you configure in Janitor AI, so you can point the same
deployed relay at a different Cloudflare account any time just by changing
the URL, with no redeploy or env var edit required.

## Deploy on Render

1. Push this folder to a new GitHub repo (or upload it directly if Render
   supports that for your account).
2. Go to https://dashboard.render.com → **New +** → **Web Service**.
3. Connect the repo containing this folder.
4. Render should auto-detect `render.yaml`. If not, set manually:
   - **Environment**: Node
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
5. No environment variables are required. Click **Create Web Service** and
   wait for the deploy to finish.
6. Render will give you a URL like `https://cf-glm-relay.onrender.com`.

## URL format

The relay expects your Cloudflare Account ID as the first path segment:

```
https://cf-glm-relay.onrender.com/<YOUR_ACCOUNT_ID>/v1/chat/completions
```

Example, using account ID `aa9606e97b7ae60a124603ee9b1f1ff9`:

```
https://cf-glm-relay.onrender.com/aa9606e97b7ae60a124603ee9b1f1ff9/v1/chat/completions
```

## Test it

```bash
curl https://cf-glm-relay.onrender.com/
# should return: Cloudflare GLM relay is running.
```

```bash
curl https://cf-glm-relay.onrender.com/aa9606e97b7ae60a124603ee9b1f1ff9/v1/chat/completions \
  -H "Authorization: Bearer YOUR_CLOUDFLARE_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"model":"@cf/zai-org/glm-5.2","messages":[{"role":"user","content":"hi"}]}'
```

If that returns a normal chat completion response, you're ready for Janitor AI.

## Configure in Janitor AI

In your proxy configuration:

- **Proxy URL**: `https://cf-glm-relay.onrender.com/aa9606e97b7ae60a124603ee9b1f1ff9/v1/chat/completions`
  (replace with your own account ID)
- **Model**: `@cf/zai-org/glm-5.2`
- **API Key**: your Cloudflare API token (same one from before — the relay
  just passes it through to Cloudflare)

If you ever switch Cloudflare accounts, just edit the Proxy URL in Janitor
AI to swap in the new account ID — the relay itself doesn't need to change.

## Notes

- **Free Render tier sleeps after inactivity.** The first message after a
  period of no use may be slow (10–30s) while the service spins back up.
  Later messages in the same session will be fast.
- **CORS is currently wide open** (`app.use(cors())`), so any website could
  technically call your relay if they had your Cloudflare token. Since your
  token still travels through Janitor AI in plaintext either way, this
  doesn't meaningfully change your exposure — but if you want to lock it
  down, edit `server.js` and replace `app.use(cors());` with:
  ```js
  app.use(cors({ origin: "https://janitorai.com" }));
  ```
- **Account ID validation**: the relay only accepts a 32-character hex
  string as the account ID and only ever forwards to
  `api.cloudflare.com` — it can't be used as an open proxy to arbitrary
  sites.
- **Billing**: this relay itself is free on Render's free plan, but calls to
  GLM-5.2 on Cloudflare Workers AI may still require the Workers Paid plan
  and/or count against your Cloudflare Neuron usage — this relay doesn't
  change Cloudflare's own pricing or limits.
