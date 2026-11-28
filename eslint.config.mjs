import tseslint from 'typescript-eslint';

export default [
  {
    ignores: [
      '**/dist/**',
      '**/.angular/**',
      '**/.tools/**',
      '**/generated/**',
    ],
  },
  ...tseslint.configs.recommended,
];
