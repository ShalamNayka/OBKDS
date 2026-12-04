/** Languages offered in the language selector. English is the source language. */
export type Lang = 'en' | 'kn' | 'hi' | 'te' | 'ta';
export type TranslatedLang = Exclude<Lang, 'en'>;

/**
 * A dictionary file: the KEY is the exact English text used in the code (t('Documents')),
 * the value holds the translation for every other language.
 * Placeholders like {count} must appear unchanged in every translation.
 */
export type Dictionary = Record<string, Record<TranslatedLang, string>>;
