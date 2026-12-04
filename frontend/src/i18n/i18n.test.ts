import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { translate } from './I18nContext';
import { DICTIONARY, DICTIONARY_PARTS } from './locales';

const LANGS = ['kn', 'hi', 'te', 'ta'] as const;
const SRC = join(__dirname, '..');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'video' || name === 'i18n' ? [] : sourceFiles(path);
    return /\.(tsx?|ts)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

/** Every literal passed to t('...') / t("...") anywhere in src/. */
function usedKeys(): Map<string, string> {
  const keys = new Map<string, string>();
  const re = /\bt\(\s*(['"])((?:\\.|(?!\1).)*)\1/g;
  for (const file of sourceFiles(SRC)) {
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(re)) {
      const key = m[2].replace(/\\(['"\\])/g, '$1');
      if (!keys.has(key)) keys.set(key, relative(SRC, file));
    }
  }
  return keys;
}

const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');

describe('translations', () => {
  it('has a translation in all 4 languages for every t("...") used in the code', () => {
    const missing = [...usedKeys()].filter(([key]) => !DICTIONARY[key]).map(([key, file]) => `${file}: ${key}`);
    expect(missing).toEqual([]);
  });

  it('every entry has non-empty kn/hi/te/ta text with the same {placeholders}', () => {
    const problems: string[] = [];
    for (const [key, entry] of Object.entries(DICTIONARY)) {
      for (const lang of LANGS) {
        const value = entry[lang];
        if (!value?.trim()) problems.push(`${lang} missing: ${key}`);
        else if (placeholders(value) !== placeholders(key)) problems.push(`${lang} placeholders differ: ${key}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('does not define the same English key in two dictionary files', () => {
    const seen = new Map<string, string>();
    const dupes: string[] = [];
    for (const [part, dict] of Object.entries(DICTIONARY_PARTS)) {
      for (const key of Object.keys(dict)) {
        if (seen.has(key)) dupes.push(`${key} (${seen.get(key)} + ${part})`);
        else seen.set(key, part);
      }
    }
    expect(dupes).toEqual([]);
  });

  it('falls back to English and fills placeholders', () => {
    expect(translate('kn', 'A sentence nobody translated')).toBe('A sentence nobody translated');
    expect(translate('en', 'Showing {from}–{to} of {total}', { from: 1, to: 10, total: 42 })).toBe('Showing 1–10 of 42');
    expect(translate('hi', 'Documents')).not.toBe('Documents');
  });
});
