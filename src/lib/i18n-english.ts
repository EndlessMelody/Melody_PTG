// Server and Studio side of translation: the built-in English dictionary. Browser code on public
// pages uses t() from i18n.ts with the dictionary the layout embeds, so it never bundles this file.
import english from '../content/english.json';
import { lookup, type Language } from './i18n';
const dictionary = english as Record<string, string>;
export function translate(
  text: string,
  language: Language = 'vi',
  overrides: Record<string, string> = {},
): string {
  return lookup(text, language, [overrides, dictionary]);
}
/** Overrides first, then the built-in dictionary; empty entries fall through. */
export function englishDictionary(overrides: Record<string, string> = {}) {
  const merged: Record<string, string> = { ...dictionary };
  for (const [key, value] of Object.entries(overrides)) if (value) merged[key] = value;
  return merged;
}
export const defaultEnglish = dictionary;
