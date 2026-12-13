import "./globals.css";

export const metadata = { title: "Kestrel Pay Compliance Workbench (simulated)", description: "Synthetic training scenario" };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
