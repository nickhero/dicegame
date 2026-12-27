import '@fontsource/jersey-15';
import '@fontsource/jacquard-24';
import '@fontsource-variable/pixelify-sans';
import { setStorageAdapter } from '@dicewars/shared';
import { App } from './app/app';
import { browserStorage } from './app/storage';
import { createAudio } from './audio/audio';
import { SCREENS } from './ui/screens';

setStorageAdapter(browserStorage());

const canvas = document.querySelector<HTMLCanvasElement>('#world')!,
  ui = document.querySelector<HTMLElement>('#ui')!;
const query = new URLSearchParams(location.search),
  dev = import.meta.env.DEV ? query.get('dev') : null;

const loading = document.querySelector<HTMLElement>('#loading')!;

/** Says why the game cannot run, in place of the rolling die. */
function stop(reason: string): void {
  loading.classList.add('stopped');
  loading.removeAttribute('aria-label');
  loading.querySelector('p')!.textContent = reason;
}

async function start(): Promise<void> {
  if (!document.createElement('canvas').getContext('webgl2')) {
    stop(
      'DiceWars draws its lands with WebGL 2, and this browser does not offer it. Turn on hardware acceleration in its settings, or use a current version of Firefox, Chrome, Edge or Safari.',
    );
    return;
  }
  if (dev === 'kit') {
    (await import('./dev/kit')).openGallery(ui, query);
    return;
  }
  if (dev === 'world') {
    await (await import('./dev/harness')).startHarness(query, canvas);
    return;
  }
  if (dev === 'sound') {
    (await import('./dev/sound')).startSoundBench(ui);
    return;
  }
  const app = new App(canvas, ui, createAudio(), SCREENS);
  if (dev === 'screen') {
    await (await import('./dev/screens')).openScreen(app, query);
    return;
  }
  await app.go('menu', {});
}
void start().then(
  () => {
    if (!loading.classList.contains('stopped')) loading.classList.add('done');
  },
  (err) => {
    console.error(err);
    stop('The realm could not be opened. Please reload the page.');
  },
);
