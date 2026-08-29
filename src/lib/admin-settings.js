"use client";

import * as React from "react";

export const ADMIN_SETTINGS_KEY = "astra_admin_settings";
export const ADMIN_SETTINGS_EVENT = "astra:admin-settings-changed";

export const DEFAULT_ADMIN_SETTINGS = {
  agentEnabled: true,
  policyFirewallEnabled: true,
  auditLedgerEnabled: true,
  sandboxIsolationEnabled: true,
  maxAutonomousSteps: 15,
  autoRedactPII: true,
};

/**
 * Read current admin settings from localStorage with fallback to defaults.
 */
export function getAdminSettings() {
  if (typeof window === "undefined") {
    return DEFAULT_ADMIN_SETTINGS;
  }
  try {
    const raw = localStorage.getItem(ADMIN_SETTINGS_KEY);
    if (!raw) return DEFAULT_ADMIN_SETTINGS;
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_ADMIN_SETTINGS, ...parsed };
  } catch {
    return DEFAULT_ADMIN_SETTINGS;
  }
}

/**
 * Save partial or full admin settings to localStorage and notify all listeners.
 */
export function saveAdminSettings(updates) {
  if (typeof window === "undefined") return DEFAULT_ADMIN_SETTINGS;
  try {
    const current = getAdminSettings();
    const next = typeof updates === "function" ? updates(current) : { ...current, ...updates };
    localStorage.setItem(ADMIN_SETTINGS_KEY, JSON.stringify(next));

    // Dispatch custom event for same-window listeners
    window.dispatchEvent(
      new CustomEvent(ADMIN_SETTINGS_EVENT, { detail: next })
    );

    return next;
  } catch (err) {
    console.error("Failed to save Astra admin settings:", err);
    return getAdminSettings();
  }
}

/**
 * Reset admin settings to factory defaults.
 */
export function resetAdminSettings() {
  if (typeof window === "undefined") return DEFAULT_ADMIN_SETTINGS;
  try {
    localStorage.setItem(ADMIN_SETTINGS_KEY, JSON.stringify(DEFAULT_ADMIN_SETTINGS));
    window.dispatchEvent(
      new CustomEvent(ADMIN_SETTINGS_EVENT, { detail: DEFAULT_ADMIN_SETTINGS })
    );
    return DEFAULT_ADMIN_SETTINGS;
  } catch {
    return DEFAULT_ADMIN_SETTINGS;
  }
}

/**
 * React hook to reactively subscribe to and update Admin settings.
 */
export function useAdminSettings() {
  const [settings, setSettings] = React.useState(DEFAULT_ADMIN_SETTINGS);
  const [isLoaded, setIsLoaded] = React.useState(false);

  React.useEffect(() => {
    // Initial hydration
    setSettings(getAdminSettings());
    setIsLoaded(true);

    const handleCustomEvent = (event) => {
      if (event.detail) {
        setSettings(event.detail);
      }
    };

    const handleStorageEvent = (event) => {
      if (event.key === ADMIN_SETTINGS_KEY) {
        setSettings(getAdminSettings());
      }
    };

    window.addEventListener(ADMIN_SETTINGS_EVENT, handleCustomEvent);
    window.addEventListener("storage", handleStorageEvent);

    return () => {
      window.removeEventListener(ADMIN_SETTINGS_EVENT, handleCustomEvent);
      window.removeEventListener("storage", handleStorageEvent);
    };
  }, []);

  const updateSetting = React.useCallback((key, value) => {
    const updated = saveAdminSettings((prev) => ({ ...prev, [key]: value }));
    setSettings(updated);
  }, []);

  const updateSettings = React.useCallback((newSettings) => {
    const updated = saveAdminSettings(newSettings);
    setSettings(updated);
  }, []);

  const reset = React.useCallback(() => {
    const defaulted = resetAdminSettings();
    setSettings(defaulted);
  }, []);

  return {
    settings,
    updateSetting,
    updateSettings,
    resetSettings: reset,
    isLoaded,
  };
}
