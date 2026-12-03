import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useTheme } from '@/contexts/ThemeContext';

type Choice = 'light' | 'dark' | 'device';

const OPTIONS: Array<{ value: Choice; label: string; hint: string }> = [
  { value: 'light', label: 'Light', hint: 'Light background with dark text.' },
  { value: 'dark', label: 'Dark', hint: 'Dark background with light text.' },
  { value: 'device', label: 'Device default', hint: 'Use the light or dark setting of this device, now.' },
];

/** Reads the operating system's light or dark setting. Falls back to light when it cannot be read. */
function deviceTheme(): 'light' | 'dark' {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

interface AppearanceDialogProps {
  open: boolean;
  onClose: () => void;
}

/** Appearance: light, dark or the device's setting. Applies to the whole app, as the theme switch does. */
export default function AppearanceDialog({ open, onClose }: AppearanceDialogProps) {
  const { theme, setTheme } = useTheme();
  const [choice, setChoice] = useState<Choice>(theme);

  useEffect(() => {
    if (open) setChoice(theme);
  }, [open, theme]);

  const done = () => {
    setTheme(choice === 'device' ? deviceTheme() : choice);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md rounded-3xl">
        <DialogHeader>
          <DialogTitle>Appearance</DialogTitle>
          <DialogDescription>Choose how TaskMate looks on this device.</DialogDescription>
        </DialogHeader>
        <fieldset className="space-y-2">
          <legend className="sr-only">Theme</legend>
          {OPTIONS.map((o) => (
            <label
              key={o.value}
              className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 ${
                choice === o.value ? 'border-[var(--brand-purple)] bg-[var(--bg-card-hover)]' : 'border-[var(--border-default)]'
              }`}
            >
              <input type="radio" name="appearance" value={o.value} checked={choice === o.value} onChange={() => setChoice(o.value)} className="mt-1 accent-[var(--brand-purple)]" />
              <span>
                <span className="block text-sm font-medium">{o.label}</span>
                <span className="block text-xs text-[var(--text-secondary)]">{o.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <DialogFooter className="pt-2">
          <Button onClick={done}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
