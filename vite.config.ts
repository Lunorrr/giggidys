import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { build as viteBuild, defineConfig } from 'vite';
import { buildSelfContainedAppSvg } from './src/utils/svgPackager.ts';

let buildingSvgBundle = false;

async function emitStandaloneSvgBundle(rootDir: string, distDir: string): Promise<void> {
  if (buildingSvgBundle || process.env.LUX_SVG_PASS === '1') {
    return;
  }

  buildingSvgBundle = true;
  process.env.LUX_SVG_PASS = '1';

  try {
    const result = await viteBuild({
      configFile: false,
      root: rootDir,
      base: './',
      logLevel: 'silent',
      publicDir: false,
      plugins: [react(), tailwindcss()],
      resolve: {
        dedupe: ['react', 'react-dom'],
        alias: {
          '@': path.resolve(rootDir, '.'),
        },
      },
      optimizeDeps: {
        include: ['react', 'react-dom', 'react-dom/client', 'lucide-react', 'motion/react', 'hls.js'],
      },
      build: {
        write: false,
        emptyOutDir: false,
        assetsInlineLimit: 10 * 1024 * 1024,
        cssCodeSplit: false,
        rolldownOptions: {
          output: {
            codeSplitting: false,
          },
        },
      },
    });

    const outputs = (Array.isArray(result) ? result : [result]).flatMap((entry) =>
      entry && typeof entry === 'object' && 'output' in entry && Array.isArray(entry.output)
        ? entry.output
        : [],
    );

    const cssParts: string[] = [];
    const jsParts: string[] = [];

    for (const item of outputs) {
      if (item.type === 'asset' && item.fileName.endsWith('.css')) {
        cssParts.push(
          typeof item.source === 'string'
            ? item.source
            : Buffer.from(item.source).toString('utf8'),
        );
      } else if (item.type === 'chunk' && item.fileName.endsWith('.js')) {
        jsParts.push(item.code);
      }
    }

    if (jsParts.length === 0) {
      return;
    }

    const svg = buildSelfContainedAppSvg({
      title: 'Lux Unblocker',
      cssText: cssParts.join('\n'),
      jsCode: jsParts.join('\n'),
    });

    if (fs.existsSync(distDir)) {
      fs.writeFileSync(path.join(distDir, 'luxv2.svg'), svg, 'utf8');
    }

    const publicDir = path.resolve(rootDir, 'public');
    if (!fs.existsSync(publicDir)) {
      fs.mkdirSync(publicDir, { recursive: true });
    }
    fs.writeFileSync(path.join(publicDir, 'luxv2.svg'), svg, 'utf8');
    fs.writeFileSync(path.join(rootDir, 'luxv2.svg'), svg, 'utf8');
  } finally {
    delete process.env.LUX_SVG_PASS;
    buildingSvgBundle = false;
  }
}

export default defineConfig(() => {
  const rootDir = import.meta.dirname;
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/, generates GitHub Pages 404.html fallback,
      // and packages a self-contained luxv2.svg app bundle for jsDelivr CDN hosting.
      {
        name: 'lux-postbuild-bundler',
        apply: 'build',
        async closeBundle(error?: Error): Promise<void> {
          if (error) {
            return;
          }
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }

          const distIndex = path.join(distDir, 'index.html');
          const dist404 = path.join(distDir, '404.html');
          if (fs.existsSync(distIndex)) {
            fs.copyFileSync(distIndex, dist404);
          }

          await emitStandaloneSvgBundle(rootDir, distDir);
        },
      },
    ],
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(rootDir, '.'),
      },
    },
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react', 'motion/react', 'hls.js'],
    },
    server: {
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
