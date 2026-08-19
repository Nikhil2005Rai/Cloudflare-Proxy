import express from "express";
import cors from "cors";
import fetch from "node-fetch";

const app = express();

// Allow browser-based requests from anywhere (Janitor AI included).
// Tighten this to a specific origin later if you want, e.g.:
// app.use(cors({ origin: "https://janitorai.com" }));
app.use(cors());
app.use(express.json({ limit: "15mb" }));

// Only Cloudflare's API host is ever allowed as a forwarding target — the
// account ID is a path parameter, not an arbitrary URL, so this can't be
// abused to proxy to unrelated sites.
const CF_ACCOUNT_ID_PATTERN = /^[a-f0-9]{32}$/i;

// Simple health check so you can confirm the service is alive from a browser.
app.get("/", (req, res) => {
  res.send("Cloudflare GLM relay is running.");
});

// Forwards POST /:accountId/v1/chat/completions to Cloudflare Workers AI's
// OpenAI-compatible endpoint for that account, passing through the
// Authorization header (your Cloudflare API token) and the request body
// unchanged. The account ID comes from the URL itself, so switching
// accounts is just a matter of changing the Proxy URL in Janitor AI —
// no redeploy or env var update needed.
app.post("/:accountId/v1/chat/completions", async (req, res) => {
  try {
    const { accountId } = req.params;

    if (!CF_ACCOUNT_ID_PATTERN.test(accountId)) {
      return res.status(400).json({
        error:
          "Invalid Cloudflare account ID in URL. Expected a 32-character hex ID, e.g. /aa9606e97b7ae60a124603ee9b1f1ff9/v1/chat/completions",
      });
    }

    const authHeader = req.headers.authorization;
    if (!authHeader) {
      return res
        .status(401)
        .json({ error: "Missing Authorization header (Cloudflare API token)." });
    }

    const targetUrl = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1/chat/completions`;

    const cfResponse = await fetch(targetUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: authHeader,
      },
      body: JSON.stringify(req.body),
    });

    const contentType = cfResponse.headers.get("content-type") || "application/json";
    const bodyText = await cfResponse.text();

    res.status(cfResponse.status);
    res.set("Content-Type", contentType);
    res.send(bodyText);
  } catch (err) {
    console.error("Relay error:", err);
    res.status(502).json({ error: "Relay failed to reach Cloudflare.", detail: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Relay listening on port ${PORT}`);
});
