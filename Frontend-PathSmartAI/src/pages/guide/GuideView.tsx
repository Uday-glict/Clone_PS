import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

type UnknownRecord = Record<string, unknown>;

const getString = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v : undefined);
const getNumber = (v: unknown): number | undefined => {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim()) {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
};
const isRecord = (v: unknown): v is UnknownRecord => !!v && typeof v === "object" && !Array.isArray(v);
const get = (v: unknown, key: string): unknown => (isRecord(v) ? v[key] : undefined);

export default function GuideView() {
  const { guideId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [raw, setRaw] = useState<string | null>(null);

  useEffect(() => {
    setRaw(sessionStorage.getItem("docs360Data"));
  }, []);

  const data = useMemo(() => {
    if (!raw) return null;
    try {
      return JSON.parse(raw) as unknown;
    } catch {
      return null;
    }
  }, [raw]);

  const title =
    getString(get(data, "title")) ||
    getString(get(data, "main_title")) ||
    getString(get(data, "name")) ||
    getString(get(data, "guide_title")) ||
    "Guide View";

  const summary =
    getString(get(data, "summary")) ||
    getString(get(data, "description")) ||
    getString(get(data, "main_description")) ||
    getString(get(data, "overview"));

  const steps = useMemo(() => {
    const inner = get(data, "data");
    const v = get(data, "pdfPath") ?? get(data, "steps") ?? get(inner, "pdfPath") ?? get(inner, "steps");
    return Array.isArray(v) ? v : [];
  }, [data]);

  const selectedStepNo = useMemo(() => {
    const sp = new URLSearchParams(location.search);
    return getNumber(sp.get("step"));
  }, [location.search]);

  const getStepNo = (s: unknown, idx: number): number => getNumber(get(s, "stepNo")) ?? idx + 1;

  const selectedStep = useMemo(() => {
    if (!selectedStepNo) return null;
    for (let i = 0; i < steps.length; i += 1) {
      const s = steps[i];
      if (getStepNo(s, i) === selectedStepNo) return s;
    }
    return null;
  }, [selectedStepNo, steps]);

  if (!raw) {
    return (
      <div className="space-y-6 animate-fade-in">
        <Card className="max-w-4xl">
          <CardHeader>
            <CardTitle>Guide View</CardTitle>
          </CardHeader>
          <CardContent className="text-muted-foreground">
            No guide data found{guideId ? ` for guide ${guideId}` : ""}. Please open this page using the HTML view option from the Download popup.
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-6 animate-fade-in">
        <Card className="max-w-4xl">
          <CardHeader>
            <CardTitle>Guide View</CardTitle>
          </CardHeader>
          <CardContent className="text-muted-foreground">Invalid guide data.</CardContent>
        </Card>
      </div>
    );
  }

  if (selectedStepNo && selectedStep) {
    const idx = steps.indexOf(selectedStep);
    const stepTitle =
      getString(get(selectedStep, "title")) || getString(get(selectedStep, "aiTitle")) || `Step ${selectedStepNo}`;
    const stepDesc = getString(get(selectedStep, "description")) || getString(get(selectedStep, "aiDescription"));
    const stepSummary = getString(get(selectedStep, "aiSummary"));
    const normalImg =
      getString(get(selectedStep, "screenshotPath")) ||
      getString(get(selectedStep, "screenshot")) ||
      getString(get(selectedStep, "image")) ||
      getString(get(selectedStep, "imageUrl")) ||
      getString(get(selectedStep, "img"));
    const highlightedImg = getString(get(selectedStep, "highlightedScreenshotPath"));

    return (
      <div className="space-y-6 animate-fade-in">
        <Card>
          <CardHeader className="space-y-2">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <CardTitle className="text-2xl">
                  Step {selectedStepNo}: {stepTitle}
                </CardTitle>
                {guideId ? <div className="text-xs text-muted-foreground">Guide: {guideId}</div> : null}
              </div>
              <div className="flex items-center gap-2">
                <Badge
                  variant="outline"
                  className="cursor-pointer select-none"
                  onClick={() => navigate({ pathname: location.pathname, search: "" })}
                >
                  Back to steps
                </Badge>
                <Badge variant="secondary">{steps.length} Steps</Badge>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {stepDesc ? <div className="text-sm text-muted-foreground">{stepDesc}</div> : null}
            {stepSummary ? (
              <div className="text-sm">
                <span className="font-medium">Summary: </span>
                <span className="text-muted-foreground">{stepSummary}</span>
              </div>
            ) : null}
            {highlightedImg ? (
              <div className="space-y-2">
                <div className="text-sm font-medium">Highlighted</div>
                <img
                  src={highlightedImg}
                  alt={`${stepTitle} highlighted`}
                  className="w-full max-h-[520px] object-contain rounded-md border bg-muted"
                />
              </div>
            ) : null}
            {normalImg ? (
              <div className="space-y-2">
                <div className="text-sm font-medium">Screenshot</div>
                <img
                  src={normalImg}
                  alt={`${stepTitle} screenshot`}
                  className="w-full max-h-[520px] object-contain rounded-md border bg-muted"
                />
              </div>
            ) : null}
            <div className="text-xs text-muted-foreground">Index: {idx >= 0 ? idx + 1 : selectedStepNo}</div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
        <Card>
          <CardHeader className="space-y-2">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <CardTitle className="text-2xl">{title}</CardTitle>
                {summary ? <div className="text-sm text-muted-foreground">{summary}</div> : null}
              </div>
              <div className="flex items-center gap-2">
                {guideId ? <Badge variant="outline">{guideId}</Badge> : null}
                <Badge variant="secondary">{steps.length} Steps</Badge>
              </div>
            </div>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Step Overview</CardTitle>
          </CardHeader>
          <CardContent>
            {steps.length === 0 ? (
              <div className="text-sm text-muted-foreground">No steps found in this export.</div>
            ) : (
              <div className="overflow-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[80px]">#</TableHead>
                      <TableHead>Title</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead className="w-[220px]">Target</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {steps.map((s: unknown, idx: number) => (
                      <TableRow
                        key={getString(get(s, "id")) || `${idx}`}
                        className="cursor-pointer"
                        onClick={() => navigate({ pathname: location.pathname, search: `?step=${getStepNo(s, idx)}` })}
                      >
                        <TableCell className="font-medium">{getStepNo(s, idx)}</TableCell>
                        <TableCell>{getString(get(s, "title")) || getString(get(s, "aiTitle")) || "Step"}</TableCell>
                        <TableCell className="text-muted-foreground">
                          {getString(get(s, "description")) || getString(get(s, "aiDescription")) || "—"}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {getString(get(s, "targetUrl")) || getString(get(s, "step_url")) || getString(get(s, "url")) || "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          {steps.map((s: unknown, idx: number) => {
            const stepNo = getStepNo(s, idx);
            const stepTitle = getString(get(s, "title")) || getString(get(s, "aiTitle")) || `Step ${stepNo}`;
            const stepDesc = getString(get(s, "description")) || getString(get(s, "aiDescription"));
            const img =
              getString(get(s, "highlightedScreenshotPath")) ||
              getString(get(s, "screenshotPath")) ||
              getString(get(s, "image")) ||
              getString(get(s, "imageUrl")) ||
              getString(get(s, "screenshot")) ||
              getString(get(s, "img"));
            const selector =
              getString(get(s, "selector")) ||
              getString(get(s, "primarySelector")) ||
              getString(get(s, "primary_selector"));
            const target = getString(get(s, "targetUrl")) || getString(get(s, "step_url")) || getString(get(s, "url"));

            return (
              <Card
                key={getString(get(s, "id")) || `card-${idx}`}
                className="cursor-pointer"
                onClick={() => navigate({ pathname: location.pathname, search: `?step=${stepNo}` })}
              >
                <CardHeader className="space-y-2">
                  <div className="flex items-center justify-between gap-4">
                    <CardTitle className="text-base">
                      {stepNo}. {stepTitle}
                    </CardTitle>
                    {selector ? <Badge variant="outline">{selector}</Badge> : null}
                  </div>
                  {target ? <div className="text-xs text-muted-foreground">{target}</div> : null}
                </CardHeader>
                <CardContent className="space-y-4">
                  {stepDesc ? <div className="text-sm text-muted-foreground">{stepDesc}</div> : null}
                  {img ? (
                    <div className="w-full">
                      <img src={img} alt={stepTitle} className="w-full max-h-[420px] object-contain rounded-md border bg-muted" />
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>

        <div className="text-xs text-muted-foreground text-center py-6">
          Generated by PathSmart
        </div>
    </div>
  );
}
