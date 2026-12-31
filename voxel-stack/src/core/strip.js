export function spriteStackStripSize(width, depth, height, options = {}) {
  const padding = Math.max(0, options.padding ?? 0);
  const layout = options.layout ?? "horizontal";
  const cellW = width + padding * 2;
  const cellH = depth + padding * 2;

  if (layout === "vertical") {
    return {
      width: cellW,
      height: cellH * height,
      cellWidth: cellW,
      cellHeight: cellH,
      columns: 1,
      rows: height,
      padding,
      layout,
    };
  }

  if (layout === "grid") {
    const columns = Math.max(1, options.columns ?? Math.ceil(Math.sqrt(height)));
    const rows = Math.ceil(height / columns);
    return {
      width: cellW * columns,
      height: cellH * rows,
      cellWidth: cellW,
      cellHeight: cellH,
      columns,
      rows,
      padding,
      layout,
    };
  }

  return {
    width: cellW * height,
    height: cellH,
    cellWidth: cellW,
    cellHeight: cellH,
    columns: height,
    rows: 1,
    padding,
    layout: "horizontal",
  };
}

export function spriteStackCellOrigin(layerIndex, width, depth, options = {}) {
  const size = spriteStackStripSize(width, depth, Math.max(layerIndex + 1, 1), options);
  const col = layerIndex % size.columns;
  const row = Math.floor(layerIndex / size.columns);
  return {
    x: col * size.cellWidth + size.padding,
    y: row * size.cellHeight + size.padding,
    cellWidth: size.cellWidth,
    cellHeight: size.cellHeight,
  };
}

export function describeStrip(volume, options = {}) {
  const size = spriteStackStripSize(volume.width, volume.depth, volume.height, options);
  const cells = [];
  for (let z = 0; z < volume.height; z += 1) {
    cells.push({
      layer: z,
      ...spriteStackCellOrigin(z, volume.width, volume.depth, options),
    });
  }
  return { ...size, cells };
}
