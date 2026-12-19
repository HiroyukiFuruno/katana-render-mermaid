import { CliOptions, type CliParsedOptions } from "./rasterize-svg-cli";
import { SvgBrowserRasterizerCore } from "./rasterize-svg-core";

export { rasterCaptureHtml } from "./rasterize-svg-browser";
export type { CliParsedOptions } from "./rasterize-svg-cli";

export class SvgBrowserRasterizer {
  private readonly core: SvgBrowserRasterizerCore;
  constructor(options: CliParsedOptions) {
    this.core = new SvgBrowserRasterizerCore(options);
  }
  run(): Promise<void> {
    return this.core.run();
  }
}

if (import.meta.main)
  new SvgBrowserRasterizer(CliOptions.parse(process.argv.slice(2))).run().catch((error: Error) => {
    console.error(error.message);
    process.exit(1);
  });
