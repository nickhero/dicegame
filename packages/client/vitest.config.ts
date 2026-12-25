import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'happy-dom',
    globals: true,
    // Node 25+ ships its own localStorage global, which is undefined without --localstorage-file.
    // Vitest 2 keeps it instead of happy-dom's version, so turn it off in the test workers.
    poolOptions: {
      forks: { execArgv: ['--no-experimental-webstorage'] },
    },
  },
});
