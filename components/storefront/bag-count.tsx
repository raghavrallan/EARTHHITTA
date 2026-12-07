interface BagBadgeProps {
  count: number;
}

export function BagBadge({ count }: BagBadgeProps) {
  return (
    <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 font-body text-[10px] leading-none text-on-primary">
      <span className="sr-only">{count} in the bag. </span>
      {count}
    </span>
  );
}
