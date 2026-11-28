import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: 'diagram-mindmap',
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
