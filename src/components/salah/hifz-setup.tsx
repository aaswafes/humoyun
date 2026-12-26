"use client";

import * as React from "react";
import { dayNameOf } from "@/lib/date";
import { Button, Input, Segmented } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/overlays";
import { Field, Select } from "@/components/ui/form";
import { CAPACITY_OPTIONS, type HifzDirection, type HifzMode } from "./hifz";
import { SURAHS, TOTAL_AYAHS, ayahNo, ayahOf, pagesLabel, surah } from "./surahs";
import type { HifzState } from "./hifz-store";

// =========================================================
// Setting hifz up, or correcting where you stand.
//
// "Where you are" is asked the way a person says it: going back from
// An-Nas, "I know from Ash-Shams to the end"; going forward, "from
// Al-Fatihah through Al-Baqarah". Saving a new position stamps `edgeAt`, so
// it wins over every lesson logged before it — that is how a wrong count
// gets corrected without editing history.
// =========================================================

const SIZES = ["0.25", "0.5", "0.75", "1", "1.5", "2"] as const;
const SIZE_LABEL: Record<string, string> = {
  "0.25": "A quarter page (3–4 lines)",
  "0.5": "Half a page",
  "0.75": "Three quarters of a page",
  "1": "One page",
  "1.5": "A page and a half",
  "2": "Two pages",
};

/** The form's "from surah R, ayah N" → the stored edge, and back. */
function toEdge(direction: HifzDirection, reach: number, ayah: number): number {
  if (reach === 0) return direction === "back" ? TOTAL_AYAHS + 1 : 1;
  const max = surah(reach).ayahs;
  if (direction === "back") return ayahNo(reach, Math.max(1, Math.min(max, ayah || 1)));
  return ayahNo(reach, Math.max(1, Math.min(max, ayah || max))) + 1;
}

function fromEdge(direction: HifzDirection, edge: number): { reach: number; ayah: number } {
  if (direction === "back") {
    if (edge > TOTAL_AYAHS) return { reach: 0, ayah: 0 };
    const x = ayahOf(edge);
    return { reach: x.s, ayah: x.a };
  }
  if (edge <= 1) return { reach: 0, ayah: 0 };
  const x = ayahOf(edge - 1);
  return { reach: x.s, ayah: x.a };
}

export function HifzSetup({ state, today, onClose }: { state: HifzState; today: string; onClose: () => void }) {
  const p = state.prefs;
  const initial = fromEdge(p.direction, state.edge);

  const [direction, setDirection] = React.useState<HifzDirection>(p.direction);
  const [reach, setReach] = React.useState(String(initial.reach));
  const [ayah, setAyah] = React.useState(initial.ayah ? String(initial.ayah) : "");
  const [size, setSize] = React.useState(String(p.size));
  const [capacity, setCapacity] = React.useState(p.capacity != null ? String(p.capacity) : "none");
  const [mode, setMode] = React.useState<HifzMode>(p.mode);
  const [rest, setRest] = React.useState(p.restDay == null ? "none" : String(p.restDay));
  const [pledge, setPledge] = React.useState(p.pledge ? String(p.pledge) : "");

  const reachN = Number(reach);
  const edge = toEdge(direction, reachN, Math.round(Number(ayah) || 0));

  const reachOptions = [
    { value: "0", label: "Nothing yet" },
    ...(direction === "back" ? [...SURAHS].reverse() : SURAHS).map((s) => ({
      value: String(s.n),
      label: `${s.n}. ${s.name}`,
    })),
  ];

  function save() {
    const moved = direction !== p.direction || edge !== state.edge;
    state.setPrefs({
      on: true,
      direction,
      ...(moved || !p.on ? { edge, edgeAt: new Date().toISOString() } : {}),
      size: Number(size),
      capacity: capacity === "none" ? null : Number(capacity),
      mode,
      restDay: rest === "none" ? null : Number(rest),
      pledge: Math.max(0, Math.round(Number(pledge.replace(/[^\d]/g, "")) || 0)),
      ...(!p.on ? { startedOn: today } : {}),
    });
    onClose();
  }

  return (
    <Modal open onClose={onClose} title={p.on ? "Hifz settings" : "Set up hifz"} width={520}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="max-h-[62dvh] space-y-4 overflow-y-auto overscroll-contain px-4 py-4 max-md:max-h-[calc(var(--vvh-app)-var(--safe-top)-120px)]">
        <Field label="Direction" description={direction === "back" ? "From Juz 30 towards the start, the way most schools teach it." : "From Al-Fatihah onwards."}>
          {(w) => (
            <div id={w.id}>
              <Segmented
                value={direction}
                onChange={(d) => {
                  setDirection(d);
                  setReach("0");
                  setAyah("");
                }}
                options={[
                  { value: "back", label: "From An-Nas back" },
                  { value: "forward", label: "From Al-Fatihah" },
                ]}
              />
            </div>
          )}
        </Field>

        <Field
          label={direction === "back" ? "Memorised from which surah to An-Nas" : "Memorised from Al-Fatihah through which surah"}
          description="Where what you know by heart begins."
        >
          <Select value={reach} options={reachOptions} onChange={setReach} />
        </Field>

        {reachN > 0 && (
          <Field
            label={direction === "back" ? `Starting at ayah of ${surah(reachN).name}` : `Up to ayah of ${surah(reachN).name}`}
            description={
              direction === "back"
                ? `Leave empty for the whole surah. So far: from ${pagesLabel(edge, edge)} to the end.`
                : `Leave empty for the whole surah (${surah(reachN).ayahs} ayahs).`
            }
          >
            <Input inputMode="numeric" placeholder={direction === "back" ? "1" : String(surah(reachN).ayahs)} value={ayah} onChange={(e) => setAyah(e.target.value.replace(/[^\d]/g, ""))} className="w-28" />
          </Field>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="In one hour I can learn" description="Test it once: learn for an hour and see.">
            <Select
              value={capacity}
              options={[{ value: "none", label: "Not tested yet" }, ...CAPACITY_OPTIONS.map((o) => ({ value: String(o.value), label: o.label, description: o.hint }))]}
              onChange={(v) => {
                setCapacity(v);
                if (v !== "none" && (SIZES as readonly string[]).includes(v)) setSize(v);
              }}
            />
          </Field>
          <Field label="Daily lesson" description="Your hour's worth. Lighter is better than skipped.">
            <Select value={size} options={SIZES.map((s) => ({ value: s, label: SIZE_LABEL[s] }))} onChange={setSize} />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Time you have" description={mode === "work" ? "About an hour, in the evening." : "Four or five hours a day."}>
            {(w) => (
              <div id={w.id}>
                <Segmented
                  value={mode}
                  onChange={setMode}
                  options={[
                    { value: "work", label: "Working" },
                    { value: "full", label: "Full time" },
                  ]}
                />
              </div>
            )}
          </Field>
          <Field label="Rest day" description="No new lesson that day.">
            <Select
              value={rest}
              options={[{ value: "none", label: "No rest day" }, ...[0, 1, 2, 3, 4, 5, 6].map((d) => ({ value: String(d), label: dayNameOf(d, "long") }))]}
              onChange={setRest}
            />
          </Field>
        </div>

        <Field label="Sadaqa for a missed day" description="In so'm. Leave empty for no pledge." hint="optional">
          <Input inputMode="numeric" placeholder="10000" value={pledge} onChange={(e) => setPledge(e.target.value.replace(/[^\d]/g, ""))} className="w-40" />
        </Field>

        </div>
        <div className="flex items-center gap-2 border-t border-line px-4 py-3">
          <div className="flex-1" />
          <Button type="button" size="sm" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" variant="primary">{p.on ? "Save" : "Start"}</Button>
        </div>
      </form>
    </Modal>
  );
}
