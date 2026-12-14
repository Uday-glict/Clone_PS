import { Navbar } from "./Navbar";
import { Sidebar } from "./Sidebar";
import { ReactNode, useState, useEffect } from "react";
import { useSessionReplay } from "@/lib/session-replay/react";
import { Button } from "@/components/ui/button";
import { Video, StopCircle } from "lucide-react";
import { toast } from "sonner";
import { saveSessionVideo } from "@/lib/session-replay/storage";

interface LayoutProps {
  children: ReactNode;
}

const GlobalRecorder = () => {
  const { startSession, stopSession, instance } = useSessionReplay();
  const [isRecording, setIsRecording] = useState(false);

  // Listen for auto-stop (e.g. error)
  useEffect(() => {
    if (instance) {
      const unsubscribe = instance.onCapture((sessionId) => {
        setIsRecording(false);
        toast.success("Error Detected! Session Video Saved.", {
          description: `Session ID: ${sessionId}`,
          action: {
            label: "Review",
            onClick: () => window.location.href = `/pathsmart-admin/observe/replays/${sessionId}`
          },
          duration: 10000, // Keep it visible longer
        });
      });
      return unsubscribe;
    }
  }, [instance]);

  const toggleRecording = async () => {
    if (isRecording) {
      stopSession();
      setIsRecording(false);
      
      // Manually save if stopped by user
      if (instance) {
        // @ts-ignore
        const blob = instance['recorder'].getSnapshot();
        if (blob && blob.size > 0) {
            const id = `manual-${Date.now()}`;
            await saveSessionVideo(id, blob);
            toast.success("Recording Stopped & Saved", {
              description: "Your session has been saved to local storage.",
            });
        } else {
            toast.info("Recording Stopped", {
                description: "No video data was captured.",
            });
        }
      }

    } else {
      try {
        await startSession();
        setIsRecording(true);
        toast.success("Session Recording Started", {
            description: "We are recording your session to catch errors.",
        });
      } catch (e) {
        console.error(e);
        toast.error("Failed to start recording", {
            description: "Please allow screen recording permissions.",
        });
      }
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-50">
      <Button 
        onClick={toggleRecording}
        variant={isRecording ? "destructive" : "default"}
        className="rounded-full shadow-lg"
      >
        {isRecording ? <StopCircle className="mr-2 h-4 w-4" /> : <Video className="mr-2 h-4 w-4" />}
        {isRecording ? "Stop Rec" : "Start Rec"}
      </Button>
    </div>
  );
};

export const Layout = ({ children }: LayoutProps) => {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="flex">
        <Sidebar />
        <main className="flex-1 p-6">
          {children}
        </main>
      </div>
      <GlobalRecorder />
    </div>
  );
};
