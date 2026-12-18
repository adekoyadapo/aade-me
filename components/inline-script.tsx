/**
 * Blocking inline script that runs during HTML parse on hard loads, without React's
 * "script tag while rendering" console error on client navigations.
 * Pattern from Next.js: preventing-flash-before-hydration (InlineScript helper).
 * Soft navigations must repeat the decision in a client effect (see components/cv-reveal.tsx).
 */
export default function InlineScript({ html, id }: { html: string; id?: string }) {
  return (
    <script
      id={id}
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
