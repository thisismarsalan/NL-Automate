"use client";

import type { ReactNode } from "react";
import type { User } from "@supabase/supabase-js";

/** Kept as a compatibility type for workspace modules that can optionally sync. */
interface AuthContextValue {
  user: User;
  signOut: () => Promise<void>;
}

/** Direct-access mode does not create or require an authenticated session. */
export function useSupabaseAuth(): AuthContextValue | null {
  return null;
}

/** The app is intentionally public; render the workspace without a login gate. */
export function SupabaseGate({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
