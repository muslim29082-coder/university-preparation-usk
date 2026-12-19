"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "./ThemeProvider";
import { Icon } from "./Icons";
const routes = [
  ["/dashboard", "Dashboard", "grid"],
  ["/todos", "Tasks", "tasks"],
  ["/calendar", "Calendar", "date"],
  ["/journey", "Journey", "route"],
  ["/library", "Library", "book"],
  ["/profile", "Profile", "person"],
] as const;
export default function Navigation() {
  const path = usePathname();
  const { theme, toggleTheme } = useTheme();
  const mode = theme === "dark" ? "Light mode" : "Dark mode";
  return (
    <header className="uskTop">
      <div>
        <Link href="/" className="brand" title="INSAN Home">
          <svg aria-hidden="true" width="39" height="39" viewBox="0 0 40 40">
            <rect width="40" height="40" rx="13" fill="#087969" />
            <path d="M6 15l14-7 14 7-14 7z" fill="#fff" />
            <path d="M10 20v7l10 5 10-5v-7l-10 5z" fill="#9cf4ce" />
            <path d="M33 15v9" stroke="white" strokeWidth="2" />
          </svg>
          <div style={{ lineHeight: 1.1 }}>
            USK <span style={{ marginLeft: 0 }}>Preparation</span>
            <small
              style={{
                display: "block",
                fontSize: 12,
                letterSpacing: 0,
                marginTop: 4,
              }}
            >
              ← INSAN Home
            </small>
          </div>
        </Link>
        <nav aria-label="Study navigation">
          {routes.map(([url, label, icon]) => (
            <Link
              key={url}
              href={url}
              aria-current={path === url ? "page" : undefined}
            >
              <Icon name={icon} />
              {label}
            </Link>
          ))}
        </nav>
        <button
          className="themeBtn"
          onClick={toggleTheme}
          aria-label={mode}
          title={mode}
        >
          <Icon name={theme === "dark" ? "sun" : "moon"} />
          <span>{mode}</span>
        </button>
      </div>
    </header>
  );
}
