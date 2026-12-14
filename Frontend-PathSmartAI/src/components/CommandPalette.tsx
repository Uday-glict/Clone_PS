import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTheme } from "next-themes";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, Sun, Moon, Route, Eye, Play, Plus } from "lucide-react";

interface Command {
  id: string;
  label: string;
  hint?: string;
  icon?: React.ComponentType<{ className?: string }>;
  run: () => void;
}

export function CommandPalette() {
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const isMac = navigator.platform.toUpperCase().indexOf("MAC") >= 0;
      const combo = (isMac && e.metaKey) || (!isMac && e.ctrlKey);
      if (combo && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const commands: Command[] = useMemo(
    () => [
      {
        id: "toggle-theme",
        label: theme === "dark" ? "Switch to Light Theme" : "Switch to Dark Theme",
        hint: "Appearance",
        icon: theme === "dark" ? Sun : Moon,
        run: () => setTheme(theme === "dark" ? "light" : "dark"),
      },
      {
        id: "navigate-tours",
        label: "Open Tours",
        hint: "/guide/tours",
        icon: Route,
        run: () => {
          setOpen(false);
          navigate("/guide/tours");
        },
      },
      {
        id: "navigate-sessions",
        label: "View Sessions",
        hint: "/observe/sessions",
        icon: Eye,
        run: () => {
          setOpen(false);
          navigate("/observe/sessions");
        },
      },
      {
        id: "create-tour",
        label: "Create New Tour",
        hint: "/guide/tours/new",
        icon: Plus,
        run: () => {
          setOpen(false);
          navigate("/guide/tours/new");
        },
      },
      {
        id: "demo-tour",
        label: "Run Demo Tour",
        hint: "Preview demo",
        icon: Play,
        run: () => {
          setOpen(false);
          navigate("/");
          // Optional: could emit a custom event to trigger demo
          try {
            window.dispatchEvent(new CustomEvent("pathsmart:run-demo-tour"));
          } catch {}
        },
      },
    ],
    [navigate, setTheme, theme]
  );

  const filtered = commands.filter((c) =>
    c.label.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-[640px] p-0 overflow-hidden">
        <DialogHeader className="sr-only">
          <DialogTitle>Command Palette</DialogTitle>
          <DialogDescription>Search and run application commands.</DialogDescription>
        </DialogHeader>
        <div className="border-b border-border px-4 py-3 flex items-center gap-3">
          <Search className="h-4 w-4 text-muted-foreground" />
          <Input
            autoFocus
            placeholder="Type a command or search…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="border-none shadow-none focus-visible:ring-0"
          />
          <div className="text-xs text-muted-foreground ml-auto hidden md:block">
            {navigator.platform.toUpperCase().indexOf("MAC") >= 0 ? "⌘K" : "Ctrl K"}
          </div>
        </div>
        <div className="max-h-[320px] overflow-auto p-2">
          {filtered.length === 0 ? (
            <div className="text-sm text-muted-foreground px-3 py-6">No commands</div>
          ) : (
            filtered.map((cmd) => {
              const Icon = cmd.icon ?? Search;
              return (
                <Button
                  key={cmd.id}
                  variant="ghost"
                  className="w-full justify-start gap-3 px-3 py-2 hover:bg-muted"
                  onClick={cmd.run}
                >
                  <Icon className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm">{cmd.label}</span>
                  {cmd.hint && (
                    <span className="ml-auto text-xs text-muted-foreground">{cmd.hint}</span>
                  )}
                </Button>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

