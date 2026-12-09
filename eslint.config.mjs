import globals from 'globals'
import jest from 'eslint-plugin-jest'
import js from '@eslint/js'
import stylistic from '@stylistic/eslint-plugin'

export default [
  js.configs.recommended,
  {
    languageOptions: {
      globals: globals.node,
    },
    plugins: {
      '@stylistic': stylistic,
    },
    rules: {
      'eqeqeq': ['error', 'smart'],
      'no-unused-vars': ['error', { ignoreRestSiblings: true }],
      'sort-imports': [
        'warn',
        {
          ignoreCase: false,
          ignoreDeclarationSort: false,
          ignoreMemberSort: false,
          memberSyntaxSortOrder: ['none', 'all', 'multiple', 'single'],
        },
      ],
      '@stylistic/arrow-parens': ['error', 'as-needed'],
      '@stylistic/comma-dangle': ['error', 'always-multiline'],
      '@stylistic/comma-spacing': ['error', { before: false, after: true }],
      '@stylistic/indent': ['error', 2],
      '@stylistic/keyword-spacing': ['error'],
      '@stylistic/linebreak-style': ['error', 'unix'],
      '@stylistic/max-len': [
        'error',
        {
          ignoreRegExpLiterals: true,
          ignoreUrls: true,
          ignoreTemplateLiterals: true,
          code: 130,
        },
      ],
      '@stylistic/no-multiple-empty-lines': ['error', { max: 1, maxEOF: 0, maxBOF: 0 }],
      '@stylistic/list-style': [
        'error',
        {
          overrides: {
            '{}': { singleLine: { spacing: 'always' } },
            '[]': 'off',
            '()': 'off',
            '<>': 'off',
          },
        },
      ],
      '@stylistic/quotes': [
        'error',
        'single',
        {
          avoidEscape: true,
          allowTemplateLiterals: 'always',
        },
      ],
      '@stylistic/semi': ['error', 'never'],
      '@stylistic/space-in-parens': ['error', 'never'],
    },
  },
  {
    files: ['**/*.test.js'],
    ...jest.configs['flat/recommended'],
  },
]
