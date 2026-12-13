import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSelfContainedAppSvg,
  buildStandaloneHtmlForSvg,
  wrapHtmlInStandaloneSvg,
} from './svgPackager.ts';

test('buildStandaloneHtmlForSvg encodes arbitrary JS losslessly even with </script> and ]]> sequences', () => {
  const nastyJs = `const r = /<\\/script>/i; const s = "</script>]]>"; console.log(r, s);`;
  const nastyCss = `body { background: #050506; } /* </style> */`;

  const html = buildStandaloneHtmlForSvg({
    title: 'Lux Unblocker',
    cssText: nastyCss,
    jsCode: nastyJs,
  });

  assert.ok(html.includes('<div id="root"></div>'));
  assert.ok(html.includes('window.__LUX_STATIC_RUNTIME__=true'));
  assert.ok(!html.includes('</style> */</style>'));

  const match = html.match(/const b64 = "([A-Za-z0-9+/=]+)";/);
  assert.ok(match, 'Base64 JS payload should be present');
  const decodedJs = Buffer.from(match[1], 'base64').toString('utf8');
  assert.equal(decodedJs, nastyJs);
});

test('wrapHtmlInStandaloneSvg wraps HTML cleanly in SVG with foreignObject and Base64 payload free of CDATA breaks', () => {
  const html = buildStandaloneHtmlForSvg({
    title: 'Lux <Test>',
    cssText: 'body{margin:0}',
    jsCode: 'window.__LUX_TEST = "ok ]]> </script>";',
  });

  const svg = wrapHtmlInStandaloneSvg(html, 'Lux <Test>');
  assert.ok(svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(svg.includes('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(svg.includes('<foreignObject x="0" y="0" width="100%" height="100%">'));
  assert.ok(svg.includes('<title>Lux &lt;Test&gt;</title>'));

  const match = svg.match(/var b64 = "([A-Za-z0-9+/=]+)";/);
  assert.ok(match, 'Base64 HTML payload should be present inside CDATA script');
  const decodedHtml = Buffer.from(match[1], 'base64').toString('utf8');
  assert.equal(decodedHtml, html);
});

test('buildSelfContainedAppSvg encodes CSS and JS in a single Base64 pass', () => {
  const css = 'body{color:#fff}/* </style> */';
  const js = 'console.log("</script>]]>");';
  const svg = buildSelfContainedAppSvg({
    title: 'Lux Unblocker',
    cssText: css,
    jsCode: js,
  });

  assert.ok(svg.includes('id="lux-svg-host"'));
  assert.ok(!svg.includes('</style> */'));
  const jsMatch = svg.match(/var jsBytes = b64ToBytes\("([A-Za-z0-9+/=]+)"\);/);
  assert.ok(jsMatch);
  assert.equal(Buffer.from(jsMatch[1], 'base64').toString('utf8'), js);
});
