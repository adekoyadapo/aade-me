import Link from "next/link";
import { navLinks } from "@/lib/links";

export default function Footer() {
  return (
    <footer className="gutter border-t border-line py-10 text-mute">
      <div className="wide flex flex-col gap-6 text-xs sm:flex-row sm:items-center sm:justify-between">
        {/* One size and one baseline for the whole line: the name is set apart by colour and weight only. The hit area of
            footer links is enlarged globally (see "Touch targets" in globals.css), so the link needs no box of its own. */}
        <p className="text-xs leading-6">
          &copy; {new Date().getFullYear()}{" "}
          <Link href="/" className="font-medium text-fg underline-offset-4 hover:underline focus-visible:underline">
            Ade A.
          </Link>{" "}
          All rights reserved.
        </p>
        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            {navLinks.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="hover:text-fg focus-visible:text-fg">
                  {l.name}
                </Link>
              </li>
            ))}
            <li>
              <a href="/feed.xml" className="hover:text-fg focus-visible:text-fg">
                RSS
              </a>
            </li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}
