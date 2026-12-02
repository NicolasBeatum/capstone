import test from 'node:test';
import assert from 'node:assert/strict';
import { BREATHING_GUIDE_STEPS } from '../src/features/wellness/domain/breathingGuide.ts';

const step = (id) => BREATHING_GUIDE_STEPS.find((s) => s.id === id);

test('la guía tiene pasos con ids únicos y termina con el cierre', () => {
  const ids = BREATHING_GUIDE_STEPS.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(BREATHING_GUIDE_STEPS.at(-1).kind, 'closing');
  assert.equal(BREATHING_GUIDE_STEPS.at(-1).id, 'cierre');
});

test('el paso «Sonido opcional» va antes del cierre, sin elemento destacado, y explica la campanita, el soplo y los latidos', () => {
  const index = BREATHING_GUIDE_STEPS.findIndex((s) => s.id === 'sonido');
  assert.equal(index, BREATHING_GUIDE_STEPS.length - 2, 'va justo antes del cierre');
  const sound = step('sonido');
  assert.equal(sound.title, 'Sonido opcional');
  assert.equal(sound.kind, 'info');
  assert.equal(sound.target, null);
  assert.match(sound.body, /campanita/i);
  assert.match(sound.body, /latidos/i);
  assert.match(sound.body, /apagarlo/i);
});

test('los pasos de las fases siguen señalando el círculo', () => {
  for (const id of ['inhala', 'aguanta', 'exhala', 'anillo']) assert.equal(step(id).target, 'breathingCircle', id);
});
