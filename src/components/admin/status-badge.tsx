import type { BookingStatus } from "@prisma/client";
import { STATUS_CLASS, STATUS_LABEL } from "@/lib/status";
import { cn } from "@/lib/utils";

export function StatusBadge({ status }: { status: BookingStatus }) {
  return (
    <span data-testid="status" className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap", STATUS_CLASS[status])}>
      {STATUS_LABEL[status]}
    </span>
  );
}
