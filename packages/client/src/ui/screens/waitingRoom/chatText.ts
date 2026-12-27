/** The server sends chat with `<`, `>` and `&` written as HTML. The page shows text as text, so they are turned back. */
export const chatText = (message: string): string =>
  message.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
/** Hours and minutes of a message or match. */
export function clock(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? '--:--'
    : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
