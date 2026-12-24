import { formatOrderDate } from "@/components/account/order-card";
import { fieldClass, primaryButton } from "@/components/ui/forms";
import { submitReturnRequest } from "@/app/account/orders/actions";
import type { AccountReturnRequest } from "@/lib/queries/account";
import {
  evaluateReturnRequestEligibility,
  RETURN_WINDOW_DAYS,
  returnIneligibilityMessage,
  returnRequestStatusLabel,
} from "@/lib/returns";

export function ReturnRequestPanel({
  orderId,
  paymentStatus,
  returnedAt,
  shipmentStatus,
  deliveredAt,
  requests,
  notice,
}: {
  orderId: string;
  paymentStatus: string;
  returnedAt: string | null;
  shipmentStatus: string | null | undefined;
  deliveredAt: string | null | undefined;
  requests: AccountReturnRequest[];
  notice?: string;
}) {
  const eligibility = evaluateReturnRequestEligibility({
    paymentStatus,
    returnedAt,
    shipmentStatus,
    deliveredAt,
    existingStatuses: requests.map((row) => row.status),
  });

  return (
    <section className="border border-outline-variant/80 bg-surface-low p-5">
      <h2 className="font-display text-headline-sm text-primary">Return request</h2>
      <p className="mt-2 font-body text-body text-on-surface-variant">
        Paid, delivered orders can request a return within {RETURN_WINDOW_DAYS} days of delivery.
        Stock is restored only after the desk completes the request.
      </p>

      {notice ? (
        <p role="status" className="mt-3 font-body text-body text-primary">
          {notice}
        </p>
      ) : null}

      {requests.length > 0 ? (
        <ul className="mt-4 flex flex-col gap-3">
          {requests.map((row) => (
            <li key={row.id} className="border border-outline-variant/60 bg-surface p-3">
              <p className="font-body text-label-sm uppercase tracking-wider text-secondary">
                {returnRequestStatusLabel(row.status)} · {formatOrderDate(row.createdAt)}
              </p>
              <p className="mt-2 font-body text-body text-on-surface">{row.reason}</p>
              {row.adminNote ? (
                <p className="mt-2 font-body text-body text-on-surface-variant">
                  Desk note: {row.adminNote}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {eligibility.eligible ? (
        <form action={submitReturnRequest} className="mt-4 flex flex-col gap-3">
          <input type="hidden" name="orderId" value={orderId} />
          <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
            Reason
            <textarea
              name="reason"
              required
              maxLength={1000}
              rows={4}
              className={fieldClass}
              placeholder="Describe why you are requesting a return"
            />
          </label>
          <button type="submit" className={`${primaryButton} self-start`}>
            Submit return request
          </button>
        </form>
      ) : (
        <p className="mt-4 font-body text-body text-on-surface-variant">
          {returnIneligibilityMessage(eligibility.reason)}
        </p>
      )}
    </section>
  );
}
