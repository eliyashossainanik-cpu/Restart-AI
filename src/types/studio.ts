export type Language = 'bn' | 'en';

export type WorkspaceTab = 'video' | 'studio' | 'whiteboard' | 'split' | 'notes' | 'dashboard' | 'admin';

export type ModelId =
  | 'solar_system'
  | 'dna_helix'
  | 'human_heart'
  | 'bohr_atom'
  | 'plant_cell'
  | 'earth_layers';

export type CameraPreset = 'default' | 'top' | 'closeup' | 'side';

export interface LocalizedText {
  en: string;
  bn: string;
}

export interface PartInfo {
  id: string;
  label: LocalizedText;
  role: LocalizedText;
  color: string;
}

export interface LessonStep {
  id: string;
  title: LocalizedText;
  explanation: LocalizedText;
  formula?: string;
  highlightPartId?: string;
  explodeTarget: number;
  cameraPreset: CameraPreset;
  boardFocusIndex: number;
}

export interface BoardCommand {
  type: 'heading' | 'node' | 'arrow' | 'formula' | 'callout' | 'bullet';
  id: string;
  text?: string;
  subtext?: string;
  color?: string;
  fromId?: string;
  toId?: string;
}

export interface Flashcard {
  id: string;
  front: LocalizedText;
  back: LocalizedText;
}

export interface QuizQuestion {
  id: string;
  question: LocalizedText;
  options: LocalizedText[];
  correctIndex: number;
  explanation: LocalizedText;
}

export interface LessonNotes {
  summary: LocalizedText;
  keyPoints: LocalizedText[];
  formulas: { expression: string; meaning: LocalizedText }[];
  examTip: LocalizedText;
}

export interface LessonDefinition {
  id: ModelId;
  category: LocalizedText;
  title: LocalizedText;
  subtitle: LocalizedText;
  accentColor: string;
  parts: PartInfo[];
  steps: LessonStep[];
  boardCommands: {
    en: BoardCommand[];
    bn: BoardCommand[];
  };
  notes: LessonNotes;
  flashcards: Flashcard[];
  quiz: QuizQuestion[];
}

export interface CustomSavedNote {
  id: string;
  title: string;
  content: string;
  topicId: ModelId | 'custom';
  createdAt: string;
}

export interface TutorResponsePayload {
  title: string;
  reply: string;
  suggestedModel?: ModelId;
  explodeAmount?: number;
  cameraPreset?: CameraPreset;
  highlightPartId?: string;
  stepIndex?: number;
  switchView?: WorkspaceTab;
  boardCommands: BoardCommand[];
  noteTitle?: string;
  noteBullets: string[];
  formulas: { expression: string; meaning: string }[];
  flashcards: { front: string; back: string }[];
}

export interface VoiceActionIntent {
  kind:
    | 'switch_model'
    | 'set_view'
    | 'step_next'
    | 'step_prev'
    | 'explode'
    | 'assemble'
    | 'draw_board'
    | 'ask_ai'
    | 'set_language';
  modelId?: ModelId;
  view?: WorkspaceTab;
  explodeValue?: number;
  language?: Language;
  rawQuery: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  modelId?: ModelId;
  timestamp: string;
}
