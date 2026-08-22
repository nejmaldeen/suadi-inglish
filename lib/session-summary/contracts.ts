export const SESSION_TURN_ROLES = ["user", "assistant"] as const;

export const MAX_SESSION_TURNS = 50;
export const MAX_SESSION_TURN_CHARS = 4_000;
export const MAX_LEARNER_LEVEL_CHARS = 40;
export const MAX_LEARNING_GOAL_CHARS = 500;
export const MAX_SESSION_SUMMARY_REQUEST_BYTES = 131_072;
export const MAX_CORRECTIONS = 3;
export const MAX_VOCABULARY_ITEMS = 5;
export const MAX_STRENGTHS = 5;

export type SessionTurnRole = (typeof SESSION_TURN_ROLES)[number];

export type SessionTurn = {
  role: SessionTurnRole;
  text: string;
};

export type SessionSummaryRequest = {
  turns: SessionTurn[];
  learnerLevel?: string;
  learningGoal?: string;
};

export type SessionCorrection = {
  original: string;
  corrected: string;
  explanationAr: string;
};

export type SessionVocabularyItem = {
  word: string;
  meaningAr: string;
  example: string;
};

export type SessionSummary = {
  schemaVersion: "1";
  overallScore: number;
  summaryAr: string;
  corrections: SessionCorrection[];
  vocabulary: SessionVocabularyItem[];
  strengths: string[];
  nextFocus: string;
};

type UnknownRecord = Record<string, unknown>;

export class SessionSummaryValidationError extends Error {
  readonly code: string;

  constructor(code = "invalid_request", message = "Invalid session summary request.") {
    super(message);
    this.name = "SessionSummaryValidationError";
    this.code = code;
  }
}

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOnlyKeys(value: UnknownRecord, required: readonly string[], optional: readonly string[] = []) {
  const keys = Object.keys(value);
  return required.every((key) => keys.includes(key)) &&
    keys.every((key) => required.includes(key) || optional.includes(key));
}

function isBoundedString(value: unknown, maximum: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maximum;
}

function parseTurns(value: unknown): SessionTurn[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_SESSION_TURNS) {
    throw new SessionSummaryValidationError();
  }

  const turns = value.map((turn) => {
    if (!isRecord(turn) || !hasOnlyKeys(turn, ["role", "text"]) ||
      typeof turn.role !== "string" ||
      !(SESSION_TURN_ROLES as readonly string[]).includes(turn.role) ||
      !isBoundedString(turn.text, MAX_SESSION_TURN_CHARS)) {
      throw new SessionSummaryValidationError();
    }
    return { role: turn.role as SessionTurnRole, text: turn.text };
  });

  if (!turns.some((turn) => turn.role === "user")) {
    throw new SessionSummaryValidationError();
  }
  return turns;
}

export function parseSessionSummaryRequest(value: unknown): SessionSummaryRequest {
  if (!isRecord(value) || !hasOnlyKeys(value, ["turns"], ["learnerLevel", "learningGoal"])) {
    throw new SessionSummaryValidationError();
  }
  if (value.learnerLevel !== undefined &&
    !isBoundedString(value.learnerLevel, MAX_LEARNER_LEVEL_CHARS)) {
    throw new SessionSummaryValidationError();
  }
  if (value.learningGoal !== undefined &&
    !isBoundedString(value.learningGoal, MAX_LEARNING_GOAL_CHARS)) {
    throw new SessionSummaryValidationError();
  }

  return {
    turns: parseTurns(value.turns),
    ...(value.learnerLevel !== undefined ? { learnerLevel: value.learnerLevel } : {}),
    ...(value.learningGoal !== undefined ? { learningGoal: value.learningGoal } : {}),
  };
}

function parseCorrection(value: unknown): SessionCorrection {
  if (!isRecord(value) || !hasOnlyKeys(value, ["original", "corrected", "explanationAr"]) ||
    !isBoundedString(value.original, MAX_SESSION_TURN_CHARS) ||
    !isBoundedString(value.corrected, MAX_SESSION_TURN_CHARS) ||
    !isBoundedString(value.explanationAr, 1_000)) {
    throw new SessionSummaryValidationError("invalid_provider_output");
  }
  return {
    original: value.original,
    corrected: value.corrected,
    explanationAr: value.explanationAr,
  };
}

function parseVocabularyItem(value: unknown): SessionVocabularyItem {
  if (!isRecord(value) || !hasOnlyKeys(value, ["word", "meaningAr", "example"]) ||
    !isBoundedString(value.word, 120) ||
    !isBoundedString(value.meaningAr, 500) ||
    !isBoundedString(value.example, 600)) {
    throw new SessionSummaryValidationError("invalid_provider_output");
  }
  return { word: value.word, meaningAr: value.meaningAr, example: value.example };
}

function parseStringList(value: unknown, maximumItems: number, maximumChars: number) {
  if (!Array.isArray(value) || value.length > maximumItems ||
    !value.every((item) => isBoundedString(item, maximumChars))) {
    throw new SessionSummaryValidationError("invalid_provider_output");
  }
  return value as string[];
}

export function parseSessionSummaryResult(
  value: unknown,
  request: SessionSummaryRequest,
): SessionSummary {
  const requiredKeys = [
    "schemaVersion", "overallScore", "summaryAr", "corrections",
    "vocabulary", "strengths", "nextFocus",
  ] as const;
  if (!isRecord(value) || !hasOnlyKeys(value, requiredKeys) || value.schemaVersion !== "1" ||
    !Number.isInteger(value.overallScore) || (value.overallScore as number) < 0 ||
    (value.overallScore as number) > 100 || !isBoundedString(value.summaryAr, 2_000) ||
    !isBoundedString(value.nextFocus, 1_000) || !Array.isArray(value.corrections) ||
    value.corrections.length > MAX_CORRECTIONS || !Array.isArray(value.vocabulary) ||
    value.vocabulary.length > MAX_VOCABULARY_ITEMS) {
    throw new SessionSummaryValidationError("invalid_provider_output");
  }

  const corrections = value.corrections.map(parseCorrection);
  const learnerTurns = request.turns.filter((turn) => turn.role === "user").map((turn) => turn.text);
  if (corrections.some((correction) =>
    !learnerTurns.some((learnerText) => learnerText.includes(correction.original)))) {
    throw new SessionSummaryValidationError("invalid_provider_output");
  }

  return {
    schemaVersion: "1",
    overallScore: value.overallScore as number,
    summaryAr: value.summaryAr,
    corrections,
    vocabulary: value.vocabulary.map(parseVocabularyItem),
    strengths: parseStringList(value.strengths, MAX_STRENGTHS, 500),
    nextFocus: value.nextFocus,
  };
}

export const SESSION_SUMMARY_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "schemaVersion", "overallScore", "summaryAr", "corrections",
    "vocabulary", "strengths", "nextFocus",
  ],
  properties: {
    schemaVersion: { type: "string", enum: ["1"] },
    overallScore: { type: "integer", minimum: 0, maximum: 100 },
    summaryAr: { type: "string" },
    corrections: {
      type: "array",
      maxItems: MAX_CORRECTIONS,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["original", "corrected", "explanationAr"],
        properties: {
          original: { type: "string" },
          corrected: { type: "string" },
          explanationAr: { type: "string" },
        },
      },
    },
    vocabulary: {
      type: "array",
      maxItems: MAX_VOCABULARY_ITEMS,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["word", "meaningAr", "example"],
        properties: {
          word: { type: "string" },
          meaningAr: { type: "string" },
          example: { type: "string" },
        },
      },
    },
    strengths: { type: "array", maxItems: MAX_STRENGTHS, items: { type: "string" } },
    nextFocus: { type: "string" },
  },
} as const;
