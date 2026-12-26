import type { PageHandle } from "./official-renderer-types";
import type { RawMetricsWindow, BrowserBBoxObservation, CanvasMeasureTextObservation, SvgLengthListObservation, SvgTextGeometryObservation } from "./official_raw_metrics_diagnostic-types";

export async function installRawMetricsObserver(page: PageHandle): Promise<void> {
  await page.evaluate(() => {
    const host = window as RawMetricsWindow;
    if (host.__katanaRawMetrics !== undefined) {
      throw new Error("Raw metrics observer is already registered");
    }
    const bboxCalls: BrowserBBoxObservation[] = [];
    const canvasMeasureTextCalls: CanvasMeasureTextObservation[] = [];
    const originalGetBBox = SVGGraphicsElement.prototype.getBBox;
    const originalMeasureText = CanvasRenderingContext2D.prototype.measureText;
    const recordBBox = (
      element: SVGGraphicsElement,
      style: CSSStyleDeclaration,
      localBox: { x: number; y: number; width: number; height: number } | null,
      error: string | null,
      textGeometry: SvgTextGeometryObservation[],
      textGeometryError: string | null,
    ) => {
      bboxCalls.push({
        callIndex: bboxCalls.length,
        tagName: element.localName,
        id: element.getAttribute("id"),
        className: element.getAttribute("class"),
        transform: element.getAttribute("transform"),
        text: element.textContent,
        finalClassName: null,
        finalTransform: null,
        finalText: null,
        fontFamily: style.fontFamily,
        fontSize: style.fontSize,
        fontWeight: style.fontWeight,
        localBox,
        error,
        textGeometry,
        textGeometryError,
        node: element,
      });
    };
    const finiteNumber = (value: unknown): number | null =>
      typeof value === "number" && Number.isFinite(value) ? value : null;
    const readLengthList = (
      node: SVGTextPositioningElement,
      name: "x" | "y" | "dx" | "dy",
    ): SvgLengthListObservation => {
      const attribute = node.getAttribute(name);
      try {
        const animated = node[name];
        const list = animated?.baseVal;
        if (list === undefined || typeof list.numberOfItems !== "number") {
          return {
            attribute,
            items: [],
            diagnosticError: `SVGLengthList baseVal API unavailable: ${name}`,
          };
        }
        const items: SvgLengthListObservation["items"] = [];
        for (let index = 0; index < list.numberOfItems; index += 1) {
          const item = list.getItem(index);
          items.push({
            value: finiteNumber(item.value),
            valueInSpecifiedUnits: finiteNumber(item.valueInSpecifiedUnits),
            unitType: finiteNumber(item.unitType),
          });
        }
        return { attribute, items, diagnosticError: null };
      } catch (error) {
        return {
          attribute,
          items: [],
          diagnosticError: error instanceof Error ? error.message : String(error),
        };
      }
    };
    const unavailableStartPosition = (message: string) => ({
      startPosition: null,
      startPositionDiagnosticError: message,
    });
    const measureStartPosition = (node: SVGTextPositioningElement) => {
      try {
        const point = node.getStartPositionOfChar(0);
        const x = finiteNumber(point.x);
        const y = finiteNumber(point.y);
        if (x === null || y === null)
          return unavailableStartPosition("getStartPositionOfChar returned non-finite coordinates");
        return { startPosition: { x, y }, startPositionDiagnosticError: null };
      } catch (error) {
        return unavailableStartPosition(error instanceof Error ? error.message : String(error));
      }
    };
    const readStartPosition = (node: SVGTextPositioningElement) => {
      if (node.textContent === null || node.textContent.length === 0)
        return unavailableStartPosition("empty text");
      if (typeof node.getStartPositionOfChar !== "function")
        return unavailableStartPosition("getStartPositionOfChar API unavailable");
      return measureStartPosition(node);
    };
    const readTextGeometry = (
      element: SVGGraphicsElement,
    ): { observations: SvgTextGeometryObservation[]; error: string | null } => {
      try {
        const nodes: SVGTextPositioningElement[] = [];
        if (element.localName === "text" || element.localName === "tspan") {
          nodes.push(element as unknown as SVGTextPositioningElement);
        }
        for (const node of element.querySelectorAll("text, tspan")) {
          nodes.push(node as SVGTextPositioningElement);
        }
        return {
          observations: nodes.map((node) => {
            const text = node.textContent;
            const { startPosition, startPositionDiagnosticError } = readStartPosition(node);
            const lengths = {
              x: readLengthList(node, "x"),
              y: readLengthList(node, "y"),
              dx: readLengthList(node, "dx"),
              dy: readLengthList(node, "dy"),
            };
            const diagnosticErrors = [
              startPositionDiagnosticError,
              lengths.x.diagnosticError,
              lengths.y.diagnosticError,
              lengths.dx.diagnosticError,
              lengths.dy.diagnosticError,
            ].filter((value): value is string => value !== null);
            return {
              tagName: node.localName,
              id: node.getAttribute("id"),
              className: node.getAttribute("class"),
              text,
              ...lengths,
              startPosition,
              startPositionDiagnosticError,
              diagnosticError: diagnosticErrors.length === 0 ? null : diagnosticErrors.join("; "),
            };
          }),
          error: null,
        };
      } catch (error) {
        return {
          observations: [],
          error: error instanceof Error ? error.message : String(error),
        };
      }
    };
    SVGGraphicsElement.prototype.getBBox = function (...args) {
      const style = getComputedStyle(this);
      try {
        const box = originalGetBBox.apply(this, args);
        const textGeometry = readTextGeometry(this);
        recordBBox(
          this,
          style,
          { x: box.x, y: box.y, width: box.width, height: box.height },
          null,
          textGeometry.observations,
          textGeometry.error,
        );
        return box;
      } catch (error) {
        const textGeometry = readTextGeometry(this);
        recordBBox(
          this,
          style,
          null,
          error instanceof Error ? error.message : String(error),
          textGeometry.observations,
          textGeometry.error,
        );
        throw error;
      }
    };
    CanvasRenderingContext2D.prototype.measureText = function (text) {
      const metrics = originalMeasureText.call(this, text);
      const value = (key: keyof TextMetrics): number | null => {
        const candidate = metrics[key];
        return typeof candidate === "number" && Number.isFinite(candidate) ? candidate : null;
      };
      canvasMeasureTextCalls.push({
        callIndex: canvasMeasureTextCalls.length,
        text: String(text),
        font: this.font,
        textAlign: this.textAlign,
        textBaseline: this.textBaseline,
        width: metrics.width,
        actualBoundingBoxLeft: value("actualBoundingBoxLeft"),
        actualBoundingBoxRight: value("actualBoundingBoxRight"),
        actualBoundingBoxAscent: value("actualBoundingBoxAscent"),
        actualBoundingBoxDescent: value("actualBoundingBoxDescent"),
      });
      return metrics;
    };
    host.__katanaRawMetrics = { bboxCalls, canvasMeasureTextCalls };
  });
}
