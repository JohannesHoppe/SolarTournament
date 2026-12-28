import { msg } from '../i18n/i18n';
import { CAMPAIGN, HEDDA, QUILL } from '../music/lines';
import type { Spoken, Talk } from './parlor';

/**
 * Commissioner Quill's own word with the Host, at the end of her visit to Patience's galley
 * (docs/campaign/STORY.md, "Office Hours"): she makes the first move, on the story's own road, so
 * nobody misses her. The Host plays along, turns her down or changes the subject; a no is taken
 * with a laugh and never held against it, and a yes given and then taken back is a no as well. Her
 * need (which of her nine bodies was she?) is met by asking. Nobody but Hedda is in the room.
 */
type Where = 'open' | 'form' | 'first' | 'over';
interface Line extends Spoken {
  to: Where;
}

const NO: Omit<Line, 'text'> = { says: [QUILL.refused], to: 'over' };
const TALK: Record<Where, readonly Line[]> = {
  open: [
    { text: msg('Which form do I need for that?'), says: [QUILL.noForm], to: 'form' },
    { text: msg('No, thank you, Commissioner.'), ...NO },
    { text: msg('Which of the nine was you?'), says: [QUILL.which], to: 'first' },
  ],
  form: [
    { text: msg('Then we do it without one.'), says: [HEDDA.notHere, QUILL.shuttle], to: 'over', happens: 'night' },
    { text: msg('On second thought: no.'), ...NO },
  ],
  first: [
    { text: msg('Then say hello to her from me.'), says: [QUILL.toFirst], to: 'over' },
    { text: msg('And the ninth is nearly unused?'), says: [QUILL.noForm], to: 'form' },
  ],
  over: [],
};

/** What the talk needs of the game: a line said, and the night going by. */
export interface FlirtPorts {
  say(lines: string[]): void;
  happen(what: 'night'): void;
}

export class Flirt implements Talk {
  /** What she opens with. */
  static readonly OPENING = QUILL.offRecord;
  private at: Where = 'open';

  constructor(private readonly ports: FlirtPorts) {}

  answers(): readonly Line[] {
    return TALK[this.at];
  }

  pick(answer: Spoken) {
    const line = this.answers().find((open) => open === answer);
    if (!line) return;
    this.at = line.to;
    if (line.happens) this.ports.happen('night');
    this.ports.say(line.says);
  }

  /** The morning after: back in the galley. */
  wake() {
    this.ports.say([QUILL.morning, CAMPAIGN.quillNight]);
  }

  get over() {
    return this.at === 'over';
  }
}
