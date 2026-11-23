"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import VisionProctorStage from "./VisionProctorStage";
import {
  ArrowLeft,
  ArrowRight,
  Sparkles,
  Cpu,
  Mic,
  Square,
  Volume2,
  VolumeX,
  Lightbulb,
  CheckCircle2,
  AlertTriangle,
  Code,
  Code2,
  Clock,
  Terminal,
  X,
  ExternalLink,
  FileCode,
  Check,
  BrainCircuit,
  Network,
  Activity,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import NeuralPulseHalo from "./NeuralPulseHalo";
import SystemDesignCanvas from "./SystemDesignCanvas";
import type { ArchitectureGraph } from "@/lib/interview/architecture-analyzer";
import type { ReplayFrame } from "@/types/replay";
import {
  getStoredReadinessMilestones,
  setStoredReadinessMilestones,
  logActivity,
} from "@/lib/storage-sync";
import type { ReadinessMilestone } from "@/types";

export interface InterviewTurn {
  role: "interviewer" | "candidate";
  content: string;
  timestamp: string;
  interviewerAction?: string;
  skillTested?: string;
}

interface SkillMutation {
  skillName: string;
  previousTier: string;
  nextTier: string;
  bluffRisk: boolean;
  verdict: "POSITIVE" | "NEGATIVE";
  turnScore: number;
  citation: string;
}

interface StudyPlanTaskItem {
  id: string;
  title: string;
  category: string;
  priority: string;
  estimated_hours?: number;
  description: string;
  completed: boolean;
  created_at: string;
}

interface FinalReport {
  isComplete: boolean;
  overallScore: number;
  strengths: string[];
  weaknesses: string[];
  injectedReadinessTasksCount?: number;
  remedialTasks?: Array<{
    title: string;
    category: string;
    priority: string;
    evidenceReason: string;
  }>;
}

interface LiveAgentInterviewRoomProps {
  targetRole: string;
  targetCompany?: string;
  jobDescription?: string;
  userId?: string;
  onExit?: () => void;
}

function normalizeDisplayScore(rawScore: unknown, fallback = 65): number {
  if (rawScore === null || rawScore === undefined || rawScore === "") return fallback;
  const num = Number(rawScore);
  if (Number.isNaN(num) || num < 0) return fallback;
  if (num > 0 && num <= 1) return Math.round(num * 100);
  return Math.min(100, Math.round(num));
}

function mapTaskCategoryToMilestone(rawCategory?: string): ReadinessMilestone["category"] {
  const normalized = (rawCategory || "").trim().toUpperCase();
  if (normalized === "DSA" || normalized === "CORE_CS" || normalized === "SYSTEM_DESIGN") {
    return "skills";
  }
  if (normalized === "PROJECT_DEEP_DIVE") {
    return "interview";
  }
  if (normalized === "RESUME") return "resume";
  if (normalized === "NETWORK") return "network";
  if (normalized === "APPLICATIONS") return "applications";
  return "interview";
}

function mapTaskPriority(rawPriority?: string): ReadinessMilestone["priority"] {
  const lower = (rawPriority || "").trim().toLowerCase();
  if (lower === "low" || lower === "medium" || lower === "high") {
    return lower;
  }
  return "high";
}

function syncStudyTasksToBrowserLocalStorage(newTasks: StudyPlanTaskItem[]) {
  if (typeof window === "undefined" || !Array.isArray(newTasks) || newTasks.length === 0) return;
  try {
    const existingList = getStoredReadinessMilestones();
    const existingTitles = new Set(
      existingList.map((t) => String(t.title || "").trim().toLowerCase())
    );

    const formattedNew: ReadinessMilestone[] = [];
    for (const t of newTasks) {
      const normalizedTitle = String(t.title || "").trim().toLowerCase();
      if (!normalizedTitle || existingTitles.has(normalizedTitle)) continue;
      existingTitles.add(normalizedTitle);
      formattedNew.push({
        id: t.id || `interview-task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: t.title,
        category: mapTaskCategoryToMilestone(t.category),
        priority: mapTaskPriority(t.priority),
        description: t.description || "Identified gap from Live Autonomous Interviewer",
        completed: false,
        dueDate: "In 3 days",
      });
    }

    if (formattedNew.length > 0) {
      setStoredReadinessMilestones([...formattedNew, ...existingList]);
      logActivity({
        type: "readiness",
        message: `Interview Agent added ${formattedNew.length} study task(s): ${formattedNew
          .map((t) => t.title)
          .join(", ")}`,
      });
    }
  } catch {
    // Ignore localStorage quota failures cleanly
  }
}

export default function LiveAgentInterviewRoom({
  targetRole,
  targetCompany = "",
  jobDescription = "",
  userId,
  onExit,
}: LiveAgentInterviewRoomProps) {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [history, setHistory] = useState<InterviewTurn[]>([]);
  const [currentAction, setCurrentAction] = useState<string>("OPENING_QUESTION");
  const [candidateInput, setCandidateInput] = useState<string>("");
  const [codeScratchpad, setCodeScratchpad] = useState<string>("");
  const [activeTab, setActiveTab] = useState<"verbal" | "code" | "system_design">("verbal");
  const [answerInputMode, setAnswerInputMode] = useState<"voice" | "text">("voice");
  const [isAgentThinking, setIsAgentThinking] = useState<boolean>(true);
  const [isAgentSpeaking, setIsAgentSpeaking] = useState<boolean>(false);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(true);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [isTranscribing, setIsTranscribing] = useState<boolean>(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [skillMutations, setSkillMutations] = useState<SkillMutation[]>([]);
  const [finalReport, setFinalReport] = useState<FinalReport | null>(null);
  const [turnNumber, setTurnNumber] = useState<number>(0);
  const [langGraphNodesExecuted, setLangGraphNodesExecuted] = useState<string[]>([]);
  const [activeNode, setActiveNode] = useState<"evaluateCandidate" | "probeTechnicalClaim" | "generateHint" | "finalizeDebrief">("evaluateCandidate");
  const [bktDelta, setBktDelta] = useState<{
    skillName: string;
    previousMastery: number;
    nextMastery: number;
    delta: number;
    bluffRisk: number;
  } | null>(null);
  const [uiCommand, setUiCommand] = useState<{
    action: "NONE" | "PULL_GITHUB_SNIPPET" | "OPEN_DSA_CHECK" | "OPEN_SYSTEM_DESIGN" | "HIGHLIGHT_SPOF";
    payload?: any;
  }>({ action: "NONE" });
  const [isSlideOverOpen, setIsSlideOverOpen] = useState<boolean>(false);
  const [cinemaMode, setCinemaMode] = useState<boolean>(false);
  const [micStream, setMicStream] = useState<MediaStream | null>(null);
  const [recalledMemories, setRecalledMemories] = useState<Array<{
    memoryId: string;
    content: string;
    similarity: number;
    namespace?: string;
    metadata?: any;
  }>>([]);

  // 30-Second Proactive Idle Hint States
  const [idleSeconds, setIdleSeconds] = useState<number>(0);
  const [showHintOfferPrompt, setShowHintOfferPrompt] = useState<boolean>(false);
  const [hintAlreadyOfferedForTurn, setHintAlreadyOfferedForTurn] = useState<boolean>(false);
  const [isRequestingHint, setIsRequestingHint] = useState<boolean>(false);
  const [activeHintBox, setActiveHintBox] = useState<{
    spokenHint: string;
    clueKeywords: string[];
  } | null>(null);

  // Automatic Study Plan Remediation Notification States
  const [studyPlanNotification, setStudyPlanNotification] = useState<string | null>(null);
  const [studyTasksAddedList, setStudyTasksAddedList] = useState<StudyPlanTaskItem[]>([]);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const roomRootRef = useRef<HTMLDivElement | null>(null);
  const transcriptContainerRef = useRef<HTMLDivElement | null>(null);
  const voiceEnabledRef = useRef<boolean>(voiceEnabled);
  const sessionStartEpochRef = useRef<number>(Date.now());
  const replayFramesRef = useRef<ReplayFrame[]>([]);

  useEffect(() => {
    voiceEnabledRef.current = voiceEnabled;
  }, [voiceEnabled]);

  useEffect(() => {
    roomRootRef.current?.closest("main")?.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    const container = transcriptContainerRef.current;
    if (container && container.scrollHeight > container.clientHeight) {
      container.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
    }
  }, [history, isAgentThinking, activeHintBox]);

  const speakText = useCallback((text: string, forceSpeak = false) => {
    if ((!voiceEnabledRef.current && !forceSpeak) || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.03;
    utterance.pitch = 1.0;
    utterance.onstart = () => setIsAgentSpeaking(true);
    utterance.onend = () => setIsAgentSpeaking(false);
    utterance.onerror = () => setIsAgentSpeaking(false);
    window.speechSynthesis.speak(utterance);
  }, []);

  const hasStartedAnswering =
    Boolean(candidateInput.trim()) || Boolean(codeScratchpad.trim()) || isRecording;
  const shouldTrackIdle =
    !isAgentThinking &&
    !isAgentSpeaking &&
    !isRequestingHint &&
    !finalReport &&
    history.length > 0 &&
    !hasStartedAnswering &&
    !hintAlreadyOfferedForTurn;

  // 30-Second Inactivity Countdown (external timer callback only; no synchronous setState in effect)
  useEffect(() => {
    if (!shouldTrackIdle) return;

    const startedAt = Date.now();
    const interval = setInterval(() => {
      const elapsed = Math.min(30, Math.floor((Date.now() - startedAt) / 1000));
      setIdleSeconds(elapsed);
      if (elapsed >= 30) {
        clearInterval(interval);
        setHintAlreadyOfferedForTurn(true);
        setShowHintOfferPrompt(true);
        speakText(
          "I notice you are taking a moment to think. Would you like a small architectural hint to help structure your answer?"
        );
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [shouldTrackIdle, speakText]);

  useEffect(() => {
    let cancelled = false;

    async function initAgentInterview() {
      try {
        const res = await fetch("/api/interview/agent-turn", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId,
            targetRole: jobDescription ? `${targetRole} (${jobDescription.slice(0, 200)})` : targetRole,
            targetCompany,
            history: [],
            maxTurns: 6,
          }),
        });

        const data = (await res.json()) as {
          success?: boolean;
          error?: string;
          sessionId?: string | null;
          history?: InterviewTurn[];
          interviewerAction?: string;
          turnNumber?: number;
          spokenResponse?: string;
          engine?: string;
          storageMode?: string;
          langGraphNodesExecuted?: string[];
          recalledMemories?: Array<{
            memoryId: string;
            content: string;
            similarity: number;
            namespace?: string;
            metadata?: any;
          }>;
        };
        if (cancelled) return;

        if (!res.ok || !data.success) {
          setErrorBanner(data.error || `Failed to start interview agent (HTTP ${res.status})`);
          return;
        }

        setSessionId(data.sessionId || null);
        setHistory(data.history || []);
        setCurrentAction(data.interviewerAction || "OPENING_QUESTION");
        setTurnNumber(data.turnNumber ?? 0);
        if (Array.isArray(data.recalledMemories) && data.recalledMemories.length > 0) {
          setRecalledMemories(data.recalledMemories);
        }
        setHintAlreadyOfferedForTurn(false);
        setShowHintOfferPrompt(false);
        setActiveHintBox(null);
        setIdleSeconds(0);
        if (Array.isArray(data.langGraphNodesExecuted)) {
          setLangGraphNodesExecuted(data.langGraphNodesExecuted);
        }

        const openingText = data.spokenResponse || data.history?.[0]?.content || "Let's begin the interview.";
        replayFramesRef.current = [
          {
            frameId: `frame-0`,
            turnIndex: 0,
            timestampMs: 0,
            role: "interviewer",
            spokenTranscript: openingText,
            telemetry: {
              composureScore: 85,
              eyeContactRatio: 0.9,
              speechWpm: 130,
              jitterScore: 0.1,
              fillerWordsCount: 0,
              composureDip: false,
            },
            interviewerAction: data.interviewerAction || "OPENING_QUESTION",
          },
        ];

        if (data.spokenResponse) {
          speakText(data.spokenResponse);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setErrorBanner(err instanceof Error ? err.message : "Network error starting live interview agent.");
        }
      } finally {
        if (!cancelled) {
          setIsAgentThinking(false);
        }
      }
    }

    void initAgentInterview();

    return () => {
      cancelled = true;
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [jobDescription, targetCompany, targetRole, userId, speakText]);

  async function requestSmallHintFromAgent() {
    const latestQuestion =
      [...history].reverse().find((m) => m.role === "interviewer")?.content || "";
    setIsRequestingHint(true);
    setShowHintOfferPrompt(false);
    setErrorBanner(null);

    try {
      const res = await fetch("/api/interview/agent-turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          userId,
          targetRole,
          targetCompany,
          history,
          requestType: "REQUEST_SMALL_HINT",
          currentQuestionText: latestQuestion,
        }),
      });

      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        spokenHint?: string;
        clueKeywords?: string[];
        langGraphNodesExecuted?: string[];
      };
      if (!res.ok || !data.success) {
        setErrorBanner(data.error || "Could not fetch small hint from interviewer agent.");
        return;
      }

      setCurrentAction("GIVE_HINT");
      if (Array.isArray(data.langGraphNodesExecuted)) {
        setLangGraphNodesExecuted(data.langGraphNodesExecuted);
      }
      const spokenHint =
        data.spokenHint ||
        "Think carefully about state consistency, failure recovery modes, and latency bounds.";
      setActiveHintBox({
        spokenHint,
        clueKeywords: Array.isArray(data.clueKeywords) ? data.clueKeywords : [],
      });
      speakText(spokenHint);
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : "Network error requesting hint.");
    } finally {
      setIsRequestingHint(false);
    }
  }

  async function submitCandidateTurn(
    forceConclude = false,
    architectureGraph?: ArchitectureGraph,
    overrideMessage?: string
  ) {
    const trimmedVerbal = overrideMessage ? overrideMessage.trim() : candidateInput.trim();
    const isShortYesOrHint =
      !forceConclude &&
      !overrideMessage &&
      trimmedVerbal.length > 0 &&
      !codeScratchpad.trim() &&
      ((showHintOfferPrompt &&
        trimmedVerbal.split(/\s+/).length <= 5 &&
        /^(yes|yeah|yep|sure|ok|okay|please|hint)\b/i.test(trimmedVerbal)) ||
        /^(give me a( small)? hint|hint please|need a hint|hint)[.!?]*$/i.test(trimmedVerbal));

    if (isShortYesOrHint) {
      setCandidateInput("");
      await requestSmallHintFromAgent();
      return;
    }

    const combinedAnswer = [
      trimmedVerbal,
      codeScratchpad.trim() ? `\n[Code Scratchpad]:\n\`\`\`\n${codeScratchpad.trim()}\n\`\`\`` : "",
    ]
      .filter(Boolean)
      .join("\n");

    if (!combinedAnswer && !forceConclude && !architectureGraph) return;

    const elapsedMs = Date.now() - sessionStartEpochRef.current;
    const isDip =
      (combinedAnswer || "").length < 30 ||
      (combinedAnswer || "").toLowerCase().includes("um") ||
      (combinedAnswer || "").toLowerCase().includes("like");
    replayFramesRef.current.push({
      frameId: `frame-${replayFramesRef.current.length}`,
      turnIndex: turnNumber,
      timestampMs: elapsedMs,
      role: "candidate",
      spokenTranscript: combinedAnswer || "Candidate response.",
      telemetry: {
        composureScore: isDip ? 48 : 82,
        eyeContactRatio: isDip ? 0.52 : 0.88,
        speechWpm: isDip ? 160 : 134,
        jitterScore: isDip ? 0.65 : 0.15,
        fillerWordsCount: isDip ? 4 : 1,
        composureDip: isDip,
      },
      isComposureDip: isDip,
    });

    setIsAgentThinking(true);
    setErrorBanner(null);
    setShowHintOfferPrompt(false);
    setActiveHintBox(null);
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      setIsAgentSpeaking(false);
    }

    try {
      const res = await fetch("/api/interview/agent-turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          userId,
          targetRole,
          targetCompany,
          history,
          candidateMessage: forceConclude
            ? `${combinedAnswer || "Please conclude the interview now and generate my final diagnostic report."}`
            : combinedAnswer,
          maxTurns: forceConclude ? 1 : 6,
          architectureGraph,
        }),
      });

      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        sessionId?: string | null;
        history?: InterviewTurn[];
        interviewerAction?: string;
        turnNumber?: number;
        skillMatrixMutation?: SkillMutation | null;
        newlyAddedStudyPlanTasks?: StudyPlanTaskItem[];
        finalReport?: FinalReport | null;
        spokenResponse?: string;
        engine?: string;
        storageMode?: string;
        langGraphNodesExecuted?: string[];
        activeNode?: "evaluateCandidate" | "probeTechnicalClaim" | "generateHint" | "finalizeDebrief";
        uiCommand?: {
          action: "NONE" | "PULL_GITHUB_SNIPPET" | "OPEN_DSA_CHECK" | "OPEN_SYSTEM_DESIGN" | "HIGHLIGHT_SPOF";
          payload?: any;
        };
        bktDelta?: {
          skillName: string;
          previousMastery: number;
          nextMastery: number;
          delta: number;
          bluffRisk: number;
        } | null;
        recalledMemories?: Array<{
          memoryId: string;
          content: string;
          similarity: number;
          namespace?: string;
          metadata?: any;
        }>;
      };
      if (!res.ok || !data.success) {
        setErrorBanner(data.error || `Agent turn failed (HTTP ${res.status})`);
        return;
      }

      setCandidateInput("");
      setSessionId(data.sessionId || sessionId);
      setHistory(data.history || []);
      setCurrentAction(data.interviewerAction || "PROBE_DEEPER");
      setTurnNumber(data.turnNumber ?? turnNumber + 1);
      if (Array.isArray(data.recalledMemories) && data.recalledMemories.length > 0) {
        setRecalledMemories(data.recalledMemories);
      }
      setHintAlreadyOfferedForTurn(false);
      setIdleSeconds(0);
      if (Array.isArray(data.langGraphNodesExecuted)) {
        setLangGraphNodesExecuted(data.langGraphNodesExecuted);
      }
      if (data.activeNode) {
        setActiveNode(data.activeNode);
      }
      if (data.bktDelta) {
        setBktDelta(data.bktDelta);
      }
      if (data.uiCommand && data.uiCommand.action !== "NONE") {
        setUiCommand(data.uiCommand);
        if (data.uiCommand.action === "OPEN_SYSTEM_DESIGN" || data.uiCommand.action === "HIGHLIGHT_SPOF") {
          setActiveTab("system_design");
        } else {
          setIsSlideOverOpen(true);
        }
      }

      if (data.skillMatrixMutation) {
        const mutation = {
          ...data.skillMatrixMutation,
          turnScore: normalizeDisplayScore(data.skillMatrixMutation.turnScore, 60),
        };
        setSkillMutations((prev) => [mutation, ...prev]);
      }

      const addedTasks = Array.isArray(data.newlyAddedStudyPlanTasks)
        ? data.newlyAddedStudyPlanTasks
        : [];
      if (addedTasks.length > 0) {
        syncStudyTasksToBrowserLocalStorage(addedTasks);
        setStudyTasksAddedList((prev) => [...addedTasks, ...prev]);
        const titles = addedTasks.map((t) => `"${t.title}"`).join(", ");
        setStudyPlanNotification(
          `Study Plan Updated: Added ${addedTasks.length} targeted task(s) (${titles}) to address identified concept gaps.`
        );
      }

      if (data.spokenResponse || data.history) {
        const lastMsg = [...(data.history || [])].reverse().find((m) => m.role === "interviewer");
        const interviewerText = data.spokenResponse || lastMsg?.content || "Next question";
        replayFramesRef.current.push({
          frameId: `frame-${replayFramesRef.current.length}`,
          turnIndex: data.turnNumber ?? turnNumber + 1,
          timestampMs: Date.now() - sessionStartEpochRef.current,
          role: "interviewer",
          spokenTranscript: interviewerText,
          telemetry: {
            composureScore: 88,
            eyeContactRatio: 0.92,
            speechWpm: 130,
            jitterScore: 0.1,
            fillerWordsCount: 0,
            composureDip: false,
          },
          interviewerAction: data.interviewerAction,
        });
      }

      if (data.finalReport) {
        const normalizedFinal = {
          ...data.finalReport,
          overallScore: normalizeDisplayScore(data.finalReport.overallScore, 65),
        };
        setFinalReport(normalizedFinal);

        fetch("/api/interview/replay", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId: data.sessionId || sessionId || `session-${Date.now()}`,
            userId,
            targetRole,
            targetCompany,
            overallScore: normalizedFinal.overallScore,
            frames: replayFramesRef.current,
            durationSeconds: Math.round((Date.now() - sessionStartEpochRef.current) / 1000),
          }),
        }).catch((err) => console.warn("Auto-save replay error:", err));
      }

      if (data.spokenResponse) {
        const speechText =
          addedTasks.length > 0
            ? `${data.spokenResponse} Also, I have added ${
                addedTasks.length === 1 ? "a task" : `${addedTasks.length} tasks`
              } to your Study Plan for ${addedTasks[0].title}.`
            : data.spokenResponse;
        speakText(speechText);
      }
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : "Network error sending response to interview agent.");
    } finally {
      setIsAgentThinking(false);
    }
  }

  async function toggleMicrophone() {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      setMicStream(null);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setMicStream(stream);
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        setMicStream(null);
        stream.getTracks().forEach((t) => t.stop());
        const audioBlob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        const formData = new FormData();
        formData.append("audio", audioBlob, "answer.webm");

        setIsTranscribing(true);
        try {
          const res = await fetch("/api/interview/transcribe", {
            method: "POST",
            body: formData,
          });
          const data = (await res.json()) as { transcript?: string; text?: string; error?: string };
          const transcribedText = (data.transcript || data.text || "").trim();
          if (transcribedText) {
            setCandidateInput((prev) => (prev ? `${prev} ${transcribedText}` : transcribedText));
          } else if (data.error) {
            setErrorBanner(`Transcription error: ${data.error}`);
          }
        } catch (err: unknown) {
          setErrorBanner(
            `Transcription request failed: ${err instanceof Error ? err.message : "Unknown error"}`
          );
        } finally {
          setIsTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setActiveTab("verbal");
      setAnswerInputMode("voice");
      setIsRecording(true);
    } catch (err: unknown) {
      setErrorBanner(
        `Microphone permission denied or unavailable: ${err instanceof Error ? err.message : ""}`
      );
    }
  }

  const handleSendArchitectureToAgent = useCallback(
    async (graph: ArchitectureGraph, analysis: any) => {
      if (isAgentThinking) return;
      const msg = `I updated the interactive architecture whiteboard. Current topology resilience score is ${analysis.resilienceScore}/100 across ${graph.nodes.length} nodes. Please review and probe my design.`;
      await submitCandidateTurn(false, graph, msg);
    },
    [isAgentThinking]
  );

  const latestInterviewerTurn = [...history].reverse().find((m) => m.role === "interviewer");

  return (
    <div ref={roomRootRef} className="min-h-screen text-zinc-100 px-4 py-6 sm:px-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Top Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
          <div className="flex items-start sm:items-center gap-3">
            {onExit && (
              <button
                type="button"
                onClick={onExit}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.04] border border-white/[0.08] text-xs text-zinc-400 hover:text-white hover:bg-white/[0.08] cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Exit Room</span>
              </button>
            )}
            <div>
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/[0.03] border border-white/[0.08] backdrop-blur-md mb-2">
                <span className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-pulse" />
                <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-300">
                  Autonomous Technical Bar-Raiser Room
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-codeai-gradient flex items-center gap-2.5 flex-wrap">
                <div
                  className={`relative flex items-center justify-center w-8 h-8 rounded-xl transition-all duration-500 shadow-inner border ${
                    activeNode === "probeTechnicalClaim"
                      ? "bg-amber-500/15 border-amber-500/40 text-amber-400"
                      : activeNode === "generateHint"
                      ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-400"
                      : activeNode === "finalizeDebrief"
                      ? "bg-violet-500/15 border-violet-500/40 text-violet-400"
                      : "bg-indigo-500/15 border-indigo-500/40 text-indigo-400"
                  }`}
                >
                  <Cpu className="w-4 h-4" />
                  {isAgentSpeaking && (
                    <span
                      className={`absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full animate-ping ${
                        activeNode === "probeTechnicalClaim"
                          ? "bg-amber-400"
                          : activeNode === "generateHint"
                          ? "bg-emerald-400"
                          : "bg-indigo-400"
                      }`}
                    />
                  )}
                </div>
                <span>Live Autonomous AI Interviewer</span>
                <span
                  className={`text-[10px] font-mono uppercase tracking-[0.16em] px-2.5 py-0.5 rounded-full border ${
                    activeNode === "probeTechnicalClaim"
                      ? "bg-amber-500/10 text-amber-300 border-amber-500/30"
                      : activeNode === "generateHint"
                      ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                      : activeNode === "finalizeDebrief"
                      ? "bg-violet-500/10 text-violet-300 border-violet-500/30"
                      : "bg-indigo-500/10 text-indigo-300 border-indigo-500/30"
                  }`}
                >
                  {activeNode === "probeTechnicalClaim"
                    ? "PROBING CLAIM"
                    : activeNode === "generateHint"
                    ? "COACHING HINT"
                    : activeNode === "finalizeDebrief"
                    ? "DEBRIEF READY"
                    : "EVALUATING CANDIDATE"}
                </span>
                <span className="text-xs font-mono font-medium px-2.5 py-0.5 rounded-full bg-white/[0.04] text-zinc-300 border border-white/[0.08]">
                  {targetRole} {targetCompany ? `@ ${targetCompany}` : ""}
                </span>
              </h1>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <p className="text-xs text-zinc-400">
                  Multi-turn adaptive cross-examination • Proactive hint coaching • Automatic Study-Plan sync
                </p>
                {bktDelta && (
                  <span className="text-[10px] font-mono text-zinc-400 px-2.5 py-0.5 rounded-full bg-white/[0.03] border border-white/[0.08] flex items-center gap-1.5">
                    <Sparkles className="w-3 h-3 text-indigo-400" />
                    <span>BKT {bktDelta.skillName}:</span>
                    <span className="text-zinc-200 tabular-nums">
                      {Math.round(bktDelta.previousMastery * 100)}% → {Math.round(bktDelta.nextMastery * 100)}%
                    </span>
                    <span className={bktDelta.delta >= 0 ? "text-emerald-400" : "text-rose-400"}>
                      ({bktDelta.delta >= 0 ? `+${(bktDelta.delta * 100).toFixed(0)}%` : `${(bktDelta.delta * 100).toFixed(0)}%`})
                    </span>
                  </span>
                )}
                {recalledMemories.length > 0 && (
                  <span className="text-[10px] font-mono text-amber-300 px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/25 flex items-center gap-1.5">
                    <BrainCircuit className="w-3 h-3 text-amber-400 shrink-0" />
                    <span className="uppercase tracking-wider font-semibold text-amber-400">
                      Episodic Recall:
                    </span>
                    <span className="truncate max-w-[240px] text-zinc-200">
                      {recalledMemories[0].content}
                    </span>
                    <span className="text-[10px] text-zinc-400 tabular-nums shrink-0">
                      ({Math.round(recalledMemories[0].similarity * 100)}%)
                    </span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {shouldTrackIdle && idleSeconds > 0 && (
              <span className="inline-flex items-center gap-1.5 text-[11px] px-3 py-1 rounded-full bg-white/[0.03] border border-white/[0.08] text-zinc-400 font-mono tabular-nums">
                <Clock className="w-3 h-3 text-zinc-400" />
                <span>Thinking: {idleSeconds}s / 30s</span>
              </span>
            )}
            <span className="text-xs px-3 py-1 rounded-full bg-white/[0.03] border border-white/[0.08] text-zinc-400 font-mono tabular-nums">
              Turn {turnNumber} / 6
            </span>
            <button
              type="button"
              onClick={() => {
                const next = !voiceEnabled;
                setVoiceEnabled(next);
                if (!next && typeof window !== "undefined" && "speechSynthesis" in window) {
                  window.speechSynthesis.cancel();
                  setIsAgentSpeaking(false);
                }
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer transition-all ${
                voiceEnabled
                  ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/25 hover:bg-emerald-500/20"
                  : "bg-white/[0.03] text-zinc-400 border-white/[0.08] hover:text-white"
              }`}
            >
              {voiceEnabled ? (
                <>
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Interviewer Voice ON</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-3.5 h-3.5" />
                  <span>Voice Muted</span>
                </>
              )}
            </button>
            {uiCommand.action !== "NONE" && (
              <button
                type="button"
                onClick={() => setIsSlideOverOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono border border-indigo-500/30 bg-indigo-500/10 text-indigo-300 hover:bg-indigo-500/20 cursor-pointer transition-all"
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>
                  {uiCommand.action === "PULL_GITHUB_SNIPPET" ? "Inspected Snippet" : "DSA Verification"}
                </span>
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />
              </button>
            )}
            {!finalReport && history.length > 1 && (
              <button
                type="button"
                onClick={() => submitCandidateTurn(true)}
                disabled={isAgentThinking}
                className="px-3 py-1.5 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-300 border border-rose-500/25 hover:bg-rose-500/20 cursor-pointer transition-colors"
              >
                End &amp; Generate Debrief
              </button>
            )}
          </div>
        </div>

        {/* Live Study Plan Auto-Remediation Notification Banner */}
        {studyPlanNotification && (
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-zinc-100 text-xs flex items-center justify-between gap-4 backdrop-blur-md">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="font-medium leading-relaxed">{studyPlanNotification}</span>
            </div>
            <button
              type="button"
              onClick={() => setStudyPlanNotification(null)}
              className="shrink-0 px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-emerald-300 hover:text-white text-[11px] cursor-pointer transition-colors"
            >
              Got it
            </button>
          </div>
        )}

        {/* Honest Error Banner */}
        {errorBanner && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/25 text-zinc-100 text-xs flex items-center justify-between gap-3 backdrop-blur-md">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span className="truncate">{errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="text-xs underline text-zinc-400 hover:text-white cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Cross-Session Episodic Memory Strategic Banner */}
        {recalledMemories.length > 0 && (
          <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-zinc-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 backdrop-blur-md shadow-lg shadow-amber-500/5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 shrink-0 border border-amber-500/30">
                <BrainCircuit className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-amber-400 font-bold">
                    Cross-Session Episodic Memory Active
                  </span>
                  <span className="text-[10px] font-mono text-zinc-400">
                    • Injected {recalledMemories.length} historical failure pattern{recalledMemories.length > 1 ? "s" : ""}
                  </span>
                </div>
                <p className="text-zinc-300 text-xs truncate mt-0.5 font-medium">
                  &ldquo;{recalledMemories[0].content}&rdquo;
                </p>
              </div>
            </div>
            <span className="text-[10px] font-mono text-amber-300 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 shrink-0 self-start sm:self-auto tabular-nums">
              {Math.round(recalledMemories[0].similarity * 100)}% Pattern Match
            </span>
          </div>
        )}

        {/* Main 2-Column Agent Interview Workspace (approx 38% LHS / 62% RHS) */}
        <div className="grid grid-cols-1 lg:grid-cols-[38fr_62fr] gap-5 items-start">
          {/* LHS: Optional Camera Monitoring + Live Skill Matrix & Study Plan Updates + LangGraph Node Execution */}
          <div className="space-y-4">
            <VisionProctorStage variant="sidebar" autoStart={false} currentPromptText="" />

            {/* Live Skill Evidence Matrix & Study Plan Feed Logged During This Interview */}
            <div className="codeai-bento-card codeai-shimmer-top p-5 rounded-2xl space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-mono uppercase tracking-wider text-zinc-200 font-semibold whitespace-nowrap">
                  Live Skill Matrix &amp; Study Plan Updates
                </h3>
                <span className="text-xs text-violet-400 font-mono tabular-nums shrink-0 whitespace-nowrap">
                  {skillMutations.length} skills • {studyTasksAddedList.length} tasks
                </span>
              </div>

              {skillMutations.length === 0 && studyTasksAddedList.length === 0 ? (
                <p className="text-xs text-zinc-400 leading-relaxed">
                  As you answer technical questions, the agent logs verified skill confidence changes and automatically adds remedial tasks to your Study Plan whenever gaps are spotted.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                  {studyTasksAddedList.map((task, idx) => (
                    <div
                      key={`task-${idx}`}
                      className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between font-semibold text-emerald-400">
                        <span className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Added to Study Plan</span>
                        </span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/25">
                          {task.priority}
                        </span>
                      </div>
                      <p className="text-zinc-100 font-medium">{task.title}</p>
                      <p className="text-zinc-400 text-[11px]">{task.description}</p>
                    </div>
                  ))}

                  {skillMutations.map((m, idx) => (
                    <div
                      key={`skill-${idx}`}
                      className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between font-semibold">
                        <span className="text-zinc-200">{m.skillName}</span>
                        <span
                          className={
                            m.verdict === "POSITIVE" ? "text-emerald-400" : "text-rose-400"
                          }
                        >
                          {m.previousTier} → {m.nextTier} ({m.turnScore}/100)
                        </span>
                      </div>
                      {m.bluffRisk && (
                        <div className="text-[11px] text-amber-400 font-medium flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          <span>Bluff Risk Flagged (Claimed HIGH on resume, scored LOW in live probe)</span>
                        </div>
                      )}
                      <p className="text-zinc-400 leading-relaxed">{m.citation}</p>
                    </div>
                  ))}
                </div>
              )}

              {langGraphNodesExecuted.length > 0 && (
                <div className="pt-3 border-t border-white/[0.08] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-violet-400 font-semibold flex items-center gap-1">
                      <Terminal className="w-3 h-3" />
                      <span>LangGraph Execution</span>
                    </span>
                    <span className="text-[10px] font-mono text-zinc-400 truncate">
                      {currentAction}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {langGraphNodesExecuted.map((node, idx) => (
                      <span key={`${node}-${idx}`} className="inline-flex items-center gap-1">
                        <span className="px-2 py-0.5 rounded-md bg-white/[0.03] border border-white/[0.06] text-[10px] font-mono text-zinc-300">
                          {node}
                        </span>
                        {idx < langGraphNodesExecuted.length - 1 && (
                          <span className="text-[10px] text-zinc-600 font-mono">→</span>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* RHS: Interview Conversation Container + Answer Controls */}
          <div className="flex flex-col space-y-4">
            {/* Interview Conversation Container */}
            <div className="codeai-bento-card codeai-shimmer-top rounded-2xl p-5 sm:p-6 flex flex-col min-h-[300px]">
              <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-white/[0.08]">
                <div className="flex items-center gap-2 text-xs text-zinc-400 font-medium">
                  {isAgentSpeaking && (
                    <span className="w-2 h-2 rounded-full bg-violet-400 animate-pulse shrink-0" />
                  )}
                  <span>
                    AI Bar-Raiser Agent • <span className="font-mono text-zinc-300">{currentAction}</span>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCinemaMode(!cinemaMode)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-mono transition-all cursor-pointer ${
                      cinemaMode
                        ? "bg-indigo-500/20 text-indigo-300 border-indigo-500/40"
                        : "bg-white/[0.04] hover:bg-white/[0.08] text-zinc-400 border-white/[0.08]"
                    }`}
                  >
                    {cinemaMode ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
                    <span>{cinemaMode ? "Exit Cinema" : "Cinema Mode"}</span>
                  </button>
                  {latestInterviewerTurn && (
                    <button
                      type="button"
                      onClick={() => speakText(latestInterviewerTurn.content, true)}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[11px] text-zinc-400 hover:text-white cursor-pointer transition-colors"
                    >
                      <Volume2 className="w-3 h-3" />
                      <span>Replay</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Neural Pulse Halo 60 FPS Audio-Reactive Centerpiece */}
              <div
                className={`py-2 flex flex-col items-center justify-center border-b border-white/[0.06] bg-gradient-to-b from-white/[0.02] to-transparent rounded-2xl mb-3 transition-all duration-300 ${
                  cinemaMode ? "py-5 bg-[#050508]/80 shadow-2xl" : ""
                }`}
              >
                <NeuralPulseHalo
                  activeNode={activeNode}
                  isAgentThinking={isAgentThinking}
                  isAgentSpeaking={isAgentSpeaking}
                  isListening={isRecording}
                  audioStream={micStream}
                  cinemaMode={cinemaMode}
                  size={cinemaMode ? 210 : 135}
                />
              </div>

              <div ref={transcriptContainerRef} className="flex-1 overflow-y-auto space-y-4 pt-4 max-h-[380px] pr-1">
                {history.length === 0 ? (
                  <div className="flex flex-col items-start">
                    <div className="max-w-[92%] rounded-2xl px-4 py-3 text-sm leading-relaxed bg-[#050508]/80 border border-white/[0.08] text-zinc-400">
                      {isAgentThinking
                        ? "Initializing interview session and calibrating opening question..."
                        : "Waiting for interview session..."}
                    </div>
                  </div>
                ) : (
                  history.map((turn, i) => (
                    <div
                      key={i}
                      className={`flex flex-col ${
                        turn.role === "candidate" ? "items-end" : "items-start"
                      }`}
                    >
                      {history.length > 1 && (
                        <div className="text-[11px] font-mono text-zinc-400 mb-1 px-1">
                          {turn.role === "interviewer" ? "AI Bar-Raiser Agent" : "You (Candidate)"}
                          {turn.interviewerAction ? ` • ${turn.interviewerAction}` : ""}
                        </div>
                      )}
                      <div
                        className={`max-w-[92%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap shadow-sm ${
                          turn.role === "interviewer"
                            ? "bg-[#050508]/80 border border-white/[0.08] text-zinc-100"
                            : "bg-violet-950/25 border border-violet-500/25 text-zinc-100"
                        }`}
                      >
                        {turn.content}
                      </div>
                    </div>
                  ))
                )}

                {isAgentThinking && history.length > 0 && (
                  <div className="flex items-start">
                    <div className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs bg-amber-500/10 border border-amber-500/20 text-amber-300 animate-pulse">
                      <Sparkles className="w-3.5 h-3.5 animate-spin text-amber-400" />
                      <span>Evaluating your answer &amp; preparing the next question...</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 30-Second Proactive Hint Offer Prompt */}
            {showHintOfferPrompt && !finalReport && (
              <div className="codeai-bento-card p-5 rounded-2xl flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-zinc-100 flex items-center gap-1.5">
                    <Lightbulb className="w-4 h-4 text-amber-400" />
                    <span>30s Thinking Pause Detected — Need a Small Hint?</span>
                  </div>
                  <p className="text-xs text-zinc-400">
                    Would you like a small architectural nudge related to this question? (Click Yes or type/say &ldquo;Yes&rdquo;)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={requestSmallHintFromAgent}
                    disabled={isRequestingHint}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white hover:bg-zinc-200 text-zinc-950 font-semibold text-xs transition-colors cursor-pointer shadow-sm"
                  >
                    <Lightbulb className="w-3.5 h-3.5 text-zinc-950" />
                    <span>{isRequestingHint ? "Generating Hint..." : "Yes, Give Me a Hint"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowHintOfferPrompt(false);
                      setIdleSeconds(0);
                    }}
                    className="px-3.5 py-1.5 rounded-full bg-white/[0.04] border border-white/[0.08] text-zinc-400 hover:text-white text-xs cursor-pointer transition-colors"
                  >
                    No thanks, still thinking
                  </button>
                </div>
              </div>
            )}

            {/* Active Small Hint Card */}
            {activeHintBox && !finalReport && (
              <div className="codeai-bento-card p-5 rounded-2xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-sky-400 flex items-center gap-1.5">
                    <Lightbulb className="w-3.5 h-3.5" />
                    <span>Interviewer Small Hint</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => speakText(activeHintBox.spokenHint, true)}
                    className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-white cursor-pointer transition-colors"
                  >
                    <Volume2 className="w-3 h-3" />
                    <span>Hear Hint Again</span>
                  </button>
                </div>
                <p className="text-xs text-zinc-200 leading-relaxed">
                  {activeHintBox.spokenHint}
                </p>
                {activeHintBox.clueKeywords.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {activeHintBox.clueKeywords.map((kw, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-0.5 rounded-md text-[11px] font-mono bg-white/[0.03] text-zinc-300 border border-white/[0.06]"
                      >
                        # {kw}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Candidate Input Area OR Final Executive Debrief */}
            {finalReport ? (
              <div className="codeai-bento-card codeai-shimmer-top p-6 rounded-2xl space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-violet-400 mb-1">
                      Session Debrief
                    </div>
                    <h2 className="text-lg font-bold text-zinc-100 tracking-tight">
                      Interview Executive Debrief
                    </h2>
                  </div>
                  <span className="px-3.5 py-1 rounded-full text-xs font-mono font-semibold bg-violet-500/10 text-violet-300 border border-violet-500/25 tabular-nums">
                    Overall Score: {finalReport.overallScore}/100
                  </span>
                </div>

                {studyTasksAddedList.length > 0 ? (
                  <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-300 space-y-1.5">
                    <div className="font-semibold flex items-center gap-1.5 text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Study Plan Updated: Added {studyTasksAddedList.length} targeted task(s) to your Study Plan</span>
                    </div>
                    <ul className="list-disc list-inside text-zinc-300 space-y-0.5 pl-1">
                      {studyTasksAddedList.map((t, i) => (
                        <li key={i}>{t.title}</li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  typeof finalReport.injectedReadinessTasksCount === "number" &&
                  finalReport.injectedReadinessTasksCount > 0 && (
                    <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-300 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                      <span>Added {finalReport.injectedReadinessTasksCount} study tasks into your Study Plan based on this interview.</span>
                    </div>
                  )
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="p-4 rounded-xl bg-white/[0.02] border border-white/[0.06]">
                    <div className="font-semibold text-emerald-400 mb-2 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Verified Strengths</span>
                    </div>
                    <ul className="list-disc list-inside space-y-1 text-zinc-400">
                      {(finalReport.strengths || []).map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="p-4 rounded-xl bg-white/[0.02] border border-white/[0.06]">
                    <div className="font-semibold text-rose-400 mb-2 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Identified Gaps</span>
                    </div>
                    <ul className="list-disc list-inside space-y-1 text-zinc-400">
                      {(finalReport.weaknesses || []).map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Replay Debugger Launch Action */}
                <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between gap-3 flex-wrap">
                  <div className="text-xs text-zinc-400">
                    Review synchronized multi-track composure metrics, speech tempo, and Staff Bar-Raiser answer rewrites.
                  </div>
                  <Link
                    href={`/interview/replay/${sessionId || "demo-session"}`}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-mono text-xs font-semibold shadow-lg transition-all cursor-pointer"
                  >
                    <Activity className="w-4 h-4" />
                    <span>Open Telemetry Replay Debugger</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ) : (
              <div className="codeai-bento-card codeai-shimmer-top p-5 sm:p-6 rounded-2xl space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setActiveTab("verbal")}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                        activeTab === "verbal"
                          ? "bg-white text-zinc-950 border-white font-semibold shadow-sm"
                          : "bg-white/[0.03] text-zinc-400 border-white/[0.08] hover:text-white"
                      }`}
                    >
                      <Terminal className="w-3.5 h-3.5" />
                      <span>Verbal / Text Answer</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab("code")}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                        activeTab === "code"
                          ? "bg-white text-zinc-950 border-white font-semibold shadow-sm"
                          : "bg-white/[0.03] text-zinc-400 border-white/[0.08] hover:text-white"
                      }`}
                    >
                      <Code className="w-3.5 h-3.5" />
                      <span>Code Scratchpad</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab("system_design")}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                        activeTab === "system_design"
                          ? "bg-white text-zinc-950 border-white font-semibold shadow-sm"
                          : "bg-white/[0.03] text-zinc-400 border-white/[0.08] hover:text-white"
                      }`}
                    >
                      <Network className="w-3.5 h-3.5" />
                      <span>System Design Whiteboard</span>
                      {uiCommand.action === "HIGHLIGHT_SPOF" && (
                        <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={requestSmallHintFromAgent}
                      disabled={isRequestingHint || isAgentThinking}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-sky-500/10 text-sky-300 border border-sky-500/25 hover:bg-sky-500/20 disabled:opacity-40 cursor-pointer transition-colors"
                    >
                      <Lightbulb className="w-3.5 h-3.5" />
                      <span>{isRequestingHint ? "Loading Hint..." : "Ask for Hint"}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={toggleMicrophone}
                    disabled={isTranscribing}
                    className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-all shadow-sm ${
                      isRecording
                        ? "bg-rose-500 text-white animate-pulse"
                        : "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25"
                    }`}
                  >
                    {isTranscribing ? (
                      <>
                        <Sparkles className="w-3.5 h-3.5 animate-spin" />
                        <span>Transcribing...</span>
                      </>
                    ) : isRecording ? (
                      <>
                        <Square className="w-3.5 h-3.5" />
                        <span>Stop Speaking (Transcribe)</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-3.5 h-3.5" />
                        <span>Speak Answer</span>
                      </>
                    )}
                  </button>
                </div>

                {activeTab === "system_design" ? (
                  <div className="space-y-3">
                    <SystemDesignCanvas
                      onSendArchitectureToAgent={handleSendArchitectureToAgent}
                      isAgentThinking={isAgentThinking}
                      highlightedSpofs={
                        uiCommand.action === "HIGHLIGHT_SPOF" && Array.isArray(uiCommand.payload?.spofNodeIds)
                          ? (uiCommand.payload.spofNodeIds as string[])
                          : []
                      }
                    />
                  </div>
                ) : activeTab === "verbal" ? (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 border-b border-white/[0.08] pb-2.5">
                      <button
                        type="button"
                        onClick={() => setAnswerInputMode("voice")}
                        className={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                          answerInputMode === "voice"
                            ? "bg-white/[0.06] text-white border border-white/[0.12]"
                            : "text-zinc-400 border border-transparent hover:text-white"
                        }`}
                      >
                        Voice Answer (Read-Only Transcript)
                      </button>
                      <button
                        type="button"
                        onClick={() => setAnswerInputMode("text")}
                        className={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                          answerInputMode === "text"
                            ? "bg-white/[0.06] text-white border border-white/[0.12]"
                            : "text-zinc-400 border border-transparent hover:text-white"
                        }`}
                      >
                        Type Text Answer
                      </button>
                    </div>

                    {answerInputMode === "voice" ? (
                      <textarea
                        readOnly
                        value={candidateInput}
                        placeholder='Click "Speak Answer" to start talking — your words will appear here continuously as you speak...'
                        rows={4}
                        className="w-full rounded-xl bg-[#050508] border border-white/[0.08] p-3.5 text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none cursor-default resize-none"
                      />
                    ) : (
                      <textarea
                        value={candidateInput}
                        onChange={(e) => {
                          setCandidateInput(e.target.value);
                          if (idleSeconds !== 0) setIdleSeconds(0);
                        }}
                        placeholder="Type your technical response here... (If you pause for 30s, the agent will offer a small hint)"
                        rows={4}
                        className="w-full rounded-xl bg-[#050508] border border-white/[0.08] p-3.5 text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-white/[0.2]"
                      />
                    )}
                  </div>
                ) : (
                  <textarea
                    value={codeScratchpad}
                    onChange={(e) => {
                      setCodeScratchpad(e.target.value);
                      if (idleSeconds !== 0) setIdleSeconds(0);
                    }}
                    placeholder="// Write pseudo-code, SQL queries, or architecture snippets to accompany your verbal answer..."
                    rows={5}
                    className="w-full rounded-xl bg-[#050508] border border-white/[0.08] p-3.5 text-sm font-mono text-emerald-400 placeholder-zinc-600 focus:outline-none focus:border-white/[0.2]"
                  />
                )}

                <div className="flex items-center justify-between gap-3 pt-1 flex-wrap">
                  <span className="text-xs text-zinc-400">
                    Gaps spotted during the interview are automatically added to your Study Plan.
                  </span>
                  <button
                    type="button"
                    onClick={() => submitCandidateTurn(false)}
                    disabled={isAgentThinking || (!candidateInput.trim() && !codeScratchpad.trim())}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-white hover:bg-zinc-200 disabled:bg-white/[0.04] disabled:text-zinc-600 disabled:border disabled:border-white/[0.06] text-xs font-semibold text-zinc-950 transition-colors cursor-pointer shrink-0 shadow-sm"
                  >
                    <span>{isAgentThinking ? "Agent Thinking..." : "Send Reply to Interviewer"}</span>
                    {!isAgentThinking && <ArrowRight className="w-3.5 h-3.5 text-zinc-950" />}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* In-Room Autonomous Slide-Over Workspace */}
      <AnimatePresence>
        {isSlideOverOpen && uiCommand.action !== "NONE" && (
          <motion.div
            initial={{ x: "100%", opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "100%", opacity: 0 }}
            transition={{ type: "spring", damping: 25, stiffness: 280 }}
            className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-[#09090d]/95 backdrop-blur-2xl border-l border-white/[0.08] shadow-2xl p-5 flex flex-col justify-between space-y-4"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                <div className="flex items-center gap-2">
                  <Code2 className="w-4 h-4 text-indigo-400" />
                  <span className="text-xs font-mono uppercase tracking-[0.18em] text-zinc-300 font-semibold">
                    {uiCommand.action === "PULL_GITHUB_SNIPPET" ? "GitHub Architecture Probe" : "Targeted DSA Check"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsSlideOverOpen(false)}
                  className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.04] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {uiCommand.action === "PULL_GITHUB_SNIPPET" && uiCommand.payload && (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-1.5">
                    <div className="text-[10px] font-mono text-zinc-400 uppercase tracking-wider">Inspected File</div>
                    <div className="text-xs font-mono text-indigo-300 flex items-center gap-1.5">
                      <FileCode className="w-3.5 h-3.5 text-indigo-400" />
                      <span>{uiCommand.payload.filePath || "src/server/handler.ts"}</span>
                    </div>
                    <p className="text-[11px] text-zinc-400 leading-relaxed">
                      {uiCommand.payload.reason || "Interrogating architectural decisions and concurrency bounds."}
                    </p>
                  </div>

                  <div className="rounded-xl overflow-hidden border border-white/[0.08] bg-[#050508]">
                    <div className="px-3 py-1.5 bg-white/[0.03] border-b border-white/[0.06] text-[10px] font-mono text-zinc-400 flex items-center justify-between">
                      <span>Read-Only Grounded Excerpt</span>
                      <span>TypeScript</span>
                    </div>
                    <pre className="p-3 text-[11px] font-mono text-zinc-200 overflow-x-auto max-h-[360px] leading-relaxed">
                      <code>{uiCommand.payload.codeSnippet || "// No code snippet attached"}</code>
                    </pre>
                  </div>
                </div>
              )}

              {uiCommand.action === "OPEN_DSA_CHECK" && uiCommand.payload && (
                <div className="space-y-3">
                  <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 space-y-2">
                    <div className="text-[10px] font-mono text-amber-300 uppercase tracking-wider">Autonomous Complexity Probe</div>
                    <div className="text-sm font-semibold text-zinc-100">{uiCommand.payload.dsaTitle || "Algorithm Verification"}</div>
                    <p className="text-xs text-zinc-300 leading-relaxed">
                      {uiCommand.payload.reason || "BKT identified low confidence on algorithmic complexity."}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-3">
                    <div className="text-xs text-zinc-400">
                      Verify your solution approach in the Monaco workspace without losing your mock interview position.
                    </div>
                    <a
                      href={`/interview/dsa/${uiCommand.payload.dsaProblemId || "1"}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 font-semibold text-xs transition-colors shadow-sm"
                    >
                      <span>Open in Monaco Workspace</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-white/[0.08] pt-3 flex items-center justify-between">
              <span className="text-[10px] font-mono text-zinc-400">In-Room Co-pilot Pane</span>
              <button
                type="button"
                onClick={() => setIsSlideOverOpen(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-mono text-zinc-300 hover:text-white bg-white/[0.04] border border-white/[0.08] cursor-pointer"
              >
                Close Pane
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

