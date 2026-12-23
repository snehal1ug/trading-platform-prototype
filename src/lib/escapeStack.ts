type EscapeHandler = () => void;

const stack: EscapeHandler[] = [];
let listening = false;

function onKeyDown(event: KeyboardEvent): void {
  if (event.key !== "Escape") return;
  const top = stack[stack.length - 1];
  if (!top) return;
  event.preventDefault();
  event.stopPropagation();
  top();
}

/**
 * Register a top-most Escape handler. Only the most recently opened layer
 * (dropdown, modal, kill-switch confirmation) reacts to Escape.
 */
export function pushEscapeHandler(handler: EscapeHandler): () => void {
  if (typeof document === "undefined") return () => {};
  stack.push(handler);
  if (!listening) {
    document.addEventListener("keydown", onKeyDown, true);
    listening = true;
  }
  return () => {
    const index = stack.lastIndexOf(handler);
    if (index >= 0) stack.splice(index, 1);
    if (!stack.length && listening) {
      document.removeEventListener("keydown", onKeyDown, true);
      listening = false;
    }
  };
}
