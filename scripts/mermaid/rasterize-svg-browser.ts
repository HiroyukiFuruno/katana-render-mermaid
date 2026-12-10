import { DiagramTheme } from "./diagram_theme";

export function rasterCaptureHtml(theme: DiagramTheme): string {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;background:${theme.canvasBackground};color:${theme.text};color-scheme:${theme.colorScheme()};font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
#capture{display:flex;align-items:center;justify-content:center;overflow:hidden;padding:12px;box-sizing:border-box;background:${theme.canvasBackground}}
#diagram{max-width:100%;max-height:100%;display:flex;align-items:center;justify-content:center}
#diagram svg{max-width:100%;max-height:100%}
</style></head><body><div id="capture"><div id="diagram"></div></div></body></html>`;
}
