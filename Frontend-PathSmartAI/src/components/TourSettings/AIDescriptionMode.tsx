import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Sparkles, Mic, MicOff } from "lucide-react";

interface AIDescriptionModeProps {
  onSave?: () => void;
  onCancel?: () => void;
  onLocate?: (description: string) => void;
}

export const AIDescriptionMode = ({ onSave, onCancel, onLocate }: AIDescriptionModeProps) => {
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [text, setText] = useState("");

  const handleToggleRecording = () => {
    setIsRecording(!isRecording);
    
    if (!isRecording) {
      // Simulate speech recognition
      setTimeout(() => {
        setTranscript("The blue 'Create Project' button in the top right corner of the header");
        setIsRecording(false);
      }, 3000);
    }
  };

  return (
    <Tabs defaultValue="text" className="space-y-6">
      <TabsList className="grid w-full grid-cols-2">
        <TabsTrigger value="text">Type Description</TabsTrigger>
        <TabsTrigger value="speech">Speak Description</TabsTrigger>
      </TabsList>

      <TabsContent value="text" className="space-y-6">
        <div className="space-y-3">
          <Label className="text-base font-medium">Describe the Element</Label>
          <Textarea
            placeholder="e.g., The blue 'Create Project' button in the top right corner"
            className="min-h-[120px]"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            Be as specific as possible - mention colors, position, text labels, or icons
          </p>
        </div>
        <Button className="w-full bg-primary hover:bg-primary/90 h-11" onClick={() => onLocate?.(text)}>
          <Sparkles className="mr-2 h-4 w-4" />
          Locate Element
        </Button>
      </TabsContent>

      <TabsContent value="speech" className="space-y-6">
        <div className="p-8 border border-dashed rounded-xl text-center space-y-4 bg-secondary/20">
          <div className={`mx-auto h-20 w-20 rounded-full flex items-center justify-center ${
            isRecording ? 'bg-destructive/20 animate-pulse' : 'bg-primary/20'
          }`}>
            {isRecording ? (
              <MicOff className="h-10 w-10 text-destructive" />
            ) : (
              <Mic className="h-10 w-10 text-primary" />
            )}
          </div>
          
          <div>
            <p className="text-sm text-muted-foreground mb-4">
              {isRecording ? "Listening... Describe the element you want to target" : "Click to start describing the element"}
            </p>
            <Button
              onClick={handleToggleRecording}
              variant={isRecording ? "destructive" : "default"}
              className={isRecording ? "" : "bg-primary hover:bg-primary/90"}
              size="lg"
            >
              {isRecording ? (
                <>
                  <MicOff className="mr-2 h-4 w-4" />
                  Stop Recording
                </>
              ) : (
                <>
                  <Mic className="mr-2 h-4 w-4" />
                  Start Recording
                </>
              )}
            </Button>
          </div>

          {transcript && (
            <div className="mt-4 p-4 bg-background rounded-lg text-left">
              <Label className="text-xs text-muted-foreground">Transcript:</Label>
              <p className="text-sm mt-1">{transcript}</p>
            </div>
          )}
        </div>

        {transcript && (
          <Button className="w-full bg-primary hover:bg-primary/90 h-11" onClick={() => onLocate?.(transcript)}>
            <Sparkles className="mr-2 h-4 w-4" />
            Locate Element
          </Button>
        )}
      </TabsContent>
    </Tabs>
  );
};
