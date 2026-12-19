/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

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
