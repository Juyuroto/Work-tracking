import type { ReactNode, Ref } from 'react';

interface LiveRegionProps {
  className?: string;
  children?: ReactNode;
  ref?: Ref<HTMLDivElement>;
  focusable?: boolean;
}

export default function LiveRegion({ className, children, ref, focusable }: LiveRegionProps) {
  return (
    <div role="status" className={className} ref={ref} tabIndex={focusable ? -1 : undefined}>
      {children}
    </div>
  );
}
