import type { Metadata, Viewport } from 'next';
import {
  Bricolage_Grotesque,
  Noto_Sans_Myanmar,
  Plus_Jakarta_Sans,
} from 'next/font/google';
import { FirebaseProvider } from '@/components/FirebaseProvider';
import './globals.css';

const bricolage = Bricolage_Grotesque({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const notoMyanmar = Noto_Sans_Myanmar({
  subsets: ['myanmar'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-myanmar',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'TableHost — Learn Any Board Game in Under 3 Minutes',
  description:
    'Fast, zero-typing board game companion for cafes. Scan any game box, get a 2-minute setup tailored to your player count, walk through Turn 1, translate foreign cards, and settle rules fast.',
  openGraph: {
    title: 'TableHost — Learn Any Board Game in Under 3 Minutes',
    description:
      'Scan any board game box for a player-count setup checklist, Turn 1 walkthrough, card translation, and instant rules answers.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'TableHost — Learn Any Board Game in Under 3 Minutes',
    description:
      'Scan any board game box for a player-count setup checklist, Turn 1 walkthrough, card translation, and instant rules answers.',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: '#12100E',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${bricolage.variable} ${jakarta.variable} ${notoMyanmar.variable} dark`}
    >
      <body
        suppressHydrationWarning
        className="bg-[#0C0B0A] text-[#F5EFE6] font-sans antialiased selection:bg-[#E5A03E]/30 selection:text-[#F5EFE6]"
      >
        <FirebaseProvider>{children}</FirebaseProvider>
      </body>
    </html>
  );
}
