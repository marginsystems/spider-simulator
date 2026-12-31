import js from '@eslint/js'
import {defineConfig, globalIgnores} from 'eslint/config'
import {globSync, readFileSync} from 'node:fs'
import ts from 'typescript-eslint'

const untyped = globSync(['*.ts', '{src,adventure,test,tools}/**/*.ts']).filter(file =>
  readFileSync(file, 'utf8').startsWith('// @ts-nocheck'),
)

export default defineConfig(
  globalIgnores(['dist', 'dist-*', 'public', 'adventure/static']),
  js.configs.recommended,
  ts.configs.recommended,
  {
    files: ['**/*.ts'],
    languageOptions: {parserOptions: {projectService: true, tsconfigRootDir: import.meta.dirname}},
    linterOptions: {reportUnusedDisableDirectives: 'error', noInlineConfig: true},
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': 'error',
      '@typescript-eslint/no-unused-vars': ['error', {argsIgnorePattern: '^_', ignoreRestSiblings: true}],
      '@typescript-eslint/no-floating-promises': [
        'error',
        {
          allowForKnownSafeCalls: [
            {from: 'package', package: 'node:test', name: ['test', 'default', 'it', 'describe']},
          ],
        },
      ],
      '@typescript-eslint/consistent-type-imports': ['error', {fixStyle: 'separate-type-imports'}],
      '@typescript-eslint/no-import-type-side-effects': 'error',
      'no-empty': ['error', {allowEmptyCatch: true}],
      eqeqeq: ['error', 'always', {null: 'ignore'}],
      'prefer-const': 'error',
    },
  },
  {
    files: untyped.length ? untyped : ['none'],
    rules: {
      '@typescript-eslint/ban-ts-comment': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/no-floating-promises': 'off',
      '@typescript-eslint/no-unused-expressions': 'off',
      '@typescript-eslint/no-this-alias': 'off',
      'no-empty': 'off',
      'no-regex-spaces': 'off',
      'no-unexpected-multiline': 'off',
      'no-useless-assignment': 'off',
      'no-var': 'off',
      'prefer-const': 'off',
      'prefer-rest-params': 'off',
    },
  },
)
