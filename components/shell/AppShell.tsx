"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

export type NavRide = { code: string; name: string; section: "ride" | "r494"; active: boolean };

const ICON: Record<string, React.ReactNode> = {
  menu: <path d="M3 6h18M3 12h18M3 18h18" />,
  home: <path d="M3 11.5 12 4l9 7.5M5.5 9.5V20h5v-6h3v6h5V9.5" />,
  rides: <><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5v17M3.5 12h17M6 6l12 12M18 6 6 18" /></>,
  actuals: <><rect x="3.5" y="4" width="17" height="16" rx="1.5" /><path d="M3.5 9h17M9 4v16M14.5 4v16" /></>,
  budget: <path d="M4 20V11M9.5 20V5M15 20v-6M20.5 20V8M2.5 20.5h19" />,
  breakdown: <><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5V12l6.5 5.2" /></>,
  upload: <path d="M12 15V4m0 0-4 4m4-4 4 4M4 15v5h16v-5" />,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" /></>,
  pr: <><path d="M6 3.5h9l3.5 3.5v13.5H6z" /><path d="M15 3.5V7h3.5M9 11h6M9 14.5h6M9 18h3.5" /></>,
  analysis: <><path d="M3.5 20.5h17M6 17v-5M10 17V8M14 17v-3" /><circle cx="17.5" cy="7.5" r="3.2" /><path d="m19.8 9.8 2.2 2.2" /></>,
  chevR: <path d="m9 6 6 6-6 6" />,
  chevL: <path d="m15 6-6 6 6 6" />,
  search: <><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 5.5 5.5" /></>,
  out: <path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h11" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
};

export function Icon({ name, size = 18 }: { name: keyof typeof ICON | string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICON[name]}
    </svg>
  );
}

const NAV: { href: string; label: string; icon: string; match: (p: string) => boolean }[] = [
  { href: "/", label: "Home", icon: "home", match: (p) => p === "/" },
  { href: "/actuals", label: "Monthly actuals", icon: "actuals", match: (p) => p.startsWith("/actuals") },
  { href: "/budget", label: "Budget & work scope", icon: "budget", match: (p) => p.startsWith("/budget") },
  { href: "/breakdown", label: "Cost breakdown", icon: "breakdown", match: (p) => p.startsWith("/breakdown") },
  { href: "/analysis", label: "Variance analysis", icon: "analysis", match: (p) => p.startsWith("/analysis") },
];

function initials(s: string) {
  return s.replace(/[^A-Za-z0-9]/g, "").slice(0, 3).toUpperCase();
}

export default function AppShell({
  rides,
  orgName,
  logout,
  children,
}: {
  rides: NavRide[];
  orgName: string;
  logout: () => Promise<void>;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const params = useSearchParams();
  const year = params.get("year");
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [fly, setFly] = useState(false);
  const [q, setQ] = useState("");
  const flyRef = useRef<HTMLDivElement>(null);
  const currentRide = path.startsWith("/rides/") ? decodeURIComponent(path.split("/")[2] ?? "").toUpperCase() : "";

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("rm-nav-collapsed") === "1");
    } catch {}
  }, []);
  useEffect(() => {
    setFly(false);
    setMobileOpen(false);
  }, [path]);
  useEffect(() => {
    if (!fly) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFly(false);
    const onDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (flyRef.current && !flyRef.current.contains(t) && !t.closest("[data-fly-toggle]")) setFly(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
    };
  }, [fly]);

  const toggleCollapsed = () => {
    if (window.matchMedia("(max-width: 860px)").matches) return setMobileOpen((v) => !v);
    setCollapsed((c) => {
      try {
        localStorage.setItem("rm-nav-collapsed", c ? "0" : "1");
      } catch {}
      return !c;
    });
  };

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return rides.filter((r) => !s || r.code.toLowerCase().includes(s) || r.name.toLowerCase().includes(s));
  }, [rides, q]);
  const groups: [string, NavRide[]][] = [
    ["Rides", filtered.filter((r) => r.section === "ride" && r.active)],
    ["R&M 494", filtered.filter((r) => r.section === "r494" && r.active)],
    ["Inactive", filtered.filter((r) => !r.active)],
  ];
  const yq = year ? `?year=${year}` : "";

  const title =
    NAV.find((n) => n.match(path))?.label ??
    (path.startsWith("/rides/") ? `Rides › ${currentRide}` : path.startsWith("/upload") ? "Upload Excel" : path.startsWith("/pr") ? "Purchase request" : path.startsWith("/settings") ? "Settings" : "");

  return (
    <div className={`ps ${collapsed ? "collapsed" : ""} ${mobileOpen ? "mobile-open" : ""}`}>
      <header className="ps-top">
        <button type="button" className="ps-iconbtn" onClick={toggleCollapsed} aria-label="Toggle navigation">
          <Icon name="menu" size={20} />
        </button>
        <Link href="/" className="ps-app">Integrated R&amp;M</Link>
        <span className="ps-crumb">
          <span>{orgName}</span>
          {title && <> <span className="sep">/</span> <b>{title}</b></>}
        </span>
        <span className="ps-grow" />
        <form action={logout}>
          <button type="submit" className="ps-topbtn" title="Sign out"><Icon name="out" size={17} /> <span>Sign out</span></button>
        </form>
      </header>

      <div className="ps-row">
        <nav className="ps-nav" aria-label="Main">
          {NAV.slice(0, 1).map((n) => (
            <Link key={n.href} href={n.href} className={n.match(path) ? "on" : ""} title={n.label}>
              <Icon name={n.icon} /> <span>{n.label}</span>
            </Link>
          ))}
          <button type="button" data-fly-toggle className={`ps-navbtn ${fly || currentRide ? "on" : ""}`} onClick={() => setFly((f) => !f)} aria-expanded={fly} title="Rides">
            <Icon name="rides" /> <span>Rides</span> <i className="ps-chev"><Icon name={fly ? "chevL" : "chevR"} size={14} /></i>
          </button>
          <Link href="/pr" className={path.startsWith("/pr") ? "on" : ""} title="Purchase request">
            <Icon name="pr" /> <span>Purchase request</span>
          </Link>
          {NAV.slice(1).map((n) => (
            <Link key={n.href} href={n.href} className={n.match(path) ? "on" : ""} title={n.label}>
              <Icon name={n.icon} /> <span>{n.label}</span>
            </Link>
          ))}
          <div className="ps-navsep" />
          <Link href="/settings" className={path.startsWith("/settings") ? "on" : ""} title="Settings">
            <Icon name="settings" /> <span>Settings</span>
          </Link>
          <div className="ps-grow" />
          {currentRide && (
            <div className="ps-current" title={`Open ride: ${currentRide}`}>
              <span className="ps-avatar">{initials(currentRide)}</span> <span>{currentRide}</span>
            </div>
          )}
          <Link href="/upload" className={`ps-bottom ${path.startsWith("/upload") ? "on" : ""}`} title="Upload Excel">
            <Icon name="upload" /> <span>Upload Excel</span>
          </Link>
        </nav>

        {fly && (
          <aside className="ps-fly" ref={flyRef} aria-label="Rides">
            <div className="ps-fly-head">
              <span className="ps-avatar big">GSW</span>
              <b>{orgName}</b>
              <button type="button" className="ps-iconbtn sm" onClick={() => setFly(false)} aria-label="Close"><Icon name="close" size={16} /></button>
            </div>
            <label className="ps-search">
              <Icon name="search" size={16} />
              <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search rides" aria-label="Search rides" />
            </label>
            <div className="ps-fly-list">
              {groups.map(([label, list]) =>
                list.length ? (
                  <div key={label}>
                    <div className="ps-fly-group">{label}</div>
                    {list.map((r) => (
                      <Link key={r.code} href={`/rides/${r.code}${yq}`} className={currentRide === r.code ? "on" : ""}>
                        <span className={`ps-avatar ${r.section}`}>{initials(r.code)}</span>
                        <span className="nm">{r.name.match(/\(([^)]+)\)/)?.[1] ?? r.name}</span>
                        <span className="cd">{r.code}</span>
                      </Link>
                    ))}
                  </div>
                ) : null,
              )}
              {!filtered.length && <div className="ps-fly-empty">No ride matches “{q}”.</div>}
            </div>
            <Link href="/settings" className="ps-yellow">Add a ride</Link>
          </aside>
        )}

        {mobileOpen && <div className="ps-scrim" onClick={() => setMobileOpen(false)} />}
        <main className="ps-main">{children}</main>
      </div>
    </div>
  );
}
