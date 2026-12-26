import { rmSync } from 'fs';

import terser from '@rollup/plugin-terser';
import typescript from '@rollup/plugin-typescript';
import autoExternal from 'rollup-plugin-auto-external';

// remove stale chunks from previous builds
rmSync('./lib', { recursive: true, force: true });

export default {
  input: ['./src/index.ts', './src/browser.ts'],
  output: {
    dir: './lib',
    format: 'esm'
  },
  plugins: [
    autoExternal({
      builtins: true
    }),
    typescript({
      tsconfig: './tsconfig.build.json'
    }),
    terser()
  ]
};
