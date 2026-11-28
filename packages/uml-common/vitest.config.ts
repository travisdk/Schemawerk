import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: 'uml-common',
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
