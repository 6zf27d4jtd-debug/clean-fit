"use client";

import type { User } from "@supabase/supabase-js";
import { useEffect } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { useLanguage } from "./language";

/**
 * Copia la lingua dell'app in user_metadata.locale, dove la leggono i modelli delle email di Supabase. Scrive solo se
 * è diversa; se la richiesta non riesce (per esempio senza rete) riprova alla prossima apertura.
 */
export function LocaleSync({ user }: { user: User }) {
  const { locale, ready } = useLanguage();
  const saved = user.user_metadata?.locale;

  useEffect(() => {
    if (!ready || saved === locale) return;
    getSupabase()
      .auth.updateUser({ data: { locale } })
      .then(({ error }) => error && console.warn("Lingua non salvata nell'account", error));
  }, [locale, ready, saved]);

  return null;
}
