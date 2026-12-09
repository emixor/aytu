/**
 * AYTU+ shared types (client + server)
 */

export type Lang = "kk" | "ru" | "uz";

export interface SymbolDTO {
  id: string;
  category: string;
  labelKk: string;
  labelRu: string;
  labelUz: string;
  speakKk: string;
  speakRu: string;
  speakUz: string;
  image: string;
  isCustom: boolean;
  isQuick: boolean;
  sortOrder: number;
}

export interface PhraseDTO {
  id: string;
  name: string;
  symbolIds: string;
  textKk: string | null;
  textRu: string | null;
  textUz: string | null;
  usageCount: number;
  isQuick: boolean;
  sortOrder: number;
}

export interface ProfileDTO {
  id: string;
  childName: string;
  avatar: string;
  language: Lang;
  voiceEngine: string;
  voiceId: string;
  speed: number;
  customTtsUrl?: string;
  shareCode: string;
  isShared: boolean;
}

export interface FavoriteDTO {
  id: string;
  symbolId: string;
  sortOrder: number;
}

export function labelOf(s: SymbolDTO, lang: Lang): string {
  return lang === "kk" ? s.labelKk : lang === "ru" ? s.labelRu : s.labelUz;
}

export function speakOf(s: SymbolDTO, lang: Lang): string {
  return lang === "kk" ? s.speakKk : lang === "ru" ? s.speakRu : s.speakUz;
}

export function phraseTextOf(p: PhraseDTO, lang: Lang): string {
  return (lang === "kk" ? p.textKk : lang === "ru" ? p.textRu : p.textUz) || p.textKk || "";
}
