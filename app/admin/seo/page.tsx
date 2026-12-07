import Link from "next/link";
import { Suspense } from "react";
import { saveSeo } from "@/app/admin/actions";
import { matchesQuery, withQuery } from "@/app/admin/desk";
import { DeskNotice, DeskPanel, DeskTable, deskCell, deskHead, EmptyNote } from "@/app/admin/desk-ui";
import { RouteLoading } from "@/components/storefront/route-loading";
import { fieldClass, primaryButton, quietButton } from "@/components/ui/forms";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

interface SeoEntry {
  path: string;
  title: string;
  description: string;
}

export default function AdminSeoPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; q?: string; edit?: string }>;
}) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <AdminSeo searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminSeo({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; q?: string; edit?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const query = params.q?.trim() ?? "";
  const supabase = await createClient();
  const { data, error } = await supabase.from("seo_entries").select("*").order("path");
  if (error) {
    throw new Error(error.message);
  }
  const entries = (data ?? []) as SeoEntry[];
  const visible = entries.filter((entry) => matchesQuery(query, [entry.path, entry.title]));
  const editing = params.edit === "new" ? "new" : entries.find((entry) => entry.path === params.edit) ?? null;

  return (
    <div className="flex flex-col gap-6">
      <DeskNotice notice={params.notice} />
      <div className="flex flex-wrap items-center gap-4">
        <Link href={withQuery("/admin/seo", { q: query, edit: "new" })} className={quietButton}>
          New path
        </Link>
        {query ? (
          <p className="font-body text-body text-on-surface-variant">
            Matching “{query}”.{" "}
            <Link href="/admin/seo" className="text-primary underline-offset-2 hover:underline">
              Clear
            </Link>
          </p>
        ) : null}
      </div>
      {editing === "new" ? (
        <DeskPanel id="search-editor">
          <EditorHeading title="New path" closeHref={withQuery("/admin/seo", { q: query })} />
          <SeoForm />
        </DeskPanel>
      ) : null}
      {editing && editing !== "new" ? (
        <DeskPanel id="search-editor">
          <EditorHeading title={editing.path} closeHref={withQuery("/admin/seo", { q: query })} />
          <SeoForm entry={editing} />
        </DeskPanel>
      ) : null}
      {visible.length === 0 ? (
        <EmptyNote>{query ? "No paths match that search." : "No search entries yet."}</EmptyNote>
      ) : (
        <DeskTable className="min-w-[36rem]">
          <thead>
            <tr>
              <th scope="col" className={deskHead}>Path</th>
              <th scope="col" className={deskHead}>Title</th>
              <th scope="col" className={deskHead}>
                <span className="sr-only">Edit</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((entry) => {
              const open = editing !== "new" && editing?.path === entry.path;
              return (
                <tr key={entry.path} className={open ? "bg-surface-container" : undefined}>
                  <td className={deskCell}>{entry.path}</td>
                  <td className={deskCell}>{entry.title}</td>
                  <td className={deskCell}>
                    <Link
                      href={`${withQuery("/admin/seo", { q: query, edit: entry.path })}#search-editor`}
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

function SeoForm({ entry }: { entry?: SeoEntry }) {
  return (
    <form action={saveSeo} className="grid gap-3">
      <input name="path" required defaultValue={entry?.path} placeholder="/path" className={fieldClass} />
      <input name="title" required defaultValue={entry?.title} placeholder="Title" className={fieldClass} />
      <textarea name="description" required defaultValue={entry?.description} rows={3} placeholder="Description" className={fieldClass} />
      <button className={primaryButton}>Save</button>
    </form>
  );
}
