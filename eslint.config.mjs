import eslint from '@eslint/js'
import prettier from 'eslint-config-prettier'
import tseslint from 'typescript-eslint'

/** Server domain modules and the other modules that each one may import. */
const moduleDependencies = {
  combat: ['heroes'],
  economy: [],
  heroes: [],
  session: [],
  settlement: ['economy', 'heroes'],
  turns: [],
  world: [],
}
const moduleNames = Object.keys(moduleDependencies)

function privateFilesOf(names) {
  return {
    regex: `(^|/)(${names.join('|')})/(?!index\\.js$)`,
    message: "Import another module only through its public 'index.js'.",
  }
}

const moduleBoundaries = moduleNames.map((name) => {
  const allowed = moduleDependencies[name]
  const forbidden = moduleNames.filter(
    (other) => other !== name && !allowed.includes(other),
  )
  return {
    files: [`apps/server/src/modules/${name}/**/*.ts`],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: `(^|/)(${forbidden.join('|')})/`,
              message: `The '${name}' module may not depend on this module; see section 2.1 of docs/08_execution_plan.md.`,
            },
            ...(allowed.length > 0 ? [privateFilesOf(allowed)] : []),
            {
              regex:
                '^(express|colyseus|@colyseus/.*|phaser|node:.*)$|/(transport|application|config)/',
              message:
                'Domain modules must not depend on transport, configuration, or I/O.',
            },
          ],
        },
      ],
    },
  }
})

export default tseslint.config(
  {
    ignores: ['**/dist/**', '**/node_modules/**', 'coverage/**', '.tmp/**'],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['apps/server/src/**/*.ts'],
    ignores: ['apps/server/src/modules/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [privateFilesOf(moduleNames)] },
      ],
    },
  },
  {
    files: ['apps/server/src/application/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            privateFilesOf(moduleNames),
            {
              regex: '^(express|colyseus|@colyseus/.*)$|/transport/',
              message: 'The application layer must not depend on transport.',
            },
          ],
        },
      ],
    },
  },
  ...moduleBoundaries,
  {
    files: ['packages/shared/src/index.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            ':matches(ExportAllDeclaration, ExportNamedDeclaration)[exportKind!="type"]',
          message: 'Shared contracts are types only; see the comment above.',
        },
      ],
    },
  },
  prettier,
)
