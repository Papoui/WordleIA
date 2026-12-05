const fs = require('node:fs');
const path = require('node:path');

function loadDictionary(filePath) {
  const content = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  const lines = content.split(/\r?\n/);
  if (!lines.length || lines[0].split('\t')[0].trim() !== 'ortho') {
    throw new Error('La première colonne du dictionnaire doit être intitulée ortho.');
  }
  const words = new Set();
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i]) continue;
    const word = lines[i].split('\t', 1)[0].trim().toLowerCase();
    if (/^[a-z]{5}$/.test(word)) words.add(word);
  }
  if (words.size === 0) throw new Error('Aucun mot de cinq lettres exploitable dans ortho.');
  return words;
}

function loadSolutions(filePath, validWords) {
  const words = fs.readFileSync(filePath, 'utf8')
    .split(/\r?\n/).map((word) => word.trim().toLowerCase()).filter(Boolean);
  if (words.length !== 100) throw new Error(`Le fichier solutions doit contenir exactement 100 mots (actuellement : ${words.length}).`);
  if (new Set(words).size !== words.length) throw new Error('Le fichier solutions contient des doublons.');
  for (const word of words) {
    if (!/^[a-z]{5}$/.test(word)) throw new Error(`Solution invalide : ${word}`);
    if (!validWords.has(word)) throw new Error(`Solution absente du dictionnaire ortho : ${word}`);
  }
  return words;
}

function loadData(root = path.join(__dirname, '..')) {
  const dictionaryPath = process.env.DICTIONARY_PATH || path.join(root, 'data', 'Lexique382.tsv');
  const solutionsPath = process.env.SOLUTIONS_PATH || path.join(root, 'data', 'solutions.txt');
  const validWords = loadDictionary(dictionaryPath);
  const solutions = loadSolutions(solutionsPath, validWords);
  return { validWords, solutions };
}

module.exports = { loadDictionary, loadSolutions, loadData };
