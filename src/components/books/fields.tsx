// Books builds its forms from the same small controls as Films & Anime and
// YouTube, which live in components/watch/watch-fields. This module used to be
// a copy of them, and the copy had drifted: a lighter caption than the kit's,
// the "optional" hint beside the caption instead of at the end of the row, a
// label pointing at the colour swatches, a number field that hid its focus
// ring and a date field whose ring sat outside its border. It only passes the
// shared ones through now, so the book sheet and the plan and session forms
// keep their imports.
export { DateField, Field, NumberField, RatingStars, SuggestInput } from "@/components/watch/watch-fields";
