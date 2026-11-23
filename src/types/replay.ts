/**
 * Placement Co-pilot: Synchronized Post-Interview Telemetry Replay Contracts (Phase 3)
 */

export interface ReplayTelemetry {
  composureScore: number; // 0 - 100
  eyeContactRatio: number; // 0.0 - 1.0
  speechWpm: number;
  jitterScore: number; // 0.0 - 1.0
  fillerWordsCount: number;
  composureDip: boolean;
}

export interface ReplayFrame {
  frameId: string;
  turnIndex: number;
  timestampMs: number;
  role: "interviewer" | "candidate";
  spokenTranscript: string;
  telemetry: ReplayTelemetry;
  interviewerAction?: string;
  skillTested?: string;
  bktMasteryAfterTurn?: number;
  isComposureDip?: boolean;
}

export interface BarRaiserRewrite {
  turnIndex: number;
  questionAsked: string;
  originalAnswer: string;
  barRaiserAnswer: string;
  whyThisWins: string;
  deliveryNudge: string;
  originalScore?: number;
}

export interface InterviewSessionReplay {
  sessionId: string;
  userId: string;
  targetRole: string;
  targetCompany?: string;
  createdAt: string;
  overallScore: number;
  averageComposure: number;
  totalDurationSeconds: number;
  frames: ReplayFrame[];
  barRaiserRewrites: BarRaiserRewrite[];
}
