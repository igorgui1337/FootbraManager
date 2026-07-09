import './globals.css';

export const metadata = {
  title: 'Footbra - Manager Game',
  description: 'Premium Football Manager Web Game',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
