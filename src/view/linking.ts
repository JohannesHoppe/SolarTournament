/** The places entered since the page opened: what they are built of stands. */
const entered = new Set<string>();
let waiting = false;

/**
 * Starts a round at `place` (null: one not known yet). What a place looks like is built the first time it is entered, and
 * the page stands still meanwhile (a second or two): so then the link's screen comes up first,
 * and goes once the round's first picture was drawn. A place entered before starts at once. A
 * second press while the link's screen stands starts nothing.
 */
export function linking(place: string | null, start: () => void) {
  if (waiting) return;
  if (place !== null && entered.has(place)) {
    start();
    return;
  }
  const screen = document.getElementById('loading')!;
  waiting = true;
  screen.hidden = false;
  // the first frame lays the screen out, the second begins once it was drawn
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      try {
        start();
        if (place !== null) entered.add(place);
      } finally {
        waiting = false;
        requestAnimationFrame(() => (screen.hidden = true));
      }
    }),
  );
}
