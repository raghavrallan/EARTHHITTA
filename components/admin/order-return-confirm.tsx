import { canMarkOrderReturned } from "@/app/admin/desk";
import { markOrderReturnedAction } from "@/app/admin/orders/actions";
import { formatOrderDate } from "@/components/account/order-card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { primaryButton } from "@/components/ui/forms";

export function OrderReturnConfirm({
  orderId,
  paymentStatus,
  returnedAt,
  shipmentStatus,
  notice,
}: {
  orderId: string;
  paymentStatus: string;
  returnedAt: string | null;
  shipmentStatus: string | null | undefined;
  notice?: string;
}) {
  const showConfirm = canMarkOrderReturned(
    { payment_status: paymentStatus, returned_at: returnedAt },
    shipmentStatus ? { status: shipmentStatus, awb: null } : null,
  );
  const shipmentAlreadyReturned = (shipmentStatus ?? "").trim() === "returned";

  return (
    <section className="border border-outline-variant/80 bg-surface-low p-5 print:hidden">
      <h2 className="font-display text-headline-sm text-primary">Return & stock</h2>
      <p className="mt-2 font-body text-body text-on-surface-variant">
        Shiprocket RTO can set the shipment to returned without restoring stock. Confirm here to
        restore line quantities once and exclude this order from paid revenue.
      </p>

      {notice ? (
        <p role="status" className="mt-3 font-body text-body text-primary">
          {notice}
        </p>
      ) : null}

      {returnedAt ? (
        <p className="mt-4 font-body text-label-sm uppercase tracking-wider text-secondary">
          Returned · {formatOrderDate(returnedAt)}
        </p>
      ) : null}

      {showConfirm ? (
        <form action={markOrderReturnedAction} className="mt-4 flex flex-col gap-3">
          <input type="hidden" name="orderId" value={orderId} />
          {shipmentAlreadyReturned ? (
            <p className="font-body text-body text-on-surface">
              Shipment is already marked returned (RTO). Confirm to restore stock.
            </p>
          ) : null}
          <ConfirmSubmit
            label="Confirm return & restore stock"
            message="Confirm return and restore stock for this order? This can only restore stock once."
            className={`${primaryButton} self-start`}
          />
        </form>
      ) : null}

      {!returnedAt && !showConfirm ? (
        <p className="mt-4 font-body text-body text-on-surface-variant">
          Return confirmation is available after the order is paid and has a booked, in-transit,
          delivered, or returned shipment.
        </p>
      ) : null}
    </section>
  );
}
