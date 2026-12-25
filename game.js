const START = ["L", "L", "L", ".", "R", "R", "R"];
const GOAL = ["R", "R", "R", ".", "L", "L", "L"];

let board = START.slice();
let history = [];
let selected = null;
let hint = null;
let soundEnabled = false;
let movePending = false;
let soundError = null;

const boardElement = document.getElementById("board");
const targetElement = document.getElementById("target");
const moveSound = new Audio("assets/move.wav");
moveSound.preload = "auto";
moveSound.volume = 0.28;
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
  audio.pause();
  audio.currentTime = 0;
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("error", onError);
    };
    const onEnded = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("Audio playback failed."));
    };

    audio.addEventListener("ended", onEnded, { once: true });
    audio.addEventListener("error", onError, { once: true });
    audio.play().catch(error => {
      cleanup();
      reject(error);
    });
  });
}

function renderSlot(index, piece, mini = false) {
  const element = document.createElement(mini ? "div" : "button");
  if (mini) {
    element.className = "mini-slot";
    element.setAttribute("aria-hidden", "true");
  } else {
    element.type = "button";
    element.className = "slot";
    element.disabled = isComplete(board) || movePending;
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
  document.getElementById("undo").disabled = history.length === 0 || movePending;
  document.getElementById("restart").disabled = movePending;
  document.getElementById("sound").disabled = movePending;
  document.getElementById("hint").disabled = finished || movePending;

  const message = document.getElementById("message");
  message.className = "message";
  if (soundError) {
    message.textContent = soundError;
  } else if (finished) {
    message.textContent = `Swap complete in ${history.length} moves!`;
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

async function handleSlot(index) {
  if (isComplete(board) || movePending) return;
  hint = null;
  soundError = null;
  if (board[index] === "L" || board[index] === "R") {
    selected = selected === index ? null : index;
  } else if (selected !== null && destinations(board, selected).includes(index)) {
    const start = selected;
    if (soundEnabled) {
      movePending = true;
      render();
      try {
        await play(moveSound);
      } catch (error) {
        console.error("Could not play move sound; move was not made:", error);
        movePending = false;
        soundError = "Could not play move sound; the move was not made.";
        render();
        return;
      }
      movePending = false;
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
  if (movePending || !history.length) return;
  board = history.pop();
  selected = null;
  hint = null;
  soundError = null;
  render();
});
document.getElementById("restart").addEventListener("click", () => {
  if (movePending) return;
  board = START.slice();
  history = [];
  selected = null;
  hint = null;
  soundError = null;
  render();
});
document.getElementById("sound").addEventListener("click", event => {
  if (movePending) return;
  soundEnabled = !soundEnabled;
  soundError = null;
  event.currentTarget.textContent = soundEnabled ? "Sound On" : "Sound Off";
  event.currentTarget.setAttribute("aria-pressed", String(soundEnabled));
});
document.getElementById("hint").addEventListener("click", () => {
  if (movePending || isComplete(board)) return;
  hint = shortestHint(board);
  selected = null;
  soundError = null;
  render();
});

render();
