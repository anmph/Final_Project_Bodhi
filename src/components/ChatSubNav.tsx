"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/chat", label: "Converse", match: "exact" as const },
  { href: "/chat/home-practice", label: "Home Practice", match: "prefix" as const },
  { href: "/chat/go-temple", label: "Go Temple", match: "prefix" as const },
];

function isTabActive(pathname: string, href: string, match: "exact" | "prefix") {
  if (match === "exact") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function ChatSubNav() {
  const pathname = usePathname();

  return (
    <nav
      className="flex flex-wrap gap-2 mb-6"
      aria-label="Converse sections"
    >
      {TABS.map((tab) => {
        const isActive = isTabActive(pathname, tab.href, tab.match);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className="rounded-[10px] px-4 py-2 text-[0.78rem] font-semibold tracking-wide uppercase transition-colors"
            style={{
              backgroundColor: isActive
                ? "rgba(200, 169, 110, 0.22)"
                : "#1E1E1E",
              border: isActive
                ? "1px solid rgba(200, 169, 110, 0.5)"
                : "1px solid #333333",
              color: isActive ? "#E8D5A8" : "#8F8A81",
            }}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
