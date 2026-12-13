import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAboutBlankBookmarklet,
  buildDataLauncherUrl,
  buildStandaloneLauncherHtml,
  extractDeploymentIds,
  generateGoogleMacroLinksBatch,
  generateGoogleMacroScriptCode,
  generateJsDelivrBatch,
  normalizeGithubRepoInput,
} from './linkGenerator';

test('normalizeGithubRepoInput handles owner/repo and GitHub URLs cleanly', () => {
  assert.equal(normalizeGithubRepoInput('Lunorrr/giggidy'), 'Lunorrr/giggidy');
  assert.equal(
    normalizeGithubRepoInput('https://github.com/Lunorrr/giggidy.git'),
    'Lunorrr/giggidy',
  );
  assert.equal(
    normalizeGithubRepoInput('github.com/my-org/lux-portal/tree/main'),
    'my-org/lux-portal',
  );
  assert.equal(normalizeGithubRepoInput('invalid-only'), null);
});

test('generateJsDelivrBatch produces distinct CDN mirror URLs and purge links up to requested count', () => {
  const res = generateJsDelivrBatch({
    ownerRepo: 'https://github.com/Lunorrr/giggidy',
    ref: 'main',
    entryPath: 'public/luxv2.svg',
    count: 25,
  });
  assert.equal(res.normalizedRepo, 'Lunorrr/giggidy');
  assert.equal(res.links.length, 25);
  assert.equal(
    res.links[0].url,
    'https://cdn.jsdelivr.net/gh/Lunorrr/giggidy@main/public/luxv2.svg',
  );
  assert.equal(
    res.links[1].url,
    'https://fastly.jsdelivr.net/gh/Lunorrr/giggidy@main/public/luxv2.svg',
  );
  assert.equal(
    res.links[0].purgeUrl,
    'https://purge.jsdelivr.net/gh/Lunorrr/giggidy@main/public/luxv2.svg',
  );
  const uniqueUrls = new Set(res.links.map((l) => l.url));
  assert.equal(uniqueUrls.size, 25);
});

test('extractDeploymentIds and generateGoogleMacroLinksBatch expand real deployment IDs and workspace domains', () => {
  const rawIds = `
    AKfycbxTestDeploymentAlpha123456
    https://script.google.com/macros/s/AKfycbxSecondDeployBeta789012/exec
    short
  `;
  const ids = extractDeploymentIds(rawIds);
  assert.deepEqual(ids, [
    'AKfycbxTestDeploymentAlpha123456',
    'AKfycbxSecondDeployBeta789012',
  ]);

  const batch = generateGoogleMacroLinksBatch({
    deploymentIdsRaw: rawIds,
    workspaceDomainsRaw: 'students.school.edu',
    queryParams: 'v=2',
  });
  assert.equal(batch.links.length, 4);
  assert.equal(
    batch.links[0].url,
    'https://script.google.com/macros/s/AKfycbxTestDeploymentAlpha123456/exec?v=2',
  );
  assert.equal(
    batch.links[1].url,
    'https://script.google.com/a/macros/students.school.edu/s/AKfycbxTestDeploymentAlpha123456/exec?v=2',
  );
});

test('generateGoogleMacroScriptCode emits valid ALLOWALL HtmlService script and launchers wrap cleanly', () => {
  const gs = generateGoogleMacroScriptCode({
    targetUrl: 'https://cdn.jsdelivr.net/gh/Lunorrr/giggidy@main/public/luxv2.svg',
    cloakTitle: 'Google Docs',
    mode: 'svg-fetch',
  });
  assert.ok(gs.includes('function doGet(e)'));
  assert.ok(gs.includes('XFrameOptionsMode.ALLOWALL'));
  assert.ok(gs.includes('https://cdn.jsdelivr.net/gh/Lunorrr/giggidy@main/public/luxv2.svg'));

  const bm = buildAboutBlankBookmarklet(
    'https://cdn.jsdelivr.net/gh/Lunorrr/giggidy@main/public/luxv2.svg',
    'My Drive - Google Drive',
  );
  assert.ok(bm.startsWith('javascript:(function(){'));
  assert.ok(bm.includes('about:blank'));

  const html = buildStandaloneLauncherHtml({
    iframeSrc: '/gw/https/discord.com/app',
    cloakTitle: 'Dashboard <Canvas>',
  });
  assert.ok(html.includes('<title>Dashboard &lt;Canvas&gt;</title>'));
  assert.ok(html.includes('src="/gw/https/discord.com/app"'));

  const dataUrl = buildDataLauncherUrl({
    iframeSrc: 'https://example.com/',
    cloakTitle: 'My Drive',
  });
  assert.ok(dataUrl.startsWith('data:text/html;base64,'));
});
