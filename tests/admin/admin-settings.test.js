import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  getAdminSettings,
  saveAdminSettings,
  resetAdminSettings,
  DEFAULT_ADMIN_SETTINGS,
  ADMIN_SETTINGS_KEY,
  ADMIN_SETTINGS_EVENT,
} from "@/lib/admin-settings";

describe("Admin Settings Module", () => {
  let mockStorage = {};
  const originalWindow = global.window;
  const originalLocalStorage = global.localStorage;

  beforeEach(() => {
    mockStorage = {};
    const storageMock = {
      getItem: vi.fn((key) => mockStorage[key] || null),
      setItem: vi.fn((key, val) => {
        mockStorage[key] = String(val);
      }),
      removeItem: vi.fn((key) => {
        delete mockStorage[key];
      }),
      clear: vi.fn(() => {
        mockStorage = {};
      }),
    };

    global.localStorage = storageMock;
    global.window = {
      localStorage: storageMock,
      dispatchEvent: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
  });

  afterEach(() => {
    global.window = originalWindow;
    global.localStorage = originalLocalStorage;
    vi.restoreAllMocks();
  });

  it("returns default admin settings when nothing is stored", () => {
    const settings = getAdminSettings();
    expect(settings).toEqual(DEFAULT_ADMIN_SETTINGS);
    expect(settings.agentEnabled).toBe(true);
    expect(settings.policyFirewallEnabled).toBe(true);
  });

  it("persists setting changes to localStorage and emits custom event", () => {
    const updated = saveAdminSettings({ agentEnabled: false });
    expect(updated.agentEnabled).toBe(false);

    const stored = JSON.parse(mockStorage[ADMIN_SETTINGS_KEY]);
    expect(stored.agentEnabled).toBe(false);

    expect(global.window.dispatchEvent).toHaveBeenCalled();
    const lastCallArg = global.window.dispatchEvent.mock.calls[0][0];
    expect(lastCallArg.type).toBe(ADMIN_SETTINGS_EVENT);
    expect(lastCallArg.detail.agentEnabled).toBe(false);
  });

  it("resets admin settings back to defaults", () => {
    saveAdminSettings({ agentEnabled: false, maxAutonomousSteps: 5 });
    expect(getAdminSettings().agentEnabled).toBe(false);

    const reset = resetAdminSettings();
    expect(reset.agentEnabled).toBe(true);
    expect(reset.maxAutonomousSteps).toBe(15);
    expect(getAdminSettings().agentEnabled).toBe(true);
  });
});
