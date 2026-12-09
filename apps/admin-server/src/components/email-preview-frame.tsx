// The rendered template is editor-written HTML. An empty sandbox gives the
// srcdoc a unique origin and disables scripts, so it cannot reach the admin session.
export function EmailPreviewFrame({ html }: { html: string }) {
  return (
    <iframe
      className="email-iframe"
      srcDoc={html}
      sandbox=""
      title="E-mail preview"
      height={500}
      width={500}></iframe>
  );
}
