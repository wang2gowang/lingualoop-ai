"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/home", label: "首页", icon: "⌂" },
  { href: "/learn", label: "学习", icon: "✎" },
  { href: "/speaking", label: "AI老师", icon: "◎" },
  { href: "/profile", label: "我的", icon: "☺" },
];

export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav className="bottom-nav" aria-label="底部导航">
      {ITEMS.map((item) => {
        const path = (pathname || "").replace(/\/$/, "") || "/";
        const active =
          path === item.href || path.startsWith(item.href + "/");
        return (
          <Link
            key={item.href}
            href={item.href}
            className={active ? "active" : undefined}
          >
            <span style={{ fontSize: 18 }}>{item.icon}</span>
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
