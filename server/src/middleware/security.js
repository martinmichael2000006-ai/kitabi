/* كتابي: helmet للـ API (JSON بس). CSP مقفولة تمامًا لأن الـ API مبيخدمش صفحات. */
import helmet from 'helmet';

export function createHelmet() {
  return helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
    },
  });
}
