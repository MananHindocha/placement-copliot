import React, { Suspense } from "react";
import CodeComprehensionLab from "@/components/interview/CodeComprehensionLab";
import { Loader2 } from "lucide-react";

export const metadata = {
  title: "Code Comprehension & Debugging Lab | Placement Co-pilot",
  description: "Timed multi-file unfamiliar codebase comprehension and debugging assessment with AI pair assistant and BKT mastery grading.",
};

function LabWrapper({ searchParams }: { searchParams: Promise<{ scenario?: string }> }) {
  return (
    <Suspense
      fallback={
        <div className="h-[calc(100vh-68px)] w-full flex flex-col items-center justify-center bg-[#050508] text-zinc-400 gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-violet-400" />
          <span className="font-mono text-xs uppercase tracking-wider">Mounting Virtual Filesystem...</span>
        </div>
      }
    >
      <LabContent searchParams={searchParams} />
    </Suspense>
  );
}

async function LabContent({ searchParams }: { searchParams: Promise<{ scenario?: string }> }) {
  const params = await searchParams;
  const initialScenario = params?.scenario || "ledgerflow";

  return <CodeComprehensionLab initialScenarioId={initialScenario} />;
}

export default function CodeComprehensionPage({
  searchParams,
}: {
  searchParams: Promise<{ scenario?: string }>;
}) {
  return <LabWrapper searchParams={searchParams} />;
}
