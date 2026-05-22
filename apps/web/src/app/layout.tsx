import type { Metadata } from 'next';
import { Inter, JetBrains_Mono, Press_Start_2P } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
});

const pressStart2P = Press_Start_2P({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-pixel',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'SheryCraft — Premium Minecraft Network',
    template: '%s | SheryCraft',
  },
  description:
    'SheryCraft — The premium Minecraft gaming network. Join custom modded servers, download our launcher, and play with friends on minecraft.aayushchouhan.in',
  keywords: ['Minecraft', 'SheryCraft', 'modded', 'server', 'network', 'NeoForge', 'launcher'],
  authors: [{ name: 'SheryCraft Team' }],
  openGraph: {
    title: 'SheryCraft — Premium Minecraft Network',
    description: 'Join the SheryCraft Minecraft network. Custom modpacks, premium servers, and a custom launcher.',
    url: 'https://minecraft.aayushchouhan.in',
    siteName: 'SheryCraft',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'SheryCraft — Premium Minecraft Network',
    description: 'Join the SheryCraft Minecraft network.',
  },
  metadataBase: new URL('https://minecraft.aayushchouhan.in'),
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable} ${pressStart2P.variable}`}>
      <body className={`${inter.className} pixel-theme`}>{children}</body>
    </html>
  );
}
