import { Switch as RadixSwitch } from 'radix-ui';

export function Switch({
  checked,
  onCheckedChange,
  id,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  id?: string;
}) {
  return (
    <RadixSwitch.Root
      id={id}
      checked={checked}
      onCheckedChange={onCheckedChange}
      className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full bg-rule transition-colors data-[state=checked]:bg-pen"
    >
      <RadixSwitch.Thumb className="block size-5.5 translate-x-[3px] rounded-full bg-surface shadow-sm transition-transform data-[state=checked]:translate-x-[23px]" />
    </RadixSwitch.Root>
  );
}
