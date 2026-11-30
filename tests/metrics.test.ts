import { expect, test } from 'claude-code/testing'

import { callOf, isTestCommand } from '../hooks/band/metrics'

test('callOf finds calls of exactly that name, whatever characters it holds', () => {
  expect(callOf('$x').test('const y = $x (1)')).toBe(true)
  expect(callOf('x').test('ax(1)')).toBe(false)
  expect(callOf('a.b').test('a.b(1)')).toBe(true)
  expect(callOf('a.b').test('axb(1)')).toBe(false)
})

test('a test run is a runner where a command starts, not a name anywhere in the line', () => {
  for (const command of ['jest', 'npm test', 'pytest -q', 'cd app && npm run test', 'npm run build; npx vitest run', 'echo x | pytest', 'npm ci\ngo test ./...', 'CI=1 dotnet test', 'timeout 600 cargo test', 'uv run pytest', './node_modules/.bin/jest', '.\\.venv\\Scripts\\pytest.exe', '& pytest', '$env:CI = "1"; node --test', 'py -m pytest', './gradlew test', 'yarn vitest', 'bundle exec rspec', 'npm run test:unit']) {
    expect([command, isTestCommand(command)]).toEqual([command, true])
  }
  for (const command of ['cat jest.config.js', 'pip install pytest', 'npm install -D vitest', 'rm -rf .pytest_cache', 'grep -r "npm test" .', 'git commit -m "fix jest setup"', 'jest.config.js', 'which pytest']) {
    expect([command, isTestCommand(command)]).toEqual([command, false])
  }
})
