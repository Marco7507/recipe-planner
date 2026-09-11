# Import proxy

A single Cloudflare Worker that fetches a recipe page on the app's behalf,
because CORS forbids a static PWA from doing it itself (SPEC.md §7).

**This is not deployed by the build.** `wrangler deploy` needs an interactive
Cloudflare login, so it is left to you.

```sh
cd worker
npx wrangler deploy
```

Then paste the URL it prints into **Réglages → Proxy d'import**. Set
`ALLOWED_ORIGINS` in `wrangler.toml` to your app's origin first: an open proxy
is everyone's proxy.

Without it, the app is fully usable — **Coller une recette** runs the exact same
parser on HTML you paste in, works offline, and needs no infrastructure.

## What it does

- accepts `GET /?url=…`, plus the CORS preflight;
- refuses anything that is not `https:`;
- refuses loopback, link-local, private and multicast hosts — including after a
  redirect, since a public URL that redirects to `169.254.169.254` is exactly
  the attack this guards against;
- follows at most 3 redirects, validating every hop;
- caps the response at 2 MB and gives up after 10 seconds;
- returns the HTML with `Access-Control-Allow-Origin`.

It keeps no state and stores nothing.
