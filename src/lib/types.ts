import type { Card as Memory } from "ts-fsrs";

export interface Section { title: string; text: string; /** First page or slide, when known */ page?: number }
export interface Note { heading: string; points: string[]; section: number }
export interface Term { term: string; definition: string; section: number }
export interface Flashcard { id: string; front: string; back: string; section: number; memory?: Memory; /** False when AI text could not be matched to the source */ checked?: boolean }
export interface Question { id: string; kind: "choice" | "truefalse" | "blank"; prompt: string; options: string[]; answer: number; explanation: string; section: number; checked?: boolean }
export interface QuizResult { at: string; right: number; total: number; weak: number[] }
export interface StudySet {
  id: string; title: string; createdAt: string; source: string; madeWith: "basic" | "ai"; sections: Section[];
  notes: Note[]; terms: Term[]; cards: Flashcard[]; questions: Question[]; results: QuizResult[];
}
export type Generated = Pick<StudySet, "notes" | "terms" | "cards" | "questions">;
export class ReadError extends Error {}
