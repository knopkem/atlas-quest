export type QuestionType = 'landmark' | 'city';
export type ChoiceCount = 3 | 4 | 5;

export interface QuizCameraPreset {
  target: [number, number, number];
  yaw: number;
  zoomIndex: number;
  orbitSeconds: number;
  minZoomIndex: number;
  maxZoomIndex: number;
}

export interface QuizLandmark {
  id: string;
  cityId: string;
  cityName: string;
  continentId?: string;
  countryCode: string;
  name: string;
  localName: string;
  aliases: string[];
  category: string;
  status: string;
  difficulty: number;
  importance: number;
  position: { x: number; y: number; z: number };
  labelAnchor: { x: number; y: number; z: number };
  quizCamera: QuizCameraPreset;
  explorerCamera: { target: [number, number, number]; yaw: number; zoomIndex: number };
  summary: string;
  fact: string;
}

export interface Choice {
  id: string;
  label: string;
}

export interface PlannedRound {
  landmarkId: string;
  cityId: string;
  questionType: QuestionType;
}

export interface TourPlan {
  seed: number;
  rounds: PlannedRound[];
}

export type OutcomeKind = 'correct-first' | 'correct-assisted' | 'correct-retry' | 'revealed';

export interface RoundResult {
  landmarkId: string;
  questionType: QuestionType;
  points: number;
  outcome: OutcomeKind;
  attempts: number;
  hintsUsed: number;
  correctChoiceId: string;
  visited: boolean;
}

export interface HintResult {
  kind: 'description' | 'feature' | 'eliminate';
  text: string;
  eliminatedChoiceIds?: string[];
}

export interface AnswerOutcome {
  status: 'correct' | 'incorrect-retry' | 'revealed';
  points: number;
  outcome: OutcomeKind | null;
  correctChoiceId: string;
  newlyEliminated: string[];
}
