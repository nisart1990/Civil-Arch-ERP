import type { Metadata } from 'next';
import { AuthProvider } from '@/lib/api';
import './globals.css';

export const metadata: Metadata = {
  title: 'CivilArch ERP — Civil & Architecture Company Management System',
  description: 'Multi-tenant enterprise platform for civil engineering, architecture, BOQ, BIM, site operations, and finance.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
