/** Makes sounds beside the page, so that the picture never waits for them. */
import { render } from '../synth/catalog';

addEventListener('message', (e: MessageEvent<string>) => {
  const { rate, channels, loop } = render(e.data);
  postMessage({ id: e.data, rate, channels, loop }, { transfer: channels.map((c) => c.buffer) });
});
