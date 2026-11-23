import fs from "fs";
import path from "path";
import os from "os";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/client";

export type CompeteMode = "DSA_SPEED_DUEL" | "AI_DEBUG_SPRINT" | "READINESS_GAUNTLET";
export type RoomStatus = "WAITING" | "COUNTDOWN" | "IN_PROGRESS" | "COMPLETED" | "ABORTED";
export type ParticipantStatus = "WAITING" | "READING" | "CODING" | "PROMPTING_AI" | "TESTING" | "SUBMITTED";

export interface ArenaParticipant {
  userId: string;
  handle: string;
  displayName: string;
  avatarUrl?: string;
  elo: number;
  isHost: boolean;
  ready: boolean;
  status: ParticipantStatus;
  testsPassed: number;
  totalTests: number;
  score: number;
  submittedAt?: number;
  codeLength?: number;
  eloDelta?: number;
  rank?: number;
}

export interface ArenaRoom {
  id: string;
  roomCode: string;
  mode: CompeteMode;
  problemId: string;
  problemTitle: string;
  problemDifficulty?: "Easy" | "Medium" | "Hard";
  timeLimitMinutes: number;
  status: RoomStatus;
  hostUserId: string;
  maxParticipants: number;
  participants: ArenaParticipant[];
  countdownStartedAt?: number;
  startedAt?: number;
  endedAt?: number;
  winnerUserId?: string;
  createdAt: number;
}

export interface CompeteProfile {
  userId: string;
  handle: string;
  displayName: string;
  avatarUrl?: string;
  eloRating: number;
  division: string;
  wins: number;
  losses: number;
  draws: number;
  streak: number;
  badges: Array<{ id: string; name: string; unlockedAt: string }>;
  matchHistory?: Array<{
    roomId: string;
    roomCode: string;
    mode: CompeteMode;
    problemTitle: string;
    result: "WIN" | "LOSS" | "DRAW";
    eloDelta: number;
    date: string;
  }>;
}

// -----------------------------------------------------------------------------
// SEEDED BENCHMARK SQUAD MEMBERS
// -----------------------------------------------------------------------------
export const DEFAULT_SQUAD_MEMBERS: CompeteProfile[] = [
  {
    userId: "squad-ananya",
    handle: "ananya_i",
    displayName: "Ananya Iyer",
    avatarUrl: "",
    eloRating: 1510,
    division: "Platinum I",
    wins: 26,
    losses: 3,
    draws: 1,
    streak: 7,
    badges: [
      { id: "speed-demon", name: "Speed Demon (<5m OA)", unlockedAt: "2026-11-10" },
      { id: "flawless", name: "Zero-Bug Sprint", unlockedAt: "2026-11-14" },
    ],
  },
  {
    userId: "squad-aarav",
    handle: "aarav_s",
    displayName: "Aarav Sharma",
    avatarUrl: "",
    eloRating: 1420,
    division: "Gold II",
    wins: 18,
    losses: 4,
    draws: 2,
    streak: 3,
    badges: [{ id: "debugger-pro", name: "Root Cause Master", unlockedAt: "2026-11-12" }],
  },
  {
    userId: "squad-priya",
    handle: "priya_p",
    displayName: "Priya Patel",
    avatarUrl: "",
    eloRating: 1380,
    division: "Gold I",
    wins: 14,
    losses: 6,
    draws: 0,
    streak: 1,
    badges: [{ id: "algo-ace", name: "DP Strategist", unlockedAt: "2026-11-09" }],
  },
  {
    userId: "squad-rohan",
    handle: "rohan_m",
    displayName: "Rohan Mehta",
    avatarUrl: "",
    eloRating: 1250,
    division: "Silver III",
    wins: 8,
    losses: 9,
    draws: 1,
    streak: 0,
    badges: [{ id: "first-blood", name: "Arena Contender", unlockedAt: "2026-11-15" }],
  },
];

// Helper to determine division from Elo rating
export function getDivisionName(elo: number): string {
  if (elo >= 1700) return "Diamond";
  if (elo >= 1500) return `Platinum ${elo >= 1600 ? "II" : "I"}`;
  if (elo >= 1300) return `Gold ${elo >= 1400 ? "II" : "I"}`;
  if (elo >= 1100) return `Silver ${elo >= 1200 ? "II" : "I"}`;
  return "Bronze";
}

// Elo Rating Formula ($K=32$)
export function calculateEloDelta(
  playerElo: number,
  opponentElo: number,
  result: 1 | 0.5 | 0,
  kFactor: number = 32
): number {
  const expected = 1 / (1 + Math.pow(10, (opponentElo - playerElo) / 400));
  return Math.round(kFactor * (result - expected));
}

// -----------------------------------------------------------------------------
// LOCAL OS TMPDIR PERSISTENCE FALLBACK
// -----------------------------------------------------------------------------
const ROOMS_FILE = path.join(os.tmpdir(), "copilot-compete-rooms.json");
const PROFILES_FILE = path.join(os.tmpdir(), "copilot-compete-profiles.json");

// In-Memory caches for high-throughput responses
const memoryRooms = new Map<string, ArenaRoom>();
const memoryProfiles = new Map<string, CompeteProfile>();

function loadLocalRooms(): Map<string, ArenaRoom> {
  if (memoryRooms.size > 0) return memoryRooms;
  try {
    if (fs.existsSync(ROOMS_FILE)) {
      const data = JSON.parse(fs.readFileSync(ROOMS_FILE, "utf-8"));
      for (const [k, v] of Object.entries(data)) {
        memoryRooms.set(k, v as ArenaRoom);
      }
    }
  } catch {
    // Ignore read errors
  }
  return memoryRooms;
}

function saveLocalRooms() {
  try {
    const obj: Record<string, ArenaRoom> = {};
    for (const [k, v] of memoryRooms.entries()) {
      obj[k] = v;
    }
    fs.writeFileSync(ROOMS_FILE, JSON.stringify(obj, null, 2), "utf-8");
  } catch {
    // Ignore write errors
  }
}

function loadLocalProfiles(): Map<string, CompeteProfile> {
  if (memoryProfiles.size > 0) return memoryProfiles;
  try {
    if (fs.existsSync(PROFILES_FILE)) {
      const data = JSON.parse(fs.readFileSync(PROFILES_FILE, "utf-8"));
      for (const [k, v] of Object.entries(data)) {
        memoryProfiles.set(k, v as CompeteProfile);
      }
    }
  } catch {
    // Ignore read errors
  }

  // Pre-seed default squad members if empty
  if (memoryProfiles.size === 0) {
    for (const member of DEFAULT_SQUAD_MEMBERS) {
      memoryProfiles.set(member.userId, member);
    }
  }
  return memoryProfiles;
}

function saveLocalProfiles() {
  try {
    const obj: Record<string, CompeteProfile> = {};
    for (const [k, v] of memoryProfiles.entries()) {
      obj[k] = v;
    }
    fs.writeFileSync(PROFILES_FILE, JSON.stringify(obj, null, 2), "utf-8");
  } catch {
    // Ignore write errors
  }
}

// -----------------------------------------------------------------------------
// CODE GENERATOR: 6-CHAR DISTINCT ALPHANUMERIC
// -----------------------------------------------------------------------------
const CODE_CHARS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export function generateRoomCode(): string {
  let result = "";
  for (let i = 0; i < 6; i++) {
    result += CODE_CHARS.charAt(Math.floor(Math.random() * CODE_CHARS.length));
  }
  return result;
}

// -----------------------------------------------------------------------------
// PROFILE OPERATIONS
// -----------------------------------------------------------------------------
export async function getCompeteProfile(userId: string, defaultName?: string): Promise<CompeteProfile> {
  const profiles = loadLocalProfiles();
  const existing = profiles.get(userId);
  if (existing) return existing;

  // Create new default profile
  const handle = defaultName ? defaultName.toLowerCase().replace(/[^a-z0-9]/g, "_").slice(0, 15) : `user_${userId.slice(0, 6)}`;
  const newProfile: CompeteProfile = {
    userId,
    handle: handle || `pilot_${Math.floor(Math.random() * 9000 + 1000)}`,
    displayName: defaultName || "Placement Candidate",
    eloRating: 1200,
    division: "Silver I",
    wins: 0,
    losses: 0,
    draws: 0,
    streak: 0,
    badges: [{ id: "recruit", name: "Arena Recruit", unlockedAt: new Date().toISOString().split("T")[0] }],
    matchHistory: [],
  };

  profiles.set(userId, newProfile);
  saveLocalProfiles();
  return newProfile;
}

export async function listSquadProfiles(currentUserId?: string): Promise<CompeteProfile[]> {
  const profiles = loadLocalProfiles();
  if (currentUserId && !profiles.has(currentUserId)) {
    await getCompeteProfile(currentUserId);
  }
  return Array.from(profiles.values()).sort((a, b) => b.eloRating - a.eloRating);
}

// -----------------------------------------------------------------------------
// ROOM STORE OPERATIONS
// -----------------------------------------------------------------------------
export interface CreateRoomInput {
  mode: CompeteMode;
  problemId: string;
  problemTitle: string;
  problemDifficulty?: "Easy" | "Medium" | "Hard";
  timeLimitMinutes?: number;
  maxParticipants?: number;
  hostUser: {
    userId: string;
    handle: string;
    displayName: string;
    avatarUrl?: string;
    elo?: number;
  };
}

export async function createArenaRoom(input: CreateRoomInput): Promise<ArenaRoom> {
  const rooms = loadLocalRooms();
  let code = generateRoomCode();
  while (rooms.has(code)) {
    code = generateRoomCode();
  }

  const room: ArenaRoom = {
    id: `room-${Date.now()}-${code}`,
    roomCode: code,
    mode: input.mode,
    problemId: input.problemId,
    problemTitle: input.problemTitle,
    problemDifficulty: input.problemDifficulty || "Medium",
    timeLimitMinutes: input.timeLimitMinutes || (input.mode === "AI_DEBUG_SPRINT" ? 25 : 20),
    status: "WAITING",
    hostUserId: input.hostUser.userId,
    maxParticipants: input.maxParticipants || 4,
    participants: [
      {
        userId: input.hostUser.userId,
        handle: input.hostUser.handle,
        displayName: input.hostUser.displayName,
        avatarUrl: input.hostUser.avatarUrl,
        elo: input.hostUser.elo ?? 1200,
        isHost: true,
        ready: true,
        status: "WAITING",
        testsPassed: 0,
        totalTests: input.mode === "AI_DEBUG_SPRINT" ? 8 : 4,
        score: 0,
      },
    ],
    createdAt: Date.now(),
  };

  rooms.set(code, room);
  saveLocalRooms();
  return room;
}

export async function getArenaRoom(code: string): Promise<ArenaRoom | null> {
  const rooms = loadLocalRooms();
  const room = rooms.get(code.toUpperCase());
  return room || null;
}

export async function joinArenaRoom(
  code: string,
  user: {
    userId: string;
    handle: string;
    displayName: string;
    avatarUrl?: string;
    elo?: number;
  }
): Promise<ArenaRoom> {
  const rooms = loadLocalRooms();
  const upperCode = code.toUpperCase();
  const room = rooms.get(upperCode);
  if (!room) {
    throw new Error(`Room with code "${code}" not found.`);
  }

  const existingIdx = room.participants.findIndex((p) => p.userId === user.userId);
  if (existingIdx >= 0) {
    // Already in room, return as-is
    return room;
  }

  if (room.participants.length >= room.maxParticipants) {
    throw new Error("This arena room is full.");
  }

  if (room.status === "COMPLETED" || room.status === "ABORTED") {
    throw new Error("This match has already ended.");
  }

  const newParticipant: ArenaParticipant = {
    userId: user.userId,
    handle: user.handle,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    elo: user.elo ?? 1200,
    isHost: false,
    ready: true,
    status: room.status === "IN_PROGRESS" ? "READING" : "WAITING",
    testsPassed: 0,
    totalTests: room.mode === "AI_DEBUG_SPRINT" ? 8 : 4,
    score: 0,
  };

  room.participants.push(newParticipant);
  rooms.set(upperCode, room);
  saveLocalRooms();
  return room;
}

export async function updateParticipantStatus(
  code: string,
  userId: string,
  updates: Partial<ArenaParticipant>
): Promise<ArenaRoom> {
  const rooms = loadLocalRooms();
  const upperCode = code.toUpperCase();
  const room = rooms.get(upperCode);
  if (!room) throw new Error("Room not found");

  const participant = room.participants.find((p) => p.userId === userId);
  if (!participant) throw new Error("Participant not found in room");

  Object.assign(participant, updates);
  rooms.set(upperCode, room);
  saveLocalRooms();
  return room;
}

export async function startRoomCountdown(code: string, hostUserId: string): Promise<ArenaRoom> {
  const rooms = loadLocalRooms();
  const upperCode = code.toUpperCase();
  const room = rooms.get(upperCode);
  if (!room) throw new Error("Room not found");
  if (room.hostUserId !== hostUserId) throw new Error("Only the host can start the match");

  room.status = "COUNTDOWN";
  room.countdownStartedAt = Date.now();
  rooms.set(upperCode, room);
  saveLocalRooms();
  return room;
}

export async function startRoomMatch(code: string): Promise<ArenaRoom> {
  const rooms = loadLocalRooms();
  const upperCode = code.toUpperCase();
  const room = rooms.get(upperCode);
  if (!room) throw new Error("Room not found");

  room.status = "IN_PROGRESS";
  room.startedAt = Date.now();
  for (const p of room.participants) {
    p.status = "READING";
  }
  rooms.set(upperCode, room);
  saveLocalRooms();
  return room;
}

export async function submitParticipantSolution(
  code: string,
  userId: string,
  testsPassed: number,
  totalTests: number,
  score: number,
  codeLength?: number
): Promise<ArenaRoom> {
  const rooms = loadLocalRooms();
  const upperCode = code.toUpperCase();
  const room = rooms.get(upperCode);
  if (!room) throw new Error("Room not found");

  const participant = room.participants.find((p) => p.userId === userId);
  if (!participant) throw new Error("Participant not found in room");

  participant.testsPassed = testsPassed;
  participant.totalTests = totalTests;
  participant.score = score;
  participant.status = "SUBMITTED";
  participant.submittedAt = Date.now();
  if (codeLength !== undefined) participant.codeLength = codeLength;

  // Check if all participants submitted or if first submitter won (in 1v1 speed duel)
  const allSubmitted = room.participants.every((p) => p.status === "SUBMITTED");
  const perfectSubmission = testsPassed === totalTests;

  if (allSubmitted || (room.participants.length > 1 && perfectSubmission && !room.winnerUserId)) {
    // Determine winner based on score, tests passed, and earliest submission
    const sorted = [...room.participants].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.testsPassed !== a.testsPassed) return b.testsPassed - a.testsPassed;
      return (a.submittedAt || Infinity) - (b.submittedAt || Infinity);
    });

    const winner = sorted[0];
    room.winnerUserId = winner.userId;
    room.status = "COMPLETED";
    room.endedAt = Date.now();

    // Assign rankings & calculate Elo deltas
    const profiles = loadLocalProfiles();
    for (let i = 0; i < sorted.length; i++) {
      const p = sorted[i];
      p.rank = i + 1;

      // Elo calculation against peer benchmark
      const isWinner = i === 0;
      const isDraw = sorted.length > 1 && sorted[0].score === sorted[1].score && sorted[0].score > 0;
      const outcome: 1 | 0.5 | 0 = isDraw ? 0.5 : isWinner ? 1 : 0;
      const avgOpponentElo =
        sorted.length > 1
          ? sorted.filter((o) => o.userId !== p.userId).reduce((acc, curr) => acc + curr.elo, 0) /
            (sorted.length - 1)
          : 1200;

      const delta = calculateEloDelta(p.elo, avgOpponentElo, outcome);
      p.eloDelta = delta;

      // Update persisted profile
      const prof = profiles.get(p.userId);
      if (prof) {
        prof.eloRating = Math.max(800, prof.eloRating + delta);
        prof.division = getDivisionName(prof.eloRating);
        if (isWinner) {
          prof.wins += 1;
          prof.streak += 1;
        } else if (isDraw) {
          prof.draws += 1;
        } else {
          prof.losses += 1;
          prof.streak = 0;
        }

        if (!prof.matchHistory) prof.matchHistory = [];
        prof.matchHistory.unshift({
          roomId: room.id,
          roomCode: room.roomCode,
          mode: room.mode,
          problemTitle: room.problemTitle,
          result: isDraw ? "DRAW" : isWinner ? "WIN" : "LOSS",
          eloDelta: delta,
          date: new Date().toISOString(),
        });
      }
    }
    saveLocalProfiles();
  }

  rooms.set(upperCode, room);
  saveLocalRooms();
  return room;
}
