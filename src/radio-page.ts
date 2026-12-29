import type { Spoken } from './music/band';
import { keepPressing, keptPressing, type Pressing } from './music/kept';
import { renderTrack, trackSeconds } from './music/preview';
import { bindVolume, Radio } from './music/radio';
import { createSong, ROUND_SECONDS, titleFor, type SectionKind, type Song } from './music/songs';
import { tidyTitle } from './music/dj';
import { recipeCards, scaleNote, STRATEGY_NAMES, titleOf } from './music/recipes';
import { showTransmission } from './music/transmission';
import { initLocale, msg, t, translatePage } from './i18n/i18n';
import { shareCorner } from './share';
import { playbackContext } from './sound/audio';
import { CAMPAIGN_KEY, chipsFound } from './campaign/finds';
import { storageGet } from './storage';

/**
 * Radio 2584's own page: enter a title, and the track it grows plays again or downloads as a
 * WAV file. The title is the seed, so a track heard in a round can always be found again.
 */

initLocale();
translatePage();
shareCorner('radio');

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const input = $<HTMLInputElement>('title');
let song: Song | null = null;
let context: AudioContext | null = null;
let radio: Radio | null = null;
let playingSince: number | null = null;
/** Play was pressed and the band is still loading. */
let starting = false;
/** Where the track plays from (s): the start, or where the Host moved the playhead. */
let from = 0;
const seek = $<HTMLInputElement>('track-seek');
/** The Host holds the playhead: the clock does not move it meanwhile. */
let dragging = false;

const time = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

const SECTION_LABELS: Record<SectionKind, string> = {
  intro: msg('Intro'),
  groove: msg('Groove'),
  peak: msg('Peak'),
  break: msg('Breakdown'),
  strip: msg('Strip'),
  gap: msg('Gap'),
  finale: msg('Finale'),
  outro: msg('Outro'),
};

function tune(title: string) {
  const clean = tidyTitle(title);
  if (!clean) return;
  stop();
  song = createSong(clean, 'round', ROUND_SECONDS);
  input.value = clean;
  // the hash stays (#recipes opens the recipes again on a reload or a shared link)
  history.replaceState(null, '', `?title=${encodeURIComponent(clean)}${location.hash}`);
  $('track').hidden = false;
  $('track-title').textContent = song.title;
  $('track-facts').textContent = `${song.flavor} · ${t(STRATEGY_NAMES[song.strategy])} · ${song.bpm} bpm`;
  const length = trackSeconds(song);
  $('track-length').textContent = time(length);
  seek.max = String(Math.floor(length));
  showPosition(0);
  $('download-status').textContent = '';
  // the shape of the track: one block per section, as wide as it is long
  const form = $('track-form');
  form.replaceChildren(
    ...song.form.map((section) => {
      const block = document.createElement('span');
      block.className = `section ${section.kind}`;
      block.style.flexGrow = String(section.bars);
      block.title = t('{section}, {bars} bars', { section: t(SECTION_LABELS[section.kind]), bars: section.bars });
      return block;
    }),
  );
}

function play() {
  if (!song) return;
  context ??= playbackContext();
  void context.resume();
  // the track's clock starts when the band has loaded and takes the song, not at the click,
  // so the first bars are not lost to loading
  radio ??= new Radio(context, context.destination, () => {
    if (!starting) return;
    starting = false;
    playingSince = performance.now() - from * 1000;
  }, subtitle, false);
  starting = true;
  playingSince = performance.now() - from * 1000;
  $('play').textContent = t('Stop');
}

/** Stops the track; the next Play starts it from the beginning. */
function stop() {
  radio?.stop();
  playingSince = null;
  starting = false;
  from = 0;
  showPosition(0);
  $('play').textContent = t('Play');
}

/** Moves the playhead: a playing track jumps there (the radio follows its clock), a stopped one plays from there. */
function jump(seconds: number) {
  from = seconds;
  if (playingSince !== null && !starting) playingSince = performance.now() - seconds * 1000;
  showPosition(seconds);
}

function showPosition(seconds: number) {
  $('track-position').textContent = time(seconds);
  seek.parentElement!.style.setProperty('--progress', song ? `${(100 * seconds) / trackSeconds(song)}%` : '0%');
  if (!dragging) seek.value = String(Math.floor(seconds));
}

function subtitle(spoken: Spoken, delay: number) {
  showTransmission(spoken, delay, song?.title ?? null);
}

/** Seconds into the track; where it starts while the band is still loading. */
const elapsed = () => (starting || playingSince === null ? from : (performance.now() - playingSince) / 1000);

/** Feeds the radio its position and moves the clock. */
function frame() {
  if (song && radio && playingSince !== null) {
    const seconds = elapsed();
    radio.setCue({ title: song.title, energy: 'round', elapsed: seconds, roundLength: ROUND_SECONDS });
    showPosition(seconds);
  }
  requestAnimationFrame(frame);
}

/** The track stops after its outro; checked on a timer, which also runs in a hidden tab. */
function checkEnd() {
  if (song && playingSince !== null && elapsed() > trackSeconds(song)) stop();
}

/** The last pressing, with the link its file is saved from as often as the Host likes. */
let kept: { title: string; url: string } | null = null;
/** The title pressed on this visit: one kept from an earlier visit may come from a generator that played it otherwise. */
let pressed: string | null = null;

const fileName = (title: string) => `SolarTournament - ${title}.wav`;

/** Offers the pressing to be saved again, in place of the one offered before. */
function offer(pressing: Pressing) {
  if (kept) URL.revokeObjectURL(kept.url);
  kept = { title: pressing.title, url: URL.createObjectURL(pressing.wav) };
  const link = $<HTMLAnchorElement>('download-again');
  link.href = kept.url;
  link.download = fileName(pressing.title);
  link.textContent = t('Download again: {title}', { title: pressing.title });
  link.parentElement!.hidden = false;
}

/** Hands the kept file to the browser to save. */
function save(pressing: { title: string; url: string }) {
  const link = document.createElement('a');
  link.href = pressing.url;
  link.download = fileName(pressing.title);
  link.click();
}

async function download() {
  if (!song) return;
  const status = $('download-status');
  // the track tuned is pressed already: its file is saved again at once
  if (kept && pressed === song.title && kept.title === pressed) {
    save(kept);
    status.textContent = '';
    return;
  }
  // the track as it was tuned when the pressing began, even if the Host tunes another meanwhile
  const pressing = song;
  const button = $<HTMLButtonElement>('download');
  button.disabled = true;
  status.textContent = t('Pressing {title}…', { title: pressing.title });
  try {
    const wav = await renderTrack(pressing, 0, trackSeconds(pressing), 44100, (done) => {
      status.textContent = t('Pressing {title}… {percent} %', { title: pressing.title, percent: Math.round(done * 100) });
    });
    const file = { title: pressing.title, wav: new Blob([wav], { type: 'audio/wav' }) };
    offer(file);
    pressed = file.title;
    save(kept!);
    void keepPressing(file);
    status.textContent = t('{size} MB. Make the sponsor happy.', { size: (wav.byteLength / 1048576).toFixed(0) });
  } catch (error) {
    console.error(error);
    status.textContent = t('Pressing failed. Try again in Chrome or Edge.');
  } finally {
    button.disabled = false;
  }
}

$('tuner').addEventListener('submit', (event) => {
  event.preventDefault();
  tune(input.value);
});
input.addEventListener('change', () => tune(input.value));
const randomTitle = () => titleFor(1 + Math.floor(Math.random() * 2147483000));
$('random').addEventListener('click', () => tune(randomTitle()));
$('play').addEventListener('click', () => (playingSince === null ? play() : stop()));
$('download').addEventListener('click', () => void download());
seek.addEventListener('input', () => jump(Number(seek.value)));
seek.addEventListener('pointerdown', () => (dragging = true));
window.addEventListener('pointerup', () => (dragging = false));
bindVolume($<HTMLInputElement>('radio-volume'));

/**
 * The recipes (#recipes, linked above them): every flavor's card, built once when first shown;
 * a card's button tunes in a track of its flavor and scrolls up to it.
 */
function showRecipes() {
  const section = $('recipes');
  section.hidden = location.hash !== '#recipes';
  if (section.hidden || $('recipe-cards').childElementCount) return;
  $('recipe-cards').replaceChildren(
    ...recipeCards((flavor) => {
      tune(titleOf(flavor));
      $('track').scrollIntoView({ behavior: 'smooth' });
    }),
  );
  $('recipe-scales').textContent = scaleNote();
}
window.addEventListener('hashchange', showRecipes);
showRecipes();

/** The tracks found on data chips in the campaign (its entry in this browser, see campaign/finds), each a button that tunes it in. */
function showChips() {
  const titles = chipsFound(storageGet(CAMPAIGN_KEY));
  $('chips').hidden = !titles.length;
  $('chip-list').replaceChildren(
    ...titles.map((title) => {
      const button = Object.assign(document.createElement('button'), { type: 'button', textContent: title });
      button.addEventListener('click', () => {
        tune(title);
        $('track').scrollIntoView({ behavior: 'smooth' });
      });
      return button;
    }),
  );
}
showChips();

tune(new URLSearchParams(location.search).get('title') ?? randomTitle());
// the pressing kept from an earlier visit, unless a new one is done first
void keptPressing().then((pressing) => {
  if (pressing && !kept) offer(pressing);
});
requestAnimationFrame(frame);
setInterval(checkEnd, 500);
