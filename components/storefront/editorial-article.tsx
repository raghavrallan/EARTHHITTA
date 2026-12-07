import { Photo } from "@/components/storefront/photo";

interface EditorialArticleProps {
  kicker: string;
  title: string;
  subtitle?: string;
  body: string;
  imageUrl?: string | null;
  imageAlt?: string;
}

export function EditorialArticle({
  kicker,
  title,
  subtitle,
  body,
  imageUrl,
  imageAlt = "",
}: EditorialArticleProps) {
  const paragraphs = body.split(/\n\n+/).filter((paragraph) => paragraph.trim().length > 0);

  return (
    <article className="mx-auto flex max-w-3xl flex-col gap-6 px-5 py-8 md:px-10">
      <header>
        <p className="font-body text-label uppercase text-secondary">{kicker}</p>
        <h1 className="mt-2 font-display text-headline-lg text-primary">{title}</h1>
        {subtitle ? <p className="mt-3 font-body text-body-lg text-on-surface-variant">{subtitle}</p> : null}
      </header>
      {imageUrl ? (
        <div className="relative h-80 overflow-hidden rounded-2xl bg-surface-container">
          <Photo src={imageUrl} alt={imageAlt} sizes="768px" />
        </div>
      ) : null}
      <div className="flex flex-col gap-4">
        {paragraphs.map((paragraph) => (
          <p key={paragraph.slice(0, 48)} className="font-body text-body leading-relaxed text-on-surface">
            {paragraph}
          </p>
        ))}
      </div>
    </article>
  );
}
