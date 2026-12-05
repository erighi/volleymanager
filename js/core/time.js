/** "15:27" in the viewer's local time, or '' when there is no timestamp. */
export function clockTime(t) {
  if (t == null) return '';
  return new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}
