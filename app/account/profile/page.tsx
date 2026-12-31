import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { changePassword, updateName } from "@/app/account/actions";
import { signOut } from "@/app/auth/actions";
import { OrderCard } from "@/components/account/order-card";
import { Photo } from "@/components/storefront/photo";
import { IMAGE_SIZES } from "@/lib/cwv-config";
import { RouteLoading } from "@/components/storefront/route-loading";
import { Field, primaryButton, quietButton } from "@/components/ui/forms";
import { keptFormulations, latestDeliveryOrder, shownPhone } from "@/lib/account";
import { getOwnProfileFromSession } from "@/lib/auth";
import { formatMoney } from "@/lib/money";
import { loginPath } from "@/lib/navigation";
import {
  listAccountOrdersFromSession,
  listAccountReviewsFromSession,
  orderFigures,
} from "@/lib/queries/account";
import { getCartFromSession } from "@/lib/queries/commerce";

export default function ProfilePage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  return (
    <Suspense fallback={<RouteLoading label="Profile" />}>
      <Profile searchParams={searchParams} />
    </Suspense>
  );
}

/**
 * Layout already verified the session (proxy + session RLS profile). Read profile/cart/orders via session RLS
 * so this page segment does not call auth.getUser() again.
 */
async function Profile({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const profile = await getOwnProfileFromSession();
  if (!profile) {
    redirect(loginPath("/account/profile"));
  }
  const { notice } = await searchParams;
  const [orders, reviews, bag] = await Promise.all([
    listAccountOrdersFromSession(),
    listAccountReviewsFromSession(),
    getCartFromSession(),
  ]);
  const figures = orderFigures(orders);
  const latest = latestDeliveryOrder(orders);
  const formulations = keptFormulations(orders);

  return (
    <div className="flex flex-col gap-8">
      {notice ? <p className="font-body text-body text-primary">{notice}</p> : null}
      <dl className="grid grid-cols-2 border border-outline-variant/80 bg-surface-low sm:grid-cols-4">
        <div className="border-r border-b border-outline-variant/80 px-4 py-5 sm:border-b-0">
          <dt className="font-body text-label uppercase text-secondary">Orders</dt>
          <dd className="mt-2 font-display text-headline-md text-primary">{figures.count}</dd>
        </div>
        <div className="border-b border-outline-variant/80 px-4 py-5 sm:border-r sm:border-b-0">
          <dt className="font-body text-label uppercase text-secondary">Open</dt>
          <dd className="mt-2 font-display text-headline-md text-primary">{figures.open}</dd>
        </div>
        <div className="border-r border-outline-variant/80 px-4 py-5">
          <dt className="font-body text-label uppercase text-secondary">Spent</dt>
          <dd className="mt-2 font-display text-headline-md text-primary">{formatMoney(figures.spentCents)}</dd>
        </div>
        <div className="px-4 py-5">
          <dt className="font-body text-label uppercase text-secondary">In the bag</dt>
          <dd className="mt-2 font-display text-headline-md text-primary">{bag.quote.itemCount}</dd>
        </div>
      </dl>

      <div className="grid gap-8 lg:grid-cols-2">
        <section className="border border-outline-variant/80 bg-surface-low p-5">
            <h2 className="font-display text-headline-sm text-primary">Sign-in</h2>
            <p className="mt-2 font-body text-body text-on-surface-variant">
              {profile.email} stays with this account. The name is printed on the next order.
            </p>
            <form action={updateName} className="mt-5 flex flex-col gap-4">
              <Field label="Name" name="fullName" defaultValue={profile.full_name} />
              <button className={`${primaryButton} w-fit`}>Save name</button>
            </form>
            <form action={changePassword} className="mt-6 flex flex-col gap-4 border-t border-outline-variant/80 pt-6">
              <p className="font-body text-body normal-case tracking-normal text-on-surface-variant">
                The current password is required. Being signed in is not enough to replace it.
              </p>
              <Field label="Current password" name="currentPassword" type="password" autoComplete="current-password" />
              <Field label="New password" name="password" type="password" autoComplete="new-password" />
              <Field label="Confirm new password" name="confirmPassword" type="password" autoComplete="new-password" />
              <button className={`${primaryButton} w-fit`}>Change password</button>
            </form>
            <form action={signOut} className="mt-6">
              <button className={quietButton}>Sign out</button>
            </form>
        </section>

        <div className="flex flex-col gap-6">
          <section className="border border-outline-variant/80 bg-surface-low p-5">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="font-display text-headline-sm text-primary">Delivery</h2>
              <Link
                href="/account/addresses"
                className="font-body text-body text-primary underline-offset-4 hover:underline"
              >
                Saved addresses
              </Link>
            </div>
            {latest ? (
              <p className="mt-3 font-body text-body text-on-surface">
                {latest.fullName}
                <br />
                {latest.line1}
                <br />
                {latest.city}, {latest.region} {latest.postalCode}
                <br />
                {latest.country}
                <br />
                {shownPhone(latest.phone)}
              </p>
            ) : (
              <p className="mt-3 font-body text-body text-on-surface-variant">
                Save addresses for checkout, or an address is kept when you place an order.
              </p>
            )}
          </section>

          <section className="border border-outline-variant/80 bg-surface-low p-5">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="font-display text-headline-sm text-primary">Bag</h2>
              <Link href="/cart" className="font-body text-body text-primary underline-offset-4 hover:underline">
                Open
              </Link>
            </div>
            {bag.lines.length === 0 ? (
              <p className="mt-3 font-body text-body text-on-surface-variant">The bag is empty.</p>
            ) : (
              <ul className="mt-4 flex flex-col gap-3">
                {bag.lines.map((line) => (
                  <li key={line.id} className="grid grid-cols-[56px_1fr] gap-3">
                    <div className="relative h-14 overflow-hidden bg-surface-container">
                      <Photo src={line.image} alt={line.imageAlt} sizes={IMAGE_SIZES.profileThumb} />
                    </div>
                    <div>
                      <Link href={`/products/${line.slug}`} className="font-body text-body text-primary">
                        {line.name}
                      </Link>
                      <p className="font-body text-body text-on-surface-variant">
                        × {line.quantity} · {formatMoney(line.priceCents * line.quantity)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {bag.lines.length > 0 ? (
              <p className="mt-4 font-body text-title text-primary">{formatMoney(bag.quote.totalCents)}</p>
            ) : null}
          </section>

          <section className="border border-outline-variant/80 bg-surface-low p-5">
            <h2 className="font-display text-headline-sm text-primary">Reviews</h2>
            {reviews.length === 0 ? (
              <p className="mt-3 font-body text-body text-on-surface-variant">
                A review can be written after a formulation arrives.
              </p>
            ) : (
              <ul className="mt-4 flex flex-col gap-4">
                {reviews.map((review) => (
                  <li key={review.id}>
                    <p className="font-body text-label uppercase text-secondary">{review.rating} of 5</p>
                    {review.productSlug ? (
                      <Link href={`/products/${review.productSlug}`} className="font-body text-body text-primary">
                        {review.productName}
                      </Link>
                    ) : (
                      <p className="font-body text-body text-primary">{review.productName}</p>
                    )}
                    <p className="mt-1 font-body text-body text-on-surface">{review.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {formulations.length > 0 ? (
        <section className="flex flex-col gap-4">
          <h2 className="font-display text-headline-sm text-primary">Formulations</h2>
          <ul className={formulations.length > 1 ? "grid gap-4 lg:grid-cols-2" : "flex flex-col"}>
            {formulations.map((item) => (
              <li
                key={item.slug ?? item.name}
                className={
                  formulations.length === 1
                    ? "grid overflow-hidden border border-outline-variant/80 bg-surface-low md:grid-cols-2"
                    : "grid grid-cols-[112px_1fr] gap-4 border border-outline-variant/80 bg-surface-low p-4 sm:grid-cols-[160px_1fr]"
                }
              >
                <div
                  className={
                    formulations.length === 1
                      ? "relative h-64 overflow-hidden bg-surface-container md:h-full md:min-h-72"
                      : "relative h-28 overflow-hidden bg-surface-container sm:h-40"
                  }
                >
                  {item.image ? (
                    <Photo
                      src={item.image}
                      alt={item.imageAlt ?? item.name}
                      sizes={
                        formulations.length === 1
                          ? IMAGE_SIZES.mediaForty
                          : IMAGE_SIZES.profileFormulationThumb
                      }
                      preload={formulations.length === 1}
                    />
                  ) : null}
                </div>
                <div className={formulations.length === 1 ? "flex min-w-0 flex-col justify-center gap-3 p-6" : "flex min-w-0 flex-col gap-2"}>
                  {item.slug ? (
                    <Link href={`/products/${item.slug}`} className="font-display text-headline-sm text-primary">
                      {item.name}
                    </Link>
                  ) : (
                    <p className="font-display text-headline-sm text-primary">{item.name}</p>
                  )}
                  {item.summary ? <p className="font-body text-body text-on-surface">{item.summary}</p> : null}
                  <p className="mt-auto font-body text-body text-on-surface-variant">{formatMoney(item.unitPriceCents)}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="font-display text-headline-sm text-primary">Orders</h2>
          {orders.length > 0 ? (
            <Link href="/account/orders" className="font-body text-body text-primary underline-offset-4 hover:underline">
              All orders
            </Link>
          ) : (
            <Link href="/shop" className="font-body text-body text-primary underline-offset-4 hover:underline">
              Shop
            </Link>
          )}
        </div>
        {orders.length === 0 ? (
          <p className="font-body text-body text-on-surface-variant">No orders yet.</p>
        ) : (
          <div className="flex flex-col gap-4">
            {orders.map((order) => (
              <OrderCard key={order.id} order={order} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
