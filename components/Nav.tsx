"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const I = {
  dash: <path d="M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z" />,
  list: <path d="M4 6h16M4 12h16M4 18h10" strokeWidth="2" stroke="currentColor" fill="none" strokeLinecap="round" />,
  plus: <path d="M12 5v14M5 12h14" strokeWidth="2" stroke="currentColor" fill="none" strokeLinecap="round" />,
  budget: <path d="M4 20V10M10 20V4M16 20v-7M21 20H3" strokeWidth="2" stroke="currentColor" fill="none" strokeLinecap="round" />,
  ride: <path d="M12 3a9 9 0 100 18 9 9 0 000-18zm0 4v5l3 3" strokeWidth="2" stroke="currentColor" fill="none" strokeLinecap="round" />,
  import: <path d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v3h16v-3" strokeWidth="2" stroke="currentColor" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  gear: <path d="M12 8a4 4 0 100 8 4 4 0 000-8zm8.5 4l2-1.5-2-3.5-2.4.8a7 7 0 00-1.7-1L16 4h-4l-.4 2.8a7 7 0 00-1.7 1L7.5 7 5.5 10.5l2 1.5a7 7 0 000 2l-2 1.5 2 3.5 2.4-.8a7 7 0 001.7 1L12 22h4l.4-2.8a7 7 0 001.7-1l2.4.8 2-3.5-2-1.5a7 7 0 000-2z" strokeWidth="1.6" stroke="currentColor" fill="none" strokeLinejoin="round" />,
};

const LINKS: [string, string, keyof typeof I][] = [
  ["/", "Dashboard", "dash"],
  ["/entries", "Cost entries", "list"],
  ["/entries/new", "New entry", "plus"],
  ["/budget", "Budget", "budget"],
  ["/rides", "Rides & assets", "ride"],
  ["/import", "Import from Excel", "import"],
  ["/settings", "Settings", "gear"],
];

export default function Nav() {
  const path = usePathname();
  const isActive = (href: string) =>
    href === "/" ? path === "/" : href === "/entries" ? path === "/entries" || /^\/entries\/\d+/.test(path) : path.startsWith(href);
  return (
    <nav className="nav">
      {LINKS.map(([href, label, icon]) => (
        <Link key={href} href={href} className={isActive(href) ? "active" : ""}>
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{I[icon]}</svg>
          {label}
        </Link>
      ))}
    </nav>
  );
}
