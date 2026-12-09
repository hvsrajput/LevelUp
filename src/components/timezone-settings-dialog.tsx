// =============================================================================
// Timezone Settings Dialog: View and change IANA timezone
// =============================================================================

"use client";

import { useState, useEffect, useTransition } from "react";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Wand2, Check, Loader2 } from "lucide-react";
import { LoadingSkeleton, Skeleton } from "@/components/ui/skeleton";
import { isValidIanaTimezone, DEFAULT_TIMEZONE } from "@/lib/date";

const COMMON_TIMEZONES = [
  "Asia/Kolkata",
  "America/New_York",
  "America/Los_Angeles",
  "America/Chicago",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "Asia/Tokyo",
  "Asia/Singapore",
  "Asia/Dubai",
  "Australia/Sydney",
  "UTC",
];

interface TimezoneSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function TimezoneSettingsDialog({
  open,
  onOpenChange,
}: TimezoneSettingsDialogProps) {
  const [currentTimezone, setCurrentTimezone] = useState(DEFAULT_TIMEZONE);
  const [selectedTz, setSelectedTz] = useState(DEFAULT_TIMEZONE);
  const [isLoading, setIsLoading] = useState(true);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;

    let ignore = false;
    fetch("/api/user/timezone")
      .then((res) => { if (!res.ok) throw new Error("Timezone unavailable"); return res.json(); })
      .then((data) => {
        if (!ignore && data?.timezone) {
          setCurrentTimezone(data.timezone);
          setSelectedTz(data.timezone);
        }
      })
      .catch(() => { if (!ignore) setError("Could not load your timezone. Close this dialog and try again."); })
      .finally(() => {
        if (!ignore) setIsLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [open]);

  const handleDetectBrowser = () => {
    try {
      const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (detected && isValidIanaTimezone(detected)) {
        setSelectedTz(detected);
      }
    } catch {}
  };

  const handleClose = () => {
    setSavedSuccess(false);
    onOpenChange(false);
  };

  const handleSave = () => {
    if (!isValidIanaTimezone(selectedTz)) return;

    startTransition(async () => {
      setError("");
      try {
        const res = await fetch("/api/user/timezone", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ timezone: selectedTz }),
        });

        if (!res.ok) throw new Error("Timezone save failed");
        {
          setCurrentTimezone(selectedTz);
          setSavedSuccess(true);
          setTimeout(() => {
            handleClose();
            window.location.reload();
          }, 800);
        }
      } catch (err) {
        console.error("Failed to save timezone", err);
        setError("Could not save your timezone. Choose a timezone and try again.");
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={(val) => {
      if (!val) setSavedSuccess(false);
      onOpenChange(val);
    }}>
      <DialogContent size="md" className="rounded-2xl border-border/70">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
            Timezone Settings
          </DialogTitle>
          <DialogDescription className="text-secondary text-xs mt-1">
            Your practice streaks and calendar days are calculated in your configured timezone.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4 py-4 min-w-0">
          <p role="status" className="sr-only">{savedSuccess ? "Timezone saved." : ""}</p>
          {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
          {isLoading ? (
            <LoadingSkeleton label="Loading timezone…" className="space-y-4">
              <div className="space-y-2">
                <Skeleton className="h-3 w-28" />
                <Skeleton className="h-9 w-full" />
              </div>
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-3 w-32" />
                <Skeleton className="h-8 w-24" />
              </div>
            </LoadingSkeleton>
          ) : (
            <>
              <div className="space-y-1.5 min-w-0">
                <Label htmlFor="tz-select" className="text-xs font-semibold text-foreground">Current Timezone</Label>
                <Select
                  value={selectedTz}
                  onValueChange={(val) => {
                    if (val) setSelectedTz(val);
                  }}
                  disabled={isLoading || isPending}
                >
                  <SelectTrigger id="tz-select" className="h-9 bg-tint/50 border border-border/60 rounded-lg text-xs focus-visible:border-foreground/60">
                    <SelectValue placeholder="E.g., UTC…" />
                  </SelectTrigger>
                  <SelectContent className="max-h-60 rounded-xl border border-border/70">
                    {!COMMON_TIMEZONES.includes(selectedTz) && (
                      <SelectItem value={selectedTz}>{selectedTz} (Custom)</SelectItem>
                    )}
                    {COMMON_TIMEZONES.map((tz) => (
                      <SelectItem key={tz} value={tz}>
                        <span translate="no">{tz}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center justify-between text-xs text-secondary pt-1 min-w-0">
                <span className="font-medium">Detected browser timezone</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleDetectBrowser}
                  className="h-8 text-xs gap-1.5 rounded-lg bg-card border-border/70 font-semibold hover:bg-tint"
                >
                  <Wand2 className="h-3.5 w-3.5 text-secondary" />
                  Auto-detect
                </Button>
              </div>
            </>
          )}
        </DialogBody>

        <DialogFooter className="flex items-center justify-between sm:justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
            className="h-9 rounded-lg text-secondary hover:text-foreground font-semibold text-xs"
          >
            Cancel
          </Button>

          <Button
            type="button"
            onClick={handleSave}
            disabled={isPending || selectedTz === currentTimezone}
            className="gap-1.5 rounded-lg font-semibold shadow-sm h-9 text-xs"
          >
            {savedSuccess ? (
              <>
                <Check className="h-4 w-4" />
                Saved!
              </>
            ) : isPending ? (
              <><Loader2 aria-hidden="true" className="size-3.5 animate-spin" /> Saving…</>
            ) : (
              "Save Timezone"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
