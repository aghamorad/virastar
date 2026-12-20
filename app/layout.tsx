import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import type { ReactNode } from 'react'
import './globals.css'

// The Vazirmatn variable font — one ~109 KB woff2 for every weight, instead of
// nine static weight files. Keeps the deployed app lean.
const vazirmatn = localFont({
  src: '../node_modules/vazirmatn/fonts/webfonts/Vazirmatn[wght].woff2',
  weight: '100 900',
  variable: '--font-vazirmatn',
  display: 'swap',
})
import { ScreenShell } from '@/components/ScreenShell'
import { THEME_STORAGE_KEY } from '@/domain/themes'

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? ''

export const metadata: Metadata = {
  title: {
    default: 'ویراستار — بهتر بنویس، بهتر بگو',
    template: '%s · ویراستار',
  },
  description:
    'ابزار زیبای نوشتن فارسی. بنویس، سبک را انتخاب کن و ویرایش بگیر؛ مثل یک ویراستار حرفه‌ای.',
  applicationName: 'ویراستار',
  manifest: `${base}/manifest.webmanifest`,
  icons: {
    icon: `${base}/icon.svg`,
  },
  appleWebApp: {
    capable: true,
    title: 'ویراستار',
    statusBarStyle: 'default',
  },
}

export const viewport: Viewport = {
  themeColor: '#edf2f1',
  width: 'device-width',
  initialScale: 1,
  // Let the app paint under the notch/home indicator so the CSS safe-area
  // insets can keep the header and bottom bar clear of the hardware chrome.
  viewportFit: 'cover',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning data-scroll-behavior="smooth">
      <body className={`${vazirmatn.variable} min-h-dvh bg-paper font-sans text-ink antialiased`}>
        <script
          // Apply the saved theme before first paint (migrating legacy v2 palette names).
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var raw=localStorage.getItem('${THEME_STORAGE_KEY}');var t=(raw==='dark'||raw==='shabnevis'||raw==='cyber-tehran')?'dark':'light';document.documentElement.setAttribute('data-theme',t);}catch(e){document.documentElement.setAttribute('data-theme','light');}})();`,
          }}
        />
        <ScreenShell>{children}</ScreenShell>
      </body>
    </html>
  )
}
