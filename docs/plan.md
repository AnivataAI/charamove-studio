# Plan

Decided 12-09 by the site owner:

- The standalone studio comes before the site's own editing page.
- It is for any creator. It works locally, with no site account; connecting to the site comes later.
- The studio is closed source, in this private repository.

## Order

1. **First version (this):** open, edit (take off, recolour, place), save as versions, go back, export. Preview through the player's `previewEdits`.
2. **Pieces from the import pipeline:** when packages come split piece by piece (playback version 9, piece table), the panel names pieces by their labels and edits them by piece id. This already works from the table, but has only been tried on hand-made data.
3. **How a piece moves (done 12-09):** pick one of none, sway, hang or float, with "too soft" / "too stiff" (the record's `motion` step; the player's human-set source).
4. **Adding a piece:** from a picture or another figure done 12-09; generating one generate a new accessory through the rig service. This needs the network and an account there.
5. **Engine export:** the format plus plugins, starting with Godot, and image sequences as a fallback.
6. **Connecting to the site:** sign in, open the site's figures, and save back. The page then sits on a site host (`StudioHost`), and package ids follow the site's.
