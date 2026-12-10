"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { SUPPORTED_LANGUAGES } from "@/lib/validators/submission";

const endpoint = "/api/user/preferred-language";
const supportedLanguages = new Set<string>(SUPPORTED_LANGUAGES);
const pendingSaves = new Map<string, Promise<void>>();

export function usePreferredLanguage(loadPreference = true) {
  const { data: session } = useSession();
  const userId = session?.user?.id;
  const [preference, setPreference] = useState<{ userId: string; language: string | null } | null>(null);
  const [failedUser, setFailedUser] = useState<string | null>(null);
  const latestSave = useRef(0);

  useEffect(() => {
    if (!loadPreference || !userId) return;
    const controller = new AbortController();

    async function loadLanguage(accountId: string) {
      await pendingSaves.get(accountId);
      if (controller.signal.aborted) return;
      const response = await fetch(endpoint, { cache: "no-store", signal: controller.signal });
      if (!response.ok) return;
      const { language } = await response.json();
      if (!controller.signal.aborted) {
        setPreference({ userId: accountId, language: supportedLanguages.has(language) ? language : null });
      }
    }

    void loadLanguage(userId).catch(() => {
      // The editors can use their current defaults if the preference is unavailable.
    });

    return () => controller.abort();
  }, [loadPreference, userId]);

  function saveLanguage(language: string) {
    if (!userId || !supportedLanguages.has(language)) return;
    const saveNumber = ++latestSave.current;
    setFailedUser(null);

    // Keep rapid changes in order, including when navigating between editors.
    const save = (pendingSaves.get(userId) ?? Promise.resolve())
      .then(async () => {
        const response = await fetch(endpoint, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId, language }),
          keepalive: true,
        });
        if (!response.ok) throw new Error("Language preference could not be saved");
      })
      .catch(() => {
        if (saveNumber === latestSave.current) setFailedUser(userId);
      });

    pendingSaves.set(userId, save);
    void save.then(() => {
      if (pendingSaves.get(userId) === save) pendingSaves.delete(userId);
    });
  }

  return {
    preferredLanguage: preference?.userId === userId ? preference?.language : null,
    saveLanguage,
    saveFailed: failedUser === userId,
  };
}
