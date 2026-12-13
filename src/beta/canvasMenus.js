// What each right-click menu holds (owner, 2026-12-13). Plain functions
// from a context to ContextMenu items, so they're tested without a browser;
// BetaEditor supplies the actions.
//
// - shapeMenu: a shape (or the selection it's part of): a row of edit
//   icons, Arrange ▸ and Transform ▸, then Hide / Lock / Rename / colour.
// - viewMenu: an empty spot on the ball or around it: view things only
//   (owner's choice): fit, zoom, ball and canvas colour, reference image,
//   panels.
// - imageMenu: the reference image.

/** "Circle", "Circle and 2 more". */
export function targetHeading(names) {
  if (names.length <= 1) return names[0] ?? "";
  return `${names[0]} and ${names.length - 1} more`;
}

/**
 * ctx: {
 *   names: [string]            the shapes' display names (labels first)
 *   locked, hidden: boolean    all targets locked / hidden
 *   single: boolean            exactly one shape
 *   atTop, atBottom: boolean   (single) already the top / bottom layer
 *   key(action) → "Ctrl+C"|null
 *   hasClipboard, copiedColour (hex|null)
 *   do: { cut, copy, paste, duplicate, remove, toFront, forward, backward,
 *         toBack, flipX, flipY, rotate90, resetRotation, resetSize,
 *         toggleHidden, toggleLocked, rename, copyColour, pasteColour }
 * }
 *
 * Kept short (owner, 2026-12-13: "too big"): the edit actions are one row
 * of icons, Arrange and Transform are submenus, the rest are rows.
 */
export function shapeMenu(ctx) {
  const d = ctx.do;
  const k = ctx.key;
  const lockedWhy = "Unlock it first";
  const edit = !ctx.locked;
  return [
    { heading: targetHeading(ctx.names) },
    {
      icons: [
        { icon: "cut", label: "Cut", hint: k("cut"), run: d.cut, disabled: !edit, why: lockedWhy },
        { icon: "copy", label: "Copy", hint: k("copy"), run: d.copy, disabled: !edit, why: lockedWhy },
        { icon: "paste", label: "Paste", hint: k("paste"), run: d.paste, disabled: !ctx.hasClipboard, why: "Copy a shape first" },
        { icon: "duplicate", label: "Duplicate", hint: k("duplicate"), run: d.duplicate, disabled: !edit, why: lockedWhy },
        { icon: "trash", label: "Delete", hint: k("delete"), run: d.remove, danger: true, disabled: !edit, why: lockedWhy },
      ],
    },
    "-",
    {
      label: "Arrange",
      sub: [
        { label: "Bring to front", run: d.toFront, disabled: ctx.single && ctx.atTop, why: "Already on top" },
        { label: "Bring forward", run: d.forward, disabled: !ctx.single || ctx.atTop, why: ctx.single ? "Already on top" : "One shape at a time" },
        { label: "Send backward", run: d.backward, disabled: !ctx.single || ctx.atBottom, why: ctx.single ? "Already at the bottom" : "One shape at a time" },
        { label: "Send to back", run: d.toBack, disabled: ctx.single && ctx.atBottom, why: "Already at the bottom" },
      ],
    },
    {
      label: "Transform",
      disabled: !edit,
      why: lockedWhy,
      sub: [
        { label: "Flip horizontally", hint: k("flipX"), run: d.flipX },
        { label: "Flip vertically", hint: k("flipY"), run: d.flipY },
        { label: "Rotate 90°", run: d.rotate90 },
        "-",
        { label: "Reset rotation", run: d.resetRotation },
        { label: "Reset size", run: d.resetSize },
      ],
    },
    "-",
    { label: ctx.hidden ? "Show" : "Hide", run: d.toggleHidden },
    { label: ctx.locked ? "Unlock" : "Lock", run: d.toggleLocked },
    { label: "Rename…", run: d.rename, disabled: !ctx.single, why: "One shape at a time" },
    "-",
    { label: "Copy colour", run: d.copyColour },
    {
      label: "Paste colour",
      run: d.pasteColour,
      swatch: ctx.copiedColour,
      disabled: !ctx.copiedColour || !edit,
      why: ctx.copiedColour ? lockedWhy : "Copy a colour first",
    },
  ];
}

/**
 * ctx: { onBall, hasImage, imageVisible, panelsOpen, previewOpen, key(action),
 *        do: { fit, zoomIn, zoomOut, zoom100, baseColour, canvasColour, addImage, editImage,
 *              toggleImage, togglePanels, togglePreview } }
 */
export function viewMenu(ctx) {
  const d = ctx.do;
  return [
    { heading: ctx.onBall ? "The ball" : "View" },
    { label: "Fit the ball to the window", run: d.fit },
    { label: "Zoom in", run: d.zoomIn },
    { label: "Zoom out", run: d.zoomOut },
    { label: "Zoom to 100%", run: d.zoom100 },
    "-",
    { label: "Ball colour…", run: d.baseColour },
    { label: "Canvas colour…", run: d.canvasColour },
    ctx.hasImage
      ? { label: "Edit the reference image", hint: ctx.key("editImage"), run: d.editImage }
      : { label: "Add a reference image…", run: d.addImage },
    ...(ctx.hasImage ? [{ label: ctx.imageVisible ? "Hide the reference image" : "Show the reference image", run: d.toggleImage }] : []),
    "-",
    { label: ctx.panelsOpen ? "Hide panels" : "Show panels", hint: ctx.key("togglePanels"), run: d.togglePanels },
    { label: ctx.previewOpen ? "Close the bonk.io preview" : "Preview in every size", hint: ctx.key("preview"), run: d.togglePreview },
  ];
}

/** ctx: { visible, behind, key(action), do: { edit, toggle, fit, toggleBehind, remove } } */
export function imageMenu(ctx) {
  const d = ctx.do;
  return [
    { heading: "Reference image" },
    { label: "Edit it", hint: ctx.key("editImage"), run: d.edit },
    { label: ctx.visible ? "Hide it" : "Show it", run: d.toggle },
    { label: "Fit to the ball", run: d.fit },
    { label: ctx.behind ? "Bring in front of the shapes" : "Send behind the shapes", run: d.toggleBehind },
    "-",
    { label: "Remove…", danger: true, next: () => [{ text: "Remove the reference image? It's only in this browser." }, { label: "Remove it", danger: true, run: d.remove }, { label: "Keep it", run: () => {} }] },
  ];
}
