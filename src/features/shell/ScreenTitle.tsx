import type { TourScreen } from '@/app/preferences';
import { HelpButton } from '../tour/HelpButton';

/** Every screen starts the same way: its name, and a "?" that shows it around. */
export function ScreenTitle({ screen, children }: { screen: TourScreen; children: string }) {
  return (
    <div className="flex items-center gap-1">
      <h1 className="font-display text-[1.9rem] leading-tight font-medium">{children}</h1>
      <HelpButton screen={screen} />
    </div>
  );
}
