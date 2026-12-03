// input.js — Keyboard input for ROVING FLAG GP.
//
// W/↑ throttle, S/↓ brake, A/D or ←/→ steer, SPACE nitro. The key set lives
// here; main.js asks for the player's input once per tick.
const keys = new Set();

export function attachInput() {
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());
}

export function readPlayerInput() {
  let steer = 0;
  if (keys.has('a') || keys.has('arrowleft')) steer -= 1;
  if (keys.has('d') || keys.has('arrowright')) steer += 1;
  return {
    throttle: keys.has('w') || keys.has('arrowup'),
    brake: keys.has('s') || keys.has('arrowdown'),
    steer,
    nitro: keys.has(' '),
  };
}

export function hasKey(k) { return keys.has(k); }
export function consumeKey(k) { keys.delete(k); }
