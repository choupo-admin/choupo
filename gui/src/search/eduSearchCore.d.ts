export interface Alternative { text: string; atWordStart?: boolean; whole?: boolean; alias?: boolean }
export interface Term { label: string; alts: Alternative[] }
export interface RankRecord { title?: string; alt?: string; section?: string; family?: string; body?: string }
export function fold(s: string): string;
export function foldChar(ch: string): string;
export const ABBREVIATIONS: readonly { abbr: string; phrases: readonly string[] }[];
export const PORTUGUESE_TERMS: readonly { pt: readonly string[]; en: readonly string[] }[];
export const WORD_ALIASES: readonly { word: string; names: readonly string[] }[];
export const TOOL_ALTERNATIVES: Readonly<Record<string, readonly string[]>>;
export const RANK: Readonly<Record<"exactTitle" | "title" | "alt" | "section" | "family" | "body", number>>;
export function altIndex(alt: Alternative, hay: string): number;
export function termHit(term: Term, hay: string): { index: number; length: number } | null;
export function termMatches(term: Term, hay: string): boolean;
export function parseQuery(query: string): Term[];
export function allTermsMatch(terms: readonly Term[], fields: readonly string[]): boolean;
export function rankRecord(terms: readonly Term[], rec: RankRecord, query?: string): number | null;
