import Link from "next/link";
import { Suspense } from "react";
import { saveJournal } from "@/app/admin/actions";
import { matchesQuery, withQuery } from "@/app/admin/desk";
import { DeskNotice, DeskPanel, DeskTable, deskCell, deskHead, EmptyNote } from "@/app/admin/desk-ui";
import { RouteLoading } from "@/components/storefront/route-loading";
import { fieldClass, primaryButton, quietButton } from "@/components/ui/forms";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

interface Essay {
  id: string;
  slug: string;
  category: string;
  title: string;
  author: string | null;
  excerpt: string;
  body: string;
  read_minutes: number;
  image_url: string;
  image_alt: string;
  published: boolean;
}

export default function AdminJournalPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; q?: string; edit?: string }>;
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
  searchParams: Promise<{ notice?: string; q?: string; edit?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const query = params.q?.trim() ?? "";
  const supabase = await createClient();
  const { data, error } = await supabase.from("journal_posts").select("*").order("created_at", { ascending: false });
  if (error) {
    throw new Error(error.message);
  }
  const posts = (data ?? []) as Essay[];
  const visible = posts.filter((post) => matchesQuery(query, [post.title, post.slug, post.author]));
  const editing = params.edit === "new" ? "new" : posts.find((post) => post.id === params.edit) ?? null;

  return (
    <div className="flex flex-col gap-6">
      <DeskNotice notice={params.notice} />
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
      {editing === "new" ? (
        <DeskPanel id="essay-editor">
          <EditorHeading title="New essay" closeHref={withQuery("/admin/journal", { q: query })} />
          <EssayForm />
        </DeskPanel>
      ) : null}
      {editing && editing !== "new" ? (
        <DeskPanel id="essay-editor">
          <EditorHeading title={`Edit ${editing.title}`} closeHref={withQuery("/admin/journal", { q: query })} />
          <EssayForm post={editing} />
        </DeskPanel>
      ) : null}
      {visible.length === 0 ? (
        <EmptyNote>{query ? "No essays match that search." : "No essays yet."}</EmptyNote>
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
            {visible.map((post) => {
              const open = editing !== "new" && editing?.id === post.id;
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

function EssayForm({ post }: { post?: Essay }) {
  return (
    <form action={saveJournal} className="grid gap-3">
      {post ? <input type="hidden" name="id" value={post.id} /> : null}
      <input name="title" required defaultValue={post?.title} placeholder="Title" className={fieldClass} />
      <input name="slug" required defaultValue={post?.slug} placeholder="slug" className={fieldClass} />
      <input name="author" defaultValue={post?.author ?? ""} placeholder="Author (optional)" className={fieldClass} />
      <input name="category" required defaultValue={post?.category} placeholder="Category" className={fieldClass} />
      <input name="readMinutes" type="number" min={1} required defaultValue={post?.read_minutes ?? 4} className={fieldClass} />
      <textarea name="excerpt" required defaultValue={post?.excerpt} rows={2} className={fieldClass} />
      <textarea name="body" required defaultValue={post?.body} rows={8} className={fieldClass} />
      <input name="imageUrl" type="url" required defaultValue={post?.image_url} placeholder="Image URL" className={fieldClass} />
      <input name="imageAlt" required defaultValue={post?.image_alt} placeholder="Image description" className={fieldClass} />
      <label className="flex items-center gap-2 font-body text-body">
        <input type="checkbox" name="published" defaultChecked={post?.published ?? false} />
        Published
      </label>
      <button className={primaryButton}>Save</button>
    </form>
  );
}
