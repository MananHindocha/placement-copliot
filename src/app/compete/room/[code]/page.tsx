import React from "react";
import LiveArenaRoom from "@/components/compete/LiveArenaRoom";

export const metadata = {
  title: "Live Multiplayer Arena | Placement Co-pilot",
  description: "Live head-to-head competitive coding & debugging duel with real-time opponent telemetry.",
};

export default async function CompeteRoomPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;

  // Stable default user identity (client hook can hydrate with actual user profile if logged in)
  const defaultUser = {
    userId: "current-student-user",
    handle: "you",
    displayName: "You",
    elo: 1200,
  };

  return <LiveArenaRoom roomCode={code} currentUser={defaultUser} />;
}
