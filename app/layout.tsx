import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'India 3D Cycling Simulator',
  description: 'Virtual cycling with real Indian maps and smart trainer sync',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
