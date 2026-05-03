"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import AuthButton from "@/components/auth/AuthButton";

interface NavItem {
  href: string;
  label: string;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/chat", label: "Chat" },
  { href: "/scriptures", label: "Scriptures" },
  { href: "/meditate", label: "Meditate" },
  { href: "/prayers", label: "Prayers" },
  { href: "/identify", label: "Identify" },
  { href: "/insights", label: "Insights" },
  { href: "/dashboard", label: "Practice" },
];

interface NavBarProps {
  rightSlot?: ReactNode;
}

export default function NavBar({ rightSlot }: NavBarProps) {
  const pathname = usePathname();

  return (
    <header className="mb-7">
      <div className="flex items-start justify-between gap-3 mb-6">
        <Link href="/" className="group inline-flex items-center gap-2 cursor-pointer">
          <span
            className="text-text-secondary group-hover:text-gold transition-colors duration-200"
            style={{ fontSize: "1.05rem" }}
          >
            ☸
          </span>
          <h1 className="font-display text-[1.4rem] text-text-primary group-hover:text-gold transition-colors duration-200">
            Bodhi
          </h1>
        </Link>
        <div className="flex items-center gap-2">
          {rightSlot}
          <AuthButton />
        </div>
      </div>

      <nav
        className="w-full overflow-x-auto scrollbar-hide"
        aria-label="Primary navigation"
      >
        <div className="inline-flex min-w-max mx-auto justify-center w-full">
          <div className="inline-flex">
            {NAV_ITEMS.map((item, i) => {
              const isActive =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              const isFirst = i === 0;
              const isLast = i === NAV_ITEMS.length - 1;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={[
                    "relative inline-flex items-center justify-center",
                    "border border-dark-border",
                    "px-2.5 sm:px-3 lg:px-4 py-1.5 sm:py-2",
                    "font-body font-semibold",
                    "text-[0.66rem] sm:text-[0.72rem] uppercase tracking-[0.05em] sm:tracking-[0.07em]",
                    "whitespace-nowrap select-none",
                    "transition-colors duration-300 ease-out",
                    isFirst ? "rounded-l-md" : "",
                    isLast ? "rounded-r-md" : "",
                    !isFirst ? "-ml-px" : "",
                    isActive
                      ? "z-10 bg-gold text-dark border-gold"
                      : "bg-dark-surface text-text-muted hover:bg-dark-card hover:text-text-secondary",
                  ].join(" ")}
                  aria-current={isActive ? "page" : undefined}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        </div>
      </nav>
    </header>
  );
}
