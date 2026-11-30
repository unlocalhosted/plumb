// oxc's parser and resolver allocate with mimalloc, which keeps memory it has freed for later instead of handing it
// back. Parsing Twenty's 7,787 modules left 571 MB held once the parse was over; told to hand freed memory back at
// once, 127 MB. A session parses on several threads and in several phases, and the held memory added up to about
// 1.3 GB of a 2.5 GB session (2026-11-30). mimalloc reads the setting once, when the native library is loaded, so this
// module is the first import of every entry point and thread. A value the person set is kept.
process.env.MIMALLOC_PURGE_DELAY ??= '0';

/** The young-object space each session thread may use. V8 sized it by the machine and kept the space reserved: on
 * Twenty the two threads held 607 MB of heap around 330 MB of live data. At 8 MB a session settles at 965-979 MB
 * there (1.07-1.1 GB at 32 MB, 1.25-1.29 GB uncapped), with no slower start (2026-11-30). PLUMBER_YOUNG_MB changes it. */
export function threadLimits(): { maxYoungGenerationSizeMb: number } {
  const young = Number(process.env.PLUMBER_YOUNG_MB);
  return { maxYoungGenerationSizeMb: Number.isFinite(young) && young > 0 ? young : 8 };
}
