import Link from "next/link";
import { NewsletterForm } from "@/components/storefront/newsletter-form";
import { policyLinks } from "@/lib/navigation";
import type { HomeContent } from "@/lib/types";

interface SiteFooterProps {
  footer: HomeContent["footer"];
}

export function SiteFooter({ footer }: SiteFooterProps) {
  return (
    <footer className="bg-surface-low pt-16 pb-8 text-on-surface">
      <div className="px-5 md:px-10 lg:px-16">
        <div className="mb-12 grid gap-10 border-b border-primary/10 pb-12 md:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-4">
            <span className="font-display text-headline-sm tracking-tight text-primary">EARTHHITTA</span>
            <p className="max-w-sm font-body text-body text-on-surface-variant">{footer.blurb}</p>
            <div>
              <span className="mb-1 block font-body text-label-sm uppercase tracking-widest text-tertiary">
                {footer.originLabel}
              </span>
              <span className="font-body text-body text-on-surface-variant">{footer.origin}</span>
            </div>
          </div>
          {footer.columns.map((column) => (
            <div key={column.title} className="flex flex-col gap-4">
              <h2 className="font-body text-label uppercase tracking-wider text-primary">{column.title}</h2>
              <ul className="flex flex-col gap-2">
                {column.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="font-body text-body text-on-surface-variant hover:text-primary">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div className="flex flex-col gap-4">
            <h2 className="font-body text-label uppercase tracking-wider text-primary">
              {footer.newsletterTitle}
            </h2>
            <p className="font-body text-body text-on-surface-variant">{footer.newsletterBody}</p>
            <NewsletterForm variant="footer" submitLabel="Join" />
            <div>
              <h3 className="mb-2 font-body text-label-sm uppercase tracking-widest text-on-surface-variant">
                Follow The Botanical Journal
              </h3>
              <div className="flex items-center gap-4 text-on-surface-variant">
                <Link href="/journal" className="font-body text-label uppercase tracking-widest hover:text-primary">
                  Journal
                </Link>
              </div>
            </div>
          </div>
        </div>
        <div className="flex flex-col items-center justify-between gap-4 font-body text-label-sm text-on-surface-variant sm:flex-row">
          <p>© 2026 EARTHHITTA Botanical Apothecary. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-4">
            {policyLinks.map((link) => (
              <Link key={link.href} href={link.href} className="hover:text-primary">
                {link.label}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
