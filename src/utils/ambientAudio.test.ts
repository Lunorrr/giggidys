import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateCalculatorExpression } from './ambientAudio';

test('evaluateCalculatorExpression computes arithmetic, precedence, powers, and sqrt safely', () => {
  assert.deepEqual(evaluateCalculatorExpression('2 + 3 * 4'), { ok: true, result: '14' });
  assert.deepEqual(evaluateCalculatorExpression('(2 + 3) * 4'), { ok: true, result: '20' });
  assert.deepEqual(evaluateCalculatorExpression('2 ^ 8'), { ok: true, result: '256' });
  assert.deepEqual(evaluateCalculatorExpression('sqrt(144) + 8'), { ok: true, result: '20' });
  assert.deepEqual(evaluateCalculatorExpression('10 ÷ 4 × 2'), { ok: true, result: '5' });
});

test('evaluateCalculatorExpression rejects division by zero and malformed syntax', () => {
  assert.equal(evaluateCalculatorExpression('10 / 0').ok, false);
  assert.equal(evaluateCalculatorExpression('sqrt(-9)').ok, false);
  assert.equal(evaluateCalculatorExpression('(5 + 2').ok, false);
  assert.equal(evaluateCalculatorExpression('alert(1)').ok, false);
});
