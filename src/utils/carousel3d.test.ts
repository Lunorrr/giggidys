import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampNumber,
  computeConcaveBowlCellTransform,
  computeInvertedGlobeCardTransform,
  computePointerTilt,
} from './carousel3d.ts';

test('clampNumber bounds finite values and falls back on non-finite input', () => {
  assert.equal(clampNumber(5, 0, 3), 3);
  assert.equal(clampNumber(-2, 0, 3), 0);
  assert.equal(clampNumber(Number.NaN, -1, 1), -1);
});

test('computeConcaveBowlCellTransform pushes center inward in -Z and angles outer edges forward', () => {
  const cols = 7;
  const rows = 5;
  const center = computeConcaveBowlCellTransform({ col: 3, row: 2, cols, rows });
  const topLeft = computeConcaveBowlCellTransform({ col: 0, row: 0, cols, rows });
  const bottomRight = computeConcaveBowlCellTransform({ col: 6, row: 4, cols, rows });
  const leftMid = computeConcaveBowlCellTransform({ col: 0, row: 2, cols, rows });
  const rightMid = computeConcaveBowlCellTransform({ col: 6, row: 2, cols, rows });

  assert.ok(center.translateZPx < -200, 'Center cell must sit recessed deep inward in Z-space');
  assert.ok(leftMid.translateZPx > center.translateZPx, 'Left edge must rise forward relative to center');
  assert.ok(topLeft.translateZPx > leftMid.translateZPx, 'Corners rise closer to viewer than axial mid-edges');
  assert.ok(leftMid.rotateYDeg > 0, 'Left wing rotates inward toward center (+Y)');
  assert.ok(rightMid.rotateYDeg < 0, 'Right wing rotates inward toward center (-Y)');
  assert.ok(topLeft.rotateXDeg < 0, 'Top row tilts downward inward (-X)');
  assert.ok(bottomRight.rotateXDeg > 0, 'Bottom row tilts upward inward (+X)');

  const hovered = computeConcaveBowlCellTransform({
    col: 3,
    row: 2,
    cols,
    rows,
    isHovered: true,
  });
  assert.ok(hovered.translateZPx > center.translateZPx + 80, 'Hovering brings selected card smoothly forward');
  assert.ok(hovered.zIndex > center.zIndex);

  const reduced = computeConcaveBowlCellTransform({
    col: 0,
    row: 0,
    cols,
    rows,
    reducedMotion: true,
  });
  assert.equal(reduced.translateZPx, 0);
  assert.equal(reduced.rotateYDeg, 0);
  assert.equal(reduced.rotateXDeg, 0);
});

test('computeInvertedGlobeCardTransform creates inward concave curvature at wings', () => {
  const center = computeInvertedGlobeCardTransform({ normalizedOffset: 0 });
  const leftWing = computeInvertedGlobeCardTransform({ normalizedOffset: -0.8 });
  const rightWing = computeInvertedGlobeCardTransform({ normalizedOffset: 0.8 });

  assert.equal(center.rotateYDeg, 0);
  assert.equal(center.translateZPx, 0);
  assert.ok(leftWing.rotateYDeg > 0, 'Left wing should angle right toward viewer');
  assert.ok(rightWing.rotateYDeg < 0, 'Right wing should angle left toward viewer');
  assert.ok(leftWing.translateZPx > center.translateZPx, 'Inverted globe pulls wings forward on Z');
  assert.equal(leftWing.translateZPx, rightWing.translateZPx);
});

test('computeInvertedGlobeCardTransform elevates hovered card and respects reducedMotion', () => {
  const hovered = computeInvertedGlobeCardTransform({ normalizedOffset: 0, isHovered: true });
  assert.ok(hovered.scale > 1);
  assert.ok(hovered.zIndex >= 35);

  const reduced = computeInvertedGlobeCardTransform({ normalizedOffset: 0.9, reducedMotion: true });
  assert.equal(reduced.rotateYDeg, 0);
  assert.equal(reduced.translateZPx, 0);
});

test('computePointerTilt maps normalized pointer coordinates to tilt and spotlight', () => {
  const center = computePointerTilt(0, 0, 10);
  assert.equal(center.rotateXDeg, 0);
  assert.equal(center.rotateYDeg, 0);
  assert.equal(center.spotXPercent, 50);
  assert.equal(center.spotYPercent, 50);

  const corner = computePointerTilt(0.5, -0.5, 10);
  assert.equal(corner.rotateYDeg, 10);
  assert.equal(corner.rotateXDeg, 10);
  assert.equal(corner.spotXPercent, 100);
  assert.equal(corner.spotYPercent, 0);
});
