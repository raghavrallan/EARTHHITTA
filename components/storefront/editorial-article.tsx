import Link from "next/link";
import { Icon } from "@/components/storefront/icon";
import { NewsletterForm } from "@/components/storefront/newsletter-form";
import { Photo } from "@/components/storefront/photo";
import { IMAGE_SIZES } from "@/lib/cwv-config";
import { parseEditorialBody } from "@/lib/editorial";
import { formatMoney } from "@/lib/money";
import type { Product } from "@/lib/types";

export interface EditorialArchivePost {
  slug: string;
  category: string;
  title: string;
  excerpt: string;
  readMinutes: number;
  imageUrl: string | null;
  imageAlt: string;
}

export interface EditorialPullQuote {
  text: string;
  attribution?: string;
}

interface EditorialArticleProps {
  kicker: string;
  title: string;
  subtitle?: string;
  body: string;
  imageUrl?: string | null;
  imageAlt?: string;
  /** Journal article chrome: two-column TOC + aside, archive, newsletter. */
  layout?: "simple" | "journal";
  category?: string;
  pullQuote?: EditorialPullQuote;
  relatedProducts?: Product[];
  archivePosts?: EditorialArchivePost[];
}

const band = "px-5 md:px-10 lg:px-16";
const sectionPad = "py-space-xl";

function TocNav({ headings }: { headings: { id: string; text: string; index: number }[] }) {
  if (headings.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-col gap-3 rounded-[0.125rem] bg-surface-low p-5">
      <p className="border-b border-primary/10 pb-2 font-body text-label uppercase tracking-widest text-primary">
        Contents of this Monograph
      </p>
      <nav aria-label="Article sections" className="flex flex-col gap-2">
        {headings.map((heading) => (
          <a
            key={heading.id}
            href={`#${heading.id}`}
            className="group flex items-center justify-between font-body text-body text-on-surface-variant transition-all hover:translate-x-1 hover:text-primary"
          >
            <span>
              {String(heading.index).padStart(2, "0")}. {heading.text}
            </span>
            <Icon name="arrow_forward" className="text-[14px] opacity-0 transition-opacity group-hover:opacity-100" />
          </a>
        ))}
      </nav>
    </div>
  );
}

function RelatedProducts({ products }: { products: Product[] }) {
  if (products.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-col gap-4 rounded-[0.125rem] bg-surface-container p-5">
      <div className="flex items-center justify-between gap-2 border-b border-primary/10 pb-2">
        <p className="font-body text-label uppercase tracking-wider text-primary">Ritual Apothecary Pairings</p>
        <p className="font-body text-label-sm text-on-surface-variant">From the shop</p>
      </div>
      <ul className="flex flex-col gap-4">
        {products.map((product) => (
          <li key={product.id} className="flex items-center gap-3">
            <Link
              href={`/products/${product.slug}`}
              className="relative h-16 w-16 shrink-0 overflow-hidden rounded-[0.125rem] bg-surface-high"
            >
              <Photo src={product.image} alt={product.imageAlt} sizes={IMAGE_SIZES.journalThumb} />
            </Link>
            <div className="min-w-0 flex-1">
              <p className="truncate font-body text-label-sm uppercase text-tertiary">{product.latin}</p>
              <h3 className="truncate font-display text-[1rem] leading-tight text-primary">
                <Link href={`/products/${product.slug}`} className="hover:text-tertiary">
                  {product.name}
                </Link>
              </h3>
              <div className="mt-1 flex items-center justify-between gap-2">
                <p className="font-body text-body tabular-nums text-on-surface">{formatMoney(product.priceCents)}</p>
                <Link
                  href={`/products/${product.slug}`}
                  className="shrink-0 rounded-[0.125rem] bg-primary px-2.5 py-1 font-body text-label-sm uppercase tracking-[0.05em] text-on-primary transition-opacity hover:opacity-90"
                >
                  View
                </Link>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ArchiveStrip({ posts }: { posts: EditorialArchivePost[] }) {
  if (posts.length === 0) {
    return null;
  }
  return (
    <section className={`border-t border-primary/10 bg-surface-low ${band} ${sectionPad}`}>
      <div className="mx-auto flex max-w-6xl flex-col gap-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="font-body text-label-sm uppercase tracking-widest text-tertiary">Further Reading</p>
            <h2 className="font-display text-headline-lg text-primary">The Botanical Archive</h2>
          </div>
          <Link
            href="/journal"
            className="flex items-center gap-1 font-body text-label uppercase tracking-wider text-primary hover:text-tertiary"
          >
            Explore All Folios
            <Icon name="arrow_forward" className="text-[16px]" />
          </Link>
        </div>
        <div className="grid gap-8 md:grid-cols-3">
          {posts.map((post) => (
            <Link key={post.slug} href={`/journal/${post.slug}`} className="group flex flex-col gap-3">
              <div className="relative aspect-[4/3] overflow-hidden rounded-[0.125rem] bg-surface-container">
                {post.imageUrl ? (
                  <Photo
                    src={post.imageUrl}
                    alt={post.imageAlt}
                    className="object-cover transition duration-500 group-hover:scale-105"
                    sizes={IMAGE_SIZES.collectionStrip}
                  />
                ) : null}
                <span className="absolute top-3 left-3 rounded-[0.125rem] bg-surface/90 px-2.5 py-1 font-body text-label-sm uppercase tracking-wider text-primary backdrop-blur-sm">
                  {post.category}
                </span>
              </div>
              <p className="font-body text-label-sm text-on-surface-variant">{post.readMinutes} Min Read</p>
              <h3 className="font-display text-headline-sm text-primary transition-colors group-hover:text-tertiary">
                {post.title}
              </h3>
              <p className="line-clamp-2 font-body text-body text-on-surface-variant">{post.excerpt}</p>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

function LettersFromNature() {
  return (
    <section className={`border-t border-primary/10 bg-surface ${band} ${sectionPad}`}>
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 text-center">
        <Icon name="local_florist" className="text-[32px] text-primary" />
        <h2 className="font-display text-headline-lg text-primary">Letters from Nature</h2>
        <p className="max-w-md font-body text-body text-on-surface-variant">
          Twice each lunar cycle, we share unhurried botanical treatises, wild harvest dispatches from the Western
          Ghats, and seasonal dinacharya guidance.
        </p>
        <NewsletterForm variant="banner" submitLabel="Subscribe" />
        <p className="font-body text-label-sm text-on-surface-variant/70">
          Discretion preserved. Unsubscribe at any time.
        </p>
      </div>
    </section>
  );
}

function SimpleArticle({
  kicker,
  title,
  subtitle,
  body,
  imageUrl,
  imageAlt = "",
}: Omit<EditorialArticleProps, "layout" | "pullQuote" | "relatedProducts" | "archivePosts" | "category">) {
  const { blocks } = parseEditorialBody(body);

  return (
    <article className="mx-auto flex max-w-3xl flex-col gap-6 px-5 py-8 md:px-10">
      <header>
        <p className="font-body text-label uppercase text-secondary">{kicker}</p>
        <h1 className="mt-2 font-display text-headline-lg text-primary">{title}</h1>
        {subtitle ? <p className="mt-3 font-body text-body-lg text-on-surface-variant">{subtitle}</p> : null}
      </header>
      {imageUrl ? (
        <div className="relative h-80 overflow-hidden rounded-2xl bg-surface-container">
          <Photo src={imageUrl} alt={imageAlt} sizes={IMAGE_SIZES.journalFigure} />
        </div>
      ) : null}
      <div className="flex flex-col gap-4">
        {blocks.map((block) =>
          block.type === "heading" ? (
            <h2
              key={block.id}
              id={block.id}
              className={
                block.level === 2
                  ? "scroll-mt-28 font-display text-headline-md text-primary"
                  : "scroll-mt-28 font-display text-headline-sm text-primary"
              }
            >
              {block.text}
            </h2>
          ) : (
            <p key={block.text.slice(0, 48)} className="font-body text-body leading-relaxed text-on-surface">
              {block.text}
            </p>
          ),
        )}
      </div>
    </article>
  );
}

function JournalArticle({
  kicker,
  title,
  subtitle,
  body,
  imageUrl,
  imageAlt = "",
  category,
  pullQuote,
  relatedProducts = [],
  archivePosts = [],
}: EditorialArticleProps) {
  const { blocks, headings } = parseEditorialBody(body);
  const paragraphIndexes = blocks
    .map((block, index) => (block.type === "paragraph" ? index : -1))
    .filter((index) => index >= 0);
  const quoteAfter =
    paragraphIndexes.length >= 2 ? paragraphIndexes[0] : paragraphIndexes.length === 1 ? paragraphIndexes[0] : -1;

  return (
    <div className="bg-surface">
      <nav className={`border-b border-primary/10 bg-surface ${band} py-4`} aria-label="Breadcrumb">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 font-body text-label-sm text-on-surface-variant">
          <Link href="/journal" className="hover:text-primary">
            The Journal
          </Link>
          {category ? (
            <>
              <span aria-hidden="true">/</span>
              <span>{category}</span>
            </>
          ) : null}
          <span aria-hidden="true">/</span>
          <span className="text-primary">{title}</span>
        </div>
      </nav>

      <header className={`${band} pt-12 pb-8`}>
        <div className="mx-auto max-w-6xl">
          <p className="font-body text-label uppercase tracking-widest text-secondary">{kicker}</p>
          <h1 className="mt-3 max-w-4xl font-display text-[2.4rem] leading-[1.08] tracking-[-0.025em] text-primary sm:text-display">
            {title}
          </h1>
          {subtitle ? (
            <p className="mt-4 max-w-3xl font-body text-body-lg leading-relaxed text-on-surface-variant">{subtitle}</p>
          ) : null}
        </div>
      </header>

      {imageUrl ? (
        <div className={`${band} pb-8`}>
          <div className="relative mx-auto aspect-[16/9] max-w-6xl overflow-hidden rounded-[0.125rem] bg-surface-container md:aspect-[21/9]">
            <Photo src={imageUrl} alt={imageAlt} sizes={IMAGE_SIZES.journalHero} preload />
          </div>
        </div>
      ) : null}

      <div className={`${band} ${sectionPad}`}>
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-start gap-10 lg:grid-cols-12">
          <article className="flex flex-col gap-6 text-on-surface lg:col-span-8">
            {blocks.map((block, index) => (
              <div key={block.type === "heading" ? block.id : `${index}-${block.text.slice(0, 24)}`}>
                {block.type === "heading" ? (
                  <h2
                    id={block.id}
                    className={
                      block.level === 2
                        ? "scroll-mt-28 font-display text-headline-md text-primary"
                        : "scroll-mt-28 font-display text-headline-sm text-primary"
                    }
                  >
                    {block.text}
                  </h2>
                ) : (
                  <p className="font-body text-body-lg leading-[1.85] text-on-surface-variant">{block.text}</p>
                )}
                {pullQuote && index === quoteAfter ? (
                  <blockquote className="relative my-8 overflow-hidden border-l-2 border-primary bg-surface-low p-6 md:p-8">
                    <Icon
                      name="format_quote"
                      className="pointer-events-none absolute right-4 -bottom-6 select-none text-[140px] text-primary/5"
                    />
                    <p className="relative font-display text-headline-md italic leading-snug text-primary">
                      “{pullQuote.text}”
                    </p>
                    {pullQuote.attribution ? (
                      <footer className="relative mt-3 font-body text-label text-on-surface-variant">
                        — {pullQuote.attribution}
                      </footer>
                    ) : null}
                  </blockquote>
                ) : null}
              </div>
            ))}
          </article>

          <aside className="flex flex-col gap-6 lg:sticky lg:top-28 lg:col-span-4">
            <TocNav headings={headings} />
            <RelatedProducts products={relatedProducts} />
          </aside>
        </div>
      </div>

      <ArchiveStrip posts={archivePosts} />
      <LettersFromNature />
    </div>
  );
}

export function EditorialArticle(props: EditorialArticleProps) {
  if (props.layout === "journal") {
    return <JournalArticle {...props} />;
  }
  return <SimpleArticle {...props} />;
}
