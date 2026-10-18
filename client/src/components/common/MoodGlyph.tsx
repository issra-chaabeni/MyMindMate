import { Cloud, Droplet, Leaf, Moon, Sun, Target, Wind, Cloudy, type LucideIcon } from 'lucide-react';
import type { MoodId } from '../../types/api';
import { cn } from '../../lib/utils';

/**
 * Moods are communicated with a label *and* an icon, never by colour alone, so
 * the check-in stays usable for colour-blind students and in high-contrast mode.
 */
export const MOOD_ICONS: Record<MoodId, LucideIcon> = {
  happy: Sun,
  calm: Leaf,
  focused: Target,
  neutral: Cloud,
  tired: Moon,
  stressed: Wind,
  overwhelmed: Cloudy,
  sad: Droplet,
};

export const MOOD_DEFAULTS: { id: MoodId; label: string; description: string }[] = [
  { id: 'happy', label: 'Happy', description: 'Light, positive, in a good place' },
  { id: 'calm', label: 'Calm', description: 'Settled and unhurried' },
  { id: 'focused', label: 'Focused', description: 'Clear-headed and ready' },
  { id: 'neutral', label: 'Okay', description: 'Neither up nor down — just okay' },
  { id: 'tired', label: 'Tired', description: 'Low on energy' },
  { id: 'stressed', label: 'Stressed', description: 'A lot of pressure right now' },
  { id: 'overwhelmed', label: 'Overwhelmed', description: 'Too much at once' },
  { id: 'sad', label: 'Sad', description: 'Heavy, low or discouraged' },
];

export function moodLabel(mood: string): string {
  return MOOD_DEFAULTS.find((entry) => entry.id === mood)?.label ?? mood;
}

/**
 * Supportive, non-clinical language for each mood. Nothing here labels a mood
 * as good or bad, and nothing suggests MindMate can assess how someone feels.
 */
export const MOOD_SUPPORT: Record<MoodId, string> = {
  happy: 'That is good to hear. You can use this energy however you like.',
  calm: 'A settled place to start from.',
  focused: 'You sound ready. Pick one thing and give it your attention.',
  neutral: 'There is no perfect way to feel today. Okay is a fine place to begin.',
  tired: 'Tired is information, not a failure. A smaller task may fit better.',
  stressed: 'You can take things one step at a time. Nothing here has to be solved at once.',
  overwhelmed: 'Would a smaller task feel more manageable? One step is enough.',
  sad: 'You do not have to be productive right now. Staying company with it is allowed.',
};

export function MoodGlyph({
  mood,
  className,
  size = 'md',
  decorative = true,
}: {
  mood: MoodId | string;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  decorative?: boolean;
}) {
  const Icon = MOOD_ICONS[mood as MoodId] ?? Cloud;
  const sizes = { sm: 'size-4', md: 'size-5', lg: 'size-7' };
  return (
    <Icon
      aria-hidden={decorative || undefined}
      className={cn(sizes[size], 'shrink-0', className)}
      strokeWidth={1.7}
    />
  );
}
