import { appendOrderRefundNote } from "@/app/admin/orders/actions";
import type { AdminOrderRefundNote } from "@/app/admin/orders/refund-notes";
import { formatOrderDate } from "@/components/account/order-card";
import { fieldClass, primaryButton } from "@/components/ui/forms";
import { formatMoney } from "@/lib/money";

export function OrderRefundNotesLedger({
  orderId,
  notes,
  notice,
}: {
  orderId: string;
  notes: AdminOrderRefundNote[];
  notice?: string;
}) {
  return (
    <section className="border border-outline-variant/80 bg-surface-low p-5 print:hidden">
      <h2 className="font-display text-headline-sm text-primary">Manual refund notes</h2>
      <p className="mt-2 font-body text-body text-on-surface-variant">
        This ledger records manual, out-of-band refunds for desk audit only. Saving a note does not
        trigger an automated Razorpay refund and does not change payment status.
      </p>

      {notice ? (
        <p role="status" className="mt-3 font-body text-body text-primary">
          {notice}
        </p>
      ) : null}

      <form action={appendOrderRefundNote} className="mt-4 flex flex-col gap-3">
        <input type="hidden" name="orderId" value={orderId} />
        <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
          Amount (₹)
          <input
            className={fieldClass}
            name="amount"
            type="text"
            inputMode="decimal"
            placeholder="0.00"
            required
            autoComplete="off"
          />
        </label>
        <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
          Note
          <textarea
            className={`${fieldClass} min-h-24`}
            name="note"
            required
            maxLength={2000}
            placeholder="How the refund was issued (bank transfer, Razorpay dashboard, etc.)"
          />
        </label>
        <button type="submit" className={`${primaryButton} self-start`}>
          Record refund note
        </button>
      </form>

      {notes.length === 0 ? (
        <p className="mt-5 font-body text-body text-on-surface-variant">No refund notes yet.</p>
      ) : (
        <ul className="mt-5 flex flex-col gap-3">
          {notes.map((entry) => (
            <li key={entry.id} className="border-t border-outline-variant/60 pt-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-body text-title text-primary">{formatMoney(entry.amountPaise)}</p>
                <p className="font-body text-label-sm uppercase text-on-surface-variant">
                  {formatOrderDate(entry.createdAt)}
                </p>
              </div>
              <p className="mt-1 whitespace-pre-wrap font-body text-body text-on-surface">{entry.note}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
