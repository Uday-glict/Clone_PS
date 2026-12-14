import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface ResourceCardProps {
  title: string;
  subtitle?: string;
  status?: string;
  badges?: React.ReactNode;
  children?: React.ReactNode;
  actions?: React.ReactNode;
  onClick?: () => void;
  className?: string;
}

export function ResourceCard({
  title,
  subtitle,
  status,
  badges,
  children,
  actions,
  onClick,
  className,
}: ResourceCardProps) {
  return (
    <Card
      className={cn(
        "group bg-card border border-border",
        "hover:shadow-md hover:border-primary/40 transition-all",
        onClick && "cursor-pointer",
        className
      )}
      onClick={onClick}
    >
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <CardTitle className="text-lg lg:text-xl font-semibold truncate">{title}</CardTitle>
            {(status || badges) && (
              <div className="flex items-center gap-2 mt-2">
                {status && (
                  <Badge
                    variant={status === "active" ? "default" : "secondary"}
                    className="uppercase text-[11px] px-2 py-0.5"
                  >
                    {status}
                  </Badge>
                )}
                {badges}
              </div>
            )}
            {subtitle && <p className="text-sm text-muted-foreground mt-2 line-clamp-2">{subtitle}</p>}
          </div>
          {actions && (
            <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-2 flex-none">
              {actions}
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent className="pt-0 transition-opacity group-hover:opacity-95">{children}</CardContent>
    </Card>
  );
}

