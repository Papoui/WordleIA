const crypto = require('node:crypto');

const MAX_ATTEMPTS = 6;
const WORD_LENGTH = 5;

function normalizeWord(value) {
  return String(value).toLowerCase();
}

function evaluateGuess(solution, guess) {
  const secret = normalizeWord(solution);
  const attempt = normalizeWord(guess);
  const colors = Array(WORD_LENGTH).fill('red');
  const remaining = Object.create(null);

  // First pass: reserve all exact matches before considering yellow letters.
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (attempt[i] === secret[i]) {
      colors[i] = 'green';
    } else {
      remaining[secret[i]] = (remaining[secret[i]] || 0) + 1;
    }
  }

  // Second pass: allocate remaining occurrences to yellow cells, left to right.
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (colors[i] === 'green') continue;
    const letter = attempt[i];
    if (remaining[letter] > 0) {
      colors[i] = 'yellow';
      remaining[letter] -= 1;
    }
  }

  return colors;
}

function dailyWordForDate(date, solutions, secret) {
  if (!Array.isArray(solutions) || solutions.length === 0) {
    throw new Error('La liste des solutions est vide.');
  }
  const digest = crypto.createHmac('sha256', secret).update(date).digest();
  const index = digest.readUInt32BE(0) % solutions.length;
  return solutions[index];
}

function parisDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function createGameState(date) {
  return { date, guesses: [], status: 'playing' };
}

function publicGameState(game, solution) {
  const result = {
    date: game.date,
    status: game.status,
    attemptsUsed: game.guesses.length,
    attemptsRemaining: Math.max(0, MAX_ATTEMPTS - game.guesses.length),
    guesses: game.guesses.map(({ word, colors }) => ({ word, colors: [...colors] })),
  };
  if (game.status !== 'playing') result.solution = solution;
  return result;
}

module.exports = {
  MAX_ATTEMPTS,
  WORD_LENGTH,
  evaluateGuess,
  dailyWordForDate,
  parisDate,
  createGameState,
  publicGameState,
};
