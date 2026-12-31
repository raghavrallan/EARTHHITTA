import { Suspense } from "react";
import { AddButton } from "@/components/storefront/add-button";
import { getLiveProductStocks, CACHED_STOCK_PLACEHOLDER } from "@/lib/queries/live-stock";

function stockCaption(stock: number, style: "batch" | "left"): string {
  if (style === "left") {
    return stock <= 0 ? "Out of stock" : `${stock} left in this batch`;
  }
  return stock <= 0 ? "Out of stock" : `${stock} in this batch`;
}

async function LivePurchaseInner({
  productId,
  productName,
  captionStyle,
  showQuantity,
  showCaption,
}: {
  productId: string;
  productName?: string;
  captionStyle: "batch" | "left";
  showQuantity: boolean;
  showCaption: boolean;
}) {
  const stocks = await getLiveProductStocks([productId]);
  const stock = stocks.get(productId) ?? CACHED_STOCK_PLACEHOLDER;
  return (
    <>
      {showCaption ? (
        <p className="font-body text-xs text-on-surface-variant">{stockCaption(stock, captionStyle)}</p>
      ) : null}
      <AddButton
        productId={productId}
        productName={productName}
        stock={stock}
        showQuantity={showQuantity}
      />
    </>
  );
}

function PurchaseFallback({ showQuantity }: { showQuantity: boolean }) {
  return (
    <div className="flex flex-col gap-3" aria-hidden="true">
      <p className="font-body text-xs text-on-surface-variant">&nbsp;</p>
      <div
        className={`rounded-[0.125rem] bg-surface-high ${showQuantity ? "h-14" : "h-10"} w-full animate-pulse`}
      />
    </div>
  );
}

/**
 * Uncached Suspense island: live shelf units + add-to-bag.
 * Catalog content around this may be `"use cache"`; stock must not be.
 */
export function LiveProductPurchase({
  productId,
  productName,
  captionStyle = "batch",
  showQuantity = false,
  showCaption = true,
}: {
  productId: string;
  productName?: string;
  captionStyle?: "batch" | "left";
  showQuantity?: boolean;
  showCaption?: boolean;
}) {
  return (
    <Suspense fallback={<PurchaseFallback showQuantity={showQuantity} />}>
      <LivePurchaseInner
        productId={productId}
        productName={productName}
        captionStyle={captionStyle}
        showQuantity={showQuantity}
        showCaption={showCaption}
      />
    </Suspense>
  );
}
