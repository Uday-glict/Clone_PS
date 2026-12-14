import React, { useState } from 'react';
import { SessionReplayProvider, useSessionReplay } from '@/lib/session-replay/react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertTriangle, Video, StopCircle, Bug, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { saveSessionVideo } from '@/lib/session-replay/storage';
import { Link } from 'react-router-dom';

const RecorderControls = () => {
  const { startSession, stopSession, captureError, instance } = useSessionReplay();
  const [isRecording, setIsRecording] = useState(false);
  const [recordedVideoUrl, setRecordedVideoUrl] = useState<string | null>(null);
  const [reviewUrl, setReviewUrl] = useState<string | null>(null);

  const saveAndShow = async (blob: Blob) => {
    const sessionId = `demo-${Date.now()}`;
    await saveSessionVideo(sessionId, blob);
    
    // Construct absolute URL for the demo
    const url = `/observe/replays/${sessionId}`;
    setReviewUrl(url);
    
    const videoUrl = URL.createObjectURL(blob);
    setRecordedVideoUrl(videoUrl);
    toast.success('Session saved locally!');
  };

  const handleStart = async () => {
    try {
      await startSession();
      setIsRecording(true);
      setRecordedVideoUrl(null);
      setReviewUrl(null);
      toast.success('Session recording started');
    } catch (e) {
      toast.error('Failed to start recording');
    }
  };

  const handleStop = async () => {
    stopSession();
    setIsRecording(false);
    toast.info('Session recording stopped');
    
    if (instance) {
      // @ts-ignore
      const blob = instance['recorder'].getSnapshot();
      if (blob && blob.size > 0) {
        await saveAndShow(blob);
      }
    }
  };

  const triggerError = () => {
    try {
      throw new Error('Simulated Crash Error');
    } catch (e: any) {
      captureError(e.message, { component: 'RecorderControls' });
      toast.error('Error triggered! Recording should stop and upload.');
      
      setTimeout(async () => {
        setIsRecording(false);
        if (instance) {
           // @ts-ignore
           const blob = instance['recorder'].getSnapshot();
           if (blob && blob.size > 0) {
             await saveAndShow(blob);
           }
        }
      }, 1000);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Session Controls</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-4">
              <Button onClick={handleStart} disabled={isRecording} className="w-full">
                <Video className="mr-2 h-4 w-4" /> Start Session
              </Button>
              <Button onClick={handleStop} disabled={!isRecording} variant="destructive" className="w-full">
                <StopCircle className="mr-2 h-4 w-4" /> Stop Session
              </Button>
            </div>
            
            <div className="p-4 bg-muted rounded-md">
              <p className="text-sm font-medium">Status: {isRecording ? 'Recording...' : 'Idle'}</p>
              <p className="text-xs text-muted-foreground mt-1">
                Rolling buffer: Keeps last 30s. Stops on error.
              </p>
            </div>

            <Button onClick={triggerError} variant="outline" className="w-full border-orange-500 text-orange-500 hover:bg-orange-50">
              <Bug className="mr-2 h-4 w-4" /> Trigger Simulated Error
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Preview & Review</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {recordedVideoUrl ? (
              <div className="space-y-4">
                <div className="space-y-2">
                  <p className="text-sm font-medium">Quick Preview:</p>
                  <video src={recordedVideoUrl} controls className="w-full rounded-md border bg-black" />
                </div>
                
                {reviewUrl && (
                  <div className="p-4 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-md">
                    <p className="text-sm text-green-800 dark:text-green-300 mb-2 font-semibold">
                      Session Uploaded Successfully!
                    </p>
                    <p className="text-xs text-muted-foreground mb-3">
                      Share this URL with your support team:
                    </p>
                    <div className="flex gap-2">
                      <code className="flex-1 p-2 bg-background border rounded text-xs truncate">
                        {window.location.origin}/pathsmart-admin{reviewUrl}
                      </code>
                      <Button asChild size="sm" variant="outline">
                        <Link to={reviewUrl} target="_blank">
                          <ExternalLink className="h-4 w-4 mr-2" />
                          Open Review Page
                        </Link>
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="aspect-video bg-muted rounded-md flex items-center justify-center text-muted-foreground">
                No recording available
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>Instructions</AlertTitle>
        <AlertDescription>
          1. Click "Start Session" and select a screen/window to share.<br/>
          2. Perform actions on the page.<br/>
          3. Click "Trigger Simulated Error" or "Stop Session".<br/>
          4. A <strong>Review URL</strong> will be generated below.
        </AlertDescription>
      </Alert>
    </div>
  );
};

export default function SessionRecorderDemo() {
  return (
    <SessionReplayProvider config={{
      apiKey: 'demo-key',
      appId: 'demo-app',
      recordingDurationMs: 30000, // 30s buffer
      environment: 'development'
    }}>
      <div className="p-8 space-y-8 max-w-5xl mx-auto">
        <div>
          <h1 className="text-3xl font-bold">Session Replay SDK Demo</h1>
          <p className="text-muted-foreground mt-2">
            Test the rolling buffer and error capture capabilities.
          </p>
        </div>
        <RecorderControls />
      </div>
    </SessionReplayProvider>
  );
}
