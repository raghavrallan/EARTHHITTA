import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  deleteBotanical,
  deleteCraftStep,
  deleteEditorialPage,
} from "@/app/admin/content/actions";
import { withQuery } from "@/app/admin/desk";
import {
  DeskNotice,
  DeskPanel,
  DeskTable,
  EmptyNote,
  deskCell,
  deskHead,
} from "@/app/admin/desk-ui";
import {
  BotanicalForm,
  CraftStepForm,
  EditorialForm,
  type BotanicalRow,
  type CraftStepRow,
  type EditorialRow,
} from "@/components/admin/content-forms";
import { RouteLoading } from "@/components/storefront/route-loading";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { quietButton } from "@/components/ui/forms";
import { requireAdmin } from "@/lib/auth";
import {
  parseContentEditParam,
  parseContentTab,
  type ContentTab,
} from "@/lib/content-cms";
import { createClient } from "@/lib/supabase/server";

const TABS: { id: ContentTab; label: string }[] = [
  { id: "botanicals", label: "Botanicals" },
  { id: "craft", label: "Craft steps" },
  { id: "editorial", label: "Editorial" },
];

export default function AdminContentPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; tab?: string; edit?: string }>;
}) {
  return (
    <Suspense fallback={<RouteLoading label="Content" />}>
      <AdminContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminContent({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; tab?: string; edit?: string }>;
}) {
  await connection();
  await requireAdmin();
  const params = await searchParams;
  const tab = parseContentTab(params.tab);
  const edit = parseContentEditParam(tab, params.edit);
  const restoreStored = Boolean(params.notice);
  const supabase = await createClient();

  return (
    <div className="flex flex-col gap-6">
      <DeskNotice notice={params.notice} />
      <p className="font-body text-body text-on-surface-variant">
        Edit home botanicals, craft steps, and editorial pages. Storefront routes revalidate after
        each save. Anon stays read-only; writes require an admin session.
      </p>

      <nav className="flex flex-wrap gap-2" aria-label="Content sections">
        {TABS.map((item) => {
          const active = item.id === tab;
          return (
            <Link
              key={item.id}
              href={withQuery("/admin/content", { tab: item.id })}
              aria-current={active ? "page" : undefined}
              className={`rounded-[0.125rem] px-3 py-2 font-body text-label-sm uppercase tracking-wider ${
                active
                  ? "bg-primary text-on-primary"
                  : "border border-outline-variant text-primary hover:bg-surface-container"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      {tab === "botanicals" ? (
        <BotanicalsSection
          supabase={supabase}
          edit={edit}
          restoreStored={restoreStored}
        />
      ) : null}
      {tab === "craft" ? (
        <CraftSection supabase={supabase} edit={edit} restoreStored={restoreStored} />
      ) : null}
      {tab === "editorial" ? (
        <EditorialSection supabase={supabase} edit={edit} restoreStored={restoreStored} />
      ) : null}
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

async function BotanicalsSection({
  supabase,
  edit,
  restoreStored,
}: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  edit: "new" | string | null;
  restoreStored: boolean;
}) {
  const { data, error } = await supabase
    .from("botanicals")
    .select("id, origin, name, latin, body, icon, sort_order")
    .order("sort_order");

  if (error) {
    console.error("[admin/content] botanicals list failed");
    throw new Error("Botanicals could not be loaded.");
  }

  const rows = (data ?? []) as BotanicalRow[];
  const editing =
    edit === "new" ? "new" : edit ? (rows.find((row) => row.id === edit) ?? null) : null;

  return (
    <>
      <div className="flex flex-wrap items-center gap-4">
        <Link href={withQuery("/admin/content", { tab: "botanicals", edit: "new" })} className={quietButton}>
          New botanical
        </Link>
      </div>

      {editing === "new" ? (
        <DeskPanel id="content-editor">
          <EditorHeading title="New botanical" closeHref={withQuery("/admin/content", { tab: "botanicals" })} />
          <BotanicalForm key="new" restoreStored={restoreStored} />
        </DeskPanel>
      ) : null}
      {editing && editing !== "new" ? (
        <DeskPanel id="content-editor">
          <EditorHeading
            title={editing.name}
            closeHref={withQuery("/admin/content", { tab: "botanicals" })}
          />
          <BotanicalForm key={editing.id} botanical={editing} restoreStored={restoreStored} />
        </DeskPanel>
      ) : null}

      {rows.length === 0 ? (
        <EmptyNote>No botanicals yet.</EmptyNote>
      ) : (
        <DeskTable className="min-w-[44rem]">
          <thead>
            <tr>
              <th scope="col" className={deskHead}>
                Name
              </th>
              <th scope="col" className={deskHead}>
                Origin
              </th>
              <th scope="col" className={deskHead}>
                Sort
              </th>
              <th scope="col" className={deskHead}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const open = editing !== "new" && editing?.id === row.id;
              return (
                <tr key={row.id} className={open ? "bg-surface-container" : undefined}>
                  <td className={deskCell}>
                    <span className="font-body text-body">{row.name}</span>
                    <span className="mt-1 block font-body text-label-sm italic text-on-surface-variant">
                      {row.latin}
                    </span>
                  </td>
                  <td className={deskCell}>{row.origin}</td>
                  <td className={`${deskCell} tabular-nums`}>{row.sort_order}</td>
                  <td className={deskCell}>
                    <div className="flex flex-wrap items-center gap-3">
                      <Link
                        href={`${withQuery("/admin/content", { tab: "botanicals", edit: row.id })}#content-editor`}
                        className="font-body text-label-sm uppercase tracking-wider text-primary"
                      >
                        {open ? "Editing" : "Edit"}
                      </Link>
                      <form action={deleteBotanical}>
                        <input type="hidden" name="id" value={row.id} />
                        <ConfirmSubmit
                          label="Delete"
                          message={`Delete ${row.name}?`}
                          className={quietButton}
                        />
                      </form>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </DeskTable>
      )}
    </>
  );
}

async function CraftSection({
  supabase,
  edit,
  restoreStored,
}: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  edit: "new" | string | null;
  restoreStored: boolean;
}) {
  const { data, error } = await supabase
    .from("craft_steps")
    .select("id, step_number, title, body, icon, label, sort_order")
    .order("sort_order");

  if (error) {
    console.error("[admin/content] craft list failed");
    throw new Error("Craft steps could not be loaded.");
  }

  const rows = (data ?? []) as CraftStepRow[];
  const editing =
    edit === "new" ? "new" : edit ? (rows.find((row) => row.id === edit) ?? null) : null;

  return (
    <>
      <div className="flex flex-wrap items-center gap-4">
        <Link href={withQuery("/admin/content", { tab: "craft", edit: "new" })} className={quietButton}>
          New craft step
        </Link>
      </div>

      {editing === "new" ? (
        <DeskPanel id="content-editor">
          <EditorHeading title="New craft step" closeHref={withQuery("/admin/content", { tab: "craft" })} />
          <CraftStepForm key="new" restoreStored={restoreStored} />
        </DeskPanel>
      ) : null}
      {editing && editing !== "new" ? (
        <DeskPanel id="content-editor">
          <EditorHeading
            title={editing.title}
            closeHref={withQuery("/admin/content", { tab: "craft" })}
          />
          <CraftStepForm key={editing.id} step={editing} restoreStored={restoreStored} />
        </DeskPanel>
      ) : null}

      {rows.length === 0 ? (
        <EmptyNote>No craft steps yet.</EmptyNote>
      ) : (
        <DeskTable className="min-w-[44rem]">
          <thead>
            <tr>
              <th scope="col" className={deskHead}>
                Step
              </th>
              <th scope="col" className={deskHead}>
                Title
              </th>
              <th scope="col" className={deskHead}>
                Label
              </th>
              <th scope="col" className={deskHead}>
                Sort
              </th>
              <th scope="col" className={deskHead}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const open = editing !== "new" && editing?.id === row.id;
              return (
                <tr key={row.id} className={open ? "bg-surface-container" : undefined}>
                  <td className={`${deskCell} tabular-nums`}>{row.step_number}</td>
                  <td className={deskCell}>{row.title}</td>
                  <td className={deskCell}>{row.label}</td>
                  <td className={`${deskCell} tabular-nums`}>{row.sort_order}</td>
                  <td className={deskCell}>
                    <div className="flex flex-wrap items-center gap-3">
                      <Link
                        href={`${withQuery("/admin/content", { tab: "craft", edit: row.id })}#content-editor`}
                        className="font-body text-label-sm uppercase tracking-wider text-primary"
                      >
                        {open ? "Editing" : "Edit"}
                      </Link>
                      <form action={deleteCraftStep}>
                        <input type="hidden" name="id" value={row.id} />
                        <ConfirmSubmit
                          label="Delete"
                          message={`Delete step ${row.step_number}?`}
                          className={quietButton}
                        />
                      </form>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </DeskTable>
      )}
    </>
  );
}

async function EditorialSection({
  supabase,
  edit,
  restoreStored,
}: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  edit: "new" | string | null;
  restoreStored: boolean;
}) {
  const { data, error } = await supabase
    .from("editorial_pages")
    .select("slug, kicker, title, subtitle, body, image_url, image_alt, extra")
    .order("slug");

  if (error) {
    console.error("[admin/content] editorial list failed");
    throw new Error("Editorial pages could not be loaded.");
  }

  const rows = (data ?? []) as EditorialRow[];
  const editing =
    edit === "new" ? "new" : edit ? (rows.find((row) => row.slug === edit) ?? null) : null;

  return (
    <>
      <div className="flex flex-wrap items-center gap-4">
        <Link href={withQuery("/admin/content", { tab: "editorial", edit: "new" })} className={quietButton}>
          New editorial page
        </Link>
      </div>

      {editing === "new" ? (
        <DeskPanel id="content-editor">
          <EditorHeading title="New editorial page" closeHref={withQuery("/admin/content", { tab: "editorial" })} />
          <EditorialForm key="new" restoreStored={restoreStored} />
        </DeskPanel>
      ) : null}
      {editing && editing !== "new" ? (
        <DeskPanel id="content-editor">
          <EditorHeading
            title={editing.title}
            closeHref={withQuery("/admin/content", { tab: "editorial" })}
          />
          <EditorialForm key={editing.slug} page={editing} restoreStored={restoreStored} />
        </DeskPanel>
      ) : null}

      {rows.length === 0 ? (
        <EmptyNote>No editorial pages yet.</EmptyNote>
      ) : (
        <DeskTable className="min-w-[48rem]">
          <thead>
            <tr>
              <th scope="col" className={deskHead}>
                Slug
              </th>
              <th scope="col" className={deskHead}>
                Title
              </th>
              <th scope="col" className={deskHead}>
                Kicker
              </th>
              <th scope="col" className={deskHead}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const open = editing !== "new" && editing?.slug === row.slug;
              return (
                <tr key={row.slug} className={open ? "bg-surface-container" : undefined}>
                  <td className={`${deskCell} font-body text-label-sm`}>{row.slug}</td>
                  <td className={deskCell}>{row.title}</td>
                  <td className={deskCell}>{row.kicker || "—"}</td>
                  <td className={deskCell}>
                    <div className="flex flex-wrap items-center gap-3">
                      <Link
                        href={`${withQuery("/admin/content", { tab: "editorial", edit: row.slug })}#content-editor`}
                        className="font-body text-label-sm uppercase tracking-wider text-primary"
                      >
                        {open ? "Editing" : "Edit"}
                      </Link>
                      <form action={deleteEditorialPage}>
                        <input type="hidden" name="slug" value={row.slug} />
                        <ConfirmSubmit
                          label="Delete"
                          message={`Delete editorial “${row.slug}”?`}
                          className={quietButton}
                        />
                      </form>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </DeskTable>
      )}
    </>
  );
}
