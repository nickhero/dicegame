import { generateTextLog, type GameRecording } from '@dicewars/shared';

/** Hands the whole match over as a text file. */
export function exportLog(recording: GameRecording): void {
  const url = URL.createObjectURL(new Blob([generateTextLog(recording)], { type: 'text/plain' })),
    a = document.createElement('a');
  a.href = url;
  a.download = `dicewars-log-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}
