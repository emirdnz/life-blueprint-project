import type { TourScreen } from '@/app/preferences';
import type { HelpScreen } from '../help/types';
import { HelpButton } from '../tour/HelpButton';

/** Every screen starts the same way: its name, and a "?" with everything it can do. */
export function ScreenTitle({
  screen,
  tour,
  children,
}: {
  screen: HelpScreen;
  tour?: TourScreen;
  children: string;
}) {
  return (
    <div className="flex items-center gap-1">
      <h1 className="font-display text-[1.9rem] leading-tight font-medium">{children}</h1>
      <HelpButton screen={screen} tour={tour} />
    </div>
  );
}
