// =========================================================
// Tajweed rules → the colour family each is drawn in.
//
// The source marks eighteen rules; a reader cannot hold eighteen colours in
// mind, and a printed tajweed mushaf does not ask them to. So rules that are
// read the same way share a colour, in the families the printed mushafs use:
// reds for the long vowels (darker is longer), greens for the nasal sounds,
// blue for the echo, grey for what is written but not read.
// =========================================================

export type TajweedGroup =
  | "madd6" | "madd45" | "madd246" | "madd2"
  | "ghunnah" | "idgham" | "ikhfa" | "iqlab"
  | "qalqalah" | "silent";

const GROUP_OF: Record<string, TajweedGroup> = {
  madda_necessary: "madd6",
  madda_obligatory: "madd45",
  madda_obligatory_mottasel: "madd45",
  madda_obligatory_monfasel: "madd45",
  madda_permissible: "madd246",
  madda_normal: "madd2",
  ghunnah: "ghunnah",
  idgham_ghunnah: "idgham",
  idgham_shafawi: "idgham",
  ikhafa: "ikhfa",
  ikhafa_shafawi: "ikhfa",
  iqlab: "iqlab",
  qalaqah: "qalqalah",
  ham_wasl: "silent",
  laam_shamsiyah: "silent",
  slnt: "silent",
  idgham_wo_ghunnah: "silent",
  idgham_mutajanisayn: "silent",
  idgham_mutaqaribayn: "silent",
};

/** Unknown rules are drawn in plain ink rather than guessed at. */
export function groupOf(rule: string): TajweedGroup | undefined {
  return GROUP_OF[rule];
}

export const LEGEND: { group: TajweedGroup; label: string; hint: string }[] = [
  { group: "madd6", label: "Necessary madd", hint: "6 counts" },
  { group: "madd45", label: "Obligatory madd", hint: "4–5 counts" },
  { group: "madd246", label: "Permissible madd", hint: "2, 4 or 6" },
  { group: "madd2", label: "Natural madd", hint: "2 counts" },
  { group: "ghunnah", label: "Ghunnah", hint: "nasal, 2 counts" },
  { group: "idgham", label: "Idgham with ghunnah", hint: "merged, nasal" },
  { group: "ikhfa", label: "Ikhfa", hint: "hidden, nasal" },
  { group: "iqlab", label: "Iqlab", hint: "noon read as meem" },
  { group: "qalqalah", label: "Qalqalah", hint: "the echo" },
  { group: "silent", label: "Not read", hint: "silent or merged" },
];
