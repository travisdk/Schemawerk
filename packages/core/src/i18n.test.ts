// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { afterEach, describe, expect, it } from 'vitest';
import { createTranslator, getLocale, resolveLocale, setLocale } from './i18n';

const en = {
  hello: 'Hello {name}',
  items: { one: '{count} item', other: '{count} items' },
  onlyEnglish: 'Only in English',
};
const t = createTranslator({
  en,
  da: { hello: 'Hej {name}', items: { one: '{count} element', other: '{count} elementer' } },
});

describe('i18n', () => {
  const initial = getLocale();
  afterEach(() => setLocale(initial));

  it('udfylder pladsholdere og vælger flertalsform', () => {
    setLocale('en-US');
    expect(t('hello', { name: 'Ada' })).toBe('Hello Ada');
    expect(t('items', { count: 1 })).toBe('1 item');
    expect(t('items', { count: 3 })).toBe('3 items');
  });

  it('bruger det bedste sprog og falder tilbage til engelsk pr. nøgle', () => {
    setLocale('da-DK');
    expect(t('hello', { name: 'Ada' })).toBe('Hej Ada');
    expect(t('items', { count: 2 })).toBe('2 elementer');
    expect(t('onlyEnglish')).toBe('Only in English');
    setLocale('fr');
    expect(t('hello', { name: 'Ada' })).toBe('Hello Ada');
  });

  it('resolveLocale matcher præcist, så på grundsprog', () => {
    expect(resolveLocale('pt-BR', ['en', 'pt'])).toBe('pt');
    expect(resolveLocale('EN', ['en'])).toBe('en');
    expect(resolveLocale('de', ['en', 'da'])).toBe('en');
  });
});
