import { Moon, Sun, User, LogOut, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NavLink } from "@/components/NavLink";
import Logo from "@/assets/Logo_Horizontal.svg";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  NavigationMenu,
  NavigationMenuList,
  NavigationMenuItem,
  NavigationMenuTrigger,
  NavigationMenuContent,
} from "@/components/ui/navigation-menu";
import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useNavigate } from "react-router-dom";
import { useTheme } from "next-themes";
import { CommandPalette } from "@/components/CommandPalette";
import { FeedbackWidget } from "@/components/FeedbackWidget";

const navTabs = [
  { label: "Observe", path: "/observe" },
  { label: "Guide", path: "/guide" },
  { label: "Knowledge Hub", path: "/guide/knowledge-hub" },
  { label: "Analyse", path: "/analyse" },
  { label: "Admin", path: "/admin" },
];

export const Navbar = () => {
  const { theme, setTheme } = useTheme();
  const { signOut } = useAuth();
  const navigate = useNavigate();

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
  };

  return (
    <header className="border-b border-border bg-card sticky top-0 z-50 backdrop-blur-xl">
      <div className="container mx-auto px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-8">
            <NavLink to="/" className="hover:opacity-80 transition-opacity">
              <img src={Logo} alt="Pathsmart" className="h-8" />
            </NavLink>
            <div className="hidden md:flex gap-1 items-center">
              {navTabs.filter(t => t.label !== "Guide").map((tab) => (
                <NavLink
                  key={tab.path}
                  to={tab.path}
                  className="px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors rounded-lg hover:bg-muted"
                  activeClassName="text-primary bg-muted"
                >
                  {tab.label}
                </NavLink>
              ))}
              <NavigationMenu>
                <NavigationMenuList>
                  <NavigationMenuItem>
                    <NavigationMenuTrigger>Guide</NavigationMenuTrigger>
                    <NavigationMenuContent>
                      <div className="grid gap-2 p-4 w-[320px]">
                        <Button
                          variant="ghost"
                          className="justify-start"
                          onClick={() => navigate("/guide/products")}
                        >
                          Products Module
                        </Button>
                        <Button
                          variant="ghost"
                          className="justify-start"
                          onClick={() => navigate("/guide/products/new")}
                        >
                          Create Product
                        </Button>
                        <Button
                          variant="ghost"
                          className="justify-start"
                          onClick={() => navigate("/guide/products")}
                        >
                          View Product List
                        </Button>
                      </div>
                    </NavigationMenuContent>
                  </NavigationMenuItem>
                </NavigationMenuList>
              </NavigationMenu>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              className="hover:bg-muted"
            >
              {theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="hover:bg-muted">
                  <User className="h-5 w-5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onClick={() => navigate("/settings")}>
                  <Settings className="mr-2 h-4 w-4" />
                  Settings
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={async () => {
                    await signOut();
                    navigate("/auth/login", { replace: true });
                  }}
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  Logout
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>
      <CommandPalette />
      <FeedbackWidget />
    </header>
  );
};
