import { readFileSync, readdirSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The security check of packages (`pnpm audit:prod`) reads `dependencies` only.
 * The API page's packages were listed under `devDependencies`, so old versions
 * with known faults reached visitors while that check reported none.
 */
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const SHIPPED = ['app', 'components', 'lib', 'hooks', 'contexts', 'data', 'utils'];

function files(dir: string): string[] {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : files(path);
    return /\.(tsx?|jsx?|mjs)$/.test(entry.name) && !/\.(test|spec)\./.test(entry.name) ? [path] : [];
  });
}

function packagesOf(source: string): string[] {
  const names = [...source.matchAll(/(?:^\s*import\s+|\bfrom\s+|\bimport\(\s*|\brequire\(\s*)['"]([^'"]+)['"]/gm)]
    .map((match) => match[1])
    .filter((name) => !/^[./]|^@\/|^node:/.test(name))
    .map((name) => name.split('/').slice(0, name.startsWith('@') ? 2 : 1).join('/'));
  return names.filter((name) => !builtinModules.includes(name));
}

describe('packages the site ships', () => {
  const used = new Map<string, string>();
  for (const file of SHIPPED.flatMap(files)) {
    for (const name of packagesOf(readFileSync(file, 'utf8'))) if (!used.has(name)) used.set(name, file);
  }

  it('finds the packages it is meant to guard', () => {
    expect([...used.keys()]).toEqual(expect.arrayContaining(['next', 'react', 'swagger-ui-react']));
  });

  it('are all listed where the security check looks', () => {
    const unseen = [...used].filter(([name]) => !(name in pkg.dependencies));
    expect(unseen).toEqual([]);
  });
});
