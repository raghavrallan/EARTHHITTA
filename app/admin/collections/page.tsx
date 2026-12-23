import Link from "next/link";
import { Suspense } from "react";
import { saveCollection } from "@/app/admin/actions";
import { matchesQuery, withQuery } from "@/app/admin/desk";
import { DeskNotice, DeskPanel, DeskTable, deskCell, deskHead, EmptyNote } from "@/app/admin/desk-ui";
import { RouteLoading } from "@/components/storefront/route-loading";
import { fieldClass, primaryButton } from "@/components/ui/forms";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

interface CollectionRow {
  id: string;
  slug: string;
  name: string;
  headline: string | null;
  eyebrow: string;
  description: string;
  image_url: string;
  image_alt: string;
  sort_order: number;
}

export default function AdminCollectionsPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; q?: string; edit?: string }>;
}) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <AdminCollections searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminCollections({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; q?: string; edit?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const query = params.q?.trim() ?? "";
  const supabase = await createClient();
  const { data, error } = await supabase.from("collections").select("*").order("sort_order");
  if (error) {
    throw new Error(error.message);
  }
  const collections = (data ?? []) as CollectionRow[];
  const visible = collections.filter((collection) =>
    matchesQuery(query, [collection.name, collection.slug, collection.headline]),
  );
  const editing = collections.find((collection) => collection.id === params.edit) ?? null;

  return (
    <div className="flex flex-col gap-6">
      <DeskNotice notice={params.notice} />
      {query ? (
        <p className="font-body text-body text-on-surface-variant">
          Matching “{query}”.{" "}
          <Link href="/admin/collections" className="text-primary underline-offset-2 hover:underline">
            Clear
          </Link>
        </p>
      ) : null}
      {editing ? (
        <DeskPanel id="collection-editor">
          <EditorHeading title={`Edit ${editing.name}`} closeHref={withQuery("/admin/collections", { q: query })} />
          <CollectionForm collection={editing} />
        </DeskPanel>
      ) : null}
      {visible.length === 0 ? (
        <EmptyNote>{query ? "No collections match that search." : "No collections yet."}</EmptyNote>
      ) : (
        <DeskTable className="min-w-[36rem]">
          <thead>
            <tr>
              <th scope="col" className={deskHead}>
                Name
              </th>
              <th scope="col" className={deskHead}>
                Headline
              </th>
              <th scope="col" className={deskHead}>
                <span className="sr-only">Edit</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((collection) => {
              const open = editing?.id === collection.id;
              return (
                <tr key={collection.id} className={open ? "bg-surface-container" : undefined}>
                  <td className={deskCell}>{collection.name}</td>
                  <td className={deskCell}>{collection.headline ?? "—"}</td>
                  <td className={deskCell}>
                    <Link
                      href={`${withQuery("/admin/collections", { q: query, edit: collection.id })}#collection-editor`}
                      className="font-body text-label-sm uppercase tracking-wider text-primary"
                    >
                      {open ? "Editing" : "Edit"}
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </DeskTable>
      )}
    </div>
  );
}

function EditorHeading({ title, closeHref }: { title: string; closeHref: string }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="font-display text-headline-sm text-primary">{title}</h2>
      <Link href={closeHref} className="font-body text-label-sm uppercase tracking-wider text-primary">
        Close
      </Link>
    </div>
  );
}

function CollectionForm({ collection }: { collection: CollectionRow }) {
  return (
    <form action={saveCollection} className="grid gap-3">
      <input type="hidden" name="id" value={collection.id} />
      <input name="name" required defaultValue={collection.name} placeholder="Name (nav)" className={fieldClass} />
      <input
        name="headline"
        defaultValue={collection.headline ?? ""}
        placeholder="Page headline (optional)"
        className={fieldClass}
      />
      <input name="slug" required defaultValue={collection.slug} placeholder="slug" className={fieldClass} />
      <input name="eyebrow" required defaultValue={collection.eyebrow} placeholder="Eyebrow" className={fieldClass} />
      <textarea
        name="description"
        required
        defaultValue={collection.description}
        rows={3}
        className={fieldClass}
      />
      <input
        name="imageUrl"
        type="url"
        required
        defaultValue={collection.image_url}
        placeholder="Image URL"
        className={fieldClass}
      />
      <input
        name="imageAlt"
        required
        defaultValue={collection.image_alt}
        placeholder="Image description"
        className={fieldClass}
      />
      <input
        name="sortOrder"
        type="number"
        min={0}
        required
        defaultValue={collection.sort_order}
        className={fieldClass}
      />
      <button className={primaryButton}>Save</button>
    </form>
  );
}
