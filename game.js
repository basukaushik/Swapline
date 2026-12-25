const START = ["L", "L", "L", ".", "R", "R", "R"];
const GOAL = ["R", "R", "R", ".", "L", "L", "L"];
const MAX_HINTS = 3;

let board = START.slice();
let history = [];
let hintsUsed = 0;
let selected = null;
let hint = null;
let soundEnabled = false;
let soundError = null;

const boardElement = document.getElementById("board");
const targetElement = document.getElementById("target");
const moveSound = new Audio("assets/knight-move.mp3");
moveSound.preload = "auto";
moveSound.volume = 0.25;
const completionSound = new Audio("assets/complete.mp3");
completionSound.preload = "auto";
completionSound.volume = 0.55;

function destinations(state, start) {
  const piece = state[start];
  if (piece !== "L" && piece !== "R") return [];
  const step = piece === "L" ? 1 : -1;
  const adjacent = start + step;
  const jumped = start + 2 * step;
  const result = [];
  if (state[adjacent] === ".") result.push(adjacent);
  if (state[jumped] === "." && ["L", "R"].includes(state[adjacent])) result.push(jumped);
  return result;
}

function isComplete(state) {
  return state.every((piece, index) => piece === GOAL[index]);
}

function shortestHint(state) {
  const queue = [state];
  const firstMove = new Map([[state.join(""), null]]);
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const current = queue[cursor];
    for (let start = 0; start < current.length; start += 1) {
      for (const end of destinations(current, start)) {
        const next = current.slice();
        next[end] = next[start];
        next[start] = ".";
        const key = next.join("");
        if (firstMove.has(key)) continue;
        const first = current === state ? [start, end] : firstMove.get(current.join(""));
        firstMove.set(key, first);
        if (isComplete(next)) return first;
        queue.push(next);
      }
    }
  }
  return null;
}

function play(audio) {
  audio.currentTime = 0;
  return audio.play();
}

function renderSlot(index, piece, mini = false) {
  const element = document.createElement(mini ? "div" : "button");
  if (mini) {
    element.className = "mini-slot";
    element.setAttribute("aria-hidden", "true");
  } else {
    element.type = "button";
    element.className = "slot";
    element.disabled = isComplete(board);
    element.setAttribute("aria-label", `Slot ${index + 1} ${piece === "." ? "empty" : `${piece === "L" ? "left" : "right"} peg`}`);
    element.setAttribute("aria-pressed", String(selected === index));
    if (selected === index) element.classList.add("selected");
    if (hint && hint[0] === index) element.classList.add("hint-source");
    if (hint && hint[1] === index) element.classList.add("hint-destination");
    if (selected !== null && destinations(board, selected).includes(index)) element.classList.add("legal");
    element.addEventListener("click", () => handleSlot(index));
  }

  if (mini) {
    if (piece !== ".") {
      const image = document.createElement("img");
      image.src = `assets/${piece === "L" ? "left" : "right"}.png`;
      image.alt = "";
      element.append(image);
    }
  } else {
    const pegArea = document.createElement("span");
    pegArea.className = "peg-area";
    if (piece !== ".") {
      const image = document.createElement("img");
      image.src = `assets/${piece === "L" ? "left" : "right"}.png`;
      image.alt = "";
      pegArea.append(image);
    }
    element.append(pegArea);
  }
  const tile = document.createElement("span");
  tile.className = "tile";
  element.append(tile);
  return element;
}

function render() {
  boardElement.replaceChildren(...board.map((piece, index) => renderSlot(index, piece)));
  targetElement.replaceChildren(...GOAL.map((piece, index) => renderSlot(index, piece, true)));

  const finished = isComplete(board);
  document.getElementById("moves-stat").textContent = history.length;
  document.getElementById("empty-stat").textContent = board.indexOf(".") + 1;
  document.getElementById("status-stat").textContent = finished ? "Complete" : "Playing";
  document.getElementById("undo").disabled = history.length === 0;
  const hintButton = document.getElementById("hint");
  hintButton.disabled = finished || hintsUsed >= MAX_HINTS;
  hintButton.textContent = `Hint (${MAX_HINTS - hintsUsed} left)`;

  const message = document.getElementById("message");
  message.className = "message";
  if (soundError) {
    message.textContent = soundError;
  } else if (finished) {
    message.textContent = `Swap complete in ${history.length} moves! Hints used: ${hintsUsed}.`;
    message.classList.add("success");
  } else if (hint) {
    message.textContent = `Hint: move slot ${hint[0] + 1} to slot ${hint[1] + 1}.`;
  } else if (selected !== null && destinations(board, selected).length === 0) {
    message.textContent = `Peg at slot ${selected + 1} has no legal moves. Select another peg.`;
  } else if (selected !== null) {
    message.textContent = `Peg at slot ${selected + 1} selected · Choose a marked destination.`;
  } else {
    message.textContent = "Select a peg to see its legal moves.";
  }
}

function handleSlot(index) {
  if (isComplete(board)) return;
  hint = null;
  soundError = null;
  if (board[index] === "L" || board[index] === "R") {
    selected = selected === index ? null : index;
  } else if (selected !== null && destinations(board, selected).includes(index)) {
    const start = selected;
    if (soundEnabled) {
      play(moveSound).catch(error => {
        console.error("Could not play move sound:", error);
        soundError = "Could not play move sound.";
        render();
      });
    }
    history.push(board.slice());
    board[index] = board[start];
    board[start] = ".";
    selected = null;
    if (isComplete(board) && soundEnabled) {
      play(completionSound).catch(error => {
        console.error("Could not play completion sound:", error);
        soundError = "Puzzle complete, but the completion sound could not play.";
        render();
      });
    }
  }
  render();
}

document.getElementById("undo").addEventListener("click", () => {
  if (!history.length) return;
  board = history.pop();
  selected = null;
  hint = null;
  soundError = null;
  render();
});
document.getElementById("restart").addEventListener("click", () => {
  board = START.slice();
  history = [];
  hintsUsed = 0;
  selected = null;
  hint = null;
  soundError = null;
  render();
});
document.getElementById("sound").addEventListener("click", event => {
  soundEnabled = !soundEnabled;
  soundError = null;
  event.currentTarget.textContent = soundEnabled ? "Sound On" : "Sound Off";
  event.currentTarget.setAttribute("aria-pressed", String(soundEnabled));
});
document.getElementById("hint").addEventListener("click", () => {
  if (isComplete(board) || hintsUsed >= MAX_HINTS) return;
  hintsUsed += 1;
  hint = shortestHint(board);
  selected = null;
  soundError = null;
  render();
});

render();
