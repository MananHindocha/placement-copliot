import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import {
  DEMO_SESSION_COOKIE,
  hasActiveDemoSession,
  isSupabaseConfigured,
} from "@/lib/supabase/config";
import LandingHeroShowcase from "@/components/landing/LandingHeroShowcase";

export const dynamic = "force-dynamic";

export default async function Home() {
  const cookieStore = await cookies();
  const isDemoActive = hasActiveDemoSession(
    cookieStore.get(DEMO_SESSION_COOKIE)?.value
  );

  let isLoggedIn = isDemoActive;

  if (!isLoggedIn && isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) isLoggedIn = true;
    } catch {
      // Safe fallback
    }
  }

  return <LandingHeroShowcase isLoggedIn={isLoggedIn} />;
}
