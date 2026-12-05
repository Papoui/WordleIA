(() => {
  const board = document.querySelector('#board');
  const keyboard = document.querySelector('#keyboard');
  const statusMessage = document.querySelector('#status-message');
  const solutionMessage = document.querySelector('#solution-message');
  const keyboardRows = ['azertyuiop', 'qsdfghjklm', 'wxcvbn'];
  const colorRank = { red: 1, yellow: 2, green: 3 };
  let game = null;
  let currentGuess = '';
  let busy = false;
  let ended = false;
  let refreshTimer = null;
  let notice = '';

  function createBoard() {
    board.innerHTML = '';
    for (let row = 0; row < 6; row++) {
      const rowElement = document.createElement('div');
      rowElement.className = 'board-row';
      rowElement.setAttribute('role', 'row');
      for (let col = 0; col < 5; col++) {
        const tile = document.createElement('div');
        tile.className = 'tile';
        tile.setAttribute('role', 'gridcell');
        tile.dataset.row = String(row);
        tile.dataset.col = String(col);
        rowElement.append(tile);
      }
      board.append(rowElement);
    }
  }

  function createKeyboard() {
    keyboard.innerHTML = '';
    keyboardRows.forEach((lettersInRow, index) => {
      const row = document.createElement('div');
      row.className = 'keyboard-row';
      if (index === 2) row.append(makeKey('ENTER', 'action', submitGuess));
      for (const letter of lettersInRow) row.append(makeKey(letter, '', () => addLetter(letter)));
      if (index === 2) row.append(makeKey('⌫', 'action', removeLetter, 'Effacer'));
      keyboard.append(row);
    });
  }

  function makeKey(label, extraClass, action, ariaLabel = label) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `key ${extraClass}`.trim();
    button.textContent = label;
    button.setAttribute('aria-label', ariaLabel);
    button.addEventListener('click', action);
    if (label.length === 1 && /^[a-z]$/.test(label)) button.dataset.letter = label;
    return button;
  }

  function render() {
    if (!game) return;
    const usedRows = game.guesses || [];
    for (let row = 0; row < 6; row++) {
      const submitted = usedRows[row];
      for (let col = 0; col < 5; col++) {
        const tile = board.querySelector(`[data-row="${row}"][data-col="${col}"]`);
        const letter = submitted ? submitted.word[col] : (row === usedRows.length ? currentGuess[col] || '' : '');
        tile.textContent = letter || '';
        tile.className = 'tile';
        if (letter) tile.classList.add('filled');
        if (submitted) tile.classList.add(submitted.colors[col]);
      }
    }

    const keyColors = {};
    for (const submitted of usedRows) {
      for (let i = 0; i < 5; i++) {
        const letter = submitted.word[i];
        const color = submitted.colors[i];
        if (!keyColors[letter] || colorRank[color] > colorRank[keyColors[letter]]) keyColors[letter] = color;
      }
    }
    keyboard.querySelectorAll('[data-letter]').forEach((key) => {
      key.classList.remove('red', 'yellow', 'green');
      const color = keyColors[key.dataset.letter];
      if (color) key.classList.add(color);
      key.disabled = ended || busy;
    });
    keyboard.querySelectorAll('.action').forEach((key) => { key.disabled = ended || busy; });

    if (notice && game.status === 'playing') {
      statusMessage.textContent = notice;
    } else if (game.status === 'won') {
      statusMessage.textContent = 'Bravo ! Tu as trouvé le mot.';
      solutionMessage.textContent = `Le mot était : ${game.solution.toUpperCase()}`;
    } else if (game.status === 'lost') {
      statusMessage.textContent = 'La partie est terminée.';
      solutionMessage.textContent = `Le mot était : ${game.solution.toUpperCase()}`;
    } else {
      statusMessage.textContent = `${game.attemptsRemaining} essai(s) restant(s)`;
      solutionMessage.textContent = '';
    }
  }

  function addLetter(letter) {
    if (ended || busy || currentGuess.length >= 5) return;
    currentGuess += letter;
    notice = '';
    render();
  }

  function removeLetter() {
    if (ended || busy || currentGuess.length === 0) return;
    currentGuess = currentGuess.slice(0, -1);
    notice = '';
    render();
  }

  async function requestGame() {
    const response = await fetch('/api/game', { credentials: 'same-origin', cache: 'no-store' });
    if (!response.ok) throw new Error('Impossible de charger la partie.');
    const nextGame = await response.json();
    if (game && nextGame.date !== game.date) currentGuess = '';
    game = nextGame;
    ended = game.status !== 'playing';
    currentGuess = '';
    render();
  }

  async function submitGuess() {
    if (ended || busy || currentGuess.length !== 5) {
      if (currentGuess.length !== 5 && !ended) statusMessage.textContent = 'Il faut saisir cinq lettres.';
      return;
    }
    busy = true;
    render();
    try {
      const response = await fetch('/api/game/guess', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guess: currentGuess }),
      });
      const result = await response.json();
      if (result.error === 'DAY_CHANGED') {
        game = result;
        currentGuess = '';
        ended = false;
        notice = 'Nouvelle journée : ta partie a été réinitialisée.';
      } else if (response.status === 400 || response.status === 422) {
        notice = result.message || 'Proposition invalide.';
      } else if (response.status === 409 && result.error === 'GAME_OVER') {
        game = result;
        notice = '';
        ended = true;
        currentGuess = '';
      } else if (!response.ok) {
        throw new Error(result.message || 'Une erreur est survenue.');
      } else {
        game = result;
        currentGuess = '';
        notice = '';
        ended = game.status !== 'playing';
      }
    } catch (error) {
      notice = error.message || 'Erreur réseau.';
    } finally {
      busy = false;
      render();
    }
  }

  document.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || ended || busy) return;
    if (/^[a-zA-Z]$/.test(event.key)) {
      event.preventDefault();
      addLetter(event.key.toLowerCase());
    } else if (event.key === 'Backspace' || event.key === 'Delete') {
      event.preventDefault();
      removeLetter();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      submitGuess();
    }
  });

  async function refreshIfDayChanged() {
    if (busy) return;
    try {
      const response = await fetch('/api/game', { credentials: 'same-origin', cache: 'no-store' });
      if (!response.ok) return;
      const nextGame = await response.json();
      if (!game || nextGame.date !== game.date) {
        game = nextGame;
        currentGuess = '';
        ended = false;
        notice = 'Nouvelle journée : nouvelle partie !';
        render();
      }
    } catch { /* La prochaine vérification ou action réessaiera. */ }
  }

  createBoard();
  createKeyboard();
  requestGame().catch((error) => { statusMessage.textContent = error.message; });
  refreshTimer = window.setInterval(refreshIfDayChanged, 30000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refreshIfDayChanged();
  });
  window.addEventListener('beforeunload', () => window.clearInterval(refreshTimer));
})();
