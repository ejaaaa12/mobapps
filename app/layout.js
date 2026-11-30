import './globals.css';

export const metadata = {
  title: 'MobcomApps',
  description: 'Manajemen Operasional & Komunikasi Laboratorium',
};

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <body className="bg-gray-100 antialiased">
        {children}
      </body>
    </html>
  );
}