"use client";
import { useSyncExternalStore } from "react";
import { locale } from "./i18n";
import { atFirst, both, listen as listenToSettings } from "./settings";
function listen(fn: () => void) {
  window.addEventListener("loadout-language", fn);
  return () => window.removeEventListener("loadout-language", fn);
}
const english = () => "en";
/** The language of the page. Whoever shows words shows lengths as well, so a change of units or of the paper draws the same places again. */
export function useLocale(): string {
  useSyncExternalStore(listenToSettings, both, atFirst);
  return useSyncExternalStore(listen, locale, english);
}
