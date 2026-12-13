import test from 'node:test';
import assert from 'node:assert/strict';
import { APPS_CATALOG, DEFAULT_SETTINGS, TAB_CLOAK_TITLES, filterApps } from './portalLogic';

test('filterApps narrows apps by title and subtitle', () => {
  assert.equal(filterApps(APPS_CATALOG, '').length, APPS_CATALOG.length);
  const wiki = filterApps(APPS_CATALOG, 'encyclopedia');
  assert.equal(wiki.length, 1);
  assert.equal(wiki[0].id, 'app-wikipedia');
});

test('DEFAULT_SETTINGS uses working Built-in CORS Rewriter mode and Lux branding', () => {
  assert.equal(DEFAULT_SETTINGS.proxyEngine, 'cors-rewriter');
  assert.equal(DEFAULT_SETTINGS.corsRelayUrl, '/api/proxy?url={url}');
  assert.equal(DEFAULT_SETTINGS.searchEngine, 'duckduckgo');
  assert.equal(TAB_CLOAK_TITLES.default, 'Lux Unblocker');
});
