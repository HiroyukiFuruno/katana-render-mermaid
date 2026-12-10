import { DiagramTheme } from "./diagram_theme";
import { rasterCaptureHtml } from "./rasterize-svg-browser";
import { svgViewBoxSize } from "./svg-viewbox-size";

export function nativeFrameCaptureWrapper(
  svg: string,
  dimensions: { width: number; height: number },
): string {
  const naturalSize = svgViewBoxSize(svg),
    diagramStyle =
      naturalSize === undefined
        ? ""
        : ` style="width:${naturalSize.width}px;height:${naturalSize.height}px"`;
  return rasterCaptureHtml(DiagramTheme.parse("dark"))
    .replace(
      '<div id="capture">',
      `<div id="capture" style="width:${dimensions.width}px;height:${dimensions.height}px">`,
    )
    .replace('<div id="diagram"></div>', `<div id="diagram"${diagramStyle}>${svg}</div>`);
}
