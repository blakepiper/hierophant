# Hierophant

Keep personal data outside the public checkout. Use temporary libraries and synthetic records for testing. Never commit credentials, chats, real exports or screenshots containing personal information.

Read PROJECT_SPEC.md and IMPLEMENTATION_PLAN.md before changing behavior. Keep the interface conversation-first and the model integration specific to Codex. Use the installed Next.js guides under node_modules/next/dist/docs when working on framework APIs.

Run npm run typecheck, npm test, npm run build and npm run test:browser after integration changes. The browser test uses a temporary local server and a fake provider. Live calls use account capacity.
