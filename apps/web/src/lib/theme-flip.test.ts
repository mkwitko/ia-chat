import { afterEach, describe, expect, it, vi } from 'vitest';
import { flipTheme, ThemeChoice } from './theme';

function deviceDark(dark: boolean) {
  vi.stubGlobal('matchMedia', () => ({ matches: dark }));
}

describe('flipTheme', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('switches away from the device theme and keeps the choice', () => {
    deviceDark(false);
    expect(flipTheme(ThemeChoice.system)).toBe(ThemeChoice.dark);
  });

  it('goes back to following the device when it lands on the device theme', () => {
    deviceDark(false);
    expect(flipTheme(ThemeChoice.dark)).toBe(ThemeChoice.system);
    deviceDark(true);
    expect(flipTheme(ThemeChoice.light)).toBe(ThemeChoice.system);
  });
});
