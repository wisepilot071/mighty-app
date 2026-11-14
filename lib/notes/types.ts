export interface NotesSection {
  heading: string;
  points: string[];
}
export interface NotesDoc {
  /** What this class was about, as a short title. */
  title: string;
  /** Two to four sentences: the class in one breath. */
  recap: string;
  sections: NotesSection[];
  keyTerms: { term: string; meaning: string }[];
  /** Assignments, preparation or deadlines the instructor mentioned. Empty when there were none. */
  nextSteps: string[];
  /** Questions a student could answer from this class alone, for revision. */
  revisionQuestions: string[];
}

export type QualityGrade = "Excellent" | "Good" | "Fair" | "Needs review";

export interface QualityReport {
  /** Bump when the rubric changes so old scores are not compared with new ones. */
  rubric: number;
  score: number;
  grade: QualityGrade;
  /** Each 0-100. */
  parts: { faithfulness: number; coverage: number; structure: number; clarity: number; usefulness: number };
  checks: {
    numbers: { found: number; total: number };
    /** Figures the class kept coming back to that the notes also carry. */
    figureRecall: { found: number; total: number };
    names: { found: number; total: number };
    coverage: { covered: number; total: number };
    wordRatio: number;
    structure: { passed: number; total: number; failed: string[] };
  };
  judge: {
    faithfulness: number;
    clarity: number;
    usefulness: number;
    /** The class's own topics, cases and activities, each marked as covered, partly covered or missing in the notes. */
    topics: { topic: string; status: "covered" | "partial" | "missing" }[];
    /** 0-100: how much of the class's topic list the notes cover. */
    topicRecall: number;
    unsupported: string[];
    missing: string[];
    comment: string;
  } | null;
  attempts: number;
}

export const STATUS_LABEL: Record<string, string> = {
  PENDING: "Notes on the way",
  WORKING: "Writing notes",
  WAITING: "Waiting for captions",
  READY: "Ready",
  REVIEW: "Being checked",
  FAILED: "Not available",
};
