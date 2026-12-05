const path = require('node:path');
const { createApp } = require('./src/app');
const { loadData } = require('./src/data');

const PORT = Number(process.env.PORT || 3000);
const { validWords, solutions } = loadData(__dirname);
const app = createApp({ validWords, solutions, secret: process.env.WORDLE_SECRET });

app.listen(PORT, () => {
  console.log(`Wordle français disponible sur http://localhost:${PORT}`);
  console.log(`${validWords.size} mots de proposition chargés ; ${solutions.length} solutions chargées.`);
});
