"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import type {
  ArenaRoom,
  ArenaParticipant,
  ParticipantStatus,
} from "./room-store";

export interface UseRealtimeRoomResult {
  room: ArenaRoom | null;
  loading: boolean;
  error: string | null;
  isHost: boolean;
  myParticipant: ArenaParticipant | null;
  updateMyProgress: (
    status: ParticipantStatus,
    testsPassed: number,
    totalTests: number,
    score: number
  ) => Promise<void>;
  submitSolution: (
    testsPassed: number,
    totalTests: number,
    score: number,
    codeLength?: number
  ) => Promise<void>;
  startCountdown: () => Promise<void>;
  refreshRoom: () => Promise<void>;
}

export function useRealtimeRoom(
  roomCode: string,
  currentUser: {
    userId: string;
    handle: string;
    displayName: string;
    avatarUrl?: string;
    elo?: number;
  }
): UseRealtimeRoomResult {
  const [room, setRoom] = useState<ArenaRoom | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const pollTimerRef = useRef<NodeJS.Timeout | null>(null);
  const broadcastRef = useRef<BroadcastChannel | null>(null);

  const fetchRoom = useCallback(async () => {
    if (!roomCode) return;
    try {
      const res = await fetch(`/api/compete/rooms/${encodeURIComponent(roomCode.toUpperCase())}`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Room ${roomCode} not found`);
      }
      const data: { room: ArenaRoom } = await res.json();
      setRoom(data.room);
      setError(null);
    } catch (err: any) {
      setError(err.message || "Failed to load room");
    } finally {
      setLoading(false);
    }
  }, [roomCode]);

  // Join Room on initial mount
  useEffect(() => {
    let mounted = true;

    async function initJoin() {
      if (!roomCode || !currentUser.userId) return;
      try {
        setLoading(true);
        const res = await fetch(
          `/api/compete/rooms/${encodeURIComponent(roomCode.toUpperCase())}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "JOIN",
              user: currentUser,
            }),
          }
        );
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to join room");
        }
        if (mounted) {
          setRoom(data.room);
          setError(null);
        }
      } catch (err: any) {
        if (mounted) setError(err.message);
      } finally {
        if (mounted) setLoading(false);
      }
    }

    initJoin();

    // Setup Client-side BroadcastChannel for zero-latency multi-tab updates
    try {
      if (typeof window !== "undefined" && "BroadcastChannel" in window) {
        const channel = new BroadcastChannel(`compete_room_${roomCode.toUpperCase()}`);
        broadcastRef.current = channel;

        channel.onmessage = (event) => {
          if (event.data?.type === "ROOM_UPDATED" && event.data?.room) {
            setRoom(event.data.room);
          }
        };
      }
    } catch {
      // BroadcastChannel unsupported or blocked
    }

    // Setup 1500ms polling fallback
    pollTimerRef.current = setInterval(() => {
      fetchRoom();
    }, 1500);

    return () => {
      mounted = false;
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      if (broadcastRef.current) broadcastRef.current.close();
    };
  }, [roomCode, currentUser.userId, fetchRoom]);

  // Broadcast helper
  const notifyBroadcast = (updatedRoom: ArenaRoom) => {
    setRoom(updatedRoom);
    try {
      broadcastRef.current?.postMessage({
        type: "ROOM_UPDATED",
        room: updatedRoom,
      });
    } catch {
      // Ignore broadcast errors
    }
  };

  // Update progress
  const updateMyProgress = useCallback(
    async (
      status: ParticipantStatus,
      testsPassed: number,
      totalTests: number,
      score: number
    ) => {
      if (!roomCode || !currentUser.userId) return;
      try {
        const res = await fetch(
          `/api/compete/rooms/${encodeURIComponent(roomCode.toUpperCase())}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "UPDATE_PROGRESS",
              userId: currentUser.userId,
              updates: {
                status,
                testsPassed,
                totalTests,
                score,
              },
            }),
          }
        );
        if (res.ok) {
          const data = await res.json();
          if (data.room) notifyBroadcast(data.room);
        }
      } catch {
        // Fallback to next poll
      }
    },
    [roomCode, currentUser.userId]
  );

  // Submit solution
  const submitSolution = useCallback(
    async (
      testsPassed: number,
      totalTests: number,
      score: number,
      codeLength?: number
    ) => {
      if (!roomCode || !currentUser.userId) return;
      try {
        const res = await fetch(
          `/api/compete/rooms/${encodeURIComponent(roomCode.toUpperCase())}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "SUBMIT",
              userId: currentUser.userId,
              testsPassed,
              totalTests,
              score,
              codeLength,
            }),
          }
        );
        if (res.ok) {
          const data = await res.json();
          if (data.room) notifyBroadcast(data.room);
        }
      } catch {
        // Polling will catch up
      }
    },
    [roomCode, currentUser.userId]
  );

  // Start countdown
  const startCountdown = useCallback(async () => {
    if (!roomCode || !currentUser.userId) return;
    try {
      const res = await fetch(
        `/api/compete/rooms/${encodeURIComponent(roomCode.toUpperCase())}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "START_COUNTDOWN",
            userId: currentUser.userId,
          }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        if (data.room) notifyBroadcast(data.room);
      }
    } catch {
      // Polling will catch up
    }
  }, [roomCode, currentUser.userId]);

  const isHost = room ? room.hostUserId === currentUser.userId : false;
  const myParticipant =
    room?.participants.find((p) => p.userId === currentUser.userId) || null;

  return {
    room,
    loading,
    error,
    isHost,
    myParticipant,
    updateMyProgress,
    submitSolution,
    startCountdown,
    refreshRoom: fetchRoom,
  };
}
