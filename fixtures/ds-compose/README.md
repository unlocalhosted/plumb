A published design-system library whose own blocks compose its own parts, the way MetalUI's do (0.12 review, rounds 5-7).
Composition plumber must leave alone: a tool strip and a button group that clear the Button's side padding, an island
that clears its background and shadow where it is flush, and a link card that gives its Chip the system's own focus-ring
utility (written in a stylesheet the theme imports), and an Indicator given the same corners as the track it sits in, by
a class (a pill strip) and by a stylesheet (`.track .glide` beside `.track`). Overrides it must still report: a banner that gives the Button new raw corners and a raw red, and a colour cue
that puts a different shared space token on its Well (a competing value, as neon's review of the rc.11 rule put it), a Pad
given corners other than its own, and an Indicator given corners its track doesn't have (a pill in a square strip, 4px
in a 12px rail).
