import { registerMarkerCases } from "./reference-geometry-browser-markers";
import { registerKerningCases } from "./reference-geometry-browser-kerning";
import { registerLowContrastCases } from "./reference-geometry-browser-low-contrast";
import { registerSizingCases } from "./reference-geometry-browser-sizing";
import { registerCaptureCases } from "./reference-geometry-browser-capture";
import { registerAaCases } from "./reference-geometry-browser-aa";
import { registerProjectionSuite } from "./reference-geometry-browser-projection";
import { registerProjectionIds } from "./reference-geometry-browser-projection-ids";
import { registerFontIsolation } from "./reference-geometry-browser-font-isolation";

registerMarkerCases();
registerKerningCases();
registerLowContrastCases();
registerSizingCases();
registerCaptureCases();
registerAaCases();
registerProjectionSuite();
registerProjectionIds();
registerFontIsolation();
