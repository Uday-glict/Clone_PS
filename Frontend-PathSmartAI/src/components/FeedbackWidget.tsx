import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { MessageSquare, Star } from "lucide-react";

type Rating = 1 | 2 | 3 | 4 | 5;

export function FeedbackWidget() {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState<Rating | null>(null);
  const [comments, setComments] = useState("");
  const [context, setContext] = useState<{ index?: number; stepTitle?: string } | null>(null);

  useEffect(() => {
    const handler = (e: MessageEvent) => {
      if (e.data && e.data.type === "PATHSMART_STEP_CHANGED") {
        const payload = e.data.payload || {};
        setContext({ index: payload.index, stepTitle: payload.step?.title });
      }
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, []);

  const submit = async () => {
    const body = {
      rating,
      comments,
      context,
      createdAt: new Date().toISOString(),
    };
    try {
      // Replace with real endpoint when available
      // await fetch("/api/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      console.log("Feedback submitted:", body);
      setOpen(false);
      setRating(null);
      setComments("");
    } catch (e) {
      console.error("Failed to submit feedback", e);
    }
  };

  return (
    <>
      <Button
        className="fixed bottom-20 right-6 z-50 rounded-full shadow-lg"
        variant="default"
        onClick={() => setOpen(true)}
      >
        <MessageSquare className="mr-2 h-4 w-4" />
        Feedback
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-[560px]">
          <DialogHeader>
            <DialogTitle>Share Feedback</DialogTitle>
            <DialogDescription className="sr-only">Share feedback about the current guide step.</DialogDescription>
          </DialogHeader>
          {!!context && (
            <div className="text-xs text-muted-foreground mb-2">
              Step {context.index! + 1}: {context.stepTitle || "Untitled"}
            </div>
          )}
          <div className="flex items-center gap-2 mb-3">
            {[1, 2, 3, 4, 5].map((n) => (
              <Button
                key={n}
                variant={rating === (n as Rating) ? "default" : "outline"}
                size="icon"
                onClick={() => setRating(n as Rating)}
                aria-label={`Rate ${n} star${n > 1 ? "s" : ""}`}
              >
                <Star className="h-4 w-4" />
              </Button>
            ))}
          </div>
          <Textarea
            placeholder="What worked well? What could be improved?"
            value={comments}
            onChange={(e) => setComments(e.target.value)}
            rows={5}
          />
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={!rating && comments.trim().length < 3}>
              Submit
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

