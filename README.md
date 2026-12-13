# Lux Unblocker

## Quick Deploy & Single-File jsDelivr Hosting

Every production build (`npm run build`) automatically packages the entire portal into a standalone single-file bundle at the repository root:

- **`luxv2.svg`** (repo root — easiest direct jsDelivr link)
- **`public/luxv2.svg`** (also served on static deployments)

### 1. Host Free via GitHub + jsDelivr CDN

1. Download or push this repository to GitHub (e.g. `YOUR_USERNAME/YOUR_REPO`).
2. Use the direct jsDelivr CDN link pointing to the root `luxv2.svg` file:

```text
https://cdn.jsdelivr.net/gh/YOUR_USERNAME/YOUR_REPO@main/luxv2.svg
```

### 2. Embed Anywhere (One-Line HTML)

```html
<iframe
  src="https://cdn.jsdelivr.net/gh/YOUR_USERNAME/YOUR_REPO@main/luxv2.svg"
  style="position:fixed;inset:0;width:100%;height:100%;border:0;background:#000;"
  allow="autoplay; fullscreen; encrypted-media; clipboard-write; microphone; gamepad"
  allowfullscreen
></iframe>
```

### 3. Updating `luxv2.svg` After Edits

```bash
npm install
npm run build
```

Running `npm run build` automatically refreshes `luxv2.svg` at the repository root, `public/luxv2.svg`, and `dist/`.

### 4. GitHub Pages Auto-Deploy

The included `.github/workflows/deploy.yml` workflow builds `dist/` automatically on every push to `main`.
