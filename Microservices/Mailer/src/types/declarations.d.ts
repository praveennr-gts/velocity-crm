declare module 'html-to-text' {
  interface HtmlToTextOptions {
    tables?: boolean | string[];
    selectors?: Array<{
      selector: string;
      format?: string;
      options?: Record<string, unknown>;
    }>;
    [key: string]: unknown;
  }
  export function convert(html: string, options?: HtmlToTextOptions): string;
}
