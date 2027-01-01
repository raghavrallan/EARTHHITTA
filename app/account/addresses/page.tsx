import Link from "next/link";
import { Suspense } from "react";
import {
  createCustomerAddress,
  deleteCustomerAddress,
  setDefaultCustomerAddress,
  updateCustomerAddress,
} from "@/app/account/addresses/actions";
import { RouteLoading } from "@/components/storefront/route-loading";
import { Field, primaryButton, quietButton } from "@/components/ui/forms";
import { shownPhone } from "@/lib/account";
import { listCustomerAddressesFromSession, type CustomerAddress } from "@/lib/queries/account";
import {
  addressEditLabel,
  addressRemoveLabel,
  addressSetDefaultLabel,
} from "@/lib/storefront-a11y";

export default function AddressesPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; edit?: string }>;
}) {
  return (
    <Suspense fallback={<RouteLoading label="Addresses" />}>
      <Addresses searchParams={searchParams} />
    </Suspense>
  );
}

/** Layout already verified the session (proxy + session RLS profile) — avoid a second auth.getUser() in this segment. */
async function Addresses({ searchParams }: { searchParams: Promise<{ notice?: string; edit?: string }> }) {
  const { notice, edit } = await searchParams;
  const addresses = await listCustomerAddressesFromSession();
  const editing = edit ? addresses.find((address) => address.id === edit) ?? null : null;

  return (
    <div className="flex flex-col gap-8">
      {notice ? <p className="font-body text-body text-primary">{notice}</p> : null}

      <section className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between gap-4">
          <div>
            <h2 className="font-display text-headline-sm text-primary">Saved addresses</h2>
            <p className="mt-2 max-w-xl font-body text-body text-on-surface-variant">
              Keep delivery details for the next order. Phone numbers need at least 10 digits.
            </p>
          </div>
          <Link href="/account/profile" className="font-body text-body text-primary underline-offset-4 hover:underline">
            Profile
          </Link>
        </div>

        {addresses.length === 0 ? (
          <div className="border border-outline-variant/80 bg-surface-low px-5 py-8">
            <p className="font-display text-headline-sm text-primary">No saved addresses yet</p>
            <p className="mt-2 max-w-md font-body text-body text-on-surface-variant">
              Add a home or studio address below. Checkout can pick a saved address on the next order.
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-4">
            {addresses.map((address) => (
              <li key={address.id} className="border border-outline-variant/80 bg-surface-low p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <div className="flex items-baseline gap-3">
                    <h3 className="font-display text-title text-primary">{address.label}</h3>
                    {address.isDefault ? (
                      <span className="font-body text-label uppercase text-secondary">Default</span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {!address.isDefault ? (
                      <form action={setDefaultCustomerAddress}>
                        <input type="hidden" name="addressId" value={address.id} />
                        <button
                          type="submit"
                          className={quietButton}
                          aria-label={addressSetDefaultLabel(address.label)}
                        >
                          Set default
                        </button>
                      </form>
                    ) : null}
                    <Link
                      href={`/account/addresses?edit=${address.id}`}
                      className={quietButton}
                      aria-label={addressEditLabel(address.label)}
                    >
                      Edit
                    </Link>
                    <form action={deleteCustomerAddress}>
                      <input type="hidden" name="addressId" value={address.id} />
                      <button
                        type="submit"
                        className={quietButton}
                        aria-label={addressRemoveLabel(address.label)}
                      >
                        Remove
                      </button>
                    </form>
                  </div>
                </div>
                <p className="mt-3 font-body text-body text-on-surface">
                  {address.fullName}
                  <br />
                  {address.line1}
                  <br />
                  {address.city}, {address.region} {address.postalCode}
                  <br />
                  {address.country}
                  <br />
                  {shownPhone(address.phone)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="border border-outline-variant/80 bg-surface-low p-5">
        <h2 className="font-display text-headline-sm text-primary">
          {editing ? `Edit ${editing.label}` : "Add an address"}
        </h2>
        <p className="mt-2 font-body text-body text-on-surface-variant">
          {editing
            ? "Save changes to this address. Marking it default clears any other default."
            : "Street, city, region, postal code, and a phone with at least 10 digits."}
        </p>
        <AddressForm key={editing?.id ?? "new"} address={editing} />
        {editing ? (
          <p className="mt-4">
            <Link href="/account/addresses" className="font-body text-body text-primary underline-offset-4 hover:underline">
              Cancel edit
            </Link>
          </p>
        ) : null}
      </section>
    </div>
  );
}

function AddressForm({ address }: { address: CustomerAddress | null }) {
  const action = address ? updateCustomerAddress : createCustomerAddress;

  return (
    <form action={action} className="mt-5 grid gap-4 sm:grid-cols-2">
      {address ? <input type="hidden" name="addressId" value={address.id} /> : null}
      <Field label="Label" name="label" defaultValue={address?.label ?? "Home"} autoComplete="off" />
      <Field
        label="Full name"
        name="fullName"
        defaultValue={address?.fullName ?? ""}
        autoComplete="name"
      />
      <div className="sm:col-span-2">
        <Field
          label="Street address"
          name="line1"
          defaultValue={address?.line1 ?? ""}
          autoComplete="address-line1"
        />
      </div>
      <Field label="City" name="city" defaultValue={address?.city ?? ""} autoComplete="address-level2" />
      <Field label="Region" name="region" defaultValue={address?.region ?? ""} autoComplete="address-level1" />
      <Field
        label="Postal code"
        name="postalCode"
        defaultValue={address?.postalCode ?? ""}
        autoComplete="postal-code"
      />
      <Field
        label="Country"
        name="country"
        defaultValue={address?.country ?? "India"}
        autoComplete="country-name"
      />
      <Field
        label="Phone"
        name="phone"
        type="tel"
        defaultValue={address?.phone ?? ""}
        autoComplete="tel"
      />
      <label className="flex items-center gap-3 self-end font-body text-body text-on-surface sm:col-span-2">
        <input
          type="checkbox"
          name="isDefault"
          value="on"
          defaultChecked={address?.isDefault ?? false}
          className="size-4 border border-outline-variant accent-primary"
        />
        Use as default delivery address
      </label>
      <div className="sm:col-span-2">
        <button type="submit" className={primaryButton}>
          {address ? "Save changes" : "Save address"}
        </button>
      </div>
    </form>
  );
}
