/**
 * Inline script for /cv (via components/inline-script.tsx). Runs before the CV paints on hard loads:
 * when JS is on, motion is allowed and the CV has not been decoded or skipped this session, it sets
 * data-cv="sealed" on #cv-root. Anything else leaves the CV visible. Soft navigations repeat the
 * decision in components/cv-reveal.tsx (inline scripts do not re-execute there).
 */
export const CV_SEEN_KEY = "cv-decoded";
export const cvSealScript = `(function(){try{var r=document.getElementById("cv-root");if(!r)return;if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;if(sessionStorage.getItem("${CV_SEEN_KEY}"))return;r.setAttribute("data-cv","sealed")}catch(e){}})()`;
