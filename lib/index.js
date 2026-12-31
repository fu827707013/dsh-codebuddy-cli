import { A as defaultAuthDir, C as CodeBuddyCatalog, D as CODEBUDDY_AUTH_FILE_ENV, E as CODEBUDDY_AUTH_FILENAME, M as parseCodeBuddyAuth, O as CodeBuddyCredentialStore, S as userAgentFor, T as filterEnabledModels, _ as CODEBUDDY_IDE_TYPE, a as processStartTimeMs, b as resolveClientIdentity, d as ensureClientIdentity, f as inlineRemoteImages, g as CODEBUDDY_IDE_NAME, h as regionOf, i as isHeartbeatProcessAlive, j as defaultAuthDirCandidates, k as codebuddyOwnAuthPath, l as CodeBuddyUpstreamClient, m as prepareChatBody, n as clearHostHeartbeat, o as readHostHeartbeat, p as normalizeCredits, r as codebuddyHostHeartbeatPath, s as writeHostHeartbeat, t as CODEBUDDY_HOST_HEARTBEAT_FILENAME, u as classifyUpstreamError, v as CODEBUDDY_UNKNOWN_VERSION, w as FALLBACK_CODEBUDDY_MODELS, x as resolveCodeBuddyCliVersion, y as clientIdentityHeaders } from "./host-heartbeat-CdXyetDm.js";
import z from "@deepseek-ai/schemastery";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { withFileLock, writeFileAtomic } from "@deepseek-ai/dsh-atomic-write";
import { resolveDshHome } from "@deepseek-ai/dsh-home-paths";
import { createProvider } from "@earendil-works/pi-ai";
import { openAICompletionsApi } from "@earendil-works/pi-ai/api/openai-completions.lazy";
import { resolveRetryPolicy } from "@deepseek-ai/dsh-llm";
import { PiAiAdapter } from "@deepseek-ai/dsh-llm-pi-ai";
import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { Readable } from "node:stream";
import { Buffer as Buffer$1 } from "node:buffer";
// src/catalog-refresh.ts
/**
* Build the loop. It starts idle: call {@link CatalogRefreshLoop.refresh} to
* begin, which is what `apply` does after the provider is registered.
*
* @param options - fetch/apply callbacks and tunables.
* @returns the loop handle.
*/
function createCatalogRefreshLoop(options) {
	const { fetch, apply, onError, now = Date.now, timers = {
		set: (callback, delayMs) => setTimeout(callback, delayMs),
		clear: (handle) => {
			clearTimeout(handle);
		}
	}, retryBaseMs = 3e4, retryMaxMs = 3e5, refreshIntervalMs = 6e5 } = options;
	let stopped = false;
	let timer;
	let failures = 0;
	let lastErrorMessage;
	let inflight;
	const cancelTimer = () => {
		if (timer === void 0) return;
		timers.clear(timer);
		timer = void 0;
	};
	const schedule = (delayMs) => {
		if (stopped) return;
		cancelTimer();
		timer = timers.set(() => {
			timer = void 0;
			refresh();
		}, delayMs);
	};
	const refresh = () => {
		if (stopped) return Promise.resolve(false);
		if (inflight !== void 0) return inflight;
		cancelTimer();
		inflight = (async () => {
			try {
				const models = await fetch();
				if (stopped) return false;
				if (models === void 0) {
					failures = 0;
					lastErrorMessage = void 0;
					schedule(retryBaseMs);
					return false;
				}
				apply(models, now());
				failures = 0;
				lastErrorMessage = void 0;
				schedule(refreshIntervalMs);
				return true;
			} catch (error) {
				if (stopped) return false;
				failures += 1;
				lastErrorMessage = error instanceof Error ? error.message : String(error);
				onError?.(error, failures);
				const delayMs = Math.min(retryBaseMs * 2 ** Math.min(failures - 1, 10), retryMaxMs);
				schedule(delayMs);
				return false;
			} finally {
				inflight = void 0;
			}
		})();
		return inflight;
	};
	return {
		refresh,
		stop: () => {
			stopped = true;
			cancelTimer();
		},
		lastError: () => lastErrorMessage
	};
}
// src/adapter.ts
/**
* The `codebuddy` pi-ai provider: one loopback-backed adapter registered
* into the Harness LLM seam, assembled from public `dsh-llm-pi-ai`
* extension points the way `dsh-codex-connect` assembles its Codex route.
*
* @module dsh-codebuddy-cli/adapter
*/
/** Provider route this bundle owns. */
const CODEBUDDY_PROVIDER = "codebuddy-cli";
/** Provider idle ceiling while one stream read is outstanding. */
const CODEBUDDY_STREAM_IDLE_TIMEOUT_MS = 3e5;
/**
* Image-request budgets at the dsh-llm-pi-ai defaults. Since DSH 0.3 these
* resolved-profile fields are read directly by `PiAiAdapter`:
*
* - `maxRequestImageBytes`: aggregate base64 payload bound for one request.
* - `maxRequestImages`: retained-image count bound for one request.
* - `imageOffloadCountQuantum`: how many images one overflow offload removes.
* - `requestImageBudgetCount`: divisors sharing the aggregate byte budget.
* - `requestImagePixelBudget`: aggregate total-pixel bound.
* - `maxImageBytes`: per-image cap in raw encoded bytes. The public config
*   spelling `requestImageMaxBytes` is not read from a resolved profile.
*
* They bound requests to models whose catalog entry declares `supportsImages`;
* text-only models never receive images. The profile is constructed literally,
* not parsed through the host's zod schema, so schema defaults never apply:
* every field the host reads must be present here (#22 — a missing
* `requestImageBudgetCount` made `maxImageBytes` NaN, and every image-bearing
* request failed `INVALID_ATTACHMENT_REF`).
*/
const REQUEST_IMAGE_BUDGETS = {
	maxRequestImageBytes: 20971520,
	maxRequestImages: 50,
	imageOffloadCountQuantum: 10,
	requestImageBudgetCount: 20,
	requestImagePixelBudget: 4194304,
	maxImageBytes: 1048576
};
/** Fields every supported host reads from the hand-built image budget profile. */
const REQUIRED_IMAGE_BUDGET_FIELDS = [
	"maxRequestImageBytes",
	"maxRequestImages",
	"imageOffloadCountQuantum",
	"requestImageBudgetCount",
	"requestImagePixelBudget",
	"maxImageBytes"
];
/**
* Reject a budget object the host would turn into `NaN` or a non-positive cap.
*
* The host's `resolveImageRequestBudget()` divides `maxRequestImageBytes` by
* `requestImageBudgetCount`; an absent divisor silently becomes `NaN`, and the
* error it eventually reports names `maxImageBytes` instead of the missing
* field. This guard keeps the failure at the plugin boundary and names the
* field that is actually wrong.
*
* @param budgets - values about to be merged into the resolved profile.
* @throws when a required field is missing or not a positive safe integer.
*/
function assertImageBudgets(budgets = REQUEST_IMAGE_BUDGETS) {
	for (const field of REQUIRED_IMAGE_BUDGET_FIELDS) {
		const value = budgets[field];
		if (value === void 0) throw new Error(`dsh-codebuddy-cli: image budget ${field} is missing`);
		if (!Number.isSafeInteger(value) || value <= 0) throw new Error(`dsh-codebuddy-cli: image budget ${field} must be a positive safe integer (received ${String(value)})`);
	}
	const count = budgets["requestImageBudgetCount"];
	const total = budgets["maxRequestImageBytes"];
	if (count !== void 0 && total !== void 0 && count > Math.floor(total / 4)) throw new Error("dsh-codebuddy-cli: maxRequestImageBytes must allow four base64 bytes per requestImageBudgetCount");
}
/**
* Inert pi-ai auth plane. The codebuddy route authenticates only through the
* shim shared secret resolved per request by `resolveApiKey`, so pi-ai's own
* credential lifecycle and ambient discovery must never manufacture a
* credential for it. `PiAiAdapterOptions.auth` is required since 0.1.1-rc.2;
* every ambient question here answers "nothing stored, nothing set".
*/
const INERT_AUTH = {
	credentials: {
		async read() {},
		async list() {
			return [];
		},
		async modify() {
			throw new Error("dsh-codebuddy-cli: the codebuddy route has no pi-ai credential lifecycle");
		},
		async delete() {}
	},
	authContext: {
		async env() {},
		async fileExists() {
			return false;
		}
	}
};
/** No per-token pricing is knowable for a subscription quota; report zero. */
const NO_COST = {
	input: 0,
	output: 0,
	cacheRead: 0,
	cacheWrite: 0
};
/**
* The suffix appended to a model's display name so its billing rate is visible
* wherever the name is shown.
*
* The separator is a middle dot rather than a hyphen or colon: model names
* already contain hyphens (`GLM-5.3-Flash`, `Deepseek-V4-Flash`), so a hyphen
* separator would be ambiguous about where the name ends and the rate begins.
*/
const RATE_SEPARATOR = " · ";
/**
* Append the billing rate to one model's display name.
*
* The rate AND the declared promo badges ride the *name* alone: since DSH
* 0.1.2 the composer's model seat (`ModelSelect`) renders `model.name` only —
* `description` is no longer read there at all (the 0.1.1-era client rendered
* it, which is why the badges used to be visible in the seat). The `/model`
* popup renders the name too, so a separate `description` copy would either
* duplicate (rate) or vanish (badges) depending on client generation.
*
* This is display-only and cannot affect routing: the wire request is built
* from `model.id` (pi-ai's completions API sets `model: model.id`), the
* selection a picker submits is `{provider, model: id, reasoningEffort}`, and
* `dsh-llm` validates `name` as a non-empty string without comparing its
* contents. Nothing in the host resolves a model *by* name.
*/
/**
* The catalog display suffix: the billing rate followed by the declared promo
* badges (`限时免费`, `夜间折扣`), or undefined when the row carries neither.
* The badge labels are the upstream's own spellings and the host seam has no
* locale service, so non-Chinese UIs see them verbatim — accepted until the
* picker grows a localized badge slot.
*/
function displaySuffix(info) {
	const parts = [normalizeCredits(info.billing?.credits), ...info.billing?.badges ?? []].filter((part) => part !== void 0 && part !== "");
	return parts.length === 0 ? void 0 : parts.join(" · ");
}
/** Append the catalog display suffix to one model's display name. */
function withCatalogDisplay(name, info) {
	const suffix = displaySuffix(info);
	return suffix === void 0 ? name : `${name}${RATE_SEPARATOR}${suffix}`;
}
/**
* The effort ladder the upstream accepts, in pi-ai's level spelling. Verified
* against the live endpoint: every one of these is accepted for both
* declared-set rows and old-form rows, while an unrecognized value is rejected
* with `code 11150 the reasoning effort value is not supported by the current
* model`. This is the same fixed ladder the official CLI carries
* (`normalizeReasoningEffort` allows `minimal low medium high xhigh max`), and
* the CLI applies it to any reasoning-capable model without consulting a
* per-model set.
*/
const STANDARD_EFFORTS = [
	"low",
	"medium",
	"high",
	"xhigh",
	"max"
];
/**
* Resolve a CodeBuddy model's reasoning capability into pi-ai's
* `thinkingLevelMap` (every level pinned to its wire spelling or `null` for
* unsupported), mirroring `dsh-llm-pi-ai`'s own `resolveModelReasoning`.
*
* Two upstream row shapes exist and they are handled differently:
*
* - **Declared set** (`reasoning.supportedEfforts`): the model advertises the
*   exact ladder it accepts, so the control offers exactly those values.
* - **Old form** (`reasoning.effort` + `summary`, no `supportedEfforts`): the
*   row carries no ladder, but that is *not* a statement that no effort can be
*   chosen. The official CLI treats exactly these rows as fully adjustable —
*   it gates only on `supportsReasoning` and then applies its global
*   `reasoningEffort` setting — and the live endpoint accepts the whole
*   standard ladder for them. Surfacing no control here is what made
*   DeepSeek-V4.1-Flash appear to have no effort selector while GLM-5.3-Flash
*   did.
*
* `off` never carries a wire spelling. pi-ai treats `off` as "send no
* `reasoning_effort` at all", and it resolves that by reading this map: with a
* `null` entry it omits the field, while a *string* entry is transmitted
* verbatim. Since CodeBuddy's ladder is exactly `low…max` and it rejects any
* other spelling (`code 11150`), mapping `off` to the string `'off'` made every
* Default selection send `reasoning_effort: "off"` — an upstream error, not a
* "thinking disabled" instruction. Leaving `off` as `null` is what makes Default
* work: no effort is sent and the model applies its own default.
*
* A model whose declared set never includes a level maps it to `null`, so the
* control hides it. `minimal` is not in the upstream vocabulary at all.
*/
function reasoningFields(info) {
	const reasoning = info.reasoning;
	if (reasoning === void 0 || reasoning.supports !== true) return { reasoning: false };
	const declared = reasoning.supportedEfforts;
	const efforts = declared === void 0 || declared.length === 0 ? STANDARD_EFFORTS : declared;
	return {
		reasoning: true,
		thinkingLevelMap: {
			off: null,
			minimal: null,
			low: efforts.includes("low") ? "low" : null,
			medium: efforts.includes("medium") ? "medium" : null,
			high: efforts.includes("high") ? "high" : null,
			xhigh: efforts.includes("xhigh") ? "xhigh" : null,
			max: efforts.includes("max") ? "max" : null
		}
	};
}
/**
* Narrow one catalog limit with a user override.
*
* The catalog value is what the CodeBuddy endpoint actually accepts, so an
* override may only LOWER it. A missing, malformed (zero/negative/fractional)
* or non-narrowing value is ignored: advertising a larger window would only
* make DSH size its compaction threshold for a context the route rejects.
*
* @param catalogValue - the value the catalog declares.
* @param override - the user's requested value, if any.
* @returns the effective value.
*/
function narrowedModelLimit(catalogValue, override) {
	if (override === void 0) return catalogValue;
	if (!Number.isSafeInteger(override) || override <= 0) return catalogValue;
	return override < catalogValue ? override : catalogValue;
}
/** Build one pi-ai model descriptor pointing at the loopback shim. */
function toPiModel(info, baseUrl, override) {
	return {
		id: info.id,
		name: info.name,
		api: "openai-completions",
		provider: CODEBUDDY_PROVIDER,
		baseUrl,
		input: info.supportsImages === true ? ["text", "image"] : ["text"],
		...reasoningFields(info),
		cost: NO_COST,
		contextWindow: narrowedModelLimit(info.contextWindow, override?.contextWindow),
		maxTokens: narrowedModelLimit(info.maxTokens, override?.maxTokens)
	};
}
/**
* Assemble the adapter. The provider's `getModels` reads the live catalog,
* and every model's `baseUrl` is re-resolved per read so the shim's
* ephemeral port applies from the first snapshot after startup.
*/
function createCodeBuddyAdapter(options) {
	const { shim, store, catalog, enabledModels, modelOverrides, resolveAttachments } = options;
	assertImageBudgets();
	/**
	* Memoized descriptor build.
	*
	* pi-ai's `getModel`/`getModels` are hot paths: every model resolution,
	* prepareCall and listModels reaches the provider's `getModels()`. The live
	* inputs are all stable identities between changes — the catalog array
	* (`CodeBuddyCatalog.set` replaces it), the frozen volatile overrides
	* snapshot, and the shim origin — so an unchanged lookup reuses the built
	* descriptors instead of rebuilding every model. Reading `modelOverrides()`
	* is O(1) (volatile `.get()`), and a changed snapshot invalidates the cache.
	*/
	let builtModels;
	const buildModels = () => {
		const baseUrl = `${shim.baseUrl()}/v1`;
		const overrides = modelOverrides?.();
		const entries = catalog.current();
		if (builtModels !== void 0 && builtModels.catalog === entries && builtModels.overrides === overrides && builtModels.baseUrl === baseUrl) return builtModels.models;
		const models = entries.map((info) => toPiModel(info, baseUrl, overrides?.[info.id]));
		builtModels = {
			catalog: entries,
			overrides,
			baseUrl,
			models
		};
		return models;
	};
	const provider = {
		...createProvider({
			id: CODEBUDDY_PROVIDER,
			name: "CodeBuddy CLI",
			auth: { apiKey: {
				name: "CodeBuddy OAuth bearer token",
				async resolve({ credential }) {
					const apiKey = credential?.key;
					return apiKey === void 0 || apiKey.length === 0 ? void 0 : {
						auth: { apiKey },
						source: "CodeBuddy"
					};
				}
			} },
			models: buildModels(),
			api: openAICompletionsApi()
		}),
		getModels: () => buildModels()
	};
	/**
	* Build the resolved profile for the CodeBuddy route.
	*
	* It carries the resolved fields `PiAiAdapter` reads on DSH 0.3 and 0.4:
	* `modelErrors`, `configuredMaxTokens`, `piProvider`, the retry policy, and
	* the image budgets above. The empty maps are honest values — this adapter
	* reports no per-model failures and configures no output caps.
	*/
	const profile = {
		provider: CODEBUDDY_PROVIDER,
		displayName: "CodeBuddy CLI",
		streamIdleTimeoutMs: CODEBUDDY_STREAM_IDLE_TIMEOUT_MS,
		retryPolicy: resolveRetryPolicy(void 0, "dsh-codebuddy-cli retryPolicy"),
		configuredMaxTokens: /* @__PURE__ */ new Map(),
		modelErrors: /* @__PURE__ */ new Map(),
		...REQUEST_IMAGE_BUDGETS,
		piProvider: provider
	};
	let profiles = /* @__PURE__ */ new Map([[CODEBUDDY_PROVIDER, profile]]);
	return {
		adapter: new CodeBuddyPiAiAdapter(catalog, enabledModels, {
			profiles: () => profiles,
			auth: INERT_AUTH,
			resolveApiKey: async () => shim.token(),
			...resolveAttachments === void 0 ? {} : { resolveAttachments }
		}),
		invalidate: () => {
			profiles = /* @__PURE__ */ new Map([[CODEBUDDY_PROVIDER, profile]]);
		}
	};
}
/**
* The CodeBuddy route's adapter: `PiAiAdapter` with the billing rate folded
* into the catalog answers it returns to the DSH model pickers.
*
* `PiAiAdapter.listModels()` and `.resolveModel()` build their answers straight
* from the pi-ai descriptors, which carry no billing fact, so the rate is
* layered on here by looking the model up in the live catalog. Both overrides
* delegate to `super` and then rewrite only the display fields, so streaming,
* capability resolution, and effort mapping stay exactly as `dsh-llm-pi-ai`
* implements them.
*
* A model missing from the catalog (an id the shim would serve but the last
* upstream refresh did not list) falls through with its name untouched rather
* than being dropped: catalog membership is advisory, and the seam tolerates
* serving an unlisted id.
*/
var CodeBuddyPiAiAdapter = class extends PiAiAdapter {
	catalog;
	enabledModels;
	constructor(catalog, enabledModels, options) {
		super(options);
		this.catalog = catalog;
		this.enabledModels = enabledModels;
	}
	/** Catalog entry for one model id, or undefined when the catalog omits it. */
	infoFor(model) {
		return this.catalog.current().find((entry) => entry.id === model);
	}
	/**
	* The enabled-model allowlist narrows this answer only — the *offer* surface.
	*
	* Dispatch deliberately stays whole: `resolveModel` below, the pi-ai
	* provider's own `getModels`, and the shim's `/v1/models` all keep serving
	* the complete catalog. A session already pinned to a model the user later
	* unchecked therefore keeps streaming instead of failing to resolve, and an
	* agent preset naming that id stays valid; the model simply stops being
	* offered in the pickers, which is exactly what the setting asks for.
	*/
	async listModels(provider) {
		const models = await super.listModels(provider);
		const catalog = this.catalog.current();
		const allowed = this.catalog.meta().source === "fallback" ? catalog : filterEnabledModels(catalog, this.enabledModels?.());
		const catalogIds = new Set(catalog.map((entry) => entry.id));
		const allowedIds = new Set(allowed.map((entry) => entry.id));
		return models.filter((model) => !catalogIds.has(model.id) || allowedIds.has(model.id)).map((model) => {
			const info = this.infoFor(model.id);
			if (info === void 0) return model;
			return {
				...model,
				name: withCatalogDisplay(model.name, info)
			};
		});
	}
	async resolveModel(provider, model, signal) {
		const resolved = await super.resolveModel(provider, model, signal);
		const info = this.infoFor(model);
		if (info === void 0) return resolved;
		return {
			...resolved,
			name: withCatalogDisplay(resolved.name, info)
		};
	}
};
// src/loopback.ts
/**
* Shared loopback gates for the plugin's local HTTP surfaces: the loopback
* shim and the same-origin web-status route. Both are only ever meant to be
* addressed through the machine's loopback interface.
*
* @module dsh-codebuddy-cli/loopback
*/
/** Loopback hostnames a local plugin surface may be addressed by. */
const LOOPBACK_HOSTS = /* @__PURE__ */ new Set([
	"127.0.0.1",
	"localhost",
	"[::1]"
]);
/** Strip the optional :port from a Host header value, IPv6-bracket aware. */
function hostnameOfHost(host) {
	let hostname = host.trim().toLowerCase();
	if (hostname.startsWith("[")) {
		const end = hostname.indexOf("]");
		return end === -1 ? hostname : hostname.slice(0, end + 1);
	}
	const colon = hostname.lastIndexOf(":");
	if (colon !== -1 && !hostname.slice(0, colon).includes(":") && /^\d+$/.test(hostname.slice(colon + 1))) hostname = hostname.slice(0, colon);
	return hostname;
}
/**
* The request's Host header must name the loopback interface. A DNS-rebinding
* page (attacker domain re-resolved to 127.0.0.1) sends its own domain in
* Host, so this check drops those before any routing happens.
*/
function hostIsLoopback(host) {
	if (host === void 0 || host.trim() === "") return false;
	return LOOPBACK_HOSTS.has(hostnameOfHost(host));
}
/**
* A browser-sent Origin (present header) must be loopback. Non-browser
* clients (the plugin's own fetch calls) send no Origin at all and pass.
*/
function originIsLoopback(origin) {
	if (origin === void 0 || origin.trim() === "") return true;
	try {
		const { hostname } = new URL(origin);
		return LOOPBACK_HOSTS.has(hostname) || hostname === "::1";
	} catch {
		return false;
	}
}
// src/shim.ts
/**
* Loopback OpenAI-compatible endpoint. The pi-ai provider points here; the
* shim applies the CodeBuddy wire quirks (forced streaming, string
* `tool_choice`, CLI-shaped headers) and forwards to the real upstream.
* It binds 127.0.0.1 only and never serves another interface.
*
* Inbound hardening: the loopback bind alone is not a trust boundary (any
* local process or a DNS-rebinding page can reach 127.0.0.1), so every
* request must carry a loopback Host header, browser-sent Origins must be
* loopback, chat POSTs must be application/json, and the Authorization
* header must carry the shim's per-process shared secret. The plugin's
* own client satisfies all four by construction; local attackers cannot
* read the secret out of the plugin process's memory.
*
* @module dsh-codebuddy-cli/shim
*/
const REQUEST_BODY_LIMIT = 67108864;
/** Chat-completion POSTs must carry a JSON body type (simple-request CSRF drops here). */
function isJsonContentType(req) {
	const type = req.headers["content-type"];
	return typeof type === "string" && type.trim().toLowerCase().startsWith("application/json");
}
/** HTTP status each upstream failure class surfaces as. */
const KIND_STATUS = {
	hard_credit: 402,
	soft_rate: 429,
	session_dead: 401,
	not_found: 502,
	server: 502,
	client: 400
};
function writeJson(res, status, body) {
	const payload = JSON.stringify(body);
	res.writeHead(status, {
		"Content-Type": "application/json",
		"Content-Length": Buffer.byteLength(payload)
	});
	res.end(payload);
}
function writeOpenAIError(res, status, kind, message) {
	writeJson(res, status, { error: {
		message,
		type: kind,
		code: kind
	} });
}
/** Read a request body with a size cap; over-limit bodies fail the request. */
function readBody$1(req) {
	return new Promise((resolve, reject) => {
		const chunks = [];
		let size = 0;
		req.on("data", (chunk) => {
			size += chunk.length;
			if (size > REQUEST_BODY_LIMIT) {
				reject(/* @__PURE__ */ new Error("request body too large"));
				req.destroy();
				return;
			}
			chunks.push(chunk);
		});
		req.on("end", () => resolve(Buffer.concat(chunks)));
		req.on("error", reject);
	});
}
/**
* Start the loopback endpoint. Requests carry any bearer; the loopback bind
* is the boundary, and the upstream credential comes from the store alone.
*/
function createCodeBuddyShim(options) {
	const { store, client, catalog } = options;
	const logger = options.logger;
	const SHARED_SECRET = randomBytes(32).toString("base64url");
	/** Constant-time bearer check; absent or mismatched bearers are rejected. */
	function bearerOk(req) {
		const header = req.headers.authorization;
		if (typeof header !== "string") return false;
		const match = /^Bearer\s+(.+)$/i.exec(header.trim());
		if (match === null) return false;
		const presented = match[1];
		const expected = SHARED_SECRET;
		const a = Buffer.from(presented);
		const b = Buffer.from(expected);
		if (a.length !== b.length) return false;
		return timingSafeEqual(a, b);
	}
	const server = createServer((req, res) => {
		handle(req, res);
	});
	const ready = new Promise((resolve, reject) => {
		server.once("listening", () => resolve());
		server.once("error", reject);
	});
	server.listen(0, "127.0.0.1");
	const baseUrl = () => {
		const address = server.address();
		if (address === null || typeof address === "string") throw new Error("codebuddy shim has no listening address");
		return `http://127.0.0.1:${address.port}`;
	};
	async function handle(req, res) {
		try {
			if (!hostIsLoopback(req.headers.host)) {
				writeOpenAIError(res, 403, "host_not_allowed", "Host header must name the loopback interface");
				return;
			}
			if (!originIsLoopback(req.headers.origin)) {
				writeOpenAIError(res, 403, "origin_not_allowed", "Origin must be a loopback origin");
				return;
			}
			if (!bearerOk(req)) {
				writeOpenAIError(res, 401, "unauthorized", "missing or invalid Authorization bearer");
				return;
			}
			const url = req.url ?? "/";
			if (req.method === "GET" && (url === "/healthz" || url === "/healthz/")) {
				writeJson(res, 200, { ok: true });
				return;
			}
			if (req.method === "GET" && (url === "/v1/models" || url === "/v1/models/")) {
				writeJson(res, 200, {
					object: "list",
					data: catalog.current().map((model) => ({
						id: model.id,
						object: "model",
						created: 0,
						owned_by: "codebuddy"
					}))
				});
				return;
			}
			if (req.method === "POST" && (url === "/v1/chat/completions" || url === "/v1/chat/completions/")) {
				await chatCompletions(req, res);
				return;
			}
			writeOpenAIError(res, 404, "not_found", `no such route: ${req.method} ${url}`);
		} catch (error) {
			if (!res.headersSent) writeOpenAIError(res, 500, "internal", String(error));
			else res.end();
		}
	}
	async function chatCompletions(req, res) {
		if (!isJsonContentType(req)) {
			writeOpenAIError(res, 415, "unsupported_media_type", "Content-Type must be application/json");
			return;
		}
		let credential;
		try {
			credential = await store.resolve();
		} catch (error) {
			writeOpenAIError(res, 401, "not_signed_in", String(error));
			return;
		}
		const raw = (await readBody$1(req)).toString("utf8");
		const normalized = prepareChatBody(raw);
		const prepared = await inlineRemoteImages(normalized, fetch);
		const controller = new AbortController();
		req.on("close", () => controller.abort());
		const result = await client.chatStream(credential, prepared, controller.signal);
		if (!result.ok) {
			writeOpenAIError(res, KIND_STATUS[result.kind], result.kind, `codebuddy upstream ${result.kind} (http ${result.status}): ${result.message.slice(0, 400)}`);
			return;
		}
		res.writeHead(200, {
			"Content-Type": "text/event-stream",
			"Cache-Control": "no-cache",
			"Connection": "keep-alive",
			"X-Accel-Buffering": "no"
		});
		let sawDone = false;
		const body = Readable.fromWeb(result.response.body);
		body.on("data", (chunk) => {
			if (chunk.includes("[DONE]")) sawDone = true;
		});
		body.on("error", (error) => {
			logger?.warn("dsh-codebuddy-cli: upstream stream failed mid-flight", error);
			if (!sawDone && res.writable) res.end("data: [DONE]\n\n");
		});
		body.pipe(res);
	}
	return {
		ready,
		baseUrl,
		token: () => SHARED_SECRET,
		close: () => new Promise((resolve, reject) => {
			server.close(() => resolve());
			server.closeAllConnections();
			server.once("error", reject);
		})
	};
}
// src/oauth.ts
/**
* OAuth login flow for CodeBuddy CLI.
*
* The flow is a polling login (no callback redirect):
* 1. POST /v2/plugin/auth/state → returns a `state` and an `authUrl`.
* 2. The user opens `authUrl` in their browser and signs in.
* 3. The host polls GET /v2/plugin/auth/token?state=... every few seconds
*    until it returns an `accessToken` (code 0) or times out.
*
* This mirrors the flow in `dsh-router-codebuddy` and the official CLI,
* adapted to this plugin's header conventions (X-IDE-* family, identity
* resolution, and the common-header builder from upstream.ts).
*
* @module dsh-codebuddy-cli/oauth
*/
/** Base URL for the CN CodeBuddy upstream. */
const CN_BASE = "https://copilot.tencent.com";
/** OAuth state endpoint. */
const STATE_URL = `${CN_BASE}/v2/plugin/auth/state`;
/** OAuth token polling endpoint. */
const TOKEN_URL = `${CN_BASE}/v2/plugin/auth/token`;
/** Account info endpoint (called after token is obtained). */
const ACCOUNT_URL = `${CN_BASE}/v2/plugin/auth/login/account`;
/** Upstream "pending" code — keep polling. */
const PENDING_CODE = 11217;
/** Request timeout for individual OAuth HTTP calls. */
const REQUEST_TIMEOUT_MS = 2e4;
/** Headers for the state and token endpoints (no Authorization, identity only). */
function oauthHeaders(identity) {
	return {
		"Accept": "application/json, text/plain, */*",
		"Content-Type": "application/json",
		"X-Requested-With": "XMLHttpRequest",
		"X-Product": "SaaS",
		"X-Domain": "copilot.tencent.com",
		"X-No-Authorization": "true",
		"X-No-User-Id": "true",
		"X-No-Enterprise-Id": "true",
		"X-No-Department-Info": "true",
		...clientIdentityHeaders(identity)
	};
}
/** Read and parse a JSON envelope from a fetch response. */
async function readEnvelope(response) {
	const text = await response.text();
	let parsed;
	try {
		parsed = JSON.parse(text);
	} catch {
		throw new Error(`codebuddy oauth returned non-JSON (http ${response.status}): ${text.slice(0, 200)}`);
	}
	if (typeof parsed !== "object" || parsed === null) throw new Error(`codebuddy oauth returned an unexpected document (http ${response.status})`);
	const document = parsed;
	return {
		code: typeof document["code"] === "number" ? document["code"] : 0,
		msg: typeof document["msg"] === "string" ? document["msg"] : "",
		data: typeof document["data"] === "object" && document["data"] !== null ? document["data"] : {}
	};
}
/** Parse an expiry that may arrive in seconds or milliseconds. */
function expiryToMs(value) {
	if (value <= 0) return 0;
	return value > 0xe8d4a51000 ? value : value * 1e3;
}
function optionalString(value) {
	return typeof value === "string" && value !== "" ? value : void 0;
}
/**
* Start the OAuth login: request a `state` and `authUrl` from the upstream.
*
* @param identity - resolved client identity for request headers.
* @returns the `authUrl` the user should open, and the internal `state`.
*/
async function startOAuthLogin(identity) {
	const response = await fetch(`${STATE_URL}?platform=CLI`, {
		method: "POST",
		headers: oauthHeaders(identity),
		body: "{}",
		signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
	});
	const envelope = await readEnvelope(response);
	if (!response.ok || envelope.code !== 0) throw new Error(`codebuddy login state failed (http ${response.status}): ${envelope.msg}`);
	const state = optionalString(envelope.data["state"]);
	const authUrl = optionalString(envelope.data["authUrl"]) ?? optionalString(envelope.data["auth_url"]);
	if (state === void 0 || authUrl === void 0) throw new Error(`codebuddy login state returned no authUrl: ${envelope.msg}`);
	return {
		authUrl,
		state
	};
}
/**
* Poll the token endpoint once. Returns the result if the login completed
* (code 0 + accessToken), undefined if still pending, or throws on a
* terminal failure.
*
* @param state - the state from {@link startOAuthLogin}.
* @param identity - resolved client identity for request headers.
*/
async function pollOAuthLogin(state, identity) {
	const response = await fetch(`${TOKEN_URL}?state=${encodeURIComponent(state)}`, {
		method: "GET",
		headers: oauthHeaders(identity),
		signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
	});
	if (!response.ok) return void 0;
	const envelope = await readEnvelope(response);
	if (envelope.code === PENDING_CODE) return void 0;
	if (envelope.code !== 0) throw new Error(`codebuddy login failed (code ${envelope.code}): ${envelope.msg}`);
	const accessToken = optionalString(envelope.data["accessToken"]) ?? optionalString(envelope.data["access_token"]);
	if (accessToken === void 0) throw new Error(`codebuddy login returned no accessToken: ${envelope.msg}`);
	const refreshToken = optionalString(envelope.data["refreshToken"]) ?? optionalString(envelope.data["refresh_token"]) ?? "";
	const expiresIn = typeof envelope.data["expiresIn"] === "number" ? envelope.data["expiresIn"] : 86400;
	const expiresAtMs = typeof envelope.data["expiresAt"] === "number" ? expiryToMs(envelope.data["expiresAt"]) : Date.now() + expiresIn * 1e3;
	const refreshExpiresAtMs = typeof envelope.data["refreshExpiresAt"] === "number" ? expiryToMs(envelope.data["refreshExpiresAt"]) : void 0;
	const domain = optionalString(envelope.data["domain"]) ?? "";
	let uid = "";
	let nickname;
	let enterpriseId;
	try {
		const accountHeaders = {
			...oauthHeaders(identity),
			"Authorization": `Bearer ${accessToken}`
		};
		if (domain !== "") {
			accountHeaders["X-Domain"] = domain;
			delete accountHeaders["X-No-Department-Info"];
		}
		const accResponse = await fetch(`${ACCOUNT_URL}?state=${encodeURIComponent(state)}`, {
			method: "GET",
			headers: accountHeaders,
			signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
		});
		if (accResponse.ok) {
			const accEnvelope = await readEnvelope(accResponse);
			if (accEnvelope.code === 0) {
				uid = optionalString(accEnvelope.data["uid"]) ?? "";
				nickname = optionalString(accEnvelope.data["nickname"]);
				enterpriseId = optionalString(accEnvelope.data["enterpriseId"]);
			}
		}
	} catch {}
	if (uid === "" || nickname === void 0) {
		const claims = parseJwtClaims(accessToken);
		if (uid === "" && typeof claims["sub"] === "string") uid = claims["sub"];
		if (nickname === void 0) nickname = (typeof claims["nickname"] === "string" ? claims["nickname"] : void 0) ?? (typeof claims["preferred_username"] === "string" ? claims["preferred_username"] : void 0);
		if (enterpriseId === void 0 && typeof claims["enterprise_id"] === "string" && claims["enterprise_id"] !== "") enterpriseId = claims["enterprise_id"];
	}
	return {
		accessToken,
		refreshToken,
		expiresAtMs,
		...refreshExpiresAtMs !== void 0 ? { refreshExpiresAtMs } : {},
		uid,
		...nickname !== void 0 ? { nickname } : {},
		domain,
		...enterpriseId !== void 0 ? { enterpriseId } : {}
	};
}
/**
* Decode the claims of a JWT without verifying the signature.
*
* The token material never crosses to the browser and the claims are only
* used for display identity (uid / nickname), so signature verification is
* not needed here. Any parse failure yields an empty object.
*/
function parseJwtClaims(token) {
	const parts = token.split(".");
	if (parts.length < 2) return {};
	const payload = parts[1];
	if (payload === void 0) return {};
	let json;
	try {
		const padded = payload.replace(/-/gu, "+").replace(/_/gu, "/");
		json = Buffer$1.from(padded, "base64").toString("utf8");
	} catch {
		return {};
	}
	try {
		const parsed = JSON.parse(json);
		return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? parsed : {};
	} catch {
		return {};
	}
}
/** Generate a stable client-side account id. */
function generateAccountId() {
	return randomUUID();
}
// src/status-paths.ts
/** Node-free constants and types shared by the Host and browser halves. */
/** Plugin-owned status endpoint consumed by its browser half. */
const CODEBUDDY_STATUS_PATH = "/plugins/dsh-codebuddy-cli/status";
/**
* Plugin-owned write endpoint for the enabled-model selection.
*
* The card writes its selection through this route rather than the host's
* generic settings form: the choice is a set of checkboxes over the live
* catalog, which a schema-rendered string-array field cannot express. The
* handler applies the same loopback gate as the status route and additionally
* requires a loopback `Origin`, because unlike the GET it mutates state.
*/
const CODEBUDDY_MODELS_PATH = "/plugins/dsh-codebuddy-cli/enabled-models";
/**
* Plugin-owned write endpoint for the composer dock's foreign-provider switch.
*
* The card toggles it from its own settings surface rather than the generated
* form, so the change takes effect on the next status read instead of waiting
* for a host restart. Same loopback/Origin/JSON gates as the enabled-model
* write route, because it mutates the settings document too.
*/
const CODEBUDDY_DOCK_PREFERENCE_PATH = "/plugins/dsh-codebuddy-cli/dock-preference";
/**
* The entry switches route: GET reads, POST writes.
*
* Declared next to the other route paths so every address this plugin serves is
* in one place; the shape it carries is `CodeBuddyEntrySwitches` below.
*/
const CODEBUDDY_ENTRY_SWITCHES_PATH = "/plugins/dsh-codebuddy-cli/entry-switches";
/**
* Plugin-owned manual catalog refresh route (POST).
*
* The catalog is fetched at startup and refreshed on a TTL; this route lets the
* card trigger an immediate attempt instead of waiting for the next timer. It
* makes one upstream request, so it shares the mutating-POST gate (loopback
* Host + loopback Origin + JSON) even though nothing local is written.
*/
const CODEBUDDY_CATALOG_REFRESH_PATH = "/plugins/dsh-codebuddy-cli/catalog-refresh";
/** All three on — what an install without a stored preference gets. */
const DEFAULT_ENTRY_SWITCHES = {
	settingsSection: true,
	sidebarPanel: true,
	pluginsConfig: true
};
/**
* One piece of the composer credit line.
*
* Declared here rather than imported from `index.ts` because this module is the
* wire contract the browser half reads: it must stay free of host-side imports
* (the client bundle would otherwise pull the whole provider in). `index.ts`
* derives its schema from this list, so the two cannot drift.
*/
const CODEBUDDY_DOCK_SEGMENTS = [
	"credit",
	"provider",
	"model",
	"rate"
];
/**
* Plugin-owned daily check-in endpoint.
*
* The card's check-in button POSTs here; the host half forwards the request
* to the CodeBuddy CN daily check-in upstream with the plugin-resolved
* credential. Same loopback/Origin gates as the enabled-model write route.
*/
const CODEBUDDY_CHECKIN_PATH = "/plugins/dsh-codebuddy-cli/check-in";
/**
* Plugin-owned account management endpoints.
*
* The card's account panel uses these routes to start an OAuth login, poll for
* completion, switch the active account, and remove an account. All routes
* apply the same loopback/Origin gates as the other write routes.
*/
const CODEBUDDY_LOGIN_START_PATH = "/plugins/dsh-codebuddy-cli/login/start";
const CODEBUDDY_LOGIN_POLL_PATH = "/plugins/dsh-codebuddy-cli/login/poll";
const CODEBUDDY_SWITCH_ACCOUNT_PATH = "/plugins/dsh-codebuddy-cli/accounts/switch";
const CODEBUDDY_DELETE_ACCOUNT_PATH = "/plugins/dsh-codebuddy-cli/accounts/delete";
/** Plugin-owned credit-statistics endpoint (aggregates usage across accounts). */
const CODEBUDDY_CREDIT_STATS_PATH = "/plugins/dsh-codebuddy-cli/credit-stats";
/**
* Import-account endpoint: adds an identity from a pasted refresh/access token
* pair instead of the browser sign-in flow.
*
* `refreshToken` is the primary input — it is the long-lived credential and the
* Host exchanges it for a fresh access token before storing anything, so the
* stored record is always current. `accessToken` is accepted but optional: the
* upstream refresh endpoint authenticates on `X-Refresh-Token` alone, so a
* pasted access token only saves one round trip.
*/
const CODEBUDDY_IMPORT_ACCOUNT_PATH = "/plugins/dsh-codebuddy-cli/accounts/import";
// src/web-status.ts
/**
* Refresh the catalog after an account change without letting a catalog
* failure turn a successful account operation into an error.
*/
async function refreshModelsAfterAccountChange(deps) {
	try {
		await deps.refreshCatalog?.();
	} catch {}
}
/** Largest enabled-model write the route accepts (bounds an untrusted body). */
const MODELS_BODY_LIMIT = 65536;
/**
* The 400 answer for a malformed dock-preference body.
*
* Both fields are optional but at least one is required, so the message names
* the shape rather than either field alone.
*/
const EXPECTED_DOCK_PREFERENCE = "expected {\"showDockOnOtherProviders\"?: boolean, \"dockSegments\"?: (\"credit\"|\"provider\"|\"model\"|\"rate\")[]}";
/** Redact token-like content before it crosses to the browser. */
function safeMessage(error) {
	return (error instanceof Error ? error.message : String(error)).replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/gu, "[redacted token]").replace(/(\b(?:code|token|refresh_token|access_token)=)[^&\s]+/giu, "$1[redacted]").slice(0, 500);
}
function json(res, status, body) {
	const payload = JSON.stringify(body);
	res.writeHead(status, {
		"Content-Type": "application/json",
		"Content-Length": Buffer.byteLength(payload)
	});
	res.end(payload);
}
/** Local calendar date as `YYYY-MM-DD` (used to decide "checked in today"). */
function localDateKey(now = /* @__PURE__ */ new Date()) {
	const pad = (value) => String(value).padStart(2, "0");
	return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
/** Whether a stored check-in record means "already checked in today". */
function checkedInToday(record, today) {
	return record !== void 0 && record.date === today && (record.result === "ok" || record.result === "already");
}
/**
* The request must be addressed to the loopback interface, and a
* browser-attached Origin must be loopback too. The Host check drops
* DNS-rebinding pages (their Host is the attacker's domain, not loopback);
* the card's same-origin fetches carry no Origin and pass on Host alone.
*/
function loopbackRequest(req) {
	return hostIsLoopback(req.headers.host) && originIsLoopback(req.headers.origin);
}
/**
* The composer dock polls the status route alongside the card's own polling,
* and a live billing upstream call per poll would multiply the CodeBuddy
* billing endpoint's traffic for no user-visible gain (credit figures move
* only when the user spends). A short TTL collapses concurrent and
* back-to-back document builds into one upstream call.
*/
const CREDITS_CACHE_TTL_MS = 3e4;
/**
* Build the whole-catalog rate/name maps for the composer dock, or undefined
* when the catalog is empty. Every served model appears (not only promo rows):
* the dock resolves the multiplier of whatever model the session currently
* has selected.
*/
function rateMapOf(models) {
	if (models.length === 0) return void 0;
	const rates = {};
	const names = {};
	for (const model of models) {
		names[model.id] = model.name;
		const rate = normalizeCredits(model.billing?.credits);
		if (rate !== void 0) rates[model.id] = rate;
	}
	return {
		rates,
		names
	};
}
/**
* Build the card's checkbox list: every served model with the offered state the
* Host actually applies.
*
* `restricted` reports whether the stored selection narrows anything, computed
* the same way the adapter's filter decides it, so the card and the picker can
* never disagree about what is offered.
*
* The static fallback catalog is treated as a placeholder: a saved selection
* must not be judged against a roster that may be months out of date, or a
* perfectly current selection would look stale (and an old one would look like
* "nothing matched"). In that state every fallback row is offered and the
* caller marks the catalog as fallback in the status document.
*
* @param models - the full catalog.
* @param enabled - the stored allowlist, or undefined when none is stored.
* @param writable - whether a settings provider could accept a write.
* @param catalogSource - where `models` came from; the fallback is advisory.
* @returns the selection block, or undefined for an empty catalog.
*/
function selectionOf(models, enabled, writable, catalogSource = "upstream") {
	if (models.length === 0) return void 0;
	const offered = new Set((catalogSource === "fallback" ? models : filterEnabledModels(models, enabled)).map((model) => model.id));
	const choices = models.map((model) => {
		const rate = normalizeCredits(model.billing?.credits);
		return {
			id: model.id,
			name: model.name,
			enabled: offered.has(model.id),
			...model.billing?.free === true ? { free: true } : {},
			...model.billing?.badges !== void 0 && model.billing.badges.length > 0 ? { badges: model.billing.badges } : {},
			...rate === void 0 ? {} : { credits: rate }
		};
	});
	const catalogIds = new Set(models.map((model) => model.id));
	const staleIds = catalogSource === "fallback" || enabled === void 0 ? [] : [...new Set(enabled)].filter((id) => !catalogIds.has(id));
	return {
		choices,
		restricted: offered.size < models.length,
		writable,
		...staleIds.length === 0 ? {} : { staleIds }
	};
}
/**
* Assemble the card's status document. Sign-in state is read-only; credit is
* a live billing answer whose failure degrades to `creditsError` rather than
* failing the whole document, memoized briefly so the card and the composer
* dock's polling share one upstream call per TTL window.
*/
async function codeBuddyWebStatus(deps, creditsCache) {
	const authStatus = await deps.store.status();
	if (authStatus.state !== "signed-in") return { status: "signed-out" };
	const status = {
		status: "signed-in",
		...authStatus.nickname === void 0 ? {} : { nickname: authStatus.nickname },
		...authStatus.domain === void 0 || authStatus.domain === "" ? {} : { domain: authStatus.domain },
		...authStatus.source === void 0 ? {} : { source: authStatus.source },
		...authStatus.expiresAtMs === void 0 ? {} : { expiresAt: authStatus.expiresAtMs }
	};
	const models = deps.models();
	const modelsField = models.filter((model) => model.billing?.free === true || (model.billing?.badges?.length ?? 0) > 0).map((model) => {
		const rate = normalizeCredits(model.billing?.credits);
		return {
			id: model.id,
			name: model.name,
			...model.billing?.free === true ? { free: true } : {},
			...model.billing?.badges !== void 0 && model.billing.badges.length > 0 ? { badges: model.billing.badges } : {},
			...rate === void 0 ? {} : { credits: rate }
		};
	});
	const statusWithModels = modelsField.length > 0 ? {
		...status,
		models: modelsField
	} : status;
	const catalog = rateMapOf(models);
	const statusWithRates = catalog === void 0 ? statusWithModels : {
		...statusWithModels,
		catalog
	};
	const meta = deps.catalogMeta?.();
	const selection = selectionOf(models, deps.enabledModels?.(), deps.settingsWritable?.() ?? false, meta?.source);
	const statusWithSelection = selection === void 0 ? statusWithRates : {
		...statusWithRates,
		selection
	};
	const statusWithCatalog = meta === void 0 ? statusWithSelection : {
		...statusWithSelection,
		catalogSource: meta.source,
		...meta.fetchedAt === void 0 ? {} : { catalogFetchedAt: meta.fetchedAt }
	};
	try {
		const credential = await deps.store.current();
		if (credential !== void 0) {
			const cached = creditsCache?.entry;
			if (cached !== void 0 && Date.now() - cached.at < CREDITS_CACHE_TTL_MS) return {
				...statusWithCatalog,
				credits: cached.credits
			};
			const credits = await deps.client.fetchCredits(credential);
			if (creditsCache !== void 0) creditsCache.entry = {
				at: Date.now(),
				credits
			};
			return {
				...statusWithCatalog,
				credits
			};
		}
	} catch (error) {
		return {
			...statusWithCatalog,
			creditsError: safeMessage(error)
		};
	}
	return statusWithCatalog;
}
/** Convert an AccountSummary to the web-facing shape. */
function toWebAccount(summary) {
	const account = {
		id: summary.id,
		uid: summary.uid,
		domain: summary.domain,
		expiresAtMs: summary.expiresAtMs,
		active: summary.active
	};
	if (summary.nickname !== void 0) account.nickname = summary.nickname;
	if (summary.enterpriseId !== void 0) account.enterpriseId = summary.enterpriseId;
	return account;
}
/**
* Inject stored accounts into a status document, whether signed-in or
* signed-out. Each stored account carries its own credit resources (fetched
* from the upstream, TTL-cached) and a refresh timestamp, so the card's
* per-account cards render package bars and expiry without a second round
* trip. When no account store is attached, the field is omitted entirely.
*/
async function withAccounts(deps, status) {
	const withDockPreference = (document) => {
		if (document.status === "error") return document;
		const preference = deps.showDockOnOtherProviders?.();
		const segments = deps.dockSegments?.();
		if (preference === void 0 && segments === void 0) return document;
		const writable = deps.settingsWritable?.() ?? false;
		return {
			...document,
			...preference === void 0 ? {} : { showDockOnOtherProviders: preference },
			showDockOnOtherProvidersWritable: deps.setShowDockOnOtherProviders !== void 0 && writable,
			...segments === void 0 ? {} : { dockSegments: [...segments] },
			dockSegmentsWritable: deps.setDockSegments !== void 0 && writable
		};
	};
	status = withDockPreference(status);
	if (deps.accountStore === void 0) return status;
	if (status.status === "error") return status;
	try {
		const summaries = await deps.accountStore.summaries();
		const today = localDateKey();
		const accounts = await Promise.all(summaries.map(async (summary) => {
			const account = toWebAccount(summary);
			const accountWithCheckIn = summary.lastCheckIn === void 0 ? account : {
				...account,
				checkedInToday: checkedInToday(summary.lastCheckIn, today)
			};
			const credential = await deps.accountStore.credentialFor(summary.id);
			if (credential === void 0) return accountWithCheckIn;
			const cached = accountCreditsCache.get(summary.id);
			if (cached !== void 0 && Date.now() - cached.at < ACCOUNT_CREDIT_TTL_MS) return {
				...accountWithCheckIn,
				...cached.payload
			};
			const startedAt = Date.now();
			try {
				const payload = {
					credits: await deps.client.fetchCredits(credential),
					creditUpdatedAtMs: startedAt
				};
				accountCreditsCache.set(summary.id, {
					at: startedAt,
					payload
				});
				return {
					...accountWithCheckIn,
					...payload
				};
			} catch (error) {
				const payload = { creditError: safeMessage(error) };
				accountCreditsCache.set(summary.id, {
					at: startedAt,
					payload
				});
				return {
					...accountWithCheckIn,
					...payload
				};
			}
		}));
		if (status.status === "signed-in") return {
			...status,
			accounts
		};
		return {
			status: "signed-out",
			accounts
		};
	} catch {
		return status;
	}
}
/** Per-account credit answers, so concurrent polls share one upstream call. */
const accountCreditsCache = /* @__PURE__ */ new Map();
/** TTL for per-account credit answers within one process. */
const ACCOUNT_CREDIT_TTL_MS = 3e4;
/** The status route's request handler, extracted so tests can mount it on a bare server. */
function codeBuddyStatusHandler(deps, creditsCache) {
	return async (req, res) => {
		if (req.method !== "GET") {
			json(res, 405, { error: "method not allowed" });
			return;
		}
		if (!loopbackRequest(req)) {
			json(res, 403, { error: "request-not-trusted" });
			return;
		}
		try {
			json(res, 200, await withAccounts(deps, await codeBuddyWebStatus(deps, creditsCache)));
		} catch (error) {
			json(res, 500, { error: safeMessage(error) });
		}
	};
}
/** Read a bounded request body; an over-limit body fails the request. */
function readBody(req) {
	return new Promise((resolve, reject) => {
		const chunks = [];
		let size = 0;
		req.on("data", (chunk) => {
			size += chunk.length;
			if (size > MODELS_BODY_LIMIT) {
				reject(/* @__PURE__ */ new Error("request body too large"));
				req.destroy();
				return;
			}
			chunks.push(chunk);
		});
		req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
		req.on("error", reject);
	});
}
/** Parse the check-in body `{id?}`; undefined when the JSON is malformed or not an object. */
async function parseCheckInBody(req) {
	let body;
	try {
		body = await readBody(req);
	} catch {
		return;
	}
	if (body.trim() === "") return {};
	try {
		const candidate = JSON.parse(body);
		if (typeof candidate !== "object" || candidate === null || Array.isArray(candidate)) return void 0;
		return candidate;
	} catch {
		return;
	}
}
/** Refresh a targeted account credential when its token is near/over expiry. */
async function refreshIfNeeded(deps, credential) {
	if (deps.refreshToken === void 0 || credential.expiresAtMs > Date.now() + 3e5) return credential;
	const outcome = await deps.refreshToken(credential);
	const refreshed = {
		...credential,
		accessToken: outcome.accessToken,
		...outcome.refreshToken === void 0 ? {} : { refreshToken: outcome.refreshToken },
		expiresAtMs: outcome.expiresInSec !== void 0 ? Date.now() + outcome.expiresInSec * 1e3 : credential.expiresAtMs,
		...outcome.domain === void 0 || outcome.domain === "" ? {} : { domain: outcome.domain }
	};
	if (credential.uid !== "" && deps.accountStore !== void 0) {
		const doc = await deps.accountStore.read();
		const id = Object.keys(doc.accounts).find((key) => doc.accounts[key]?.uid === credential.uid);
		if (id !== void 0) await deps.accountStore.updateTokens(id, {
			accessToken: refreshed.accessToken,
			...outcome.refreshToken !== void 0 ? { refreshToken: outcome.refreshToken } : {},
			expiresAtMs: refreshed.expiresAtMs,
			...refreshed.refreshExpiresAtMs !== void 0 ? { refreshExpiresAtMs: refreshed.refreshExpiresAtMs } : {},
			...outcome.domain === void 0 || outcome.domain === "" ? {} : { domain: outcome.domain }
		});
	}
	return refreshed;
}
/** The currently active account id, or undefined when none is stored/active. */
async function activeAccountId(deps) {
	if (deps.accountStore === void 0) return void 0;
	const doc = await deps.accountStore.read();
	return doc.activeId !== void 0 && doc.accounts[doc.activeId] !== void 0 ? doc.activeId : void 0;
}
/**
* Parse the write body into a clean allowlist, or undefined when the body is
* not one.
*
* Only ids the catalog currently serves survive: the body is untrusted input,
* and an id the plugin does not serve could never be offered anyway. Duplicates
* collapse, and order follows the catalog so the stored document reads the same
* way the card lists it.
*/
function parseEnabledModels(raw, models) {
	let body;
	try {
		body = JSON.parse(raw);
	} catch {
		return;
	}
	if (typeof body !== "object" || body === null) return void 0;
	const field = body.enabledModels;
	if (!Array.isArray(field)) return void 0;
	if (!field.every((id) => typeof id === "string")) return void 0;
	const requested = new Set(field);
	return models.filter((model) => requested.has(model.id)).map((model) => model.id);
}
/**
* The enabled-model write handler.
*
* A state-changing route, so the loopback gate is stricter than the status
* GET's: an `Origin` that is present must be loopback, which drops cross-site
* pages. An absent Origin passes — see `checkLoopbackPost` for why the DSH
* Desktop app never sends one. Content type must be JSON, which drops
* HTML-form simple requests as well.
*/
function codeBuddyEnabledModelsHandler(deps) {
	return async (req, res) => {
		if (req.method !== "POST") {
			json(res, 405, { error: "method not allowed" });
			return;
		}
		if (!hostIsLoopback(req.headers.host) || !originIsLoopback(req.headers.origin)) {
			json(res, 403, { error: "request-not-trusted" });
			return;
		}
		const type = req.headers["content-type"];
		if (typeof type !== "string" || !type.trim().toLowerCase().startsWith("application/json")) {
			json(res, 415, { error: "content-type must be application/json" });
			return;
		}
		const write = deps.setEnabledModels;
		if (write === void 0) {
			json(res, 501, { error: "settings-not-writable" });
			return;
		}
		try {
			const models = deps.models();
			const ids = parseEnabledModels(await readBody(req), models);
			if (ids === void 0) {
				json(res, 400, { error: "expected {\"enabledModels\": string[]}" });
				return;
			}
			if (!await write(ids)) {
				json(res, 501, { error: "settings-not-writable" });
				return;
			}
			json(res, 200, { selection: selectionOf(models, ids, true, deps.catalogMeta?.()?.source) });
		} catch (error) {
			json(res, 500, { error: safeMessage(error) });
		}
	};
}
/**
* The manual catalog refresh handler.
*
* POST only, with the same loopback/Origin/JSON gate as the other mutating
* routes: the request performs an upstream fetch, and the answer tells the card
* whether this attempt produced a fresh catalog. The body is drained but not
* interpreted — the route takes no parameters.
*/
function codeBuddyCatalogRefreshHandler(deps) {
	return async (req, res) => {
		if (req.method !== "POST") {
			json(res, 405, { error: "method not allowed" });
			return;
		}
		if (!checkLoopbackPost(req, res)) return;
		const refresh = deps.refreshCatalog;
		if (refresh === void 0) {
			json(res, 501, { error: "catalog-refresh-unavailable" });
			return;
		}
		try {
			await readBody(req).catch(() => "");
			const result = await refresh();
			json(res, 200, result.error === void 0 ? result : {
				...result,
				error: safeMessage(result.error)
			});
		} catch (error) {
			json(res, 500, { error: safeMessage(error) });
		}
	};
}
/**
* The composer-dock preference write handler.
*
* Same strict gate as the other state-changing routes: POST only, loopback Host
* and a mandatory loopback `Origin`, JSON content type.
*/
function codeBuddyDockPreferenceHandler(deps) {
	return async (req, res) => {
		if (req.method !== "POST") {
			json(res, 405, { error: "method not allowed" });
			return;
		}
		if (!checkLoopbackPost(req, res)) return;
		const writeVisibility = deps.setShowDockOnOtherProviders;
		const writeSegments = deps.setDockSegments;
		if (writeVisibility === void 0 && writeSegments === void 0) {
			json(res, 501, { error: "settings-not-writable" });
			return;
		}
		try {
			let body;
			try {
				body = JSON.parse(await readBody(req));
			} catch {
				json(res, 400, { error: EXPECTED_DOCK_PREFERENCE });
				return;
			}
			const record = body;
			const visibility = record?.showDockOnOtherProviders;
			const segments = record?.dockSegments;
			if (visibility === void 0 && segments === void 0) {
				json(res, 400, { error: EXPECTED_DOCK_PREFERENCE });
				return;
			}
			if (visibility !== void 0 && typeof visibility !== "boolean") {
				json(res, 400, { error: EXPECTED_DOCK_PREFERENCE });
				return;
			}
			let ordered;
			if (segments !== void 0) {
				if (!Array.isArray(segments) || segments.some((item) => typeof item !== "string")) {
					json(res, 400, { error: EXPECTED_DOCK_PREFERENCE });
					return;
				}
				const known = segments.filter((item) => DOCK_SEGMENTS.includes(item));
				if (known.length !== segments.length) {
					json(res, 400, { error: EXPECTED_DOCK_PREFERENCE });
					return;
				}
				ordered = DOCK_SEGMENTS.filter((segment) => known.includes(segment));
			}
			const answer = {};
			if (visibility !== void 0) {
				if (writeVisibility === void 0 || !await writeVisibility(visibility)) {
					json(res, 501, { error: "settings-not-writable" });
					return;
				}
				answer.showDockOnOtherProviders = visibility;
			}
			if (ordered !== void 0) {
				if (writeSegments === void 0 || !await writeSegments(ordered)) {
					json(res, 501, { error: "settings-not-writable" });
					return;
				}
				answer.dockSegments = ordered;
			}
			json(res, 200, answer);
		} catch (error) {
			json(res, 500, { error: safeMessage(error) });
		}
	};
}
/**
* The daily check-in write handler.
*
* Same strict gate as the enabled-model write: POST only, loopback Host, a
* loopback `Origin` when one is present, JSON content type. The upstream answer
* is a plain outcome document, so the card never sees upstream error text
* without a status classification. A missing executor answers 501 instead of
* failing.
*/
function codeBuddyCheckInHandler(deps) {
	return async (req, res) => {
		if (req.method !== "POST") {
			json(res, 405, { error: "method not allowed" });
			return;
		}
		if (!hostIsLoopback(req.headers.host) || !originIsLoopback(req.headers.origin)) {
			json(res, 403, { error: "request-not-trusted" });
			return;
		}
		const type = req.headers["content-type"];
		if (typeof type !== "string" || !type.trim().toLowerCase().startsWith("application/json")) {
			json(res, 415, { error: "content-type must be application/json" });
			return;
		}
		if (deps.checkIn === void 0) {
			json(res, 501, { error: "check-in-unavailable" });
			return;
		}
		try {
			const parsed = await parseCheckInBody(req);
			if (parsed === void 0) {
				json(res, 400, { error: "expected {\"id\"?: string}" });
				return;
			}
			const targetId = typeof parsed.id === "string" && parsed.id !== "" ? parsed.id : void 0;
			let credential;
			if (targetId !== void 0 && deps.accountStore !== void 0) {
				const target = await deps.accountStore.credentialFor(targetId);
				if (target === void 0) {
					json(res, 404, { error: "account-not-found" });
					return;
				}
				credential = await refreshIfNeeded(deps, target);
			} else credential = await deps.store.resolve();
			const outcome = await deps.checkIn(credential);
			const recordId = targetId ?? await activeAccountId(deps);
			if (recordId !== void 0) await deps.accountStore?.recordCheckIn(recordId, localDateKey(), outcome.status);
			json(res, 200, outcome);
		} catch (error) {
			json(res, 500, { error: safeMessage(error) });
		}
	};
}
/**
* Restrict a registered route to the Host owner.
*
* DSH 0.2.2 made authentication the default for WebServer routes and requires
* administrative handlers to check the admitted Peer themselves: an
* authenticated non-owner (for example a LiveShare `share-viewer`) must not
* read credits or change accounts and settings. Older hosts pass no Peer at
* all; there the per-handler loopback gate is the only guard, so an absent
* Peer is allowed rather than turning every route into a 403 on 0.2.1.
*/
function ownerOnly(handler) {
	return async (req, res, peer) => {
		if (peer !== void 0 && peer.principal?.kind !== "owner") {
			json(res, 403, { error: "owner-required" });
			return;
		}
		await handler(req, res);
	};
}
/** Mount the GET status route, the selection write route, the daily check-in route, and the account management routes. */
function registerCodeBuddyStatusRoute(ctx, deps) {
	ctx.effect(() => {
		const dispose = ctx.webServer.register({
			kind: "exact",
			auth: "required",
			path: CODEBUDDY_STATUS_PATH,
			handler: ownerOnly(codeBuddyStatusHandler(deps, {}))
		});
		const disposeModels = ctx.webServer.register({
			kind: "exact",
			auth: "required",
			path: CODEBUDDY_MODELS_PATH,
			handler: ownerOnly(codeBuddyEnabledModelsHandler(deps))
		});
		const disposeCatalogRefresh = ctx.webServer.register({
			kind: "exact",
			auth: "required",
			path: CODEBUDDY_CATALOG_REFRESH_PATH,
			handler: ownerOnly(codeBuddyCatalogRefreshHandler(deps))
		});
		const disposeDockPreference = ctx.webServer.register({
			kind: "exact",
			auth: "required",
			path: CODEBUDDY_DOCK_PREFERENCE_PATH,
			handler: ownerOnly(codeBuddyDockPreferenceHandler(deps))
		});
		const disposeEntrySwitches = ctx.webServer.register({
			kind: "exact",
			auth: "required",
			path: CODEBUDDY_ENTRY_SWITCHES_PATH,
			handler: ownerOnly(codeBuddyEntrySwitchesHandler(deps))
		});
		const disposeCheckIn = ctx.webServer.register({
			kind: "exact",
			auth: "required",
			path: CODEBUDDY_CHECKIN_PATH,
			handler: ownerOnly(codeBuddyCheckInHandler(deps))
		});
		const disposeLoginStart = ctx.webServer.register({
			kind: "exact",
			auth: "required",
			path: CODEBUDDY_LOGIN_START_PATH,
			handler: ownerOnly(codeBuddyLoginStartHandler(deps))
		});
		const disposeLoginPoll = ctx.webServer.register({
			kind: "exact",
			auth: "required",
			path: CODEBUDDY_LOGIN_POLL_PATH,
			handler: ownerOnly(codeBuddyLoginPollHandler(deps))
		});
		const disposeSwitch = ctx.webServer.register({
			kind: "exact",
			auth: "required",
			path: CODEBUDDY_SWITCH_ACCOUNT_PATH,
			handler: ownerOnly(codeBuddySwitchAccountHandler(deps))
		});
		const disposeDelete = ctx.webServer.register({
			kind: "exact",
			auth: "required",
			path: CODEBUDDY_DELETE_ACCOUNT_PATH,
			handler: ownerOnly(codeBuddyDeleteAccountHandler(deps))
		});
		const disposeImport = ctx.webServer.register({
			kind: "exact",
			auth: "required",
			path: CODEBUDDY_IMPORT_ACCOUNT_PATH,
			handler: ownerOnly(codeBuddyImportAccountHandler(deps))
		});
		const disposeCreditStats = ctx.webServer.register({
			kind: "exact",
			auth: "required",
			path: CODEBUDDY_CREDIT_STATS_PATH,
			handler: ownerOnly(codeBuddyCreditStatsHandler(deps))
		});
		return () => {
			dispose();
			disposeModels();
			disposeCatalogRefresh();
			disposeDockPreference();
			disposeEntrySwitches();
			disposeCheckIn();
			disposeLoginStart();
			disposeLoginPoll();
			disposeSwitch();
			disposeDelete();
			disposeImport();
			disposeCreditStats();
		};
	}, "dsh-codebuddy-cli: Web status route");
}
/**
* GET/POST the three built-in entry switches.
*
* The client half calls GET once at startup and registers only the surfaces it
* is told to; POST comes from the panel's own switches tab. This lives on the
* host rather than in localStorage because the client entry registers slots in
* `apply()`, before any component renders — the decision has to be available
* before registration, and a host-side setting also keeps the choice consistent
* across browsers and DSH profiles.
*/
function codeBuddyEntrySwitchesHandler(deps) {
	return async (req, res) => {
		const read = deps.entrySwitches;
		if (read === void 0) {
			json(res, 501, { error: "settings-not-available" });
			return;
		}
		if (req.method === "GET") {
			json(res, 200, {
				...DEFAULT_ENTRY_SWITCHES,
				...read(),
				settingsWritable: deps.settingsWritable?.() === true
			});
			return;
		}
		if (req.method !== "POST") {
			json(res, 405, { error: "method not allowed" });
			return;
		}
		if (!checkLoopbackPost(req, res)) return;
		const write = deps.setEntrySwitches;
		if (write === void 0) {
			json(res, 501, { error: "settings-not-writable" });
			return;
		}
		let body;
		try {
			body = JSON.parse(await readBody(req));
		} catch {
			json(res, 400, { error: "expected {\"settingsSection\"?:boolean,\"sidebarPanel\"?:boolean,\"pluginsConfig\"?:boolean}" });
			return;
		}
		if (typeof body !== "object" || body === null) {
			json(res, 400, { error: "expected an object" });
			return;
		}
		const record = body;
		if (record["settingsSection"] === false) {
			json(res, 400, { error: "settingsSection cannot be turned off: it is the only entry that can re-enable the others" });
			return;
		}
		const patch = {};
		let touched = 0;
		for (const key of ["sidebarPanel", "pluginsConfig"]) {
			const value = record[key];
			if (value === void 0) continue;
			if (typeof value !== "boolean") {
				json(res, 400, { error: key + " must be a boolean" });
				return;
			}
			patch[key] = value;
			touched += 1;
		}
		if (touched === 0) {
			json(res, 400, { error: "no known switch in the body" });
			return;
		}
		if (!await write(patch)) {
			json(res, 501, { error: "settings-not-writable" });
			return;
		}
		json(res, 200, {
			...DEFAULT_ENTRY_SWITCHES,
			...read(),
			settingsWritable: true
		});
	};
}
/**
* Check loopback Host + Origin + JSON content type for a mutating POST.
*
* An *absent* Origin is allowed on purpose. `originIsLoopback` already rejects
* every Origin that is present but not loopback, so a cross-site page cannot
* reach these routes: its browser-sent Origin fails that check first. What an
* absent Origin means is "not a cross-site browser request", and the DSH
* Desktop app is exactly that case — it serves the UI from `dsh-app://app` and
* proxies every non-static request through `forwardWebRequest`, which strips
* `origin` (along with `host`, `cookie` and `sec-fetch-site`) before forwarding
* to the Host. Demanding the header therefore broke every write route in the
* desktop app while adding no protection a plain `curl` did not already have.
*/
function checkLoopbackPost(req, res) {
	if (!hostIsLoopback(req.headers.host) || !originIsLoopback(req.headers.origin)) {
		json(res, 403, { error: "request-not-trusted" });
		return false;
	}
	const type = req.headers["content-type"];
	if (typeof type !== "string" || !type.trim().toLowerCase().startsWith("application/json")) {
		json(res, 415, { error: "content-type must be application/json" });
		return false;
	}
	return true;
}
/**
* The login-start handler. POSTs to the upstream state endpoint and returns
* the authUrl + state. The card opens the authUrl in a new tab and then polls
* the poll endpoint.
*/
function codeBuddyLoginStartHandler(deps) {
	return async (req, res) => {
		if (req.method !== "POST") {
			json(res, 405, { error: "method not allowed" });
			return;
		}
		if (!checkLoopbackPost(req, res)) return;
		if (deps.loginStart === void 0 || deps.resolveIdentity === void 0) {
			json(res, 501, { error: "login-unavailable" });
			return;
		}
		try {
			const identity = await deps.resolveIdentity();
			const { authUrl, state } = await deps.loginStart(identity);
			json(res, 200, {
				ok: true,
				authUrl,
				state
			});
		} catch (error) {
			json(res, 200, {
				ok: false,
				error: safeMessage(error)
			});
		}
	};
}
/**
* The login-poll handler. Polls the upstream token endpoint once; on success
* stores the account and returns it. The card polls this every few seconds.
*/
function codeBuddyLoginPollHandler(deps) {
	return async (req, res) => {
		if (req.method !== "POST") {
			json(res, 405, { error: "method not allowed" });
			return;
		}
		if (!checkLoopbackPost(req, res)) return;
		if (deps.loginPoll === void 0 || deps.resolveIdentity === void 0 || deps.accountStore === void 0) {
			json(res, 501, { error: "login-unavailable" });
			return;
		}
		try {
			const body = await readBody(req);
			let parsed;
			try {
				parsed = JSON.parse(body);
			} catch {
				json(res, 400, { error: "expected {\"state\": string}" });
				return;
			}
			const state = typeof parsed.state === "string" ? parsed.state : "";
			if (state === "") {
				json(res, 400, { error: "expected {\"state\": string}" });
				return;
			}
			const identity = await deps.resolveIdentity();
			const result = await deps.loginPoll(state, identity);
			if (result === void 0) {
				json(res, 200, { done: false });
				return;
			}
			const id = generateAccountId();
			const stored = await deps.accountStore.add({
				id,
				uid: result.uid,
				...result.nickname !== void 0 ? { nickname: result.nickname } : {},
				domain: result.domain,
				...result.enterpriseId !== void 0 ? { enterpriseId: result.enterpriseId } : {},
				accessToken: result.accessToken,
				refreshToken: result.refreshToken,
				expiresAtMs: result.expiresAtMs,
				...result.refreshExpiresAtMs !== void 0 ? { refreshExpiresAtMs: result.refreshExpiresAtMs } : {}
			});
			await deps.accountStore.setActive(id);
			await refreshModelsAfterAccountChange(deps);
			json(res, 200, {
				done: true,
				account: toWebAccount({
					...stored,
					active: true
				})
			});
		} catch (error) {
			json(res, 200, {
				done: true,
				error: safeMessage(error)
			});
		}
	};
}
/**
* Decode identity claims from a pasted access token JWT.
*
* Display-only metadata: the signature is not verified, because these values
* never authorize anything (the refresh answer and the token itself do). Any
* malformed token yields undefined rather than throwing, so a paste that is
* not a JWT at all still imports.
*/
function claimsFromToken(accessToken) {
	const parts = accessToken.split(".");
	if (parts.length < 2) return void 0;
	const payload = parts[1];
	if (payload === void 0 || payload === "") return void 0;
	try {
		const padded = payload.replace(/-/gu, "+").replace(/_/gu, "/");
		const parsed = JSON.parse(Buffer.from(padded, "base64").toString("utf8"));
		if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return void 0;
		return parsed;
	} catch {
		return;
	}
}
/** Read a non-empty string claim. */
function claimString(claims, key) {
	if (claims === void 0) return void 0;
	const value = claims[key];
	return typeof value === "string" && value !== "" ? value : void 0;
}
/**
* The import-account handler: add an identity from a pasted token pair.
*
* Order matters and is the point of this route. Identity is derived locally,
* then the refresh token is exchanged upstream, and only a successful exchange
* writes to the account store — an unverified pair must never appear in the
* account list. The exchange also *replaces* both tokens with the answer:
* upstream rotates the refresh token on every call and does not invalidate the
* previous one, so storing the pasted pair verbatim would leave a second,
* permanently valid credential alive on the server that nothing here tracks.
*
* @param deps - route dependencies; the import needs the account store plus
* both upstream calls.
* @returns the route handler.
*/
function codeBuddyImportAccountHandler(deps) {
	return async (req, res) => {
		if (req.method !== "POST") {
			json(res, 405, { error: "method not allowed" });
			return;
		}
		if (!checkLoopbackPost(req, res)) return;
		if (deps.accountStore === void 0 || deps.refreshToken === void 0) {
			json(res, 501, { error: "accounts-unavailable" });
			return;
		}
		const fetchModels = deps.client.fetchModels;
		if (fetchModels === void 0) {
			json(res, 501, { error: "import-unavailable" });
			return;
		}
		try {
			const raw = await readBody(req);
			let parsed;
			try {
				parsed = JSON.parse(raw);
			} catch {
				json(res, 400, { error: "expected {\"refreshToken\": string}" });
				return;
			}
			const refreshToken = typeof parsed.refreshToken === "string" ? parsed.refreshToken.trim() : "";
			if (refreshToken === "") {
				json(res, 400, { error: "expected {\"refreshToken\": string}" });
				return;
			}
			const pastedAccess = typeof parsed.accessToken === "string" ? parsed.accessToken.trim() : "";
			const pastedDomain = typeof parsed.domain === "string" ? parsed.domain.trim() : "";
			const nicknameHint = typeof parsed.nickname === "string" && parsed.nickname !== "" ? parsed.nickname : void 0;
			const enterpriseHint = typeof parsed.enterpriseId === "string" && parsed.enterpriseId !== "" ? parsed.enterpriseId : void 0;
			const claims = pastedAccess === "" ? void 0 : claimsFromToken(pastedAccess);
			const uidFromToken = claimString(claims, "sub");
			const nicknameFromToken = claimString(claims, "nickname") ?? claimString(claims, "preferred_username");
			const enterpriseFromToken = claimString(claims, "enterprise_id");
			const probeDomain = pastedDomain !== "" ? pastedDomain : regionOf(domainFromClaims(claims) ?? "") === "global" ? domainFromClaims(claims) ?? "" : "";
			const probe = {
				accessToken: pastedAccess,
				refreshToken,
				expiresAtMs: 0,
				domain: probeDomain,
				uid: uidFromToken ?? "",
				source: "dsh",
				...enterpriseFromToken !== void 0 ? { enterpriseId: enterpriseFromToken } : {}
			};
			const outcome = await deps.refreshToken(probe);
			const accessToken = outcome.accessToken;
			const resolvedDomain = outcome.domain ?? probeDomain;
			const now = Date.now();
			const credential = {
				accessToken,
				refreshToken: outcome.refreshToken ?? refreshToken,
				expiresAtMs: outcome.expiresInSec !== void 0 ? now + outcome.expiresInSec * 1e3 : now + 36e5,
				domain: resolvedDomain,
				uid: uidFromToken ?? "",
				source: "dsh",
				...outcome.refreshExpiresInSec !== void 0 ? { refreshExpiresAtMs: now + outcome.refreshExpiresInSec * 1e3 } : {},
				...enterpriseFromToken !== void 0 ? { enterpriseId: enterpriseFromToken } : {}
			};
			await fetchModels(credential);
			let credits;
			try {
				credits = await deps.client.fetchCredits(credential);
			} catch {
				credits = void 0;
			}
			const freshClaims = claimsFromToken(accessToken);
			const uid = uidFromToken ?? claimString(freshClaims, "sub") ?? "";
			const enterpriseId = enterpriseHint ?? enterpriseFromToken ?? claimString(freshClaims, "enterprise_id");
			const nickname = nicknameHint ?? nicknameFromToken ?? claimString(freshClaims, "nickname") ?? claimString(freshClaims, "preferred_username");
			const id = generateAccountId();
			const stored = await deps.accountStore.add({
				id,
				uid,
				...nickname !== void 0 ? { nickname } : {},
				domain: resolvedDomain,
				...enterpriseId !== void 0 ? { enterpriseId } : {},
				accessToken,
				refreshToken: credential.refreshToken,
				expiresAtMs: credential.expiresAtMs,
				...credential.refreshExpiresAtMs !== void 0 ? { refreshExpiresAtMs: credential.refreshExpiresAtMs } : {}
			});
			await deps.accountStore.setActive(id);
			await refreshModelsAfterAccountChange(deps);
			if (credits !== void 0) {
				const at = Date.now();
				accountCreditsCache.set(id, {
					at,
					payload: {
						credits,
						creditUpdatedAtMs: at
					}
				});
			}
			json(res, 200, {
				ok: true,
				account: toWebAccount({
					...stored,
					active: true
				}),
				...credits !== void 0 ? { credits } : {}
			});
		} catch (error) {
			json(res, 200, {
				ok: false,
				error: safeMessage(error)
			});
		}
	};
}
/**
* Read the login domain embedded in token claims.
*
* Some tokens carry the issuing host directly (`domain`, `iss`); the mapping is
* only used to pick a region, so a best-effort read is enough and an absent
* value simply falls through to the caller's default.
*/
function domainFromClaims(claims) {
	const direct = claimString(claims, "domain");
	if (direct !== void 0) return direct;
	const issuer = claimString(claims, "iss");
	if (issuer === void 0) return void 0;
	if (issuer.includes("workbuddy.ai")) return "workbuddy.ai";
	if (issuer.includes("codebuddy.cn")) return "www.codebuddy.cn";
}
/**
* The switch-account handler. Sets the active account by id.
*/
function codeBuddySwitchAccountHandler(deps) {
	return async (req, res) => {
		if (req.method !== "POST") {
			json(res, 405, { error: "method not allowed" });
			return;
		}
		if (!checkLoopbackPost(req, res)) return;
		if (deps.accountStore === void 0) {
			json(res, 501, { error: "accounts-unavailable" });
			return;
		}
		try {
			const body = await readBody(req);
			let parsed;
			try {
				parsed = JSON.parse(body);
			} catch {
				json(res, 400, { error: "expected {\"id\": string}" });
				return;
			}
			const id = typeof parsed.id === "string" ? parsed.id : "";
			if (id === "") {
				json(res, 400, { error: "expected {\"id\": string}" });
				return;
			}
			if (!await deps.accountStore.setActive(id)) {
				json(res, 404, { error: "account not found" });
				return;
			}
			await refreshModelsAfterAccountChange(deps);
			json(res, 200, { ok: true });
		} catch (error) {
			json(res, 500, { error: safeMessage(error) });
		}
	};
}
/**
* The delete-account handler. Removes an account by id.
*/
function codeBuddyDeleteAccountHandler(deps) {
	return async (req, res) => {
		if (req.method !== "POST") {
			json(res, 405, { error: "method not allowed" });
			return;
		}
		if (!checkLoopbackPost(req, res)) return;
		if (deps.accountStore === void 0) {
			json(res, 501, { error: "accounts-unavailable" });
			return;
		}
		try {
			const body = await readBody(req);
			let parsed;
			try {
				parsed = JSON.parse(body);
			} catch {
				json(res, 400, { error: "expected {\"id\": string}" });
				return;
			}
			const id = typeof parsed.id === "string" ? parsed.id : "";
			if (id === "") {
				json(res, 400, { error: "expected {\"id\": string}" });
				return;
			}
			if (!await deps.accountStore.remove(id)) {
				json(res, 404, { error: "account not found" });
				return;
			}
			await refreshModelsAfterAccountChange(deps);
			json(res, 200, { ok: true });
		} catch (error) {
			json(res, 500, { error: safeMessage(error) });
		}
	};
}
/** Per-account usage answers, so repeated panel visits share one fetch. */
const usageCache = /* @__PURE__ */ new Map();
/** TTL for per-account usage answers within one process. */
const USAGE_CACHE_TTL_MS = 3e5;
/**
* Build the aggregated credit-statistics document by fetching each stored
* account's official usage (cached per account) and merging the results.
*/
async function buildCreditStats(deps) {
	if (deps.accountStore === void 0) throw new Error("account store unavailable");
	if (deps.fetchUsage === void 0) throw new Error("official-usage fetch unavailable");
	const fetchUsage = deps.fetchUsage;
	const accountList = await deps.accountStore.summaries();
	const collectedAt = Date.now();
	const accountStats = [];
	const dailyMap = /* @__PURE__ */ new Map();
	const modelMap = /* @__PURE__ */ new Map();
	let allRequests = [];
	let successCount = 0;
	let today = 0;
	let week = 0;
	let month = 0;
	(/* @__PURE__ */ new Date()).getFullYear().toString() + "" + ((/* @__PURE__ */ new Date()).getMonth() + 1).toString().padStart(2, "0");
	await Promise.all(accountList.map(async (account) => {
		const credential = await deps.accountStore.credentialFor(account.id);
		if (credential === void 0) return;
		const cacheHit = usageCache.get(account.id);
		let stats;
		if (cacheHit !== void 0 && Date.now() - cacheHit.at < USAGE_CACHE_TTL_MS) stats = cacheHit.stats;
		else try {
			stats = await fetchUsage(credential);
			usageCache.set(account.id, {
				at: Date.now(),
				stats
			});
		} catch (error) {
			accountStats.push({
				accountId: account.id,
				accountName: account.nickname ?? account.uid ?? account.id,
				ok: false,
				usageToday: null,
				usage7Days: null,
				usageThisMonth: null,
				error: safeMessage(error)
			});
			return;
		}
		if (stats.status === "unavailable") {
			accountStats.push({
				accountId: account.id,
				accountName: account.nickname ?? account.uid ?? account.id,
				ok: false,
				usageToday: null,
				usage7Days: null,
				usageThisMonth: null
			});
			return;
		}
		successCount += 1;
		accountStats.push({
			accountId: account.id,
			accountName: account.nickname ?? account.uid ?? account.id,
			ok: true,
			usageToday: stats.summary.usageToday,
			usage7Days: stats.summary.usage7Days,
			usageThisMonth: stats.summary.usageThisMonth,
			daily: stats.daily,
			models: stats.models
		});
		today += stats.summary.usageToday;
		week += stats.summary.usage7Days;
		month += stats.summary.usageThisMonth;
		for (const daily of stats.daily) {
			const existing = dailyMap.get(daily.date) ?? {
				date: daily.date,
				usage: 0
			};
			existing.usage += daily.usage;
			if (daily.models !== void 0) {
				const models = existing.models === void 0 ? [] : [...existing.models];
				for (const model of daily.models) {
					const idx = models.findIndex((m) => m.model === model.model);
					const current = idx !== -1 ? models[idx] : void 0;
					if (current !== void 0) models[idx] = {
						...current,
						requestCount: current.requestCount + model.requestCount,
						credit: current.credit + model.credit
					};
					else models.push({ ...model });
				}
				existing.models = models;
			}
			dailyMap.set(daily.date, existing);
		}
		for (const model of stats.models) {
			const existing = modelMap.get(model.model) ?? {
				requestCount: 0,
				credit: 0
			};
			existing.requestCount += model.requestCount;
			existing.credit += model.credit;
			modelMap.set(model.model, existing);
		}
		allRequests.push(...stats.requests.map((row, index) => ({
			ts: row.ts - index / 1e6,
			row: {
				requestId: row.requestId,
				model: row.model,
				client: row.client,
				credit: row.credit,
				requestTime: row.requestTime,
				date: row.date,
				accountId: account.id,
				accountName: account.nickname ?? account.uid ?? account.id
			}
		})));
	}));
	const status = accountList.length === 0 ? "unavailable" : successCount === accountList.length ? "complete" : successCount > 0 ? "partial" : "unavailable";
	const daily = [...dailyMap.values()].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
	const sortedRequests = allRequests.sort((a, b) => b.ts - a.ts).map((entry) => entry.row);
	const detailLimit = 100;
	return {
		status,
		rangeStart: daily.length > 0 ? daily[0].date : "",
		rangeEnd: daily.length > 0 ? daily[daily.length - 1].date : "",
		collectedAt,
		summary: {
			usageToday: today,
			usage7Days: week,
			usageThisMonth: month
		},
		daily,
		models: [...modelMap.entries()].map(([model, { requestCount, credit }]) => ({
			model,
			requestCount,
			credit
		})).sort((a, b) => b.credit - a.credit || b.requestCount - a.requestCount || a.model.localeCompare(b.model)),
		requests: sortedRequests.slice(0, detailLimit),
		accounts: accountStats,
		detailLimit
	};
}
/**
* The credit-statistics handler. GET returns the cached-or-fresh aggregated
* statistics; POST with `{refresh: true}` forces a re-fetch of every account's
* official usage. The panel uses this to show today / 7-day / month totals,
* a daily trend chart, per-model breakdown and the recent request list.
*/
function codeBuddyCreditStatsHandler(deps) {
	return async (req, res) => {
		if (!loopbackRequest(req)) {
			json(res, 403, { error: "request-not-trusted" });
			return;
		}
		let refresh = false;
		if (req.method === "POST") {
			if (!checkLoopbackPost(req, res)) return;
			try {
				const body = await readBody(req);
				refresh = JSON.parse(body)?.refresh === true;
			} catch {
				json(res, 400, { error: "expected {\"refresh\": boolean}" });
				return;
			}
		} else if (req.method !== "GET") {
			json(res, 405, { error: "method not allowed" });
			return;
		}
		try {
			if (refresh) usageCache.clear();
			json(res, 200, await buildCreditStats(deps));
		} catch (error) {
			json(res, 500, { error: safeMessage(error) });
		}
	};
}
// src/account-store.ts
/**
* Multi-account credential store for CodeBuddy CLI.
*
* Accounts added through OAuth login are stored here as a JSON document under
* `$DSH_HOME`. Each account carries its own accessToken, refreshToken,
* expiresAt, and identity fields (uid, nickname, domain, enterpriseId).
*
* The "active" account is the one the plugin currently serves; its credential
* is resolved first, falling back to the CLI's own auth file when no account
* is active (so the original single-account behavior is preserved).
*
* @module dsh-codebuddy-cli/account-store
*/
/** Basename of the multi-account JSON file inside the Harness home. */
const CODEBUDDY_ACCOUNTS_FILENAME = ".codebuddy-cli-accounts.json";
/** Current on-disk format version; readers reject others. */
const ACCOUNTS_FORMAT_VERSION = 1;
/** Path of the multi-account file. */
function codebuddyAccountsPath() {
	return join(resolveDshHome(), CODEBUDDY_ACCOUNTS_FILENAME);
}
/** Whether a filesystem error reports an absent path. */
function isENOENT(error) {
	return error?.code === "ENOENT";
}
/** Parse and validate an accounts document; returns undefined when invalid. */
function parseDocument(text) {
	let parsed;
	try {
		parsed = JSON.parse(text);
	} catch {
		return;
	}
	if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return void 0;
	const document = parsed;
	if (document["version"] !== ACCOUNTS_FORMAT_VERSION) return void 0;
	if (typeof document["accounts"] !== "object" || document["accounts"] === null || Array.isArray(document["accounts"])) return;
	const raw = document["accounts"];
	const accounts = {};
	for (const [id, value] of Object.entries(raw)) {
		if (typeof value !== "object" || value === null || Array.isArray(value)) continue;
		const entry = value;
		const accessToken = typeof entry["accessToken"] === "string" ? entry["accessToken"] : "";
		if (accessToken === "") continue;
		accounts[id] = {
			id,
			uid: typeof entry["uid"] === "string" ? entry["uid"] : "",
			...entry["nickname"] !== void 0 && typeof entry["nickname"] === "string" ? { nickname: entry["nickname"] } : {},
			domain: typeof entry["domain"] === "string" ? entry["domain"] : "",
			...entry["enterpriseId"] !== void 0 && typeof entry["enterpriseId"] === "string" ? { enterpriseId: entry["enterpriseId"] } : {},
			accessToken,
			refreshToken: typeof entry["refreshToken"] === "string" ? entry["refreshToken"] : "",
			expiresAtMs: typeof entry["expiresAtMs"] === "number" ? entry["expiresAtMs"] : 0,
			...entry["refreshExpiresAtMs"] !== void 0 && typeof entry["refreshExpiresAtMs"] === "number" ? { refreshExpiresAtMs: entry["refreshExpiresAtMs"] } : {},
			addedAtMs: typeof entry["addedAtMs"] === "number" ? entry["addedAtMs"] : Date.now(),
			...parseLastCheckIn(entry)
		};
	}
	const activeId = typeof document["activeId"] === "string" && document["activeId"] !== "" ? document["activeId"] : void 0;
	return {
		version: ACCOUNTS_FORMAT_VERSION,
		...activeId === void 0 ? {} : { activeId },
		accounts
	};
}
/** Parse the optional `lastCheckIn` block of a stored account. */
function parseLastCheckIn(entry) {
	const raw = entry["lastCheckIn"];
	if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return {};
	const record = raw;
	if (typeof record["date"] !== "string" || record["date"] === "") return {};
	const result = record["result"];
	if (result !== "ok" && result !== "already" && result !== "failed") return {};
	return { lastCheckIn: {
		date: record["date"],
		result
	} };
}
/**
* Multi-account credential store.
*
* The store reads and writes a JSON document under `$DSH_HOME`. Writes are
* atomic and lock-protected. Reads are immutable snapshots — callers that
* need a credential must copy it out.
*/
var AccountStore = class {
	path;
	constructor(path) {
		this.path = path ?? codebuddyAccountsPath();
	}
	/** Read the full document; returns an empty document when the file is absent. */
	async read() {
		try {
			return parseDocument(await readFile(this.path, "utf8")) ?? {
				version: ACCOUNTS_FORMAT_VERSION,
				accounts: {}
			};
		} catch (error) {
			if (isENOENT(error)) return {
				version: ACCOUNTS_FORMAT_VERSION,
				accounts: {}
			};
			return {
				version: ACCOUNTS_FORMAT_VERSION,
				accounts: {}
			};
		}
	}
	/** Read and re-write the document inside a lock, applying a transform. */
	async mutate(fn) {
		return withFileLock(this.path, async () => {
			let doc;
			try {
				doc = parseDocument(await readFile(this.path, "utf8")) ?? {
					version: ACCOUNTS_FORMAT_VERSION,
					accounts: {}
				};
			} catch (error) {
				if (!isENOENT(error)) throw error;
				doc = {
					version: ACCOUNTS_FORMAT_VERSION,
					accounts: {}
				};
			}
			const { doc: next, result } = fn(doc);
			await writeFileAtomic(this.path, `${JSON.stringify(next, null, 2)}\n`, {
				mode: 384,
				dirMode: 448
			});
			return result;
		});
	}
	/** Add a new account (or overwrite if the id already exists). Returns the stored account. */
	async add(account) {
		return this.mutate((doc) => {
			const stored = {
				...account,
				addedAtMs: Date.now()
			};
			const accounts = {
				...doc.accounts,
				[account.id]: stored
			};
			const activeId = doc.activeId ?? account.id;
			return {
				doc: {
					...doc,
					activeId,
					accounts
				},
				result: stored
			};
		});
	}
	/** Remove an account by id. Returns true if the account existed. */
	async remove(id) {
		return this.mutate((doc) => {
			if (doc.accounts[id] === void 0) return {
				doc,
				result: false
			};
			const accounts = { ...doc.accounts };
			delete accounts[id];
			const activeId = doc.activeId === id ? void 0 : doc.activeId;
			const nextDoc = {
				version: ACCOUNTS_FORMAT_VERSION,
				accounts
			};
			if (activeId !== void 0) nextDoc.activeId = activeId;
			return {
				doc: nextDoc,
				result: true
			};
		});
	}
	/** Set the active account by id. Returns false when the account does not exist. */
	async setActive(id) {
		return this.mutate((doc) => {
			if (doc.accounts[id] === void 0) return {
				doc,
				result: false
			};
			return {
				doc: {
					...doc,
					activeId: id
				},
				result: true
			};
		});
	}
	/** Clear the active account (so the CLI file fallback takes over). */
	async clearActive() {
		await this.mutate((doc) => {
			return {
				doc: {
					version: ACCOUNTS_FORMAT_VERSION,
					accounts: doc.accounts
				},
				result: void 0
			};
		});
	}
	/** Get the active account's stored credential, or undefined when none is active. */
	async activeCredential() {
		const doc = await this.read();
		if (doc.activeId === void 0) return void 0;
		const account = doc.accounts[doc.activeId];
		if (account === void 0) return void 0;
		return this.toCredential(account, "dsh");
	}
	/** Get a specific account's stored credential. */
	async credentialFor(id) {
		const account = (await this.read()).accounts[id];
		if (account === void 0) return void 0;
		return this.toCredential(account, "dsh");
	}
	/** Update a stored account's tokens (after a refresh). */
	async updateTokens(id, tokens) {
		await this.mutate((doc) => {
			const existing = doc.accounts[id];
			if (existing === void 0) return {
				doc,
				result: void 0
			};
			const updated = {
				...existing,
				accessToken: tokens.accessToken,
				...tokens.refreshToken !== void 0 && tokens.refreshToken !== "" ? { refreshToken: tokens.refreshToken } : {},
				expiresAtMs: tokens.expiresAtMs,
				...tokens.refreshExpiresAtMs !== void 0 ? { refreshExpiresAtMs: tokens.refreshExpiresAtMs } : {},
				...tokens.domain !== void 0 && tokens.domain !== "" ? { domain: tokens.domain } : {}
			};
			const accounts = {
				...doc.accounts,
				[id]: updated
			};
			return {
				doc: {
					...doc,
					accounts
				},
				result: void 0
			};
		});
	}
	/** Record a daily check-in outcome for an account. No-op when the id is unknown. */
	async recordCheckIn(id, date, result) {
		await this.mutate((doc) => {
			const existing = doc.accounts[id];
			if (existing === void 0) return {
				doc,
				result: void 0
			};
			const updated = {
				...existing,
				lastCheckIn: {
					date,
					result
				}
			};
			const accounts = {
				...doc.accounts,
				[id]: updated
			};
			return {
				doc: {
					...doc,
					accounts
				},
				result: void 0
			};
		});
	}
	/** Summaries of all stored accounts, with the active one flagged. */
	async summaries() {
		const doc = await this.read();
		const activeId = doc.activeId;
		return Object.values(doc.accounts).map((account) => {
			const fallback = account.uid === "" && account.nickname === void 0 ? jwtIdentity(account.accessToken) : void 0;
			const uid = account.uid !== "" ? account.uid : fallback?.uid ?? "";
			const nickname = account.nickname ?? fallback?.nickname;
			return {
				id: account.id,
				uid,
				...nickname !== void 0 ? { nickname } : {},
				domain: account.domain,
				...account.enterpriseId !== void 0 ? { enterpriseId: account.enterpriseId } : {},
				expiresAtMs: account.expiresAtMs,
				active: account.id === activeId,
				...account.lastCheckIn !== void 0 ? { lastCheckIn: account.lastCheckIn } : {}
			};
		});
	}
	/** Convert a stored account to a CodeBuddyCredential. */
	toCredential(account, source) {
		const credential = {
			accessToken: account.accessToken,
			refreshToken: account.refreshToken,
			expiresAtMs: account.expiresAtMs,
			domain: account.domain,
			uid: account.uid,
			source
		};
		if (account.refreshExpiresAtMs !== void 0) credential.refreshExpiresAtMs = account.refreshExpiresAtMs;
		if (account.enterpriseId !== void 0) credential.enterpriseId = account.enterpriseId;
		if (account.nickname !== void 0) credential.nickname = account.nickname;
		return credential;
	}
};
/**
* Decode `sub` / `nickname` claims from a CodeBuddy access token JWT without
* verifying the signature. Display-only identity, so verification is not
* needed; any failure yields undefined.
*/
function jwtIdentity(accessToken) {
	const parts = accessToken.split(".");
	if (parts.length < 2) return void 0;
	const payload = parts[1];
	if (payload === void 0) return void 0;
	let claims;
	try {
		const padded = payload.replace(/-/gu, "+").replace(/_/gu, "/");
		const parsed = JSON.parse(Buffer$1.from(padded, "base64").toString("utf8"));
		if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return void 0;
		claims = parsed;
	} catch {
		return;
	}
	const uid = typeof claims["sub"] === "string" ? claims["sub"] : "";
	if (uid === "") return void 0;
	let nickname;
	if (typeof claims["nickname"] === "string") nickname = claims["nickname"];
	else if (typeof claims["preferred_username"] === "string") nickname = claims["preferred_username"];
	return {
		uid,
		...nickname !== void 0 ? { nickname } : {}
	};
}
// src/settings-compat.ts
/**
* The Loader entry id of the plugin instance owning `ctx`, when available.
*
* The managed-forms provider addresses sections by this id (its namespace is
* `entry.options.id`), which is the composition entry's id — for this plugin
* `llm-codebuddy-cli`, not the legacy display id.
*/
function entryNamespaceOf(ctx) {
	const compat = ctx;
	const entry = compat.fiber?.entry;
	const candidates = [entry?.options?.id, entry?.id];
	try {
		candidates.push(compat.loader?.locate?.(compat.fiber));
	} catch {}
	for (const candidate of candidates) if (typeof candidate === "string" && candidate !== "") return candidate;
}
/**
* The namespace the settings bridge reads and writes.
*
* The managed-forms provider derives sections from the profile entry, so its
* namespace is the entry id; the plugin's own constant is only the fallback for
* a context that cannot name its entry yet. Callers that only care about the
* stable public wire contract keep using their own constant and translate here.
*/
function resolveSettingsNamespaceCompat(ctx, fallback) {
	return entryNamespaceOf(ctx) ?? fallback;
}
/**
* Opt this plugin instance out of the auto-generated settings page.
*
* `current` keeps tracking the composition entry by default, so the plugin does
* not need to hand a source back to the provider. A live edit lands in the
* settings document, and the caller re-reads it through the settings service.
*
* Without a settings service the plugin still serves its models; it simply has
* no user-editable section, so this degrades to a no-op.
*
* @param ctx Plugin context whose effects own the registration.
* @param namespace The section namespace this plugin publishes.
* @param onChange Called after the plugin's own document entry changes.
*/
function installSettingsSectionCompat(ctx, namespace, onChange) {
	ctx.inject(["settings"], (sctx) => {
		const provider = sctx.get("settings");
		if (provider === void 0 || provider.configure === void 0) return;
		sctx.effect(() => provider.configure?.({ auto: false }, ctx.fiber));
		const refresh = () => {
			onChange();
		};
		const settingsEvents = sctx;
		sctx.effect(() => settingsEvents.on("settings/document-updated", (updated) => {
			if (String(updated) === namespace) refresh();
		}));
	});
}
// src/index.ts
/** Stable Cordis plugin name. */
const name = "llm-codebuddy-cli";
/** The model registry required before the provider can register. */
const inject = ["llm"];
/**
* Settings namespace owning the configuration card.
*
* DSH 0.1.2 dropped the `settingsNamespace()` branding function: a namespace is
* a nominal string, validated by the type system where it is used rather than at
* runtime by a function call. The brand is compile-time only, so this stays the
* plain string it always was — every comparison, descriptor lookup, and `dsh`
* config file still sees `'codebuddy-cli'`. It is cast once here so the public
* constant carries the seam's type without pulling the brand helper into this
* package (upstream DSH plugins, `dsh-llm-pi-ai` included, pass their namespaces
* as plain string literals).
*
* DSH 0.2.1 addresses sections by Loader entry id instead, so reads and writes go
* through the namespace resolved by `settingsCompatNamespace()` below rather than
* this constant directly.
*/
const CODEBUDDY_SETTINGS_NS = "codebuddy-cli";
/**
* The namespace the settings provider actually uses.
*
* Managed forms (DSH 0.2.1) derive the section from the profile entry and use its
* id (`llm-codebuddy-cli`) — writing to the constant there would target a section
* that does not exist. The constant remains the fallback for a context that
* cannot name its entry.
*/
function settingsCompatNamespace(ctx) {
	return resolveSettingsNamespaceCompat(ctx, CODEBUDDY_SETTINGS_NS);
}
/**
* The composer line's segment names, owned by the wire contract module so the
* browser half and this schema read the same list.
*/
const DOCK_SEGMENTS = CODEBUDDY_DOCK_SEGMENTS;
/**
* The segments a document that never set `dockSegments` renders.
*
* Provider is on because it is the only place the provider name appears;
* `credit` is the row's reason to exist. Model is off because the composer's
* picker already shows it.
*/
const DEFAULT_DOCK_SEGMENTS = ["credit", "provider"];
/** Read a value that may be a volatile config reference. */
function unwrapVolatileValue(value) {
	if (typeof value === "object" && value !== null && typeof value.get === "function") return value.get();
	return value;
}
/**
* Whether a parsed Config carries Loader-managed volatile references.
*
* DSH parses every `volatile` field of the Config schema into a stable
* reference; the Loader updates those references in place when the profile
* patch changes. A direct `apply()` call (or a host without the Loader
* hand-off) receives plain values instead.
*/
function hasVolatileConfig(value) {
	if (typeof value !== "object" || value === null) return false;
	const fields = Object.values(value);
	return fields.length > 0 && fields.every((field) => typeof field === "object" && field !== null && typeof field.get === "function");
}
/** Detach the plain Config view from the loader's volatile fields. */
function unwrapConfig(value) {
	if (typeof value !== "object" || value === null) return {};
	const out = {};
	for (const [key, field] of Object.entries(value)) out[key] = unwrapVolatileValue(field);
	return out;
}
/**
* The plugin's configuration schema.
*
* Every field is marked `volatile` because DSH 0.2.1 builds settings forms from
* volatile fields only (`volatileForm` in `dsh-settings` skips an entry outright
* when nothing in its schema is volatile). This plugin disables the generated
* page in favour of its own card, but the marker still keeps the values live: a
* volatile field is re-read from the settings document instead of being frozen at
* composition time.
*
* The public type stays the plain `Config` shape for plugin consumers; the loader
* resolves these top-level fields to volatile references, which `unwrapConfig`
* collapses back at every read.
*/
const Config = z.object({
	authFile: z.string().description("CodeBuddy CLI auth file (defaults to the CLI's own location)").volatile(),
	enabledModels: z.array(z.string()).description("Model ids offered in the model pickers (empty means every model)").volatile(),
	modelOverrides: z.dict(z.object({
		contextWindow: z.number().step(1).min(1).description("Lower context window in tokens (values at or above the catalog value are ignored)"),
		maxTokens: z.number().step(1).min(1).description("Lower per-request output cap (values at or above the catalog value are ignored)")
	})).description("Per-model limit overrides keyed by model id").default({}).volatile(),
	showDockOnOtherProviders: z.boolean().description("Keep the composer credit line visible while another provider (not CodeBuddy) is selected").default(true).volatile(),
	dockSegments: z.array(z.union(DOCK_SEGMENTS.map((segment) => z.const(segment)))).description("Pieces shown in the composer credit line, in render order (default: credit + provider)").default(DEFAULT_DOCK_SEGMENTS).volatile(),
	showSidebarPanel: z.boolean().description("Show the CodeBuddy CLI entry in the main sidebar").default(true).volatile(),
	showPluginsConfig: z.boolean().description("Show the CodeBuddy CLI configuration on the Plugins page").default(true).volatile()
});
/**
* Start the loopback endpoint, register the `codebuddy` provider, and
* refresh the model catalog from the upstream once credentials allow it.
* The static fallback catalog serves from the first moment, so an offline
* upstream never leaves the provider empty.
*/
function apply(ctx, rawConfig) {
	const config = unwrapConfig(rawConfig);
	const client = new CodeBuddyUpstreamClient();
	const accountStore = new AccountStore();
	const store = new CodeBuddyCredentialStore({
		...config.authFile === void 0 ? {} : { cliPath: config.authFile },
		refresh: (credential) => client.refreshToken(credential),
		accountStore
	});
	const catalog = new CodeBuddyCatalog();
	const shim = createCodeBuddyShim({
		store,
		client,
		catalog,
		logger: ctx.logger
	});
	/**
	* The adapter snapshot invalidator, filled once the adapter is constructed.
	* The refresh loop can run before that (it starts only after registration,
	* but the wiring is created earlier so the status route can reach it).
	*/
	let invalidate;
	/**
	* Keep the catalog fresh for the life of the plugin.
	*
	* A failed first fetch used to leave the static fallback serving until the
	* next host restart; the loop retries with backoff, refreshes on a TTL after
	* success, and lets the card trigger an immediate attempt (#18).
	*/
	const catalogRefresh = createCatalogRefreshLoop({
		fetch: async () => {
			if (await store.current() === void 0) return void 0;
			return client.fetchModels(await store.resolve());
		},
		apply: (models, fetchedAt) => {
			catalog.set(models, fetchedAt);
			invalidate?.();
			ctx.emit("llm/models-updated", CODEBUDDY_PROVIDER);
		},
		onError: (error, attempt) => {
			ctx.logger.warn(`dsh-codebuddy-cli: dynamic model catalog unavailable (attempt ${String(attempt)}); serving the static fallback list`, error);
		}
	});
	/** Manual refresh route answer: one immediate attempt plus its failure detail. */
	const refreshCatalog = async () => {
		if (await catalogRefresh.refresh()) return { ok: true };
		return {
			ok: false,
			error: catalogRefresh.lastError() ?? "catalog refresh did not produce an upstream catalog"
		};
	};
	const hasLiveConfig = hasVolatileConfig(rawConfig);
	let settingsConfig;
	/**
	* The authoritative configuration read.
	*
	* Non-volatile config (a direct apply() call) has no live references, so it
	* keeps a cached describe() snapshot instead; the change listeners below drop
	* that cache on settings/loader updates, keeping describe() off repeated
	* model queries even there.
	*/
	const readLiveConfig = () => {
		if (hasLiveConfig) return unwrapConfig(rawConfig);
		const settings = ctx.get("settings");
		if (settings === void 0) return config;
		if (settingsConfig !== void 0) return settingsConfig;
		const namespace = settingsCompatNamespace(ctx);
		const descriptor = settings.describe().find((entry) => String(entry.ns) === namespace);
		settingsConfig = descriptor === void 0 ? config : unwrapConfig(descriptor.value);
		return settingsConfig;
	};
	let current = () => readLiveConfig();
	/**
	* React to a live configuration change.
	*
	* Model reads take their values straight from the volatile references, so
	* the only eager mirror to keep in sync is the auth-file override inside the
	* credential store. For non-volatile hosts the cached settings snapshot is
	* dropped and re-read on a microtask, so a document-updated emitted from
	* inside settings.describe() can never re-enter it synchronously.
	*/
	const onLiveConfigChanged = () => {
		settingsConfig = void 0;
		if (hasLiveConfig) {
			store.setCliPath(readLiveConfig().authFile);
			return;
		}
		queueMicrotask(() => {
			store.setCliPath(readLiveConfig().authFile);
		});
	};
	ctx.on("loader/volatile-update", () => {
		onLiveConfigChanged();
	});
	const enabledModels = () => current().enabledModels;
	/**
	* Persist a model selection into this plugin's settings section.
	*
	* The settings service is resolved per call rather than captured, matching
	* how the adapter resolves `attachments`: a headless profile has no settings
	* provider at all, and the card must be told the selection is not writable
	* rather than silently dropping it.
	*/
	const setEnabledModels = async (ids) => {
		const settings = ctx.get("settings");
		if (settings === void 0) return false;
		await settings.update(settingsCompatNamespace(ctx), { enabledModels: [...ids] });
		return true;
	};
	/**
	* Whether the composer dock row shows on a foreign provider.
	*
	* Absent means "show it": an untouched install keeps the row, so the provider
	* and model name stay visible without anyone opting in (#6 asked for this as a
	* switch rather than a silent behaviour change).
	*/
	const showDockOnOtherProviders = () => current().showDockOnOtherProviders;
	const setShowDockOnOtherProviders = async (value) => {
		const settings = ctx.get("settings");
		if (settings === void 0) return false;
		await settings.update(settingsCompatNamespace(ctx), { showDockOnOtherProviders: value });
		return true;
	};
	/**
	* Which pieces the composer line renders.
	*
	* Absent means "the schema default" (`credit` + `provider`), which is what a
	* document written before this option existed should look like — not an empty
	* row. A stored empty array is returned as-is: that is a deliberate "show
	* nothing", and collapsing it to the default would silently override a choice
	* the operator made.
	*/
	const dockSegments = () => current().dockSegments;
	const setDockSegments = async (value) => {
		const settings = ctx.get("settings");
		if (settings === void 0) return false;
		const ordered = DOCK_SEGMENTS.filter((segment) => value.includes(segment));
		await settings.update(settingsCompatNamespace(ctx), { dockSegments: ordered });
		return true;
	};
	/**
	* Which built-in entry points render.
	*
	* `sidebarPanel` and `pluginsConfig` are read from the stored preference and
	* default to `true`, so a settings document written before these switches
	* existed keeps showing every surface. `settingsSection` is always `true`: it
	* is the row that can re-enable the others, so it is never off.
	*
	* The client reads this through the host route rather than the settings
	* document because the client bundle has no settings access of its own.
	*/
	const entrySwitches = () => {
		const stored = current();
		return {
			settingsSection: true,
			sidebarPanel: stored.showSidebarPanel !== false,
			pluginsConfig: stored.showPluginsConfig !== false
		};
	};
	const setEntrySwitches = async (patch) => {
		const settings = ctx.get("settings");
		if (settings === void 0) return false;
		const update = {};
		if (patch.sidebarPanel !== void 0) update["showSidebarPanel"] = patch.sidebarPanel;
		if (patch.pluginsConfig !== void 0) update["showPluginsConfig"] = patch.pluginsConfig;
		if (Object.keys(update).length === 0) return false;
		await settings.update(settingsCompatNamespace(ctx), update);
		return true;
	};
	ctx.inject(["webServer"], (webCtx) => registerCodeBuddyStatusRoute(webCtx, {
		store,
		client,
		models: () => catalog.current(),
		catalogMeta: () => catalog.meta(),
		refreshCatalog,
		enabledModels,
		setEnabledModels,
		showDockOnOtherProviders,
		setShowDockOnOtherProviders,
		dockSegments,
		setDockSegments,
		entrySwitches,
		setEntrySwitches,
		settingsWritable: () => ctx.get("settings") !== void 0,
		checkIn: (credential) => client.checkIn(credential),
		refreshToken: (credential) => client.refreshToken(credential),
		fetchUsage: (credential) => client.fetchUsage(credential),
		accountStore,
		loginStart: (identity) => startOAuthLogin(identity),
		loginPoll: (state, identity) => pollOAuthLogin(state, identity),
		resolveIdentity: () => ensureClientIdentity()
	}));
	installSettingsSectionCompat(ctx, settingsCompatNamespace(ctx), () => {
		onLiveConfigChanged();
	});
	let stopped = false;
	ctx.effect(() => () => {
		stopped = true;
		catalogRefresh.stop();
		shim.close();
		clearHostHeartbeat();
	});
	shim.ready.then(() => {
		if (stopped) return;
		try {
			const codebuddy = createCodeBuddyAdapter({
				shim,
				store,
				catalog,
				enabledModels,
				modelOverrides: () => current().modelOverrides,
				resolveAttachments: () => ctx.get("attachments")
			});
			invalidate = codebuddy.invalidate;
			let releaseAdapter;
			let releaseDirectory;
			try {
				releaseAdapter = ctx.llm.registerAdapter([CODEBUDDY_PROVIDER], codebuddy.adapter);
				releaseDirectory = ctx.llm.registerConfigurableProviders([{
					provider: CODEBUDDY_PROVIDER,
					displayName: "CodeBuddy",
					settingsNs: settingsCompatNamespace(ctx),
					settingsPath: [],
					declared: false
				}]);
			} finally {
				if (releaseAdapter === void 0 || releaseDirectory === void 0) {
					releaseAdapter?.();
					releaseDirectory?.();
				}
			}
			try {
				ctx.effect(() => () => {
					releaseAdapter?.();
					releaseDirectory?.();
				});
			} catch {
				releaseAdapter?.();
				releaseDirectory?.();
			}
			writeHostHeartbeat();
		} catch (error) {
			ctx.logger.error("dsh-codebuddy-cli: provider registration failed", error);
			return;
		}
		catalogRefresh.refresh();
	}).catch((error) => {
		ctx.logger.error("dsh-codebuddy-cli: loopback endpoint failed to start; provider not registered", error);
	});
}
export { CODEBUDDY_AUTH_FILENAME, CODEBUDDY_AUTH_FILE_ENV, CODEBUDDY_HOST_HEARTBEAT_FILENAME, CODEBUDDY_IDE_NAME, CODEBUDDY_IDE_TYPE, CODEBUDDY_PROVIDER, CODEBUDDY_SETTINGS_NS, CODEBUDDY_STREAM_IDLE_TIMEOUT_MS, CODEBUDDY_UNKNOWN_VERSION, CodeBuddyCatalog, CodeBuddyCredentialStore, CodeBuddyUpstreamClient, Config, DEFAULT_DOCK_SEGMENTS, DOCK_SEGMENTS, FALLBACK_CODEBUDDY_MODELS, apply, classifyUpstreamError, clearHostHeartbeat, clientIdentityHeaders, codebuddyHostHeartbeatPath, codebuddyOwnAuthPath, createCodeBuddyAdapter, createCodeBuddyShim, defaultAuthDir, defaultAuthDirCandidates, filterEnabledModels, inject, isHeartbeatProcessAlive, name, normalizeCredits, parseCodeBuddyAuth, prepareChatBody, processStartTimeMs, readHostHeartbeat, regionOf, resolveClientIdentity, resolveCodeBuddyCliVersion, userAgentFor };
