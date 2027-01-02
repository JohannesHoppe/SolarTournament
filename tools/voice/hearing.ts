/** What a listener made of a spoken line against what it says: the words that came across as others (see listen.ts). */

const wordsOf = (text: string) => text.toLowerCase().normalize('NFC').match(/[\p{L}\p{N}]+/gu) ?? [];

/** How a word sounds, roughly: spellings of the same sound made one, so "tot" and "Tod", "noch mal" and "nochmal" are no difference. */
const sound = (text: string) => text
  .replace(/ß/g, 'ss').replace(/ph/g, 'f').replace(/v/g, 'f').replace(/ck|c|q/g, 'k').replace(/y/g, 'i').replace(/ie/g, 'i').replace(/dt|d/g, 't')
  .replace(/([aeiouäöü])h/g, '$1').replace(/(.)\1+/g, '$1').replace(/e$/, '');

export interface Misheard {
  said: string;
  heard: string;
}

/** The stretches of a line heard as something else, the words between them alike; a number heard as digits counts as heard. */
export function misheard(line: string, heard: string): Misheard[] {
  const [a, b] = [wordsOf(line), wordsOf(heard)];
  // the longest common run of words, from behind
  const common = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) common[i][j] = a[i] === b[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1]);
  const found: Misheard[] = [];
  let [said, got]: string[][] = [[], []];
  const close = () => {
    const alike = sound(said.join('')) === sound(got.join('')) || (said.length > 0 && got.some((word) => /\d/.test(word)));
    if (!alike) found.push({ said: said.join(' '), heard: got.join(' ') });
    [said, got] = [[], []];
  };
  let [i, j] = [0, 0];
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      close();
      i++;
      j++;
    } else if (j >= b.length || (i < a.length && common[i + 1][j] >= common[i][j + 1])) said.push(a[i++]);
    else got.push(b[j++]);
  }
  close();
  return found;
}
