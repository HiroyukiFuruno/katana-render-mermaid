pub(super) const RAW_GEOMETRY_DRIVER_PREFIX: &str = r#"const vendor = globalThis.mermaid ?? globalThis.window.mermaid;
if (!vendor || typeof vendor.render !== 'function') throw new Error('vendor absent');
let initializeInput, renderInput, svgId, renderCalls = 0;
let fontMeasureCalls = 0, svgFontMetricCalls = 0;
const svgFontMetricObservations = [];
let selectedMetricCalls = 0, selectedMetricDuplicateCalls = 0;
const svgFontMetricTraceLimit = 32;
const recordAllSvgFontMetrics = metricLabels.length === 0;
const svgTextBoxObservations = [];
const svgTextBoxTraceLimit = 16;
const originalInitialize = vendor.initialize.bind(vendor);
const originalRender = vendor.render.bind(vendor);
const originalMeasureText = globalThis.__katanaMeasureText;
const originalMeasureSvgTextMetrics = globalThis.__katanaMeasureSvgTextMetrics;
if (productionEntryPoint && (typeof originalMeasureText !== 'function' || typeof originalMeasureSvgTextMetrics !== 'function'))
  throw new Error('native font callbacks absent');
if (actorLabels.length > 0) {
  const documentBody = globalThis.document?.body;
  const elementPrototype = documentBody && Object.getPrototypeOf(documentBody);
  const originalGetBBox = elementPrototype?.getBBox;
  if (typeof originalGetBBox !== 'function') throw new Error('DOM getBBox absent');
  elementPrototype.getBBox = function(...args) {
    const parent = this.parentNode;
    const body = globalThis.document?.body;
    const text = String(this.textContent ?? '');
    const isActorMeasure = this.localName === 'text' && parent?.localName === 'svg'
      && parent.parentNode === body && actorLabels.includes(text);
    const box = originalGetBBox.apply(this, args);
    if (!isActorMeasure) return box;
    if (svgTextBoxObservations.length >= svgTextBoxTraceLimit)
      throw new Error('actor SVG text-box diagnostic trace limit exceeded');
    const attributeNames = ['class', 'x', 'y', 'text-anchor', 'font-family', 'font-size', 'font-weight', 'style'];
    const styleNames = ['font-family', 'font-size', 'font-weight', 'font-style', 'line-height'];
    const attributes = Object.fromEntries(attributeNames.map(name => [name, this.getAttribute(name)]));
    const styles = Object.fromEntries(styleNames.map(name => [name, this.style?.getPropertyValue(name) ?? '']));
    svgTextBoxObservations.push({
      ordinal: svgTextBoxObservations.length,
      node: {tagName: this.tagName, localName: this.localName, namespaceURI: this.namespaceURI, text, attributes, styles,
        parent: {tagName: parent.tagName, localName: parent.localName, namespaceURI: parent.namespaceURI,
          parentTagName: parent.parentNode?.tagName ?? null}},
      bbox: {x: box.x, y: box.y, width: box.width, height: box.height},
    });
    return box;
  };
}
"#;

pub(super) const RAW_GEOMETRY_DRIVER_SUFFIX: &str = r#"
if (productionEntryPoint) {
  globalThis.__katanaMeasureText = function(...args) {
    fontMeasureCalls += 1;
    return originalMeasureText.apply(this, args);
  };
  globalThis.__katanaMeasureSvgTextMetrics = function(...args) {
    svgFontMetricCalls += 1;
    const metrics = originalMeasureSvgTextMetrics.apply(this, args);
    if (!recordAllSvgFontMetrics && !metricLabels.includes(String(args[0]))) return metrics;
    const result = {advance: metrics.advance, ascent: metrics.ascent, descent: metrics.descent};
    for (const name of ['layoutAscent', 'inkLeft', 'inkTop', 'inkRight', 'inkBottom']) {
      if (Object.hasOwn(metrics, name)) result[name] = metrics[name];
    }
    if (!recordAllSvgFontMetrics) {
      selectedMetricCalls += 1;
      const argsKey = JSON.stringify(args);
      const existing = svgFontMetricObservations.find((observation) => JSON.stringify(observation.args) === argsKey);
      if (existing) {
        selectedMetricDuplicateCalls += 1;
        if (JSON.stringify(existing.metrics) !== JSON.stringify(result))
          throw new Error('selected SVG font metric changed for identical arguments');
        return metrics;
      }
    }
    if (svgFontMetricObservations.length >= svgFontMetricTraceLimit)
      throw new Error('SVG font metric diagnostic trace limit exceeded');
    svgFontMetricObservations.push({ordinal: svgFontMetricObservations.length, args, metrics: result});
    return metrics;
  };
}
vendor.initialize = (actualConfig) => {
  initializeInput = JSON.parse(JSON.stringify(actualConfig));
  return originalInitialize(actualConfig);
};
let raw;
vendor.render = async (actualId, actualSource) => {
  renderCalls += 1; svgId = actualId; renderInput = actualSource;
  const result = await originalRender(actualId, actualSource);
  raw = result.svg;
  return result;
};
let processed;
if (productionEntryPoint) {
  processed = await katanaRunMermaidRuntime(request);
} else {
  globalThis.__katanaMermaidDiagramType = 'class';
  vendor.initialize(config);
  await vendor.render(request.svgId, request.source);
  processed = katanaNormalizeMermaidSvg(raw, request);
}
if (typeof raw !== 'string' || !raw) throw new Error('raw SVG absent');
return JSON.stringify({raw, processed, request, renderInput, svgId, initializeInput, expectedConfig: config,
  diagramType: globalThis.__katanaMermaidDiagramType, renderCalls, fontMeasureCalls, svgFontMetricCalls,
  svgMetricLabels: metricLabels, svgMetricObservationMode: recordAllSvgFontMetrics ? 'all' : 'selected',
  selectedMetricCalls, selectedMetricDuplicateCalls,
  svgFontMetricObservations, svgTextBoxObservations, c4GeometryObservations,
  c4GeometryObserverEnabled, c4GeometryHookCalls, c4GeometryHookNodes,
  c4GeometryPrototypeAfterRender: c4GeometryObserverEnabled ? {
    getBBox: c4GeometryPrototype?.getBBox === c4GetBBoxHook,
    getBoundingClientRect: c4GeometryPrototype?.getBoundingClientRect === c4GetBoundingClientRectHook,
  } : null});"#;
