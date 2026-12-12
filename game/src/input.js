// input.js — keyboard state, mouse position/clicks in canvas coordinates, one-shot key events.
export const keysDown = new Set();
export const mouse = { x: 0, y: 0, down: false, clicked: null };
const pressedQueue = [];

export function attachInput(canvas, viewW, viewH) {
  const toCanvas = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * viewW / r.width, y: (e.clientY - r.top) * viewH / r.height };
  };
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!e.repeat) pressedQueue.push(k);
    keysDown.add(k);
  });
  window.addEventListener('keyup', (e) => keysDown.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keysDown.clear());
  canvas.addEventListener('mousemove', (e) => { const p = toCanvas(e); mouse.x = p.x; mouse.y = p.y; });
  canvas.addEventListener('mousedown', (e) => {
    const p = toCanvas(e); mouse.x = p.x; mouse.y = p.y; mouse.down = true; mouse.clicked = p;
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

export function takePressed() { return pressedQueue.splice(0, pressedQueue.length); }
export function takeClick() { const c = mouse.clicked; mouse.clicked = null; return c; }

export function moveVector() {
  let x = 0, y = 0;
  if (keysDown.has('a') || keysDown.has('arrowleft')) x -= 1;
  if (keysDown.has('d') || keysDown.has('arrowright')) x += 1;
  if (keysDown.has('w') || keysDown.has('arrowup')) y -= 1;
  if (keysDown.has('s') || keysDown.has('arrowdown')) y += 1;
  if (x && y) { const inv = Math.SQRT1_2; x *= inv; y *= inv; }
  return { x, y };
}

export function dashHeld() { return keysDown.has('shift') || keysDown.has(' '); }
