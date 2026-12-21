import '@fontsource-variable/source-sans-3/index.css';
import '@fontsource-variable/source-serif-4/index.css';
import 'katex/dist/katex.min.css';
import './style.css';
export const metadata = {
  title: 'Hierophant',
  description: 'A private workspace for conversation and discovery',
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // Dark Reader sets theme attributes directly on html before hydration.
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
