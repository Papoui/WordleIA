const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { evaluateGuess, dailyWordForDate, parisDate, publicGameState, createGameState } = require('../src/game');
const { loadData } = require('../src/data');

const ROOT = path.join(__dirname, '..');

test('calcul des couleurs : LAMPE / PELLE = jaune, rouge, jaune, rouge, vert', () => {
  assert.deepEqual(evaluateGuess('lampe', 'pelle'), ['yellow', 'red', 'yellow', 'red', 'green']);
});

test('les cases vertes sont réservées avant les jaunes et les doublons sont distribués de gauche à droite', () => {
  assert.deepEqual(evaluateGuess('lampe', 'peeee'), ['yellow', 'red', 'red', 'red', 'green']);
});

test('la sélection quotidienne est stable pour une date et un secret identiques', () => {
  const solutions = ['lampe', 'table', 'chien'];
  const first = dailyWordForDate('2026-12-04', solutions, 'secret-stable');
  const second = dailyWordForDate('2026-12-04', solutions, 'secret-stable');
  assert.equal(first, second);
  assert.ok(solutions.includes(first));
});

test('le jour est calculé dans le fuseau Europe/Paris, y compris au passage de minuit', () => {
  assert.equal(parisDate(new Date('2026-12-04T22:59:59.000Z')), '2026-12-04');
  assert.equal(parisDate(new Date('2026-12-04T23:00:00.000Z')), '2026-12-05');
});

test('le passage à l’heure d’été et à l’heure d’hiver utilise bien la date parisienne', () => {
  assert.equal(parisDate(new Date('2026-03-28T22:59:59.000Z')), '2026-03-28');
  assert.equal(parisDate(new Date('2026-03-28T23:00:00.000Z')), '2026-03-29');
  assert.equal(parisDate(new Date('2026-10-24T21:59:59.000Z')), '2026-10-24');
  assert.equal(parisDate(new Date('2026-10-24T22:00:00.000Z')), '2026-10-25');
});

test('le mot secret est absent de l’état public tant que la partie est en cours', () => {
  const game = createGameState('2026-12-04');
  const publicState = publicGameState(game, 'lampe');
  assert.equal(Object.hasOwn(publicState, 'solution'), false);
});

test('les deux fichiers de données se chargent : propositions ortho et 100 solutions distinctes', () => {
  const { validWords, solutions } = loadData(ROOT);
  assert.ok(validWords.has('pelle'));
  assert.ok(validWords.has('lampe'));
  assert.equal(solutions.length, 100);
  assert.equal(new Set(solutions).size, 100);
  for (const word of solutions) assert.ok(validWords.has(word), `${word} must exist in ortho`);
});
