import { bindings, defineConfig } from "cf/config";

/**
 * Secret-like files were detected but not read or migrated: .env.example, notion-workers\cloudflare-state-inspector\.env.example, notion-workers\more-or-less-factbank\.env.example. Only `secrets.required` entries are migrated.
 * @see https://developers.cloudflare.com/workers/configuration/secrets/
 */

export default defineConfig({
	worker: {
		name: "ops-snaptapp-mol",
		compatibilityDate: "2025-09-24",
		compatibilityFlags: [
			"nodejs_compat",
		],
		entrypoint: "@tanstack/react-start/server-entry",
		observability: {
			enabled: true,
		},
		env: {
			// Project ids and the Firebase *web* API key are publishable. Real
			// credentials stay in Worker secrets (FIREBASE_SERVICE_ACCOUNT_JSON,
			// GO_AGENT_SERVICE_ACCOUNT_JSON, ADMIN_EMAIL_ALLOWLIST via
			// `cf workers secrets update <NAME> --worker more-or-less-ops --type secret_text`).
			FIREBASE_PROJECT_ID: bindings.text("more-or-less-505908"),
			GOOGLE_CLOUD_PROJECT: bindings.text("more-or-less-505908"),
			FIREBASE_WEB_API_KEY: bindings.text("AIzaSyBLNZLQZkus4CutqPTS7LmfVDD0rao2qwo"),
			ADMIN_EMAIL_ALLOWLIST: bindings.text("@trackdub.com,@snaptapp.us,mta1124@gmail.com"),
			GAME_WORKER_URL: bindings.text("https://more-or-less.trackdub.workers.dev"),
			GO_AGENT_URL: bindings.text("https://agent-go-213137202876.us-central1.run.app"),
			VERTEX_LOCATION: bindings.text("global"),
			OPS_CHAT_BACKEND: bindings.text("gemini"),
			AI: bindings.ai({}),
		},
	},
});
