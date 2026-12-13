import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LUX_GEMINI_MODEL,
  getAvailableAiModels,
  resolveAiExecutionPlan,
} from './aiRouting';

test('resolveAiExecutionPlan routes to Gemini when Groq key is absent', () => {
  const plan = resolveAiExecutionPlan('llama-3.3-70b-versatile', true, false);
  assert.equal(plan.primaryProvider, 'gemini');
  assert.equal(plan.primaryModel, LUX_GEMINI_MODEL);
});

test('resolveAiExecutionPlan replaces removed llama-4-scout model and enables Gemini fallback', () => {
  const plan = resolveAiExecutionPlan('meta-llama/llama-4-scout-17b-16e-instruct', true, true);
  assert.equal(plan.primaryProvider, 'groq');
  assert.equal(plan.primaryModel, 'llama-3.3-70b-versatile');
  assert.equal(plan.fallbackToGemini, true);
});

test('getAvailableAiModels filters models based on configured providers', () => {
  const geminiOnly = getAvailableAiModels(true, false);
  assert.equal(geminiOnly.length, 2);
  assert.equal(geminiOnly[0].id, LUX_GEMINI_MODEL);

  const both = getAvailableAiModels(true, true);
  assert.ok(both.length >= 5);
  assert.ok(!both.some((m) => m.id.includes('llama-4-scout')));
});
