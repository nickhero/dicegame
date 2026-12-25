import type { App } from './app';
import type { RouteName, Routes } from './routes';

/** One full page of the interface. The app puts `el` into the page and takes it out again. */
export interface Screen {
  readonly el: HTMLElement;
  /** Called once `el` is in the page. */
  enter?(): void | Promise<void>;
  /** Called before `el` is taken out. May animate for up to 0.4 s; stop timers and listeners here. */
  leave?(): void | Promise<void>;
  /** A key was pressed and no dialog is open. True = handled. */
  key?(e: KeyboardEvent): boolean;
}
export type ScreenFactory<N extends RouteName> = (app: App, data: Routes[N]) => Screen | Promise<Screen>;
