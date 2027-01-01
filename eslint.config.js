import antfu from '@antfu/eslint-config'

const ignores = [
  '**/node_modules/**',
  '**/public/**',
  '.dist',
  'node_modules',
  'public',
  'tests/**',
  'docs/**',
]

export default antfu({
  ignores,
  stylistic: {
    indent: 2,
    quotes: 'single',
  },
  vue: true,
  jsonc: false,
  yaml: false,
  markdown: true,
  rules: {
    'no-console': [
      'error',
      {
        allow: [
          'info',
          'warn',
          'trace',
          'error',
          'group',
          'groupEnd'
        ],
      }
    ],
    'style/comma-dangle': 'off',
    // @antfu/eslint-config v11 brings @stylistic v6. Keep the v10 layout checks:
    // `style/list-style` is new to the preset and would reflow current code.
    // It took over the two spacing rules below, so set them here. v6 also
    // wants `=` at the end of the line before a leading `|`; v10 did not.
    'style/list-style': 'off',
    'style/array-bracket-spacing': ['error', 'never'],
    'style/object-curly-spacing': ['error', 'always'],
    'style/operator-linebreak': [
      'error',
      'before',
      {
        overrides: { '=': 'before' }
      },
    ],
    'curly': ['error', 'all'],
    'node/prefer-global/process': ['error', 'always'],
    // @antfu/eslint-config v10 adds these e18e rules with auto-fixes that
    // change code, not just layout. Object.hasOwn is outside the ES2020 `lib`
    // in tsconfig.json, and `Array.from({ length }).fill(x)` widens the
    // result to unknown[]. Keep them off so the v10 upgrade stays
    // behaviour-neutral; enable them deliberately in a separate change.
    'e18e/prefer-array-fill': 'off',
    'e18e/prefer-object-has-own': 'off',
  },
  formatters: {
    /**
     * Format CSS, LESS, SCSS files, also the `<style>` blocks in Vue
     * By default uses Prettier
     */
    css: true
  }
})
