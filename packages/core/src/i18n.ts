// Copyright (c) 2026 Henrik Juhl. All rights reserved.

/**
 * Lille i18n-lag til al tekst der vises for brugeren.
 *
 * Hver pakke ejer sine egne tekster: den definerer et engelsk katalog (som er
 * reference og fallback) og eventuelt flere sprog, og får en typesikker
 * `t(key, params)` tilbage via `createTranslator`. Et nyt sprog tilføjes ved
 * at lægge et katalog (typet som `Translation<typeof en>`) ved siden af det
 * engelske i hver pakke.
 *
 * Tekster kan indeholde pladsholdere som `{name}`. En tekst kan også være et
 * objekt med flertalsformer (`one`, `other`, …), der vælges ud fra
 * `params.count` efter sprogets regler (Intl.PluralRules).
 *
 * Sproget vælges én gang ved opstart (gemt valg, ellers browserens sprog), før
 * diagramtyperne indlæses; et skift af sprog kræver derfor genindlæsning.
 */

export type PluralMessage = Partial<Record<Intl.LDMLPluralRule, string>> & {
  readonly other: string;
};
export type Message = string | PluralMessage;
export type Messages = Readonly<Record<string, Message>>;

/** Et katalog for et andet sprog end engelsk; manglende nøgler falder tilbage til engelsk. */
export type Translation<M extends Messages> = { readonly [K in keyof M]?: Message };

export type MessageParams = Readonly<Record<string, string | number>>;

export type Translator<M extends Messages> = (
  key: keyof M & string,
  params?: MessageParams,
) => string;

export const DEFAULT_LOCALE = 'en';
export const LOCALE_STORAGE_KEY = 'schemawerk.locale';

/** Det sprog brugeren har valgt i indstillingerne, eller null for systemets sprog. */
export function getStoredLocale(): string | null {
  try {
    return globalThis.localStorage?.getItem(LOCALE_STORAGE_KEY) || null;
  } catch {
    // Ingen adgang til localStorage (fx privat vindue).
    return null;
  }
}

/**
 * Gemmer sprogvalget til næste start (null = følg systemets sprog). Ændrer
 * ikke det aktuelle sprog; tekster der allerede er beregnet, skifter først
 * efter genindlæsning.
 */
export function setStoredLocale(locale: string | null): void {
  try {
    if (locale) globalThis.localStorage?.setItem(LOCALE_STORAGE_KEY, locale);
    else globalThis.localStorage?.removeItem(LOCALE_STORAGE_KEY);
  } catch {
    // Valget huskes bare ikke.
  }
}

/** Systemets (browserens) foretrukne sprog. */
export function systemLocale(): string {
  const nav = (globalThis as { navigator?: { language?: string } }).navigator;
  return nav?.language || DEFAULT_LOCALE;
}

function detectLocale(): string {
  return getStoredLocale() ?? systemLocale();
}

let currentLocale = detectLocale();

/** Det sprog brugeren foretrækker (BCP 47-tag, fx "en-US" eller "da"). */
export function getLocale(): string {
  return currentLocale;
}

/**
 * Sætter det foretrukne sprog. Tekster der allerede er beregnet (fx
 * diagramtypernes navne) opdateres ikke; kald det før appen indlæses, eller
 * gem valget med `persist` og genindlæs.
 */
export function setLocale(locale: string, persist = false): void {
  currentLocale = locale;
  if (persist) setStoredLocale(locale);
}

/** Det bedste katalog-sprog for `locale`: præcis match, så grundsproget, ellers engelsk. */
export function resolveLocale(locale: string, available: readonly string[]): string {
  const lower = locale.toLowerCase();
  const exact = available.find((l) => l.toLowerCase() === lower);
  if (exact) return exact;
  const base = lower.split('-')[0];
  const partial = available.find((l) => l.toLowerCase().split('-')[0] === base);
  return partial ?? DEFAULT_LOCALE;
}

const pluralRules = new Map<string, Intl.PluralRules>();

function pluralCategory(locale: string, count: number): Intl.LDMLPluralRule {
  let rules = pluralRules.get(locale);
  if (!rules) {
    rules = new Intl.PluralRules(locale);
    pluralRules.set(locale, rules);
  }
  return rules.select(count);
}

/** Udfylder `{name}`-pladsholdere og vælger flertalsform ud fra `params.count`. */
export function formatMessage(locale: string, message: Message, params?: MessageParams): string {
  let text: string;
  if (typeof message === 'string') {
    text = message;
  } else {
    const count = params?.count;
    const category = typeof count === 'number' ? pluralCategory(locale, count) : 'other';
    text = message[category] ?? message.other;
  }
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

/**
 * Laver en oversætter for én pakkes tekster. `catalogs.en` er reference:
 * nøglerne derfra er de eneste gyldige, og den bruges når et andet sprog
 * mangler en tekst.
 */
export function createTranslator<M extends Messages>(catalogs: {
  readonly en: M;
  readonly [locale: string]: Translation<M>;
}): Translator<M> {
  const reference: M = catalogs.en;
  const available = Object.keys(catalogs);
  let cachedFor: string | null = null;
  let active: Translation<M> = reference;
  let activeLocale = DEFAULT_LOCALE;
  return (key, params) => {
    if (cachedFor !== currentLocale) {
      cachedFor = currentLocale;
      activeLocale = resolveLocale(currentLocale, available);
      active = catalogs[activeLocale] ?? reference;
    }
    const localized = active[key];
    if (localized !== undefined) return formatMessage(activeLocale, localized, params);
    return formatMessage(DEFAULT_LOCALE, reference[key] as Message, params);
  };
}
