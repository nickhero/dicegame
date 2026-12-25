import './gameOver/gameOver.css';
import './gameOver/wide.css';
import type { ScreenFactory } from '../../app/screen';
import { playerCss } from '../../world/core/ramps';
import { button, crest, cue, h, icon } from '../kit';
import { awards } from './gameOver/awards';
import { Ceremony } from './gameOver/ceremony';
import { nameOf } from './gameOver/compare';
import { exportLog } from './gameOver/exportLog';
import { LandChart } from './gameOver/landChart';
import { landHistory } from './gameOver/landHistory';
import { Story } from './gameOver/story';
import { isRecording } from './replay/timeline';

/** When what happens, in milliseconds. Until everything settles the scene belongs to the verdict. */
const WHEN = { crest: 700, settle: 2500, numbers: 2900, awards: 3700 };
/** From this size on the story stays in the left half. */
const WIDE = '(min-width: 1150px) and (min-height: 690px)';

export const gameOverScreen: ScreenFactory<'gameOver'> = (app, data) => {
  const {
      winnerIndex,
      isVictory,
      spectatorMode,
      playerNames,
      recording,
      config,
      online,
      newAchievements,
      localPlayer,
    } = data,
    stats = data.stats?.perPlayer ? data.stats : undefined;
  const winner = data.winnerName || 'Unknown',
    kind = spectatorMode ? 'over' : isVictory ? 'victory' : 'defeat',
    verdict = spectatorMode ? 'Game Over' : isVictory ? 'Victory!' : 'Defeat',
    scene = kind === 'defeat' ? 'defeat' : 'victory';
  const ceremony = new Ceremony(app.settings.get().calm),
    history = landHistory(recording, stats),
    replay = isRecording(recording) ? recording : null;

  const head = h(
    'header',
    { class: 'result-head' },
    h(
      'div',
      { class: 'result-crest' },
      crest(winnerIndex, { scale: 5 }),
      winnerIndex >= 0 && h('span', { class: 'result-crown' }, icon('crown', { scale: 2 })),
    ),
    h(
      'div',
      { class: 'result-words' },
      h(
        'h1',
        { 'aria-label': verdict },
        [...verdict].map((c, i) => h('span', { 'aria-hidden': 'true', style: { '--i': String(i) } }, c)),
      ),
      h('p', {}, `Winner: ${winner}`),
    ),
  );

  const chart =
    history &&
    new LandChart(
      history,
      playerNames.map((_, i) => nameOf(playerNames, i)),
      stats?.turnCount ?? recording?.turnCount ?? 0,
    );
  const story = stats || chart ? new Story(stats, chart, playerNames, winnerIndex, ceremony) : null;
  const honours = awards(newAchievements ?? []);
  if (honours.shelf) honours.shelf.hidden = true;

  const menu = () => void app.go('menu', {}, { wipe: true });
  const again =
    config && !online
      ? button('Play Again', {
          kind: 'primary',
          size: 'large',
          icon: 'refresh',
          title: 'The same rules on a new land',
          onClick: () => void app.go('game', { config: { ...config, mapSeed: null } }, { wipe: true }),
        })
      : online
        ? button('Back to Lobby', {
            kind: 'primary',
            size: 'large',
            icon: 'globe',
            onClick: () => void app.go('lobby', {}, { wipe: true }),
          })
        : null;
  const foot = h(
    'footer',
    { class: 'result-foot' },
    button('Menu', { icon: 'back', cue: 'ui.back', onClick: menu }),
    h('i', { class: 'grow' }),
    replay &&
      button('Export Log', {
        icon: 'export',
        class: 'result-export',
        title: 'Export Log',
        onClick: () => exportLog(replay),
      }),
    replay &&
      button('Watch Replay', {
        icon: 'replay',
        onClick: () => void app.go('replay', { recording: replay, from: 'menu' }, { wipe: true }),
      }),
    again,
  );

  const page = h(
    'div',
    {
      class: `result ${kind}`,
      style: {
        '--tone': playerCss(winnerIndex, 4),
        '--tone-light': playerCss(winnerIndex, 6),
        '--tone-dark': playerCss(winnerIndex, 1),
      },
    },
    head,
    story?.el,
    honours.shelf,
    foot,
    honours.stage,
  );
  const skip = () => {
    if (ceremony.running) {
      page.classList.add('hurry');
      ceremony.skip();
    }
  };
  const size = matchMedia(WIDE),
    arrange = () => {
      page.classList.toggle('wide', size.matches);
      story?.arrange(size.matches);
    };

  return {
    el: h('div', { class: 'dw-screen' }, page),
    enter: () => {
      app.world.backdrop(scene, scene === 'defeat' ? (localPlayer ?? winnerIndex) : winnerIndex);
      app.audio.setScene(scene);
      cue(`game.${scene}`);
      size.addEventListener('change', arrange);
      arrange();
      page.addEventListener('pointerdown', (e) => {
        if (!(e.target as Element).closest('button')) skip();
      });
      ceremony.at(WHEN.crest, () => head.classList.add('crowned'));
      ceremony.at(WHEN.settle, () => {
        page.classList.add('settled');
        if (story) story.el.hidden = false;
        if (honours.shelf) honours.shelf.hidden = false;
      });
      ceremony.at(WHEN.numbers, () => story?.reveal());
      honours.reveal(ceremony, WHEN.awards);
    },
    leave: () => {
      ceremony.stop();
      chart?.dispose();
      size.removeEventListener('change', arrange);
    },
    key: (e) => {
      if (e.key === 'Escape') {
        cue('ui.back');
        menu();
        return true;
      }
      if ((e.key === 'Enter' || e.key === ' ') && ceremony.running) {
        skip();
        return true;
      }
      return false;
    },
  };
};
