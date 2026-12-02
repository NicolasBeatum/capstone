import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SAMPLE_RATE,
  SOUND_NAMES,
  describeSound,
  encodeWav,
  renderSounds,
} from '../tools/scripts/generate-breathing-sounds.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const soundsDir = path.join(root, 'assets/sounds/breathing');
const script = path.join(root, 'tools/scripts/generate-breathing-sounds.mjs');

const MINUS_6_DBFS = 0.5012;

/** Lee un WAV y devuelve su formato y sus muestras. */
function readWav(file) {
  const buffer = readFileSync(file);
  assert.equal(buffer.toString('ascii', 0, 4), 'RIFF');
  assert.equal(buffer.toString('ascii', 8, 12), 'WAVE');
  const format = {
    audioFormat: buffer.readUInt16LE(20),
    channels: buffer.readUInt16LE(22),
    sampleRate: buffer.readUInt32LE(24),
    bitsPerSample: buffer.readUInt16LE(34),
  };
  const dataBytes = buffer.readUInt32LE(40);
  assert.equal(buffer.length, 44 + dataBytes, 'la cabecera describe el tamaño real del archivo');
  const samples = new Int16Array(dataBytes / 2);
  for (let i = 0; i < samples.length; i++) samples[i] = buffer.readInt16LE(44 + i * 2);
  return { format, samples };
}

const files = Object.fromEntries(SOUND_NAMES.map((name) => [name, readWav(path.join(soundsDir, `${name}.wav`))]));

test('existen exactamente los tres archivos esperados, uno por fase', () => {
  assert.deepEqual(SOUND_NAMES, ['inhale', 'hold', 'exhale']);
  assert.deepEqual(readdirSync(soundsDir).sort(), ['exhale.wav', 'hold.wav', 'inhale.wav']);
});

test('todos son WAV PCM, mono, de 16 bits a 22 050 Hz', () => {
  for (const [name, { format }] of Object.entries(files)) {
    assert.deepEqual(format, { audioFormat: 1, channels: 1, sampleRate: 22_050, bitsPerSample: 16 }, name);
  }
});

const SECONDS = { inhale: 4, hold: 7, exhale: 8 };

/** Pico (de 0 a 1) de las muestras entre dos instantes, en segundos. */
function peakBetween(samples, fromSecond, toSecond) {
  let peak = 0;
  const from = Math.max(0, Math.round(fromSecond * SAMPLE_RATE));
  const to = Math.min(samples.length, Math.round(toSecond * SAMPLE_RATE));
  for (let i = from; i < to; i++) peak = Math.max(peak, Math.abs(samples[i]));
  return peak / 32_767;
}

test('duran 4, 7 y 8 segundos (±50 ms), lo que dura cada fase', () => {
  for (const [name, seconds] of Object.entries(SECONDS)) {
    const actual = files[name].samples.length / SAMPLE_RATE;
    assert.ok(Math.abs(actual - seconds) <= 0.05, `${name} ${actual}`);
  }
});

test('el pico no supera −6 dBFS y no queda demasiado bajo', () => {
  for (const name of SOUND_NAMES) {
    const { peak } = describeSound(files[name].samples);
    assert.ok(peak <= MINUS_6_DBFS && peak >= 0.15, `${name}: pico ${peak}`);
  }
});

test('empiezan y terminan en silencio, sin chasquidos', () => {
  for (const name of SOUND_NAMES) {
    const { samples } = files[name];
    assert.ok(Math.abs(samples[0]) <= 20, `${name}: primera muestra ${samples[0]}`);
    assert.ok(Math.abs(samples[samples.length - 1]) <= 20, `${name}: última muestra`);
    let worst = 0;
    for (let i = 1; i < samples.length; i++) worst = Math.max(worst, Math.abs(samples[i] - samples[i - 1]));
    assert.ok(worst <= 5_000, `${name}: salto máximo ${worst}`);
  }
});

test('cada archivo abre con la campanita de cambio de fase, con una nota distinta', () => {
  // Energía de cada nota (mi, sol, do) en los primeros 0,6 s: la nota propia de la fase debe ser la más fuerte.
  const energyAt = (samples, hz) => {
    let re = 0;
    let im = 0;
    const end = Math.round(0.6 * SAMPLE_RATE);
    for (let i = 0; i < end; i++) {
      re += samples[i] * Math.cos((2 * Math.PI * hz * i) / SAMPLE_RATE);
      im += samples[i] * Math.sin((2 * Math.PI * hz * i) / SAMPLE_RATE);
    }
    return re * re + im * im;
  };
  const notes = { inhale: 329.63, hold: 392, exhale: 261.63 };
  for (const name of SOUND_NAMES) {
    assert.ok(peakBetween(files[name].samples, 0.1, 0.5) >= 0.1, `${name}: no se oye la campanita al inicio`);
    const own = energyAt(files[name].samples, notes[name]);
    for (const [other, hz] of Object.entries(notes)) {
      if (other !== name) assert.ok(own > energyAt(files[name].samples, hz), `${name}: suena más la nota de ${other}`);
    }
  }
});

test('hold tiene un latido en cada segundo durante los 7 segundos', () => {
  const { samples } = files.hold;
  for (let k = 0; k < 7; k++) {
    const beat = peakBetween(samples, k + 0.7, k + 0.9);
    assert.ok(beat >= 0.15, `no se oye el latido del segundo ${k + 1} (pico ${beat.toFixed(3)})`);
  }
});

test('inhale y exhale llevan soplo de aire de principio a fin y sin latidos marcados', () => {
  // Entre la campanita y el final queda solo el soplo: inhale crece, exhale se apaga.
  assert.ok(peakBetween(files.inhale.samples, 3.0, 3.8) > 0.04, 'inhale sin soplo al final');
  assert.ok(peakBetween(files.exhale.samples, 2.0, 3.0) > 0.03, 'exhale sin soplo en la primera mitad');
  assert.ok(
    peakBetween(files.inhale.samples, 3.4, 3.8) > peakBetween(files.inhale.samples, 1.9, 2.3),
    'el soplo de la inhalación no crece',
  );
  assert.ok(
    peakBetween(files.exhale.samples, 2.0, 3.0) > peakBetween(files.exhale.samples, 7.0, 8.0) * 2,
    'el soplo de la exhalación no se apaga',
  );
});

test('los archivos versionados coinciden con lo que genera el script (renderSounds)', () => {
  const rendered = renderSounds();
  for (const name of SOUND_NAMES) {
    const actual = readFileSync(path.join(soundsDir, `${name}.wav`));
    assert.ok(encodeWav(rendered[name]).equals(actual), `${name}.wav no coincide con renderSounds()`);
  }
});

test('ejecutar el script dos veces no cambia ni un byte y reproduce los archivos versionados', () => {
  const hashes = (dir) =>
    Object.fromEntries(
      readdirSync(dir)
        .sort()
        .map((file) => [file, createHash('sha256').update(readFileSync(path.join(dir, file))).digest('hex')]),
    );
  const temp = mkdtempSync(path.join(tmpdir(), 'breathing-sounds-'));
  try {
    execFileSync(process.execPath, [script, temp], { stdio: 'ignore' });
    const first = hashes(temp);
    execFileSync(process.execPath, [script, temp], { stdio: 'ignore' });
    assert.deepEqual(hashes(temp), first, 'dos ejecuciones dan archivos distintos');
    assert.deepEqual(first, hashes(soundsDir), 'el script no reproduce los archivos versionados');
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
