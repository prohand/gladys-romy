import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, DEFAULT_CONFIG } from '../src/config.js';

test('normalizeConfig returns the defaults when called with no argument', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('normalizeConfig keeps user values over the defaults, trimmed', () => {
  const config = normalizeConfig({ host: ' 192.168.1.50 ', password: 'Ab3dE6gH ' });
  assert.equal(config.host, '192.168.1.50');
  assert.equal(config.password, 'Ab3dE6gH');
});

test('normalizeConfig coerces numeric strings coming from a form', () => {
  const config = normalizeConfig({ poll_frequency: '30', battery_low_threshold: '15' });
  assert.equal(config.poll_frequency, 30);
  assert.equal(config.battery_low_threshold, 15);
});

test('normalizeConfig keeps the numbers within their bounds', () => {
  assert.equal(normalizeConfig({ poll_frequency: 1 }).poll_frequency, 5);
  assert.equal(normalizeConfig({ poll_frequency: 'often' }).poll_frequency, 15);
  assert.equal(normalizeConfig({ battery_low_threshold: 150 }).battery_low_threshold, 100);
});
