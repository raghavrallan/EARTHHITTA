import Link from "next/link";
import { Suspense } from "react";
import { deleteSeo, saveSeo } from "@/app/admin/actions";
import { matchesQuery, withQuery } from "@/app/admin/desk";
import { DeskNotice, DeskPanel, DeskTable, deskCell, deskHead, EmptyNote, IncompleteNote } from "@/app/admin/desk-ui";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { RouteLoading } from "@/components/storefront/route-loading";
import { fieldClass, primaryButton, quietButton } from "@/components/ui/forms";
import { requireAdmin } from "@/lib/auth";
import { DESK_PAGE_SIZE, deskPage, listIsIncomplete, orIlike, pageRange } from "@/lib/desk-helpers";
import { createClient } from "@/lib/supabase/server";

interface SeoEntry {
  path: string;
  title: string;
  description: string;
}

export default function AdminSeoPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; q?: string; edit?: string; page?: string }>;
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
  searchParams: Promise<{ notice?: string; q?: string; edit?: string; page?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const query = params.q?.trim() ?? "";
  const page = deskPage(params.page);
  const { from, to } = pageRange(page);
  const supabase = await createClient();
  let request = supabase.from("seo_entries").select("*", { count: "exact" }).order("path").range(from, to);
  if (query) {
    request = request.or([orIlike("path", query), orIlike("title", query)].join(","));
  }
  const { data, error, count } = await request;
  if (error) {
    throw new Error(error.message);
  }
  const entries = (data ?? []) as SeoEntry[];
  const incomplete = listIsIncomplete(count, entries.length, page);
  const hasMore = (count ?? 0) > page * DESK_PAGE_SIZE;
  const editing = params.edit === "new" ? "new" : entries.find((entry) => entry.path === params.edit) ?? null;
  const editingExact =
    params.edit && params.edit !== "new" && !editing
      ? ((await supabase.from("seo_entries").select("*").eq("path", params.edit).maybeSingle()).data as SeoEntry | null)
      : editing;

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
      {incomplete ? (
        <IncompleteNote
          loaded={entries.length}
          total={count}
          page={page}
          prevHref={page > 1 ? withQuery("/admin/seo", { q: query, page: String(page - 1) }) : undefined}
          nextHref={hasMore ? withQuery("/admin/seo", { q: query, page: String(page + 1) }) : undefined}
        />
      ) : null}
      {editingExact === "new" ? (
        <DeskPanel id="search-editor">
          <EditorHeading title="New path" closeHref={withQuery("/admin/seo", { q: query })} />
          <SeoForm />
        </DeskPanel>
      ) : null}
      {editingExact && editingExact !== "new" ? (
        <DeskPanel id="search-editor">
          <EditorHeading title={editingExact.path} closeHref={withQuery("/admin/seo", { q: query })} />
          <SeoForm entry={editingExact} />
        </DeskPanel>
      ) : null}
      {entries.length === 0 ? (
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
            {entries.map((entry) => {
              const open = editingExact !== "new" && editingExact?.path === entry.path;
              return (
                <tr key={entry.path} className={open ? "bg-surface-container" : undefined}>
                  <td className={deskCell}>{entry.path}</td>
                  <td className={deskCell}>{entry.title}</td>
                  <td className={deskCell}>
                    <Link
                      href={`${withQuery("/admin/seo", { q: query, edit: entry.path, page: page > 1 ? String(page) : undefined })}#search-editor`}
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
    <div className="grid gap-3">
      <form action={saveSeo} className="grid gap-3">
        {entry ? <input type="hidden" name="originalPath" value={entry.path} /> : null}
        <input name="path" required defaultValue={entry?.path} placeholder="/path" className={fieldClass} />
        <input name="title" required defaultValue={entry?.title} placeholder="Title" className={fieldClass} />
        <textarea name="description" required defaultValue={entry?.description} rows={3} placeholder="Description" className={fieldClass} />
        <button className={primaryButton}>Save</button>
      </form>
      {entry ? (
        <form action={deleteSeo}>
          <input type="hidden" name="path" value={entry.path} />
          <ConfirmSubmit
            label="Delete"
            message={`Delete the search entry for ${entry.path}?`}
            className={quietButton}
          />
        </form>
      ) : null}
    </div>
  );
}
