import type { Metadata } from 'next';
import { Manrope, Playfair_Display } from 'next/font/google';
import './globals.css';

const manrope = Manrope({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-manrope',
  display: 'swap',
});

const playfair = Playfair_Display({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-playfair',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'EARTHHITTA — Botanical Apothecary & Ayurvedic Rituals',
  description:
    'Handcrafted Ayurvedic botanical apothecary offering small-batch herbal teas, traditional face oils, ubtans, and hair & lip rituals.',
  openGraph: {
    title: 'EARTHHITTA — Botanical Apothecary & Ayurvedic Rituals',
    description:
      'Handcrafted Ayurvedic botanical apothecary offering small-batch herbal teas, traditional face oils, ubtans, and hair & lip rituals.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'EARTHHITTA — Botanical Apothecary & Ayurvedic Rituals',
    description:
      'Handcrafted Ayurvedic botanical apothecary offering small-batch herbal teas, traditional face oils, ubtans, and hair & lip rituals.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${manrope.variable} ${playfair.variable}`}>
      <body
        suppressHydrationWarning
        className="bg-surface text-on-surface font-sans antialiased selection:bg-primary selection:text-on-primary"
      >
        {children}
      </body>
    </html>
  );
}
