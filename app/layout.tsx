import "@fontsource-variable/inter";
import "./globals.css";
export const metadata = { title: "BullionDesk | Indian bullion prices" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
