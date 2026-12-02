type CaretPoint = { x: number; y: number };

function editorCaret(editor: HTMLElement): CaretPoint | null {
  const selection = document.getSelection();
  if (!selection?.focusNode || !editor.contains(selection.focusNode)) return null;
  const range = document.createRange();
  range.setStart(selection.focusNode, selection.focusOffset);
  range.collapse(true);
  let rect = range.getBoundingClientRect();
  if (!rect.height) {
    // An empty ProseMirror paragraph has a line break and no text range.
    const next = range.startContainer.childNodes[range.startOffset];
    if (!(next instanceof HTMLBRElement)) return null;
    rect = next.getBoundingClientRect();
  }
  return { x: rect.left, y: rect.top + rect.height / 2 };
}

function inputCaret(input: HTMLInputElement, mirror: HTMLSpanElement): CaretPoint | null {
  const offset =
    input.selectionDirection === "backward" ? input.selectionStart : input.selectionEnd;
  if (offset === null) return null;
  const style = getComputedStyle(input);
  const left = parseFloat(style.paddingLeft);
  const width = input.clientWidth - left - parseFloat(style.paddingRight);
  Object.assign(mirror.style, {
    position: "fixed",
    left: "0",
    top: "0",
    visibility: "hidden",
    pointerEvents: "none",
    whiteSpace: "pre",
    width: width + "px",
    font: style.font,
    letterSpacing: style.letterSpacing,
    direction: style.direction,
    textAlign: style.textAlign,
    unicodeBidi: style.unicodeBidi,
  });
  // Native input selections have offsets but no DOM range. Lay out the same text to
  // preserve kerning, emoji clusters, and bidi runs when measuring the active end.
  const text = input.value || "\u200b";
  if (mirror.textContent !== text) mirror.textContent = text;
  if (!mirror.isConnected) document.body.append(mirror);
  const range = document.createRange();
  range.setStart(mirror.firstChild!, offset);
  range.collapse(true);
  const bounds = input.getBoundingClientRect();
  const x =
    range.getBoundingClientRect().left - mirror.getBoundingClientRect().left - input.scrollLeft;
  return {
    x: bounds.left + input.clientLeft + left + Math.max(0, Math.min(x, width)),
    y: bounds.top + bounds.height / 2,
  };
}

export function observePetCaret(
  getEditor: () => HTMLElement | null,
  onChange: (point: CaretPoint | null) => void,
) {
  let frame: number | undefined;
  let mirror: HTMLSpanElement | undefined;
  function read() {
    frame = undefined;
    const editor = document.hasFocus() ? getEditor() : null;
    if (editor && document.activeElement === editor) {
      if (editor instanceof HTMLInputElement) {
        mirror ??= document.createElement("span");
        onChange(inputCaret(editor, mirror));
      } else {
        onChange(editorCaret(editor));
      }
    } else {
      mirror?.remove();
      mirror = undefined;
      onChange(null);
    }
  }
  function schedule() {
    frame ??= requestAnimationFrame(read);
  }
  const listeners = new AbortController();
  const options = { signal: listeners.signal, capture: true };
  for (const event of ["focusin", "focusout", "input", "selectionchange", "scroll"]) {
    document.addEventListener(event, schedule, options);
  }
  for (const event of ["focus", "blur", "resize"])
    window.addEventListener(event, schedule, { signal: listeners.signal });
  schedule();
  return () => {
    listeners.abort();
    if (frame !== undefined) cancelAnimationFrame(frame);
    mirror?.remove();
  };
}
