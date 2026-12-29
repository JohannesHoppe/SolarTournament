import type { Room } from '../net/room';

/**
 * Joining a tournament (`Joining`): from the click to the first round. Connecting takes seconds,
 * and the Host may start something else meanwhile: then the attempt is given up at once, whatever
 * still arrives of it is left again without a word, and the next tournament can be joined. What
 * the page and the round do for it comes through JoinCues.
 */

/** A connection to a room, as far as joining goes. */
export interface Joined {
  leave(): void;
}

export interface JoinCues<S extends Joined> {
  /** The menu shows that a connection is being set up, or no longer. */
  connecting(on: boolean): void;
  /** The page's address names the room (a reload joins it again), or none. */
  address(room: Room | null): void;
  /** What a round may need, built before any other browser waits for this one. */
  prepare(): Promise<void>;
  connect(code: string): Promise<S>;
  /** The first round of the tournament starts. */
  enter(session: S, room: Room): void;
  /** The one who made the room gets its link to send to friends. */
  invite(): Promise<void>;
  /** The tournament cannot be joined; `session` is the connection if there is one, to be left. */
  failed(session: S | null): void;
}

export class Joining<S extends Joined> {
  /** Counts the attempts: one that is not the latest was given up. */
  private attempt = 0;
  private busy = false;
  /**
   * The connections still being set up, by their room's code. A room joined twice at once is one
   * room to the transport, and leaving the given-up one would tear down the other: the next
   * attempt on a room waits until the last one is through.
   */
  private readonly running = new Map<string, Promise<void>>();

  constructor(private readonly cues: JoinCues<S>) {}

  /** Joins `room` and starts playing in it; `created` invites friends at once. One at a time. */
  async join(room: Room, created: boolean) {
    if (this.busy) return;
    this.busy = true;
    const attempt = ++this.attempt;
    const { cues } = this;
    cues.connecting(true);
    let session: S | null = null;
    try {
      cues.address(room);
      await cues.prepare();
      if (attempt !== this.attempt) return;
      await this.running.get(room.code);
      if (attempt !== this.attempt) return;
      const connecting = cues.connect(room.code);
      const through = connecting.then(
        (arrived) => {
          if (attempt !== this.attempt) arrived.leave();
        },
        () => {},
      );
      this.running.set(room.code, through);
      void through.then(() => void (this.running.get(room.code) === through && this.running.delete(room.code)));
      session = await connecting;
      await through;
      if (attempt !== this.attempt) return;
      cues.enter(session, room);
      if (created) await cues.invite();
    } catch (error) {
      // given up meanwhile: whoever plays something else hears nothing of it
      if (attempt !== this.attempt) return;
      console.error(error);
      cues.failed(session);
    } finally {
      if (attempt === this.attempt) this.settle();
    }
  }

  /** The Host starts something else, or leaves: a connection still being set up is dropped when it arrives. */
  abandon() {
    this.attempt++;
    if (!this.busy) return;
    this.cues.address(null);
    this.settle();
  }

  private settle() {
    this.busy = false;
    this.cues.connecting(false);
  }
}
