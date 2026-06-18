declare module '@sendgrid/mail' {
  interface MailDataRequired {
    to:       string | string[];
    from:     string | { email: string; name?: string };
    replyTo?: string | { email: string; name?: string };
    subject:  string;
    html?:    string;
    text?:    string;
    [key: string]: unknown;
  }
  interface ClientResponse {
    statusCode: number;
    headers:    Record<string, string>;
    body:       unknown;
  }
  function setApiKey(key: string): void;
  function send(data: MailDataRequired): Promise<[ClientResponse, unknown]>;
  export { setApiKey, send };
  const _default: { setApiKey: typeof setApiKey; send: typeof send };
  export default _default;
}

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
