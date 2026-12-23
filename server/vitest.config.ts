import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    {
      name: 'externalize-node-sqlite',
      resolveId(id) {
        if (id === 'node:sqlite') {
          return { id: 'node:sqlite', external: true };
        }
      },
    },
  ],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
