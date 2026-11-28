import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: 'diagram-uml-state',
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
