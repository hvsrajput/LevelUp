// =============================================================================
// Navbar — top navigation bar
// =============================================================================

"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Code2, LogOut, User, Users, Map, BookOpen, Settings } from "lucide-react";
import { NavbarStreakBadge } from "@/components/navbar-streak-badge";
import { TimezoneSync } from "@/components/timezone-sync";
import { TimezoneSettingsDialog } from "@/components/timezone-settings-dialog";
import { cn } from "@/lib/utils";

export function Navbar() {
  const { data: session, status } = useSession();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const pathname = usePathname();

  const navLinks = [
    { href: "/problems", label: "Problems" },
    { href: "/roadmap", label: "Roadmap" },
    { href: "/catalog", label: "Catalog" },
    { href: "/groups", label: "Groups" },
  ];

  return (
    <>
      <TimezoneSync />
      <TimezoneSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
      <nav className="sticky top-0 z-40 border-b border-border/60 bg-card pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          {/* Logo / Brand */}
          <Link href="/" className="flex items-center gap-2.5 group rounded-md hover:text-primary">
            <div className="flex h-8.5 w-8.5 items-center justify-center rounded-lg bg-primary text-primary-foreground motion-safe:transition-transform motion-safe:group-hover:scale-105">
              <Code2 className="h-5 w-5" />
            </div>
            <div className="flex flex-col">
              <span className="text-base font-extrabold tracking-tight text-foreground leading-tight" translate="no">
                Level Up
              </span>
              <span className="text-[10px] font-semibold tracking-wider text-text-muted uppercase leading-none">
                DSA Mastery
              </span>
            </div>
          </Link>

          {/* Navigation Links */}
          <div className="hidden items-center gap-1.5 md:flex">
            {session && (
              <>
                {navLinks.map((link) => {
                  const isActive =
                    pathname === link.href ||
                    (link.href !== "/" && pathname.startsWith(link.href));
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors duration-150 motion-reduce:transition-none",
                        isActive
                          ? "bg-tint text-foreground font-semibold border border-border/60 hover:bg-tint-muted"
                          : "text-muted-foreground hover:bg-tint/70 hover:text-foreground"
                      )}
                    >
                      {link.label}
                    </Link>
                  );
                })}
              </>
            )}
          </div>

          {/* Auth Section */}
          <div className="flex items-center gap-3">
            {session?.user && <NavbarStreakBadge />}

            {status === "loading" ? (
              pathname !== "/" && <div className="h-8 w-8 motion-safe:animate-pulse rounded-full bg-tint" />
            ) : session?.user ? (
              <DropdownMenu>
                <DropdownMenuTrigger aria-label="Account and Navigation" className="relative h-8.5 w-8.5 rounded-full cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring flex items-center justify-center ring-2 ring-primary/20 hover:ring-primary/40 transition-shadow">
                  <Avatar className="h-8.5 w-8.5">
                    <AvatarImage
                      src={session.user.image ?? undefined}
                      alt=""
                    />
                    <AvatarFallback className="font-bold text-xs bg-accent-dark text-white">
                      {session.user.name?.charAt(0)?.toUpperCase() ?? "U"}
                    </AvatarFallback>
                  </Avatar>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-56 max-w-[calc(100vw-2rem)] rounded-xl p-1.5 shadow-md border border-border/70 bg-card" align="end">
                  <div className="flex items-center justify-start gap-2 p-2.5 bg-tint/60 rounded-lg mb-1">
                    <div className="flex flex-col space-y-0.5 leading-none">
                      {session.user.name && (
                        <p className="font-bold text-sm text-foreground [overflow-wrap:anywhere]">{session.user.name}</p>
                      )}
                      {session.user.email && (
                        <p translate="no" title={session.user.email} className="w-[180px] truncate text-xs text-muted-foreground font-mono">
                          {session.user.email}
                        </p>
                      )}
                    </div>
                  </div>
                  <DropdownMenuSeparator className="my-1 bg-border/40" />
                  <DropdownMenuItem render={<Link href="/problems" />} className="cursor-pointer rounded-md text-xs font-semibold py-2">
                      <User className="mr-2 h-4 w-4 text-secondary" />
                      My Problems
                    </DropdownMenuItem>
                  <DropdownMenuItem render={<Link href="/roadmap" />} className="cursor-pointer rounded-md text-xs font-semibold py-2">
                      <Map className="mr-2 h-4 w-4 text-secondary" />
                      Learning Roadmap
                    </DropdownMenuItem>
                  <DropdownMenuItem render={<Link href="/catalog" />} className="cursor-pointer rounded-md text-xs font-semibold py-2">
                      <BookOpen className="mr-2 h-4 w-4 text-secondary" />
                      Problem Catalog
                    </DropdownMenuItem>
                  <DropdownMenuItem render={<Link href="/groups" />} className="cursor-pointer rounded-md text-xs font-semibold py-2">
                      <Users className="mr-2 h-4 w-4 text-secondary" />
                      Study Groups
                    </DropdownMenuItem>
                  <DropdownMenuSeparator className="my-1 bg-border/40" />
                  <DropdownMenuItem
                    className="cursor-pointer rounded-md text-xs font-semibold py-2"
                    onClick={() => setSettingsOpen(true)}
                  >
                    <Settings className="mr-2 h-4 w-4 text-secondary" />
                    Timezone & Settings
                  </DropdownMenuItem>
                  <DropdownMenuSeparator className="my-1 bg-border/40" />
                  <DropdownMenuItem
                    className="cursor-pointer text-destructive rounded-md text-xs font-semibold py-2"
                    onClick={() => signOut()}
                  >
                    <LogOut className="mr-2 h-4 w-4" />
                    Sign Out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : pathname !== "/" ? (
              <Button asChild size="sm" className="font-semibold"><Link href="/auth/signin">Sign In</Link></Button>
            ) : null}
          </div>
        </div>
      </nav>
    </>
  );
}
