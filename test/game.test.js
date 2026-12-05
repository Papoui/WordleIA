const test = require('node:test');
const assert = require('node:assert/strict');
const { startTestServer } = require('../test-support/helpers');

const SOLUTION = 'lampe';
const WORDS = new Set(['lampe', 'pelle', 'aaaaa', 'bbbbc', 'cdddd', 'eeeff', 'ghijk', 'abcde']);

async function withServer(fn, options = {}) {
  const server = await startTestServer({
    solutions: [SOLUTION],
    validWords: WORDS,
    date: '2026-12-04',
    ...options,
  });
  try { await fn(server); } finally { await server.close(); }
}

async function getGame(server, cookie) {
  return server.request('/api/game', { cookie });
}

async function guess(server, word, cookie) {
  return server.request('/api/game/guess', {
    method: 'POST',
    cookie,
    body: { guess: word },
  });
}

test('CA19 / exemple fourni : LAMPE + PELLE donne J R J R V', async () => {
  await withServer(async (server) => {
    const initial = await getGame(server);
    const response = await guess(server, 'pelle', initial.cookie);
    assert.equal(response.status, 200);
    assert.deepEqual(response.body.guesses[0].colors,
      ['yellow', 'red', 'yellow', 'red', 'green']);
    assert.equal(response.body.attemptsUsed, 1);
  });
});

test('CA05 : une proposition qui ne contient pas exactement cinq lettres a-z est refusée sans essai', async () => {
  await withServer(async (server) => {
    const initial = await getGame(server);
    for (const invalid of ['abc', 'abcdef', 'étéaa', 'ab-éa', 'ab  cd', '12345']) {
      const response = await guess(server, invalid, initial.cookie);
      assert.equal(response.status, 400, `expected ${invalid} to be rejected`);
      assert.equal(response.body.attemptsUsed, 0);
    }
  });
});

test('CA06 : un mot absent du dictionnaire est refusé sans consommer un essai', async () => {
  await withServer(async (server) => {
    const initial = await getGame(server);
    const response = await guess(server, 'zzzzz', initial.cookie);
    assert.equal(response.status, 422);
    assert.equal(response.body.attemptsUsed, 0);
  });
});

test('CA08 : les majuscules et minuscules sont équivalentes', async () => {
  await withServer(async (server) => {
    const initial = await getGame(server);
    const response = await guess(server, 'PELLE', initial.cookie);
    assert.equal(response.status, 200);
    assert.equal(response.body.guesses[0].word, 'pelle');
  });
});

test('CA18 / CA20 : le mot secret ne figure dans aucune réponse avant la fin', async () => {
  await withServer(async (server) => {
    const initial = await getGame(server);
    assert.equal(JSON.stringify(initial.body).includes(SOLUTION), false);
    const response = await guess(server, 'pelle', initial.cookie);
    assert.equal(JSON.stringify(response.body).includes(SOLUTION), false);
    assert.equal(Object.hasOwn(response.body, 'solution'), false);
  });
});

test('CA14 : le mot secret est révélé après une victoire', async () => {
  await withServer(async (server) => {
    const initial = await getGame(server);
    const response = await guess(server, 'LAMPE', initial.cookie);
    assert.equal(response.status, 200);
    assert.equal(response.body.status, 'won');
    assert.equal(response.body.solution, SOLUTION);
  });
});

test('CA14 : le mot secret est révélé après six échecs', async () => {
  await withServer(async (server) => {
    const initial = await getGame(server);
    for (let i = 0; i < 6; i++) {
      const response = await guess(server, 'abcde', initial.cookie);
      assert.equal(response.status, 200);
    }
    const state = await getGame(server, initial.cookie);
    assert.equal(state.body.status, 'lost');
    assert.equal(state.body.solution, SOLUTION);
    assert.equal(state.body.attemptsUsed, 6);
  });
});

test('CA12 / CA13 : tout envoi supplémentaire est bloqué après six tentatives', async () => {
  await withServer(async (server) => {
    const initial = await getGame(server);
    for (let i = 0; i < 6; i++) {
      const response = await guess(server, 'abcde', initial.cookie);
      assert.equal(response.status, 200);
    }
    const seventh = await guess(server, 'pelle', initial.cookie);
    assert.equal(seventh.status, 409);
    assert.equal(seventh.body.error, 'GAME_OVER');
    assert.equal(seventh.body.attemptsUsed, 6);
    assert.equal(seventh.body.guesses.length, 6);
  });
});

test('CA16 : une partie en cours est réinitialisée au changement de date parisienne', async () => {
  let currentDate = '2026-12-04';
  await withServer(async (server) => {
    const initial = await getGame(server);
    await guess(server, 'pelle', initial.cookie);
    currentDate = '2026-12-05';
    server.setDate(currentDate);
    const nextDay = await getGame(server, initial.cookie);
    assert.equal(nextDay.body.date, currentDate);
    assert.equal(nextDay.body.attemptsUsed, 0);
    assert.equal(nextDay.body.status, 'playing');
    assert.deepEqual(nextDay.body.guesses, []);
  }, { getDate: () => currentDate });
});

test('CA03 : le mot quotidien est déterministe pour une date et un secret serveur donnés', async () => {
  const { dailyWordForDate } = require('../src/game');
  const solutions = ['lampe', 'table', 'chien'];
  assert.equal(dailyWordForDate('2026-12-04', solutions, 'test-secret'),
    dailyWordForDate('2026-12-04', solutions, 'test-secret'));
  assert.ok(solutions.includes(dailyWordForDate('2026-12-04', solutions, 'test-secret')));
});

test('CA10 / CA11 : la partie est retrouvée avec le même cookie après actualisation', async () => {
  await withServer(async (server) => {
    const initial = await getGame(server);
    await guess(server, 'pelle', initial.cookie);
    const refreshed = await getGame(server, initial.cookie);
    assert.equal(refreshed.body.attemptsUsed, 1);
    assert.equal(refreshed.body.guesses[0].word, 'pelle');
  });
});

test('aucune route de nouvelle partie ne permet de recommencer le jour même', async () => {
  await withServer(async (server) => {
    const initial = await getGame(server);
    const response = await server.request('/api/game/new', {
      method: 'POST', cookie: initial.cookie, body: {},
    });
    assert.equal(response.status, 404);
  });
});
