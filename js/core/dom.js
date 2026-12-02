/** Join class names, skipping falsy parts: cx(a, condition && b). */
export const cx = (...parts) => parts.flat(Infinity).filter(Boolean).join(' ');

/**
 * Hyperscript helper. h('button', { class: 'btn', onClick: fn }, 'Label')
 * - `on*` props become event listeners
 * - `value` is assigned as a property (inputs/textarea)
 * - null / false props and children are ignored
 */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value == null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'value') el.value = value;
    else if (key.startsWith('on') && typeof value === 'function') {
      el.addEventListener(key.slice(2).toLowerCase(), value);
    } else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat(Infinity).filter((c) => c != null && c !== false));
  return el;
}
