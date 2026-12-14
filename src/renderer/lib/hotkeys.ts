import type { HotkeyAction, ShortcutMap } from '@shared/types';

export function eventToShortcutString(e: KeyboardEvent): string {
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('Mod');
  if (e.shiftKey) parts.push('Shift');
  if (e.altKey) parts.push('Alt');

  let key = e.key;
  if (key === ' ') key = 'Space';
  else if (key.length === 1) key = key.toUpperCase();
  parts.push(key);
  return parts.join('+');
}

export function matchHotkeyAction(
  e: KeyboardEvent,
  shortcuts: ShortcutMap,
): HotkeyAction | null {
  const combo = eventToShortcutString(e);
  for (const [action, binding] of Object.entries(shortcuts) as [HotkeyAction, string][]) {
    if (binding.toLowerCase() === combo.toLowerCase()) {
      return action;
    }
  }
  return null;
}
