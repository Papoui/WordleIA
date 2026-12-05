const express = require('express');
const crypto = require('node:crypto');
const path = require('node:path');
const {
  MAX_ATTEMPTS, WORD_LENGTH, evaluateGuess, dailyWordForDate,
  parisDate, createGameState, publicGameState,
} = require('./game');

const COOKIE_NAME = 'wordle_player';

function readCookie(header, name) {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() === name) {
      return decodeURIComponent(part.slice(separator + 1).trim());
    }
  }
  return undefined;
}

function isValidPlayerId(value) {
  return typeof value === 'string' && /^[a-zA-Z0-9-]{8,80}$/.test(value);
}

function createApp(options = {}) {
  const app = express();
  const solutions = options.solutions;
  const validWords = options.validWords;
  const secret = options.secret || process.env.WORDLE_SECRET;
  const getDate = options.getDate || (() => parisDate());
  const playerIdFactory = options.playerIdFactory || (() => crypto.randomUUID());
  const games = new Map();

  if (!Array.isArray(solutions) || solutions.length === 0) {
    throw new Error('Une liste de mots solutions est obligatoire.');
  }
  if (!(validWords instanceof Set) || validWords.size === 0) {
    throw new Error('Un dictionnaire de validation est obligatoire.');
  }
  if (!secret || String(secret).length < 16) {
    throw new Error('WORDLE_SECRET doit contenir au moins 16 caractères.');
  }
  if (new Set(solutions).size !== solutions.length) {
    throw new Error('Le fichier solutions contient des doublons.');
  }
  for (const word of solutions) {
    if (!new RegExp(`^[a-z]{${WORD_LENGTH}}$`).test(word) || !validWords.has(word)) {
      throw new Error(`Solution invalide ou absente du dictionnaire : ${word}`);
    }
  }

  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'self'; frame-ancestors 'none'",
    });
    next();
  });
  app.use(express.json({ limit: '2kb', strict: true }));

  function getPlayer(req, res) {
    let playerId = readCookie(req.headers.cookie, COOKIE_NAME);
    if (!isValidPlayerId(playerId)) {
      playerId = playerIdFactory();
      res.cookie(COOKIE_NAME, playerId, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 365 * 24 * 60 * 60 * 1000,
      });
    }
    return playerId;
  }

  function getOrCreateGame(playerId) {
    const today = getDate();
    const existing = games.get(playerId);
    if (existing && existing.date === today) {
      return { game: existing, dayChanged: false };
    }
    const game = createGameState(today);
    games.set(playerId, game);
    return { game, dayChanged: Boolean(existing) };
  }

  app.get('/api/game', (req, res) => {
    const playerId = getPlayer(req, res);
    const { game } = getOrCreateGame(playerId);
    const solution = dailyWordForDate(game.date, solutions, secret);
    res.json(publicGameState(game, solution));
  });

  app.post('/api/game/guess', (req, res) => {
    const playerId = getPlayer(req, res);
    const { game, dayChanged } = getOrCreateGame(playerId);
    const solution = dailyWordForDate(game.date, solutions, secret);

    if (dayChanged) {
      return res.status(409).json({
        error: 'DAY_CHANGED',
        message: 'La journée a changé. La partie a été réinitialisée.',
        ...publicGameState(game, solution),
      });
    }

    if (game.status !== 'playing' || game.guesses.length >= MAX_ATTEMPTS) {
      return res.status(409).json({
        error: 'GAME_OVER',
        ...publicGameState(game, solution),
      });
    }

    if (!req.body || typeof req.body.guess !== 'string') {
      return res.status(400).json({
        error: 'INVALID_FORMAT', message: 'La proposition doit être une chaîne de cinq lettres.',
        ...publicGameState(game, solution),
      });
    }

    const guess = req.body.guess.toLowerCase();
    if (!new RegExp(`^[a-z]{${WORD_LENGTH}}$`).test(guess)) {
      return res.status(400).json({
        error: 'INVALID_FORMAT', message: 'Utilise exactement cinq lettres de a à z.',
        ...publicGameState(game, solution),
      });
    }

    if (!validWords.has(guess)) {
      return res.status(422).json({
        error: 'UNKNOWN_WORD', message: 'Ce mot ne figure pas dans le dictionnaire.',
        ...publicGameState(game, solution),
      });
    }

    const colors = evaluateGuess(solution, guess);
    game.guesses.push({ word: guess, colors });
    if (guess === solution) game.status = 'won';
    else if (game.guesses.length === MAX_ATTEMPTS) game.status = 'lost';

    res.json(publicGameState(game, solution));
  });

  app.use('/api', (req, res) => res.status(404).json({ error: 'NOT_FOUND' }));
  app.use(express.static(path.join(__dirname, '..', 'public'), {
    etag: false,
    lastModified: false,
    maxAge: 0,
  }));
  app.get('*', (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'index.html')));

  return app;
}

module.exports = { createApp };
