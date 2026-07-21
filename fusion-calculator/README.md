# Forbidden Memories Fusion Calculator

A Windows 98–themed web app for looking up card fusions in *Yu-Gi-Oh! Forbidden Memories* (PSX). Pick up to 5 cards and see every fusion they can produce, including multi-step chains where a fusion result becomes material for another fusion.

Card and fusion data is scraped from [Yugipedia](https://yugipedia.com) via the scripts in the parent directory (`../fetch_fmr_cards.py`, `../fetch_fmr_fusions.py`) and bundled into the app as static JSON.

## Development

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

Outputs to `dist/`. Deployed via Netlify — see `../netlify.toml` for build config (this app lives in a subdirectory of the repo).
