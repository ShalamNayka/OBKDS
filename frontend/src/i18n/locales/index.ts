// All translations, merged. Each file covers one area of the UI so several people can
// work on translations at the same time without editing the same file.
import type { Dictionary } from '../types';
import shell from './shell';
import publicSite from './public';
import appKnowledge from './app-knowledge';
import appWorkflow from './app-workflow';

export const DICTIONARY_PARTS: Record<string, Dictionary> = { shell, publicSite, appKnowledge, appWorkflow };
export const DICTIONARY: Dictionary = Object.assign({}, ...Object.values(DICTIONARY_PARTS));
