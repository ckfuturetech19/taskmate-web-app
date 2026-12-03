import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useTheme } from '@/contexts/ThemeContext';
import type { CalendarPrefs, ColourSet, Density } from '@/lib/calendarPrefs';

type Choice = 'light' | 'dark' | 'device';

const OPTIONS: Array<{ value: Choice; label: string; hint: string }> = [
  { value: 'light', label: 'Light', hint: 'Light background with dark text.' },
  { value: 'dark', label: 'Dark', hint: 'Dark background with light text.' },
  { value: 'device', label: 'Device default', hint: 'Use the light or dark setting of this device, now.' },
];

const DENSITY_OPTIONS: Array<{ value: Density; label: string; hint: string }> = [
  { value: 'responsive', label: 'Responsive', hint: 'Standard hour height, about 40 pixels.' },
  { value: 'comfortable', label: 'Comfortable', hint: 'Taller hours, with more room for each event.' },
  { value: 'compact', label: 'Compact', hint: 'Shorter hours, so more of the day fits on screen.' },
];

const COLOUR_OPTIONS: Array<{ value: ColourSet; label: string; hint: string }> = [
  { value: 'white', label: 'White text', hint: 'White text on the event colour.' },
  { value: 'black', label: 'Black text', hint: 'Black text on the event colour. Easier to read on light colours.' },
];

/** Reads the operating system's light or dark setting. Falls back to light when it cannot be read. */
function deviceTheme(): 'light' | 'dark' {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function ChoiceGroup<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
}: {
  legend: string;
  name: string;
  options: Array<{ value: T; label: string; hint: string }>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      {options.map((o) => (
        <label
          key={o.value}
          className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 ${
            value === o.value ? 'border-[var(--brand-purple)] bg-[var(--bg-card-hover)]' : 'border-[var(--border-default)]'
          }`}
        >
          <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="mt-1 accent-[var(--brand-purple)]" />
          <span>
            <span className="block text-sm font-medium">{o.label}</span>
            <span className="block text-xs text-[var(--text-secondary)]">{o.hint}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

interface AppearanceDialogProps {
  open: boolean;
  onClose: () => void;
  /** Calendar grid settings: density and the colour set. They apply at once. */
  prefs: CalendarPrefs;
  onPref: (patch: Partial<CalendarPrefs>) => void;
}

/** Appearance: light, dark or the device's setting for the whole app, plus the calendar's density and colour set. */
export default function AppearanceDialog({ open, onClose, prefs, onPref }: AppearanceDialogProps) {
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
      <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto rounded-3xl">
        <DialogHeader>
          <DialogTitle>Appearance</DialogTitle>
          <DialogDescription>Choose how TaskMate looks on this device.</DialogDescription>
        </DialogHeader>
        <ChoiceGroup name="appearance" legend="Theme" options={OPTIONS} value={choice} onChange={(v: Choice) => setChoice(v)} />
        <div className="pt-4">
          <ChoiceGroup name="density" legend="Density" options={DENSITY_OPTIONS} value={prefs.density} onChange={(density) => onPref({ density })} />
        </div>
        <div className="pt-4">
          <ChoiceGroup name="colour-set" legend="Colour set" options={COLOUR_OPTIONS} value={prefs.colourSet} onChange={(colourSet) => onPref({ colourSet })} />
        </div>
        <DialogFooter className="pt-2">
          <Button onClick={done}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
