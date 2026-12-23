import Link from "next/link";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { withQuery } from "@/app/admin/desk";
import { DeskNotice, DeskPanel, DeskTable, deskCell, deskHead, EmptyNote, IncompleteNote } from "@/app/admin/desk-ui";
import { ClearDeskDraft } from "@/components/admin/clear-desk-draft";
import { EssayForm, type EssayFormDraft, type EssayRow } from "@/components/admin/essay-form";
import { RouteLoading } from "@/components/storefront/route-loading";
import { quietButton } from "@/components/ui/forms";
import { requireAdmin } from "@/lib/auth";
import {
  DESK_PAGE_SIZE,
  deskPage,
  draftMatchesEdit,
  JOURNAL_DRAFT_COOKIE,
  listIsIncomplete,
  orIlike,
  pageRange,
} from "@/lib/desk-helpers";
import { createClient } from "@/lib/supabase/server";

type Essay = EssayRow;
type EssayDraft = EssayFormDraft;

export default function AdminJournalPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; q?: string; edit?: string; page?: string }>;
}) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <AdminJournal searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminJournal({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; q?: string; edit?: string; page?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const query = params.q?.trim() ?? "";
  const page = deskPage(params.page);
  const { from, to } = pageRange(page);
  const jar = await cookies();
  const draftCookie = params.notice ? jar.get(JOURNAL_DRAFT_COOKIE)?.value : undefined;
  let rawDraft: EssayDraft | null = null;
  if (draftCookie) {
    try {
      rawDraft = JSON.parse(draftCookie) as EssayDraft;
    } catch {
      rawDraft = null;
    }
  }

  const supabase = await createClient();
  let request = supabase
    .from("journal_posts")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);
  if (query) {
    request = request.or([orIlike("title", query), orIlike("slug", query), orIlike("author", query)].join(","));
  }
  const { data, error, count } = await request;
  if (error) {
    throw new Error(error.message);
  }
  const posts = (data ?? []) as Essay[];
  const incomplete = listIsIncomplete(count, posts.length, page);
  const editing = params.edit === "new" ? "new" : posts.find((post) => post.id === params.edit) ?? null;
  const editingExact =
    params.edit && params.edit !== "new" && !editing
      ? ((await supabase.from("journal_posts").select("*").eq("id", params.edit).maybeSingle()).data as Essay | null)
      : editing;
  const editKey = params.edit?.trim() ?? "";
  const draft =
    rawDraft && editKey && draftMatchesEdit(rawDraft.id, editKey) ? rawDraft : null;

  return (
    <div className="flex flex-col gap-6">
      <DeskNotice notice={params.notice} />
      {draft ? <ClearDeskDraft kind="journal" /> : null}
      <div className="flex flex-wrap items-center gap-4">
        <Link href={withQuery("/admin/journal", { q: query, edit: "new" })} className={quietButton}>
          New essay
        </Link>
        {query ? (
          <p className="font-body text-body text-on-surface-variant">
            Matching “{query}”.{" "}
            <Link href="/admin/journal" className="text-primary underline-offset-2 hover:underline">
              Clear
            </Link>
          </p>
        ) : null}
      </div>
      {incomplete ? (
        <IncompleteNote
          loaded={posts.length}
          total={count}
          page={page}
          prevHref={page > 1 ? withQuery("/admin/journal", { q: query, page: String(page - 1) }) : undefined}
          nextHref={
            (count ?? 0) > page * DESK_PAGE_SIZE ? withQuery("/admin/journal", { q: query, page: String(page + 1) }) : undefined
          }
        />
      ) : null}
      {editingExact === "new" ? (
        <DeskPanel id="essay-editor">
          <EditorHeading title="New essay" closeHref={withQuery("/admin/journal", { q: query })} />
          <EssayForm draft={draft} restoreStored={Boolean(params.notice)} />
        </DeskPanel>
      ) : null}
      {editingExact && editingExact !== "new" ? (
        <DeskPanel id="essay-editor">
          <EditorHeading title={`Edit ${editingExact.title}`} closeHref={withQuery("/admin/journal", { q: query })} />
          <EssayForm post={editingExact} draft={draft} restoreStored={Boolean(params.notice)} />
        </DeskPanel>
      ) : null}
      {posts.length === 0 ? (
        <EmptyNote>{query ? "No essays match that search. A filter or search is active." : "No essays yet."}</EmptyNote>
      ) : (
        <DeskTable className="min-w-[32rem]">
          <thead>
            <tr>
              <th scope="col" className={deskHead}>Title</th>
              <th scope="col" className={deskHead}>Author</th>
              <th scope="col" className={deskHead}>Published</th>
              <th scope="col" className={deskHead}>
                <span className="sr-only">Edit</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {posts.map((post) => {
              const open = editingExact !== "new" && editingExact?.id === post.id;
              return (
                <tr key={post.id} className={open ? "bg-surface-container" : undefined}>
                  <td className={deskCell}>{post.title}</td>
                  <td className={deskCell}>{post.author ?? "—"}</td>
                  <td className={deskCell}>{post.published ? "Published" : "Draft"}</td>
                  <td className={deskCell}>
                    <Link
                      href={`${withQuery("/admin/journal", { q: query, edit: post.id })}#essay-editor`}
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

