import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Mic, MicOff, User, Bot, Sparkles } from "lucide-react";

interface Message {
  role: "user" | "assistant";
  content: string;
}

interface BuildFromSpeechModeProps {
  onSave?: () => void;
  onCancel?: () => void;
}

export const BuildFromSpeechMode = ({ onSave, onCancel }: BuildFromSpeechModeProps) => {
  const [isRecording, setIsRecording] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    { 
      role: "assistant", 
      content: "Hi! I'm your AI tour guide. Tell me about the tour you'd like to create, and I'll help you build it step by step. What would you like to show your users?" 
    }
  ]);

  const handleToggleRecording = () => {
    setIsRecording(!isRecording);
    
    if (!isRecording) {
      // Simulate speech recognition
      setTimeout(() => {
        setMessages(prev => [...prev, {
          role: "user",
          content: "I want to create a tour that shows users how to create their first project. Start at the dashboard, then guide them to the create button, and finally show them how to fill in the project details."
        }]);
        
        setTimeout(() => {
          setMessages(prev => [...prev, {
            role: "assistant",
            content: "Perfect! I'll create a 3-step tour: 1) Welcome on dashboard, 2) Click 'Create Project' button, 3) Fill project form. I can see your app on the right. Should I start mapping these steps to the actual UI elements?"
          }]);
        }, 1500);
      }, 3000);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-3 gap-6">
        {/* AI Avatar Section */}
        <Card className="p-6 flex flex-col items-center justify-center space-y-4 bg-gradient-to-br from-primary/5 to-accent/5">
          <div className="relative">
            <div className={`h-32 w-32 rounded-full bg-primary/20 flex items-center justify-center ${isRecording ? 'animate-pulse' : ''}`}>
              <User className="h-16 w-16 text-primary" />
            </div>
            {isRecording && (
              <div className="absolute inset-0 rounded-full border-4 border-primary animate-ping opacity-75" />
            )}
          </div>
          
          <div className="text-center space-y-2">
            <p className="font-semibold text-foreground">AI Tour Assistant</p>
            <p className="text-xs text-muted-foreground">
              {isRecording ? "Listening..." : "Ready to help"}
            </p>
          </div>

          <Button
            onClick={handleToggleRecording}
            size="lg"
            variant={isRecording ? "destructive" : "default"}
            className={isRecording ? "" : "bg-primary hover:bg-primary/90"}
          >
            {isRecording ? (
              <>
                <MicOff className="mr-2 h-5 w-5" />
                Stop Recording
              </>
            ) : (
              <>
                <Mic className="mr-2 h-5 w-5" />
                Start Recording
              </>
            )}
          </Button>
        </Card>

        {/* Chat Transcript Section */}
        <Card className="col-span-2 flex flex-col">
          <div className="p-4 border-b border-border">
            <h3 className="font-semibold flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              Conversation Transcript
            </h3>
            <p className="text-xs text-muted-foreground mt-1">
              Speak naturally about your tour. I'll translate it into steps.
            </p>
          </div>
          
          <ScrollArea className="flex-1 p-4 min-h-[300px]">
            <div className="space-y-4">
              {messages.map((message, index) => (
                <div
                  key={index}
                  className={`flex gap-3 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {message.role === 'assistant' && (
                    <div className="h-8 w-8 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0">
                      <Bot className="h-4 w-4 text-primary" />
                    </div>
                  )}
                  
                  <div
                    className={`max-w-[80%] rounded-2xl px-4 py-3 ${
                      message.role === 'user'
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-foreground'
                    }`}
                  >
                    <p className="text-sm">{message.content}</p>
                  </div>

                  {message.role === 'user' && (
                    <div className="h-8 w-8 rounded-full bg-accent/20 flex items-center justify-center flex-shrink-0">
                      <User className="h-4 w-4 text-accent" />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </ScrollArea>

          {isRecording && (
            <div className="p-4 border-t border-border bg-primary/5">
              <div className="flex items-center gap-2 text-sm text-primary">
                <div className="h-2 w-2 rounded-full bg-primary animate-pulse" />
                Recording in progress...
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
