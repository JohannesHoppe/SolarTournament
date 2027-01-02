import { describe, expect, it } from 'vitest';
import { misheard } from '../tools/voice/hearing';

describe('what a listener made of a spoken line', () => {
  it('names the word that came across as another', () => {
    expect(misheard('Raus aus den Federn, Host! Der schlechteste Jäger.', 'Raus aus den Federn, Horst, der schlechteste Jäger.')).toEqual([{ said: 'host', heard: 'horst' }]);
  });
  it('names what was left out and what was added', () => {
    expect(misheard('Hm. Dann geh.', 'Dann geh jetzt.')).toEqual([{ said: 'hm', heard: '' }, { said: '', heard: 'jetzt' }]);
  });
  it('takes other spellings of the same sound and numbers in digits for heard', () => {
    expect(misheard('Dann noch mal. Vierzig Prozent für den Tod der Tallymen.', 'Dann nochmal. 40% für den tot der Talimen.')).toEqual([]);
  });
});
