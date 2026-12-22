import { A as defaultAuthDir, C as CodeBuddyCatalog, D as CODEBUDDY_AUTH_FILE_ENV, E as CODEBUDDY_AUTH_FILENAME, M as parseCodeBuddyAuth, O as CodeBuddyCredentialStore, S as userAgentFor, T as filterEnabledModels, _ as CODEBUDDY_IDE_TYPE, a as processStartTimeMs, b as resolveClientIdentity, d as ensureClientIdentity, f as inlineRemoteImages, g as CODEBUDDY_IDE_NAME, h as regionOf, i as isHeartbeatProcessAlive, j as defaultAuthDirCandidates, k as codebuddyOwnAuthPath, l as CodeBuddyUpstreamClient, m as prepareChatBody, n as clearHostHeartbeat, o as readHostHeartbeat, p as normalizeCredits, r as codebuddyHostHeartbeatPath, s as writeHostHeartbeat, t as CODEBUDDY_HOST_HEARTBEAT_FILENAME, u as classifyUpstreamError, v as CODEBUDDY_UNKNOWN_VERSION, w as FALLBACK_CODEBUDDY_MODELS, x as resolveCodeBuddyCliVersion, y as clientIdentityHeaders } from "./host-heartbeat-DBzbIOnP.js";
import z from "@deepseek-ai/schemastery";
import { copyFile, readFile, readdir, rename, rm, stat } from "node:fs/promises";
import { cpus, homedir, hostname, release, userInfo } from "node:os";
import { basename, dirname, join } from "node:path";
import { withFileLock, writeFileAtomic } from "@deepseek-ai/dsh-atomic-write";
import { resolveDshHome } from "@deepseek-ai/dsh-home-paths";
import { createProvider } from "@earendil-works/pi-ai";
import { openAICompletionsApi } from "@earendil-works/pi-ai/api/openai-completions.lazy";
import { LlmAdapter, ReasoningEffortId, resolveRetryPolicy } from "@deepseek-ai/dsh-llm";
import { PiAiAdapter } from "@deepseek-ai/dsh-llm-pi-ai";
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID, sign, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { Readable } from "node:stream";
import { Buffer as Buffer$1 } from "node:buffer";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
//#region src/catalog-refresh.ts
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
//#endregion
//#region src/adapter.ts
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
const REQUEST_IMAGE_BUDGETS$1 = {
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
function assertImageBudgets(budgets = REQUEST_IMAGE_BUDGETS$1) {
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
const INERT_AUTH$1 = {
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
function toPiModel$1(info, baseUrl, override) {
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
	const buildModels = () => {
		const baseUrl = `${shim.baseUrl()}/v1`;
		const overrides = modelOverrides?.();
		return catalog.current().map((info) => toPiModel$1(info, baseUrl, overrides?.[info.id]));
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
	* It carries the resolved fields `PiAiAdapter` reads on DSH 0.3:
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
		...REQUEST_IMAGE_BUDGETS$1,
		piProvider: provider
	};
	let profiles = /* @__PURE__ */ new Map([[CODEBUDDY_PROVIDER, profile]]);
	return {
		adapter: new CodeBuddyPiAiAdapter(catalog, enabledModels, {
			profiles: () => profiles,
			auth: INERT_AUTH$1,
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
//#endregion
//#region src/loopback.ts
/**
* Shared loopback gates for the plugin's local HTTP surfaces: the loopback
* shim and the same-origin web-status route. Both are only ever meant to be
* addressed through the machine's loopback interface.
*
* @module dsh-codebuddy-cli/loopback
*/
/** Loopback hostnames a local plugin surface may be addressed by. */
const LOOPBACK_HOSTS$1 = /* @__PURE__ */ new Set([
	"127.0.0.1",
	"localhost",
	"[::1]"
]);
/** Strip the optional :port from a Host header value, IPv6-bracket aware. */
function hostnameOfHost$1(host) {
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
function hostIsLoopback$1(host) {
	if (host === void 0 || host.trim() === "") return false;
	return LOOPBACK_HOSTS$1.has(hostnameOfHost$1(host));
}
/**
* A browser-sent Origin (present header) must be loopback. Non-browser
* clients (the plugin's own fetch calls) send no Origin at all and pass.
*/
function originIsLoopback$1(origin) {
	if (origin === void 0 || origin.trim() === "") return true;
	try {
		const { hostname } = new URL(origin);
		return LOOPBACK_HOSTS$1.has(hostname) || hostname === "::1";
	} catch {
		return false;
	}
}
//#endregion
//#region src/shim.ts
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
function writeJson$1(res, status, body) {
	const payload = JSON.stringify(body);
	res.writeHead(status, {
		"Content-Type": "application/json",
		"Content-Length": Buffer.byteLength(payload)
	});
	res.end(payload);
}
function writeOpenAIError(res, status, kind, message) {
	writeJson$1(res, status, { error: {
		message,
		type: kind,
		code: kind
	} });
}
/** Read a request body with a size cap; over-limit bodies fail the request. */
function readBody$2(req) {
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
			if (!hostIsLoopback$1(req.headers.host)) {
				writeOpenAIError(res, 403, "host_not_allowed", "Host header must name the loopback interface");
				return;
			}
			if (!originIsLoopback$1(req.headers.origin)) {
				writeOpenAIError(res, 403, "origin_not_allowed", "Origin must be a loopback origin");
				return;
			}
			if (!bearerOk(req)) {
				writeOpenAIError(res, 401, "unauthorized", "missing or invalid Authorization bearer");
				return;
			}
			const url = req.url ?? "/";
			if (req.method === "GET" && (url === "/healthz" || url === "/healthz/")) {
				writeJson$1(res, 200, { ok: true });
				return;
			}
			if (req.method === "GET" && (url === "/v1/models" || url === "/v1/models/")) {
				writeJson$1(res, 200, {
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
		const raw = (await readBody$2(req)).toString("utf8");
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
//#endregion
//#region src/oauth.ts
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
function optionalString$1(value) {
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
	const state = optionalString$1(envelope.data["state"]);
	const authUrl = optionalString$1(envelope.data["authUrl"]) ?? optionalString$1(envelope.data["auth_url"]);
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
	const accessToken = optionalString$1(envelope.data["accessToken"]) ?? optionalString$1(envelope.data["access_token"]);
	if (accessToken === void 0) throw new Error(`codebuddy login returned no accessToken: ${envelope.msg}`);
	const refreshToken = optionalString$1(envelope.data["refreshToken"]) ?? optionalString$1(envelope.data["refresh_token"]) ?? "";
	const expiresIn = typeof envelope.data["expiresIn"] === "number" ? envelope.data["expiresIn"] : 86400;
	const expiresAtMs = typeof envelope.data["expiresAt"] === "number" ? expiryToMs(envelope.data["expiresAt"]) : Date.now() + expiresIn * 1e3;
	const refreshExpiresAtMs = typeof envelope.data["refreshExpiresAt"] === "number" ? expiryToMs(envelope.data["refreshExpiresAt"]) : void 0;
	const domain = optionalString$1(envelope.data["domain"]) ?? "";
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
				uid = optionalString$1(accEnvelope.data["uid"]) ?? "";
				nickname = optionalString$1(accEnvelope.data["nickname"]);
				enterpriseId = optionalString$1(accEnvelope.data["enterpriseId"]);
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
//#endregion
//#region src/status-paths.ts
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
/**
* Plugin-owned auto-check-in preference endpoint.
*
* The settings tab writes `{ enabled?, time? }` here; the host persists it in
* the plugin's settings section and runs the scheduled check-in itself, so the
* preference survives a restart and is editable outside the card as well.
*/
const CODEBUDDY_AUTO_CHECK_IN_PATH = "/plugins/dsh-codebuddy-cli/auto-check-in";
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
//#endregion
//#region src/web-status.ts
/**
* Refresh the catalog after an account change without letting a catalog
* failure turn a successful account operation into an error.
*/
async function refreshModelsAfterAccountChange(deps) {
	try {
		await deps.refreshCatalog?.();
	} catch {}
	try {
		await deps.accountChanged?.();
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
function localDateKey$1(now = /* @__PURE__ */ new Date()) {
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
	return hostIsLoopback$1(req.headers.host) && originIsLoopback$1(req.headers.origin);
}
/**
* The composer dock polls the status route alongside the card's own polling,
* and a live billing upstream call per poll would multiply the CodeBuddy
* billing endpoint's traffic for no user-visible gain (credit figures move
* only when the user spends). A short TTL collapses concurrent and
* back-to-back document builds into one upstream call.
*/
const CREDITS_CACHE_TTL_MS = 3e4;
/** Cache key so a switched or scoped account never reuses another balance. */
function credentialKey(credential) {
	return `${credential.domain}\u0000${credential.uid}\u0000${credential.accessToken}`;
}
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
	if (deps.trae !== void 0 && deps.accountStore !== void 0) {
		const document = await deps.accountStore.read();
		if ((document.activeId === void 0 ? void 0 : document.accounts[document.activeId])?.provider === "trae") return deps.trae.status();
	}
	const authStatus = await deps.store.status();
	if (authStatus.state !== "signed-in") return { status: "signed-out" };
	const status = {
		status: "signed-in",
		...authStatus.nickname === void 0 ? {} : { nickname: authStatus.nickname },
		...authStatus.domain === void 0 || authStatus.domain === "" ? {} : { domain: authStatus.domain },
		...authStatus.source === void 0 ? {} : { source: authStatus.source },
		...authStatus.expiresAtMs === void 0 ? {} : { expiresAt: authStatus.expiresAtMs },
		...deps.modelsLoaded?.() === false ? { modelsUnavailable: true } : {}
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
			const key = credentialKey(credential);
			const cached = creditsCache?.entry;
			if (cached !== void 0 && cached.key === key && Date.now() - cached.at < CREDITS_CACHE_TTL_MS) return {
				...statusWithCatalog,
				credits: cached.credits
			};
			const credits = await deps.client.fetchCredits(credential);
			if (creditsCache !== void 0) creditsCache.entry = {
				at: Date.now(),
				credits,
				key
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
		...summary.provider !== void 0 ? { provider: summary.provider } : {},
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
		const autoCheckIn = deps.autoCheckIn?.();
		const writable = deps.settingsWritable?.() ?? false;
		const additions = {};
		if (preference !== void 0) {
			additions.showDockOnOtherProviders = preference;
			additions.showDockOnOtherProvidersWritable = deps.setShowDockOnOtherProviders !== void 0 && writable;
		}
		if (segments !== void 0) {
			additions.dockSegments = [...segments];
			additions.dockSegmentsWritable = deps.setDockSegments !== void 0 && writable;
		}
		if (autoCheckIn !== void 0) {
			additions.autoCheckIn = autoCheckIn;
			additions.autoCheckInWritable = deps.setAutoCheckIn !== void 0 && writable;
		}
		if (Object.keys(additions).length === 0) return document;
		return {
			...document,
			...additions
		};
	};
	status = withDockPreference(status);
	if (deps.accountStore === void 0) return status;
	if (status.status === "error") return status;
	try {
		const summaries = await deps.accountStore.summaries();
		const today = localDateKey$1();
		const accounts = await Promise.all(summaries.map(async (summary) => {
			if (summary.provider === "trae" && deps.trae !== void 0) return deps.trae.webAccount(summary);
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
	const modelCatalogs = /* @__PURE__ */ new Map();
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
			const query = new URL(req.url ?? "/plugins/dsh-codebuddy-cli/status", "http://localhost").searchParams;
			if (query.has("account")) {
				const id = query.get("account") ?? "";
				const account = deps.accountStore === void 0 ? void 0 : (await deps.accountStore.read()).accounts[id];
				const provider = query.get("provider") ?? account?.provider ?? "codebuddy-cli";
				if (account === void 0 || provider !== (account.provider ?? "codebuddy-cli")) {
					json(res, 404, { error: "model-account-unavailable" });
					return;
				}
				if (account.provider === "trae") {
					if (deps.trae === void 0) {
						json(res, 404, { error: "model-account-unavailable" });
						return;
					}
					json(res, 200, await deps.trae.status(id));
					return;
				}
				if (deps.accountStore === void 0) {
					json(res, 404, { error: "model-account-unavailable" });
					return;
				}
				const store = new CodeBuddyCredentialStore({
					accountStore: deps.accountStore,
					accountId: id,
					refresh: (credential) => deps.refreshToken !== void 0 ? deps.refreshToken(credential) : Promise.reject(/* @__PURE__ */ new Error("Token refresh unavailable"))
				});
				let cached = modelCatalogs.get(id);
				if ((cached === void 0 || Date.now() - cached.at >= 3e5) && deps.client.fetchModels !== void 0) try {
					cached = {
						at: Date.now(),
						models: await deps.client.fetchModels(await store.resolve())
					};
					modelCatalogs.set(id, cached);
				} catch {}
				const { accountStore: _accountStore, ...scoped } = deps;
				json(res, 200, await codeBuddyWebStatus({
					...scoped,
					store,
					models: () => cached?.models ?? [],
					modelsLoaded: () => cached !== void 0,
					catalogMeta: () => cached === void 0 ? { source: "fallback" } : {
						source: "upstream",
						fetchedAt: cached.at
					}
				}, creditsCache));
				return;
			}
			json(res, 200, await withAccounts(deps, await codeBuddyWebStatus(deps, creditsCache)));
		} catch (error) {
			json(res, 500, { error: safeMessage(error) });
		}
	};
}
/** Read a bounded request body; an over-limit body fails the request. */
function readBody$1(req) {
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
		body = await readBody$1(req);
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
		if (!hostIsLoopback$1(req.headers.host) || !originIsLoopback$1(req.headers.origin)) {
			json(res, 403, { error: "request-not-trusted" });
			return;
		}
		const type = req.headers["content-type"];
		if (typeof type !== "string" || !type.trim().toLowerCase().startsWith("application/json")) {
			json(res, 415, { error: "content-type must be application/json" });
			return;
		}
		try {
			if (deps.trae !== void 0 && deps.accountStore !== void 0) {
				const document = await deps.accountStore.read();
				if ((document.activeId === void 0 ? void 0 : document.accounts[document.activeId])?.provider === "trae") {
					let parsed;
					try {
						parsed = JSON.parse(await readBody$1(req));
					} catch {
						json(res, 400, { error: "expected {\"enabledModels\": string[]}" });
						return;
					}
					const ids = parsed?.enabledModels;
					if (!Array.isArray(ids) || !ids.every((id) => typeof id === "string")) {
						json(res, 400, { error: "expected {\"enabledModels\": string[]}" });
						return;
					}
					json(res, 200, { selection: await deps.trae.setModels(ids) });
					return;
				}
			}
			const write = deps.setEnabledModels;
			if (write === void 0) {
				json(res, 501, { error: "settings-not-writable" });
				return;
			}
			const models = deps.models();
			const ids = parseEnabledModels(await readBody$1(req), models);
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
			await readBody$1(req).catch(() => "");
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
				body = JSON.parse(await readBody$1(req));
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
		if (!hostIsLoopback$1(req.headers.host) || !originIsLoopback$1(req.headers.origin)) {
			json(res, 403, { error: "request-not-trusted" });
			return;
		}
		const type = req.headers["content-type"];
		if (typeof type !== "string" || !type.trim().toLowerCase().startsWith("application/json")) {
			json(res, 415, { error: "content-type must be application/json" });
			return;
		}
		try {
			const parsed = await parseCheckInBody(req);
			if (parsed === void 0) {
				json(res, 400, { error: "expected {\"id\"?: string}" });
				return;
			}
			const targetId = typeof parsed.id === "string" && parsed.id !== "" ? parsed.id : void 0;
			if (deps.accountStore !== void 0 && deps.trae !== void 0) {
				const document = await deps.accountStore.read();
				const id = targetId ?? document.activeId;
				if (targetId !== void 0 && document.accounts[targetId] === void 0) {
					json(res, 404, { error: "account-not-found" });
					return;
				}
				const target = id === void 0 ? void 0 : document.accounts[id];
				if (target?.provider === "trae") {
					json(res, 200, await deps.trae.checkIn(target.id));
					return;
				}
			}
			if (deps.checkIn === void 0) {
				json(res, 501, { error: "check-in-unavailable" });
				return;
			}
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
			if (recordId !== void 0) await deps.accountStore?.recordCheckIn(recordId, localDateKey$1(), outcome.status);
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
		const disposeAutoCheckIn = ctx.webServer.register({
			kind: "exact",
			auth: "required",
			path: CODEBUDDY_AUTO_CHECK_IN_PATH,
			handler: ownerOnly(codeBuddyAutoCheckInHandler(deps))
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
			disposeAutoCheckIn();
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
			body = JSON.parse(await readBody$1(req));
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
* Local `HH:mm` wall-clock time, 00:00 through 23:59. The scheduler compares
* against the host's own clock, so no timezone is stored or accepted.
*/
const AUTO_CHECK_IN_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
/** The 400 answer for a malformed auto-check-in body. */
const EXPECTED_AUTO_CHECK_IN = "expected {\"enabled\"?: boolean, \"time\"?: \"HH:mm\"}";
/**
* The daily auto-check-in preference route.
*
* Reads and writes the preference the host scheduler uses; the card's settings
* tab sends one optional field at a time so a time edit never toggles the
* switch, and a toggle never resets the time. The stored value lives in the
* plugin's settings section, so it survives a restart and stays editable
* outside the card.
*/
function codeBuddyAutoCheckInHandler(deps) {
	return async (req, res) => {
		if (req.method !== "POST") {
			json(res, 405, { error: "method not allowed" });
			return;
		}
		if (!checkLoopbackPost(req, res)) return;
		const read = deps.autoCheckIn;
		const write = deps.setAutoCheckIn;
		if (read === void 0 || write === void 0) {
			json(res, 501, { error: "settings-not-writable" });
			return;
		}
		let body;
		try {
			body = JSON.parse(await readBody$1(req));
		} catch {
			json(res, 400, { error: EXPECTED_AUTO_CHECK_IN });
			return;
		}
		if (typeof body !== "object" || body === null || Array.isArray(body)) {
			json(res, 400, { error: EXPECTED_AUTO_CHECK_IN });
			return;
		}
		const record = body;
		const patch = {};
		let touched = 0;
		if (record["enabled"] !== void 0) {
			if (typeof record["enabled"] !== "boolean") {
				json(res, 400, { error: "enabled must be a boolean" });
				return;
			}
			patch.enabled = record["enabled"];
			touched += 1;
		}
		if (record["time"] !== void 0) {
			const time = record["time"];
			if (typeof time !== "string" || !AUTO_CHECK_IN_TIME.test(time)) {
				json(res, 400, { error: "time must be \"HH:mm\" between 00:00 and 23:59" });
				return;
			}
			patch.time = time;
			touched += 1;
		}
		if (touched === 0) {
			json(res, 400, { error: EXPECTED_AUTO_CHECK_IN });
			return;
		}
		if (!await write(patch)) {
			json(res, 501, { error: "settings-not-writable" });
			return;
		}
		json(res, 200, {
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
	if (!hostIsLoopback$1(req.headers.host) || !originIsLoopback$1(req.headers.origin)) {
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
		let provider;
		try {
			const raw = await readBody$1(req);
			if (raw.trim() !== "") {
				const parsed = JSON.parse(raw);
				if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error("not an object");
				provider = parsed.provider;
			}
		} catch {
			json(res, 400, { error: "expected {\"provider\"?: \"codebuddy-cli\"|\"trae\"}" });
			return;
		}
		if (provider !== void 0 && provider !== "codebuddy-cli" && provider !== "trae") {
			json(res, 400, { error: "unknown provider" });
			return;
		}
		if (provider === "trae") {
			if (deps.trae === void 0) {
				json(res, 501, { error: "login-unavailable" });
				return;
			}
			try {
				json(res, 200, {
					ok: true,
					account: await deps.trae.login()
				});
			} catch (error) {
				json(res, 200, {
					ok: false,
					error: safeMessage(error)
				});
			}
			return;
		}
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
			const body = await readBody$1(req);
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
			const raw = await readBody$1(req);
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
			const body = await readBody$1(req);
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
			const body = await readBody$1(req);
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
			accountCreditsCache.delete(id);
			usageCache.delete(id);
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
	const accountList = (await deps.accountStore.summaries()).filter((account) => account.provider !== "trae");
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
				const body = await readBody$1(req);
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
			if (deps.trae !== void 0 && deps.accountStore !== void 0) {
				const document = await deps.accountStore.read();
				if ((document.activeId === void 0 ? void 0 : document.accounts[document.activeId])?.provider === "trae") {
					json(res, 200, await deps.trae.stats());
					return;
				}
			}
			json(res, 200, await buildCreditStats(deps));
		} catch (error) {
			json(res, 500, { error: safeMessage(error) });
		}
	};
}
//#endregion
//#region src/account-store.ts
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
		if (entry["provider"] === "trae" && (typeof entry["trae"] !== "object" || entry["trae"] === null || typeof entry["trae"].userId !== "string" || typeof entry["trae"].accessToken !== "string" || typeof entry["trae"].host !== "string")) continue;
		const accessToken = typeof entry["accessToken"] === "string" ? entry["accessToken"] : "";
		if (accessToken === "") continue;
		accounts[id] = {
			...entry["provider"] === "trae" && typeof entry["trae"] === "object" && entry["trae"] !== null && typeof entry["trae"].userId === "string" && typeof entry["trae"].host === "string" ? {
				provider: "trae",
				trae: entry["trae"]
			} : {},
			...entry["enabledModels"] === null ? { enabledModels: null } : Array.isArray(entry["enabledModels"]) && entry["enabledModels"].every((v) => typeof v === "string") ? { enabledModels: entry["enabledModels"] } : {},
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
		if (account === void 0 || account.provider === "trae") return void 0;
		return this.toCredential(account, "dsh");
	}
	/** Get a specific account's stored credential. */
	async credentialFor(id) {
		const account = (await this.read()).accounts[id];
		if (account === void 0 || account.provider === "trae") return void 0;
		return this.toCredential(account, "dsh");
	}
	/** Persist a TRAE refresh without touching another account's tokens. */
	async updateTrae(id, credential) {
		await this.mutate((doc) => {
			const account = doc.accounts[id];
			if (!account || account.provider !== "trae") throw new Error("TRAE account not found");
			return {
				doc: {
					...doc,
					accounts: {
						...doc.accounts,
						[id]: {
							...account,
							trae: credential,
							accessToken: credential.accessToken,
							refreshToken: credential.refreshToken ?? "",
							expiresAtMs: credential.expiresAtMs
						}
					}
				},
				result: void 0
			};
		});
	}
	async setModels(id, ids) {
		await this.mutate((doc) => {
			const account = doc.accounts[id];
			if (!account) throw new Error("Account not found");
			return {
				doc: {
					...doc,
					accounts: {
						...doc.accounts,
						[id]: {
							...account,
							enabledModels: ids
						}
					}
				},
				result: void 0
			};
		});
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
				...account.provider ? { provider: account.provider } : {},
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
//#endregion
//#region src/settings-compat.ts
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
//#endregion
//#region src/auto-check-in.ts
/** Local calendar date as `YYYY-MM-DD`, matching the card's "checked in today" read. */
function localDateKey(now = /* @__PURE__ */ new Date()) {
	const pad = (value) => String(value).padStart(2, "0");
	return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
/** Minutes since local midnight, undefined when the stored time is malformed. */
function minutesOf(time) {
	const match = /^([01]\d|2[0-3]):([0-5]\d)$/u.exec(time);
	if (match === null) return void 0;
	return Number(match[1]) * 60 + Number(match[2]);
}
/**
* Whether the scheduler should fire now.
*
* Fires when the preference is on, the time parses, the local clock has reached
* the configured minute, and today is not already the day of the previous run.
* The day guard is what makes a failing upstream try once per day instead of
* every minute; a later DSH launch on the same day still catches up because the
* guard lives in memory, not on disk.
*/
function isAutoCheckInDue(preference, now, lastRunDate) {
	if (!preference.enabled) return false;
	const target = minutesOf(preference.time);
	if (target === void 0) return false;
	if (localDateKey(now) === lastRunDate) return false;
	return now.getHours() * 60 + now.getMinutes() >= target;
}
/** Whether a stored record already means "checked in today". */
function checkedInOn(record, date) {
	return record !== void 0 && record.date === date && (record.result === "ok" || record.result === "already");
}
/**
* Check in every stored account that has not been checked in today.
*
* Accounts whose stored record already says `ok`/`already` for today are
* skipped without an upstream call. A failure on one account does not stop the
* others: each is attempted independently and the run reports the counts.
*/
async function runAutoCheckIn(deps, now = /* @__PURE__ */ new Date()) {
	const today = localDateKey(now);
	const run = {
		attempted: 0,
		ok: 0,
		already: 0,
		failed: 0,
		skipped: 0
	};
	let summaries;
	try {
		summaries = await deps.accountStore.summaries();
	} catch {
		return run;
	}
	for (const summary of summaries) {
		const accountDay = deps.dateFor?.(summary, now) ?? today;
		if (checkedInOn(summary.lastCheckIn, accountDay)) {
			run.skipped += 1;
			continue;
		}
		const credential = await deps.accountStore.credentialFor(summary.id);
		if (credential === void 0 && !deps.checkInAccount) {
			run.skipped += 1;
			continue;
		}
		run.attempted += 1;
		try {
			const outcome = deps.checkInAccount ? await deps.checkInAccount(summary) : await deps.checkIn(credential);
			await deps.accountStore.recordCheckIn(summary.id, accountDay, outcome.status);
			if (outcome.status === "ok") run.ok += 1;
			else if (outcome.status === "already") run.already += 1;
			else run.failed += 1;
		} catch {
			run.failed += 1;
		}
	}
	return run;
}
//#endregion
//#region vendor/trae/src/decrypt.ts
const TRAE_AUTH_STORAGE_KEY = "iCubeAuthInfo://icube.cloudide";
const SALT_A = Uint8Array.from([
	82,
	9,
	106,
	213,
	48,
	54,
	165,
	56,
	191,
	64,
	163,
	158,
	129,
	243,
	215,
	251,
	124,
	227,
	57,
	130,
	155,
	47,
	255,
	135,
	52,
	142,
	67,
	68,
	196,
	222,
	233,
	203,
	84,
	123,
	148,
	50,
	166,
	194,
	35,
	61,
	238,
	76,
	149,
	11,
	66,
	250,
	195,
	78,
	8,
	46,
	161,
	102,
	40,
	217,
	36,
	178,
	118,
	91,
	162,
	73,
	109,
	139,
	209,
	37
]);
const SALT_B = Uint8Array.from([
	31,
	221,
	168,
	51,
	136,
	7,
	199,
	49,
	177,
	18,
	16,
	89,
	39,
	128,
	236,
	95,
	96,
	81,
	127,
	169,
	25,
	181,
	74,
	13,
	45,
	229,
	122,
	159,
	147,
	201,
	156,
	239,
	160,
	224,
	59,
	77,
	174,
	42,
	245,
	176,
	200,
	235,
	187,
	60,
	131,
	83,
	153,
	97,
	23,
	43,
	4,
	126,
	186,
	119,
	214,
	38,
	225,
	105,
	20,
	99,
	85,
	33,
	12,
	125
]);
const SALT_C = Uint8Array.from([
	191,
	192,
	216,
	250,
	122,
	246,
	220,
	97,
	31,
	254,
	98,
	27,
	8,
	72,
	71,
	176,
	135,
	99,
	96,
	18,
	127,
	101,
	203,
	104,
	211,
	102,
	191,
	125,
	37,
	72,
	150,
	156,
	51,
	229,
	121,
	35,
	17,
	153,
	141,
	177,
	110,
	131,
	150,
	128,
	172,
	255,
	254,
	6,
	18,
	140,
	55,
	62,
	236,
	249,
	135,
	64,
	135,
	12,
	117,
	4,
	89,
	149,
	168,
	209
]);
const SALT_D = Uint8Array.from([
	246,
	204,
	26,
	232,
	232,
	70,
	129,
	109,
	223,
	146,
	169,
	242,
	23,
	241,
	105,
	145,
	50,
	196,
	165,
	42,
	254,
	120,
	3,
	54,
	244,
	207,
	209,
	85,
	53,
	6,
	138,
	106,
	175,
	148,
	31,
	204,
	186,
	186,
	165,
	182,
	87,
	142,
	49,
	10,
	39,
	110,
	26,
	154,
	86,
	56,
	173,
	125,
	18,
	64,
	198,
	225,
	99,
	99,
	83,
	82,
	191,
	134,
	76,
	170
]);
function xor(a, b) {
	return Buffer.from(a.map((value, index) => value ^ (b[index] ?? 0)));
}
function encryptionType(header) {
	if (header.equals(Buffer.from([
		116,
		99,
		5,
		16,
		0,
		0
	]))) return "aes";
	if (header.equals(Buffer.from([
		18,
		57,
		32,
		32,
		2,
		3
	]))) return "aes-private";
	throw new Error("unsupported Trae auth encryption header");
}
function decryptTraeStorageValue(encoded) {
	const buffer = Buffer.from(encoded, "base64");
	if (buffer.length <= 102) throw new Error("Trae auth ciphertext is too short");
	const type = encryptionType(buffer.subarray(0, 6));
	const random = buffer.subarray(6, 38);
	const encrypted = buffer.subarray(38);
	const salt = type === "aes-private" ? xor(SALT_C, SALT_D) : xor(SALT_A, SALT_B);
	const first = createHash("sha512").update(random).digest();
	const derived = createHash("sha512").update(Buffer.concat([first, salt])).digest();
	const decipher = createDecipheriv("aes-128-cbc", derived.subarray(0, 16), derived.subarray(16, 32));
	const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
	if (decrypted.length < 64) throw new Error("Trae auth plaintext is too short");
	const expected = decrypted.subarray(0, 64);
	const plaintext = decrypted.subarray(64);
	const actual = createHash("sha512").update(plaintext).digest();
	if (!expected.equals(actual)) throw new Error("Trae auth integrity check failed");
	return plaintext.toString("utf8");
}
/**
* Re-encrypts one `iCubeAuthInfo` value the way Trae itself stores it.
*
* Needed only to rewrite the app's own `storage.json` after removing an account:
* dropping a key from the plaintext JSON is useless unless the result is sealed
* again with the same scheme, because Trae will fail to decrypt anything else.
* The format is [6-byte header][32-byte random][AES-128-CBC ciphertext], where
* the key/IV come from `sha512(sha512(random) || salt)` and the ciphertext holds
* `sha512(body) || body`. A fresh random is drawn per call, so encrypting the
* same plaintext twice yields different bytes — exactly like the app.
*
* `aes-private` (SALT_C ^ SALT_D) is supported because a value can be read in
* that shape; the default matches every value observed in shipped storage files.
*/
function encryptTraeStorageValue(plaintext, type = "aes") {
	const body = Buffer.from(plaintext, "utf8");
	const digest = createHash("sha512").update(body).digest();
	const random = randomBytes(32);
	const salt = type === "aes-private" ? xor(SALT_C, SALT_D) : xor(SALT_A, SALT_B);
	const first = createHash("sha512").update(random).digest();
	const derived = createHash("sha512").update(Buffer.concat([first, salt])).digest();
	const cipher = createCipheriv("aes-128-cbc", derived.subarray(0, 16), derived.subarray(16, 32));
	const encrypted = Buffer.concat([cipher.update(Buffer.concat([digest, body])), cipher.final()]);
	const header = type === "aes-private" ? Buffer.from([
		18,
		57,
		32,
		32,
		2,
		3
	]) : Buffer.from([
		116,
		99,
		5,
		16,
		0,
		0
	]);
	return Buffer.concat([
		header,
		random,
		encrypted
	]).toString("base64");
}
/** The encryption family of an encoded value, for a byte-faithful rewrite. */
function traeStorageValueType(encoded) {
	return encryptionType(Buffer.from(encoded, "base64").subarray(0, 6));
}
function parseTraeAuthValue(value) {
	const trimmed = value.trim();
	if (trimmed === "") throw new Error("Trae auth value is empty");
	const plaintext = trimmed.startsWith("{") ? trimmed : decryptTraeStorageValue(trimmed);
	return JSON.parse(plaintext);
}
function parseTraeStorageDocument(text) {
	const parsed = JSON.parse(text);
	if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error("Trae storage document must be an object");
	const value = parsed[TRAE_AUTH_STORAGE_KEY];
	if (typeof value !== "string") throw new Error(`Trae storage document has no ${TRAE_AUTH_STORAGE_KEY}`);
	return parseTraeAuthValue(value);
}
function decodeBase64UrlJson(segment) {
	try {
		const padded = segment.replace(/-/g, "+").replace(/_/g, "/");
		const decoded = Buffer.from(padded, "base64").toString("utf8");
		const parsed = JSON.parse(decoded);
		return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? parsed : void 0;
	} catch {
		return;
	}
}
/**
* Parse the CLI token file. Accepts either the bare JWT itself or a JSON
* envelope containing one, since the on-disk shape is only verified on macOS
* and a future CLI revision may wrap it.
*/
function parseTraeCliToken(text) {
	const trimmed = text.trim();
	if (trimmed === "") throw new Error("Trae CLI token file is empty");
	let token = trimmed;
	if (trimmed.startsWith("{")) {
		const envelope = JSON.parse(trimmed);
		const candidate = envelope["token"] ?? envelope["accessToken"] ?? envelope["jwt"];
		if (typeof candidate !== "string" || candidate.trim() === "") throw new Error("Trae CLI token document has no token field");
		token = candidate.trim();
	}
	const segments = token.split(".");
	if (segments.length !== 3 || segments.some((segment) => segment === "")) throw new Error("Trae CLI token is not a three-part JWT");
	const payload = decodeBase64UrlJson(segments[1]);
	if (payload === void 0) throw new Error("Trae CLI token payload is not decodable JSON");
	const data = typeof payload["data"] === "object" && payload["data"] !== null && !Array.isArray(payload["data"]) ? payload["data"] : void 0;
	const userId = typeof data?.["user_id"] === "string" ? data["user_id"] : void 0;
	if (userId === void 0 || userId === "") throw new Error("Trae CLI token has no data.user_id claim");
	const exp = payload["exp"];
	const expiresAtMs = typeof exp === "number" && Number.isFinite(exp) && exp > 0 ? exp * 1e3 : void 0;
	return {
		accessToken: token,
		userId,
		...expiresAtMs === void 0 ? {} : { expiresAtMs }
	};
}
//#endregion
//#region vendor/trae/src/paths.ts
/** The macOS app-support directory name each edition writes, per edition. */
const APP_NAMES = {
	cn: "Trae CN",
	sg: "Trae",
	solo: "TRAE SOLO CN",
	"solo-sg": "TRAE SOLO"
};
/**
* Directory names the Trae CLI uses for its own home. These are deliberately
* separate from the Electron app-support names above: the CLI keeps a dotfile
* home (observed on macOS as `~/.trae-cn`) rather than an `Application Support`
* entry, so a machine with only the CLI installed has no `storage.json` at all.
*/
const CLI_HOME_NAMES = [".trae-cn", ".trae"];
/** Basename of the CLI's persisted bare JWT. */
const TRAE_CLI_TOKEN_FILENAME = "trae-jwt-token";
/**
* Linux desktop config directory names. Electron apps on Linux normally use a
* lowercase, space-free name rather than the macOS `Trae CN` spelling, so both
* are probed: guessing only the macOS spelling would silently miss a real
* install, and guessing only the Linux spelling would break every existing
* user. The actual name is unverified on a real Linux host.
*/
const LINUX_APP_NAMES = {
	cn: [
		"trae-cn",
		"Trae CN",
		"trae",
		"Trae"
	],
	sg: ["trae", "Trae"],
	solo: ["trae-solo-cn", "TRAE SOLO CN"],
	"solo-sg": ["trae-solo", "TRAE SOLO"]
};
/**
* Windows desktop config directory names.
*
* Trae is a VS Code-family Electron app, and that family names its per-user
* data directory from the installer-registered product name — which on Windows
* is `product.json`'s `win32DirName`, NOT the macOS bundle spelling. Measured
* from the shipped bundles (2026-09-26):
*
*   Trae CN      -> win32DirName = "Trae CN"       (applicationName trae-cn)
*   TRAE SOLO CN -> win32DirName = "TRAE SOLO CN"  (applicationName trae-solo-cn)
*
* So the macOS spellings happen to be right here, and `win32DirName` is the
* authority that says so. The lowercase `applicationName` spellings
* (`trae-cn`, `trae-solo-cn`) are probed as well because the same family uses
* them for the Linux config directory, and which of the two a given installer
* writes has never been confirmed on a real Windows host
* (docs/WINDOWS_TOKEN_PROBE.md). Windows file systems are case-insensitive, so
* listing `trae cn` beside `Trae CN` would be the same directory twice — only
* genuinely different spellings are listed.
*/
const WINDOWS_APP_NAMES = {
	cn: ["Trae CN", "trae-cn"],
	sg: ["Trae"],
	solo: ["TRAE SOLO CN", "trae-solo-cn"],
	"solo-sg": ["TRAE SOLO"]
};
/**
* One edition's plausible Windows directory spellings, in probe order.
*
* Exported so the identity reader and the credential scanner probe the SAME
* names: the two resolve different files (the install's `product.json` vs the
* per-user `storage.json`) but they describe one installation, and a spelling
* that works for one but not the other is a bug rather than a preference.
*/
function traeWindowsAppNames(edition) {
	return WINDOWS_APP_NAMES[edition];
}
function traeStorageCandidates(platform = process.platform, home = homedir(), env = process.env) {
	const result = [];
	for (const edition of [
		"cn",
		"sg",
		"solo",
		"solo-sg"
	]) {
		const app = APP_NAMES[edition];
		let roots;
		let appNames;
		if (platform === "darwin") {
			roots = [join(home, "Library", "Application Support")];
			appNames = [app];
		} else if (platform === "win32") {
			roots = [env.APPDATA, join(home, "AppData", "Roaming")].filter((value, index, all) => typeof value === "string" && value !== "" && all.indexOf(value) === index);
			appNames = WINDOWS_APP_NAMES[edition];
		} else if (platform === "linux") {
			roots = [env.XDG_CONFIG_HOME || join(home, ".config")];
			appNames = LINUX_APP_NAMES[edition];
		} else {
			roots = [];
			appNames = [app];
		}
		for (const root of roots) for (const appName of appNames) result.push({
			edition,
			path: join(root, appName, "User", "globalStorage", "storage.json"),
			source: "desktop"
		});
	}
	return [...result, ...traeCliCandidates(platform, home, env)];
}
/**
* Candidate CLI token paths. Only CN/SOLO editions are targeted here for the
* same reason the store ignores SG desktop installs, and `.trae-cn` is mapped
* to `cn` while `.trae` is the CLI's international home and is therefore
* skipped by the store's edition filter.
*
* The CLI home is a dotfile directory directly under `$HOME` on every platform
* observed so far, but this is only verified on macOS; the Windows and Linux
* spellings are probed speculatively and a miss is harmless because every
* candidate is tried in order.
*/
function traeCliCandidates(platform = process.platform, home = homedir(), env = process.env) {
	const roots = [];
	if (platform === "win32") {
		for (const value of [env.USERPROFILE, home]) if (typeof value === "string" && value !== "" && !roots.includes(value)) roots.push(value);
	} else roots.push(home);
	const result = [];
	for (const root of roots) for (const name of CLI_HOME_NAMES) {
		const edition = name === ".trae-cn" ? "cn" : "sg";
		result.push({
			edition,
			path: join(root, name, TRAE_CLI_TOKEN_FILENAME),
			source: "cli"
		});
	}
	return result;
}
//#endregion
//#region vendor/trae/src/region.ts
/**
* Code the Host reports for a region this build recognises but cannot serve.
* The card and any external caller can switch on it; the message is only for
* humans.
*/
const TRAE_UNSUPPORTED_REGION_CODE = "unsupported-region";
/** Message for a US credential, phrased to end the re-login loop. */
const TRAE_UNSUPPORTED_REGION_MESSAGE = "This Trae account belongs to the United States region (userRegion \"US\", host *.traeapi.us), which dsh-connect-trae does not support yet. Requests are NOT sent to the Singapore gateway; sign in with a CN or Singapore account (or use the CN build of Trae) to use this panel.";
/**
* A credential that resolved to a region this build does not serve.
*
* Thrown BEFORE any request is built, by every client that reads a credential:
* the failure has to be a local, explicit verdict, not a 401 from the wrong
* gateway (issue #66: a US token sent to `*.trae.ai` answers 401, which read as
* "your sign-in expired" and produced an endless re-login loop).
*/
var TraeUnsupportedRegionError = class extends Error {
	region;
	name = "TraeUnsupportedRegionError";
	code = TRAE_UNSUPPORTED_REGION_CODE;
	constructor(region) {
		super(TRAE_UNSUPPORTED_REGION_MESSAGE);
		this.region = region;
	}
};
/**
* Verified gateway bases per region (docs/INTL_SG_EVIDENCE.md §2).
* The AI gateway is shared by both international installs (Trae desktop and
* TRAE SOLO); its mchost shards (`api16/api22-normal-alisg.mchost.guru`)
* answer the same bytes but stay internal — `coresg-normal.trae.ai` is the
* single stable entry point.
*/
const REGION_GATEWAYS = {
	cn: {
		chat: "https://trae-api-cn.mchost.guru",
		remote: "https://solo.trae.cn/api/remote/v1",
		pay: "https://api.trae.cn"
	},
	ai: {
		chat: "https://coresg-normal.trae.ai",
		remote: "https://coresg-normal.trae.ai/api/remote/v1",
		pay: "https://growsg-normal.trae.ai"
	}
};
/**
* Enterprise (tenant) chat gateway for a CN credential that belongs to a
* `tob_online` tenant.
*
* This is a SECOND chat gateway on the same credential, not a second region:
* the roster, the credential and the protocol are the same as `cn`, but a
* tenant account is billed against the enterprise pool when the request goes
* here. Measured 2026-10-17 on a live `Trae CN` tenant account: the same model
* served from this host does not move the personal `consumed_amount`, while
* the same call to `trae-api-cn.mchost.guru` charges it.
*
* Two wire differences, both load-bearing:
*  - the request must carry a per-call `session_id` (the consumer gateway
*    rejects it with `4001`), and
*  - a refused call answers **HTTP 200** whose FIRST SSE frame is
*    `event:error` with `code: 4001` — not an HTTP error status, so the
*    refusal is only visible if the response body is inspected.
*/
const TRAE_ENTERPRISE_HOST = "https://console.enterprise.trae.cn";
/** Region for an edition label: the international installs belong to `ai`. */
function regionOfEdition(edition) {
	return edition === "sg" || edition === "solo-sg" ? "ai" : "cn";
}
/**
* Region from the credential's `userRegion` claim. The desktop storage spells
* it as an object (`{"region":"CN","_aiRegion":"CN"}`); the app logs also
* spell the bare value lowercase (`"sg"`). Both are accepted, case-blind.
*
* `"US"` is recognized as its own region (issue #66). It used to fall through
* this function unrecognised, which is what let a US credential inherit the SG
* routing from the edition label.
*/
function regionOfUserRegion(value) {
	const raw = typeof value === "object" && value !== null && !Array.isArray(value) ? value["region"] : value;
	if (typeof raw !== "string") return void 0;
	const lowered = raw.trim().toLowerCase();
	if (lowered === "cn") return "cn";
	if (lowered === "sg" || lowered === "ai") return "ai";
	if (lowered === "us") return "us";
}
/**
* Region from a credential host (`.trae.ai` → ai, `.trae.cn`/`.trae.com.cn` →
* cn, `.traeapi.us` → us).
*
* The US suffix is checked explicitly. It is NOT a special case of
* `.trae.ai`: `grow-normal.traeapi.us` is a different cluster with its own
* pay/pay-status endpoints, and the plugin's SG gateways answer a US token
* with 401 (issue #66).
*/
function regionOfHost(host) {
	if (host === void 0) return void 0;
	const trimmed = host.trim();
	if (trimmed === "") return void 0;
	let hostname;
	try {
		hostname = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`).hostname;
	} catch {
		return;
	}
	if (hostname === "traeapi.us" || hostname.endsWith(".traeapi.us")) return "us";
	if (hostname === "trae.ai" || hostname.endsWith(".trae.ai")) return "ai";
	if (hostname === "trae.cn" || hostname.endsWith(".trae.cn") || hostname.endsWith(".trae.com.cn")) return "cn";
}
/**
* Region of a credential: the `userRegion` claim wins, the host suffix is the
* fallback, and the edition label is the last resort. Every level is derived
* from data the credential itself carries, so no user configuration is needed.
*
* The edition fallback is only ever reached by a credential that carries
* NEITHER a claim NOR a resolvable host (a CLI token). That matters: it is the
* reason a US credential no longer becomes `ai` — its own claim resolves first.
*/
function regionOfCredential(credential) {
	return regionOfUserRegion(credential.userRegion) ?? regionOfHost(credential.host) ?? regionOfEdition(credential.edition);
}
/** Whether this build actually serves the region (only `cn` and `ai` today). */
function isSupportedRegion(region) {
	return region !== "us";
}
/**
* Narrow a resolved credential region to a servable bucket, or throw
* {@link TraeUnsupportedRegionError}.
*
* Every gateway lookup goes through this instead of indexing
* `REGION_GATEWAYS`/`TRAE_REMOTE_DIRECTORY_FUNCTIONS` directly: those maps hold
* only the two supported clusters, and the missing index IS the bug in issue
* #66 (`REGION_GATEWAYS[regionOfCredential(us)]` silently read the `ai` entry,
* because the resolver had already rounded the US claim down to SG).
*/
function assertSupportedRegion(region) {
	if (!isSupportedRegion(region)) throw new TraeUnsupportedRegionError(region);
	return region;
}
//#endregion
//#region vendor/trae/src/trae-process.ts
const run = promisify(execFile);
/**
* Why this exists at all: Trae keeps `storage.json` in memory and flushes it over
* the file. Rewriting that file while the app runs is silently undone on its next
* write — the account reappears and the user is told the deletion failed twice
* for two different reasons. So the delete refuses while the matching app is up
* and says which app to quit.
*
* This is a helper, never a gate on correctness: if the probe itself fails
* (`ps` missing, sandbox denial) the answer is "nothing is running", and the
* write proceeds. A false negative costs a retry; a false positive would block a
* deletion that would have worked.
*/
const probeRunningTraeApps = async () => {
	try {
		if (process.platform === "darwin") {
			const { stdout } = await run("ps", ["-Ao", "command"], { maxBuffer: 16777216 });
			return traeEditionsInCommands(stdout, "Application Support");
		}
		if (process.platform === "linux") {
			const { stdout } = await run("ps", ["-Ao", "args"], { maxBuffer: 16777216 });
			return traeEditionsInCommands(stdout, ".config");
		}
		if (process.platform === "win32") {
			const { stdout } = await run("tasklist", [
				"/FO",
				"CSV",
				"/NH"
			], { maxBuffer: 16777216 });
			return /trae/i.test(stdout) ? /* @__PURE__ */ new Set([
				"cn",
				"sg",
				"solo",
				"solo-sg"
			]) : /* @__PURE__ */ new Set();
		}
	} catch {}
	return /* @__PURE__ */ new Set();
};
/**
* Editions whose app-support directory appears in a process listing.
*
* The names are prefixes of each other (`Trae` vs `Trae CN`), so the match is
* made longest-first at each occurrence and consumes the name it claimed. A
* plain `includes('Trae')` would report the international app running whenever
* only `Trae CN` was, and the delete would then refuse for the wrong edition.
*/
function traeEditionsInCommands(commands, supportDir) {
	const running = /* @__PURE__ */ new Set();
	const editions = [
		"cn",
		"sg",
		"solo",
		"solo-sg"
	].map((edition) => ({
		edition,
		name: APP_NAMES[edition]
	})).sort((a, b) => b.name.length - a.name.length);
	const marker = `${supportDir}/`;
	let cursor = commands.indexOf(marker);
	while (cursor !== -1) {
		let consumed = 0;
		for (const { edition, name } of editions) {
			if (!commands.startsWith(name, cursor + marker.length)) continue;
			running.add(edition);
			consumed = name.length;
			break;
		}
		cursor = commands.indexOf(marker, cursor + marker.length + consumed);
	}
	return running;
}
//#endregion
//#region vendor/trae/src/auth.ts
/** Host used for CLI tokens, which carry no host claim of their own. */
const CLI_DEFAULT_HOST = "https://api.trae.cn";
/**
* On-disk format of the plugin-owned per-region file.
*
* Version 1 held exactly ONE credential (`{ version, credential }`), which was
* enough while every account came from a Trae install the plugin can discover
* itself. Import (issue #37) breaks that assumption: a user can hold several
* accounts as transferable files, and they have to live somewhere. Version 2
* keeps the same per-region file but stores `{ version, credentials: [...] }`
* instead, so the file stays the unit of region isolation (see
* {@link traeOwnAuthPath}) while holding as many accounts as were imported.
*
* Version 1 remains READ (see {@link parseOwn}), so an existing install keeps
* working and upgrades itself the next time a credential is written; it is
* never written again.
*/
/**
* How long a FAILED per-account refresh is remembered.
*
* Long enough that a revoked refresh token costs one exchange per five minutes
* instead of two per card poll, short enough that a transient network failure is
* retried on the next screen the user opens.
*/
const REFRESH_RETRY_MS = 3e5;
const OWN_VERSION = 2;
/** The superseded single-credential layout, still read for migration. */
const OWN_VERSION_SINGLE = 1;
const TRAE_AUTH_FILENAME = ".trae-auth.json";
/** Prefix of the plugin-owned per-region credential copies. */
const TRAE_OWN_PREFIX = ".trae-auth";
/**
* Plugin-owned copy path for one region. Each region's store refreshes into
* its own file so two simultaneously signed-in regions never overwrite each
* other's refreshed token.
*/
function traeOwnAuthPath(region) {
	return join(resolveDshHome(), `${TRAE_OWN_PREFIX}.${region}.json`);
}
/**
* Pre-dual-provider single-copy path. Still read as a migration source (a
* legacy credential serves the region it belongs to until that region's own
* first refresh writes the per-region file), and removed by `logout`.
*/
function legacyTraeOwnAuthPath() {
	return join(resolveDshHome(), TRAE_AUTH_FILENAME);
}
/**
* Where the "this copy was deleted on purpose" tombstones live.
*
* The store mirrors every local Trae login into its own copy on each refresh
* (see `mirrorLocalLogins`). Without a tombstone the mirror would recreate a
* copy the user just deleted on the very next poll — "delete" would look broken
* again, which is the exact complaint this mechanism exists to fix. A tombstone
* therefore suppresses the mirror for one account id, and is dropped as soon as
* that id is no longer signed in to the app: a later sign-in is a NEW login and
* is mirrored again.
*/
function traeDeletedAccountsPath(region) {
	return join(resolveDshHome(), region === void 0 ? ".trae-deleted.json" : `${TRAE_OWN_PREFIX}.deleted.${region}.json`);
}
function optionalString(value) {
	return typeof value === "string" && value !== "" ? value : void 0;
}
function timeToMs(value) {
	if (typeof value === "number" && Number.isFinite(value) && value > 0) return value > 0xe8d4a51000 ? value : value * 1e3;
	if (typeof value !== "string" || value.trim() === "") return void 0;
	const numeric = Number(value);
	if (Number.isFinite(numeric) && numeric > 0) return numeric > 0xe8d4a51000 ? numeric : numeric * 1e3;
	const parsed = Date.parse(value);
	return Number.isFinite(parsed) ? parsed : void 0;
}
/** Extract the `userRegion.region` string from either on-disk shape. */
function userRegionOf(value) {
	const raw = typeof value === "object" && value !== null && !Array.isArray(value) ? value["region"] : value;
	return typeof raw === "string" && raw.trim() !== "" ? raw.trim() : void 0;
}
/**
* The endpoint a credential belongs to, from whichever place the client wrote it.
*
* Trae CN 3.4.28 stopped writing a top-level `host` (issue #115). Enterprise /
* team installs carry the endpoints one level down under
* `account.saasBootConfig`, and `storage.json` keeps a plaintext `iCubeHostInfo`
* beside the encrypted blob.
*
* `apiHost` is the ONLY member used here, and that is a measured choice, not a
* preference: the reporter probed `ExchangeToken` on every candidate host with a
* deliberately invalid refresh token (no real credential spent) and found
*
*   api.trae.cn                   -> 401 `20101 refresh token is invalid` (endpoint EXISTS)
*   console.enterprise.trae.cn    -> 404 Not Found                        (no endpoint)
*   work.enterprise.trae.cn       -> 405
*
* So falling back to `consoleHost` would turn "host is missing" into "404",
* which is worse: a 404 looks like a real answer from a real endpoint and sends
* the next reader hunting the wrong problem. `consoleHost` is therefore
* deliberately NOT consulted.
*
* Returning `''` when nothing declares a host keeps the failure honest: the
* refresh then reports `Trae refresh host is missing`, which is exactly true.
*/
function hostOfCredential(value, account) {
	const top = optionalString(value["host"]);
	if (top !== void 0) return top;
	const boot = account?.["saasBootConfig"];
	if (typeof boot === "object" && boot !== null && !Array.isArray(boot)) {
		const apiHost = optionalString(boot["apiHost"]);
		if (apiHost !== void 0) return apiHost;
	}
	return "";
}
function normalizeTraeCredential(raw, edition, source) {
	if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return void 0;
	const value = raw;
	const accessToken = optionalString(value["token"]) ?? optionalString(value["accessToken"]);
	if (accessToken === void 0) return void 0;
	const expiresAtMs = timeToMs(value["expiredAt"] ?? value["expiresAt"]) ?? 0;
	const refreshExpiresAtMs = timeToMs(value["refreshExpiredAt"] ?? value["refreshExpiresAt"]);
	const refreshToken = optionalString(value["refreshToken"]);
	const userRegion = userRegionOf(value["userRegion"]);
	const account = typeof value["account"] === "object" && value["account"] !== null && !Array.isArray(value["account"]) ? value["account"] : void 0;
	const accountName = optionalString(account?.["username"]);
	const tenantId = optionalString(account?.["tenant_id"]) ?? (typeof account?.["tenant_id"] === "number" ? String(account["tenant_id"]) : void 0);
	return {
		accessToken,
		...refreshToken === void 0 ? {} : { refreshToken },
		userId: optionalString(value["userId"]) ?? "",
		...accountName === void 0 ? {} : { accountName },
		...tenantId === void 0 ? {} : { tenantId },
		host: hostOfCredential(value, account),
		...userRegion === void 0 ? {} : { userRegion },
		expiresAtMs,
		...refreshExpiresAtMs === void 0 ? {} : { refreshExpiresAtMs },
		edition,
		source
	};
}
/**
* Whether this account belongs to a Trae tenant, i.e. may bill the enterprise
* pool.
*
* Evidence (2026-10-17, live): the tenant's own account carries
* `account.tenant_id` / `tenant_name` and `scope: 'saas'`; the personal SOLO
* account carries neither and reports `scope: 'marscode'`. Only the tenant one
* streams on the enterprise gateway — the other answers `4019` risk control.
*/
function isEnterpriseAccount(credential) {
	return credential?.tenantId !== void 0 && credential.tenantId.trim() !== "";
}
function traeAccountId(credential) {
	const stable = `${credential.edition}\0${credential.userId || credential.accountName || "unknown"}`;
	return createHash("sha256").update(stable).digest("hex").slice(0, 24);
}
/**
* The exact shape of an account id — sha256 hex sliced to 24 characters, which is
* what {@link traeAccountId} emits and therefore the only string a request may
* legitimately name.
*
* This regex is a traversal guard as much as a validator: an id becomes part of a
* path (`$DSH_HOME/.trae-pool.<panel>.json` uses it as a key, and a credential
* lookup receives it), so `../../etc/passwd` has to fail here rather than fail
* somewhere closer to the filesystem. Exported so an HTTP route can answer a bad
* id with 400 instead of letting an exception surface as a 500.
*/
const TRAE_ACCOUNT_ID_RE = /^[0-9a-f]{24}$/;
/** One stored credential, validated. Returns undefined for a malformed row. */
function credentialOfStored(stored) {
	if (typeof stored !== "object" || stored === null || Array.isArray(stored)) return void 0;
	const record = stored;
	const edition = record["edition"];
	if (edition !== "cn" && edition !== "sg" && edition !== "solo" && edition !== "solo-sg") return void 0;
	return normalizeTraeCredential({
		token: record["accessToken"],
		refreshToken: record["refreshToken"],
		userId: record["userId"],
		host: record["host"],
		userRegion: record["userRegion"],
		account: record["accountName"] === void 0 && record["tenantId"] === void 0 ? void 0 : {
			...record["accountName"] === void 0 ? {} : { username: record["accountName"] },
			...record["tenantId"] === void 0 ? {} : { tenant_id: record["tenantId"] }
		},
		expiredAt: record["expiresAtMs"],
		refreshExpiredAt: record["refreshExpiredAtMs"]
	}, edition, "dsh");
}
/**
* Read the plugin-owned file into its stored credentials.
*
* Accepts BOTH layouts: version 2 (`credentials: [...]`, the import-capable
* shape) and the superseded version 1 (`credential: {...}`). A version-1 file
* keeps working until the next write upgrades it, so no migration step is
* needed and an older install's file is never rejected. A malformed row is
* dropped rather than failing the whole file — one bad imported account must
* not hide the rest.
*
* Returns `undefined` — NOT an empty array — for a file this build cannot parse
* at all: a torn JSON write, a hand-edited document, or a version nothing here
* knows. The distinction is load-bearing (see {@link readOwnForMerge}): every
* merge writer treats `[]` as the merge base but `undefined` as "do not build
* on this", because an unparseable file may still HOLD every account, and
* merging onto "empty" would erase them on the very next refresh.
*/
function parseOwn(text) {
	let document;
	try {
		const parsed = JSON.parse(text);
		if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return void 0;
		document = parsed;
	} catch {
		return;
	}
	if (document.version === OWN_VERSION) {
		if (!Array.isArray(document.credentials)) return void 0;
		return document.credentials.map(credentialOfStored).filter((value) => value !== void 0);
	}
	if (document.version === OWN_VERSION_SINGLE) {
		const single = credentialOfStored(document.credential);
		return single === void 0 ? void 0 : [single];
	}
}
/**
* Move a plugin-owned file this build can no longer parse out of the way, so
* the next write starts from a clean file instead of building on — or being
* refused by — the unreadable one.
*
* The rename is the data preservation: the bytes stay on disk beside the live
* path (`.corrupt-<stamp>`), so a future build that understands the format (or
* a user with a text editor) can still recover the accounts it carried. It is
* best-effort on purpose: a quarantine that cannot happen must not fail the
* user action that triggered it, and the merge writers refuse to overwrite a
* file they could not quarantine (see {@link readOwnForMerge}).
*
* Must be called under the same lock the caller writes under: without the lock
* the rename could interleave with a concurrent writer holding the pre-rename
* content and write it right back.
*/
async function quarantineCorruptOwn(path) {
	const stamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-");
	try {
		await rename(path, `${path}.corrupt-${stamp}`);
		return true;
	} catch {
		return false;
	}
}
/**
* Write the plugin-owned file: every credential of the region, in the version-2
* array layout.
*
* One writer for both paths that persist to this file (a refresh, and an
* import) so the read-modify-write in `refreshNow` and the additive write in
* {@link TraeCredentialStore.importAccounts} cannot drift apart. Always writes
* `OWN_VERSION`, which is what upgrades a version-1 file on its first write.
*/
async function writeOwn(path, credentials) {
	const document = {
		version: OWN_VERSION,
		credentials: credentials.map((credential) => ({ ...credential }))
	};
	await writeFileAtomic(path, `${JSON.stringify(document, null, 2)}\n`, {
		mode: 384,
		dirMode: 448
	});
}
/**
* How many accounts a quarantined copy still shows, when it can be read at all.
*
* A copy is quarantined because this build could not PARSE it — but not every
* unparseable copy is unreadable: a file whose JSON is intact yet carries a
* version this build does not know still parses as JSON, and its account rows
* are then countable. That number is what tells the user whether one account
* or five went missing, so it is worth the attempt.
*
* A torn copy yields nothing: the count is then ABSENT rather than guessed,
* because a wrong count is worse than no count.
*/
function countStoredAccounts(text) {
	try {
		const parsed = JSON.parse(text);
		if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return void 0;
		const document = parsed;
		if (Array.isArray(document.credentials)) return document.credentials.length;
		if (document.credential !== void 0) return 1;
		return;
	} catch {
		return;
	}
}
/** The key Trae stores the per-user region map under, beside the login itself. */
const TRAE_USERTAG_STORAGE_KEY = "iCubeAuthInfo://usertag";
/**
* Rewrites one Trae `storage.json` so it no longer carries the given login.
*
* Everything else in the document is preserved byte-for-byte at the JSON level:
* only the auth value is dropped and the usertag map loses this one user. Both
* the backup and the atomic write exist because this is the one operation in the
* plugin that edits a file belonging to another application.
*/
async function eraseDesktopLogin(path, document, claims, encoded) {
	const stamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-");
	try {
		await copyFile(path, `${path}.dsh-backup-${stamp}`);
	} catch {
		return false;
	}
	const next = { ...document };
	delete next[TRAE_AUTH_STORAGE_KEY];
	const userTag = document[TRAE_USERTAG_STORAGE_KEY];
	const userId = typeof claims["userId"] === "string" || typeof claims["userId"] === "number" ? String(claims["userId"]) : void 0;
	if (userId !== void 0 && typeof userTag === "string") try {
		const decoded = parseTraeAuthValue(userTag);
		if (typeof decoded === "object" && decoded !== null && !Array.isArray(decoded)) {
			const tags = { ...decoded };
			delete tags[userId];
			next[TRAE_USERTAG_STORAGE_KEY] = encryptTraeStorageValue(JSON.stringify(tags), traeStorageValueType(userTag));
		}
	} catch {}
	try {
		await writeFileAtomic(path, `${JSON.stringify(next, null, 2)}\n`, { mode: 384 });
		return !(await readFile(path, "utf8")).includes(encoded);
	} catch {
		return false;
	}
}
var TraeCredentialStore = class {
	storagePathOverride;
	edition;
	accountId;
	region;
	requireTenant;
	hideTenantAccounts;
	ownPathExplicit;
	legacyOwnPath;
	legacyOwnPathExplicit;
	refresh;
	refreshMarginMs;
	runningApps;
	inflight;
	/**
	* In-flight refreshes of individual accounts, one per account id.
	*
	* The card reads every member's balance in one poll and each balance can
	* decide to refresh, so without this dedupe the same account would exchange
	* its token several times in a second and the last writer would win over a
	* copy another read already holds.
	*/
	inflightByAccount = /* @__PURE__ */ new Map();
	/**
	* When a per-account refresh last FAILED, so a dead refresh token is not
	* exchanged again on every poll.
	*
	* The card reads every member's balance on each refresh, and a revoked refresh
	* token fails forever: without this memo each poll would spend two upstream
	* calls (the current contract and the superseded one) on an account no retry
	* can fix. Five minutes keeps a transient network failure cheap to retry while
	* a revoked sign-in costs almost nothing.
	*/
	refreshFailedAtMs = /* @__PURE__ */ new Map();
	/**
	* The account the NEXT request should bill, when a pool — not the user's
	* binding — is choosing (issue #44).
	*
	* Runtime only, never persisted: the binding in settings is what a save
	* writes and what the card's account table reports as selected, while this is
	* "who serves right now". Keeping them apart is what lets the pool rotate
	* without silently rewriting the user's choice, and what makes turning the
	* pool off restore the bound account with no rebind at all.
	*/
	rotatedAccountId;
	constructor(options) {
		this.storagePathOverride = options.storagePath;
		this.edition = options.edition ?? "auto";
		this.accountId = options.accountId;
		this.region = options.region;
		this.requireTenant = options.requireTenant === true;
		this.hideTenantAccounts = options.hideTenantAccounts === true;
		this.ownPathExplicit = options.ownPath;
		this.legacyOwnPath = options.legacyOwnPath ?? legacyTraeOwnAuthPath();
		this.legacyOwnPathExplicit = options.legacyOwnPath;
		this.refresh = options.refresh;
		this.refreshMarginMs = options.refreshMarginMs ?? 3e5;
		this.runningApps = options.runningApps ?? probeRunningTraeApps;
	}
	/** Whether a credential's own claim belongs to this store's region. */
	matchesRegion(credential) {
		return this.region === void 0 || regionOfCredential(credential) === this.region;
	}
	/**
	* The path this store refreshes into: the per-region file for a
	* region-scoped store, the legacy single file otherwise, or an explicitly
	* injected path in tests.
	*/
	ownAuthPath() {
		if (this.ownPathExplicit !== void 0) return this.ownPathExplicit;
		return this.region !== void 0 ? traeOwnAuthPath(this.region) : this.legacyOwnPath;
	}
	/**
	* Every plugin-owned copy to read, most preferred first. A region-scoped
	* store reads the legacy single copy as its migration source (readAll's
	* region filter drops it when it carries the other region's credential); an
	* unscoped store reads everything so diagnostics see both regions.
	*
	* With an explicitly injected own path the legacy source is read ONLY when
	* it was injected too — a test that pins one file must not accidentally see
	* the real machine's legacy copy.
	*/
	ownCandidates() {
		if (this.ownPathExplicit !== void 0) return this.legacyOwnPathExplicit !== void 0 ? [this.ownPathExplicit, this.legacyOwnPathExplicit] : [this.ownPathExplicit];
		if (this.region !== void 0) return [traeOwnAuthPath(this.region), this.legacyOwnPath];
		return [
			this.legacyOwnPath,
			traeOwnAuthPath("cn"),
			traeOwnAuthPath("ai")
		];
	}
	/**
	* Where the "deleted copy" tombstones live for this store.
	*
	* Derived from the store's own copy path, so a test that pins `ownPath` also
	* pins the tombstones and can never touch the real `~/.dsh` file.
	*/
	deletedPath() {
		if (this.ownPathExplicit !== void 0) return `${this.ownPathExplicit}.deleted`;
		if (this.legacyOwnPathExplicit !== void 0) return `${this.legacyOwnPathExplicit}.deleted`;
		return traeDeletedAccountsPath(this.region);
	}
	/**
	* The account ids whose copy the user deleted on purpose.
	*
	* Read defensively: a missing, unreadable, or hand-edited file means "no
	* tombstones", never a failing store — losing the list only re-mirrors an
	* account, it never locks the user out.
	*/
	async readTombstones() {
		const text = await readFile(this.deletedPath(), "utf8").catch(() => "");
		if (text.trim() === "") return /* @__PURE__ */ new Set();
		try {
			const parsed = JSON.parse(text);
			const ids = Array.isArray(parsed) ? parsed : typeof parsed === "object" && parsed !== null && Array.isArray(parsed.ids) ? parsed.ids : [];
			return new Set(ids.filter((id) => typeof id === "string" && TRAE_ACCOUNT_ID_RE.test(id)));
		} catch {
			return /* @__PURE__ */ new Set();
		}
	}
	/**
	* Read, mutate, and write the tombstone list under ONE lock.
	*
	* The tombstone file is read-modify-write state shared by two flows that run
	* concurrently: `mirrorLocalLogins` (drops tombstones whose logins are gone)
	* and `deleteAccount` (adds the id just deleted). A read OUTSIDE the write's
	* lock loses updates in both directions — a dropped-add resurrects a deleted
	* account on the next mirror, a dropped-drop keeps a tombstone forever and
	* hides every future sign-in of that account. The mutator therefore runs on
	* the freshly-read set INSIDE the lock, and what it returns is what gets
	* written, with no window in between.
	*
	* Fire-and-forget safe: a failed update only delays a tombstone change until
	* the next mirror or delete, so errors are swallowed like the readers'.
	*/
	async updateTombstones(mutator) {
		const path = this.deletedPath();
		await withFileLock(path, async () => {
			const ids = await this.readTombstones();
			mutator(ids);
			await writeFileAtomic(path, `${JSON.stringify({
				version: 1,
				ids: [...ids]
			}, null, 2)}\n`, {
				mode: 384,
				dirMode: 448
			});
		}).catch(() => void 0);
	}
	/**
	* Read the plugin-owned file as the merge base for a read-modify-write.
	*
	* This is the fail-safe that keeps one unreadable file from erasing every
	* account: `parseOwn` now distinguishes a VALID empty file (`[]`) from one
	* this build cannot parse (`undefined`), and only the former may serve as a
	* merge base. For the latter the file is quarantined — renamed aside with
	* its bytes intact — and the merge then starts from nothing, so the action
	* the user pressed still succeeds and the lost entries are recoverable from
	* the quarantine copy instead of being overwritten silently. A quarantine
	* that fails (an exotic filesystem, a name collision) aborts the write
	* instead: losing one refresh is recoverable by pressing it again, losing
	* every account is not.
	*
	* Every caller must hold the {@link withFileLock} of `path` across BOTH the
	* read and the subsequent write — this does not lock by itself.
	*/
	async readOwnForMerge(path) {
		const text = await readFile(path, "utf8").catch(() => void 0);
		if (text === void 0) return [];
		const parsed = parseOwn(text);
		if (parsed !== void 0) return parsed;
		return await quarantineCorruptOwn(path) ? [] : void 0;
	}
	/**
	* Copy every local Trae sign-in into this store's own file, once.
	*
	* The plugin presents COPIES, not the app's live login: the app has a single
	* sign-in slot that the next Trae login overwrites, so an account could only
	* ever be billed until the user switched apps. Keeping a copy per account is
	* what makes a multi-account pool survive those switches.
	*
	* This runs on every `accounts()` read — the card's refresh, the pool's member
	* read, the "detect accounts" press — and is additive:
	*   - an account that already has a copy is left exactly as it is (the copy
	*     may hold a token this plugin refreshed, which is fresher than the app's);
	*   - an account the user DELETED stays deleted while it is still signed in to
	*     the app, via a tombstone that is dropped once the app no longer holds it
	*     (so a later sign-in is mirrored again).
	*/
	async mirrorLocalLogins() {
		const { credentials: discovered } = await this.readDesktopAll();
		const own = await this.readOwns();
		const ownIds = new Set(own.map((credential) => traeAccountId(credential)));
		const liveIds = new Set(discovered.map((credential) => traeAccountId(credential)));
		const tombstones = await this.readTombstones();
		if ([...tombstones].some((id) => !liveIds.has(id))) await this.updateTombstones((ids) => {
			for (const id of [...ids]) if (!liveIds.has(id)) ids.delete(id);
		});
		const missing = discovered.filter((credential) => this.matchesRegion(credential) && !ownIds.has(traeAccountId(credential)) && !tombstones.has(traeAccountId(credential)));
		if (missing.length === 0) return;
		const ownPath = this.ownAuthPath();
		await withFileLock(ownPath, async () => {
			const existing = await this.readOwnForMerge(ownPath);
			if (existing === void 0) return;
			const byId = new Map(existing.map((credential) => [traeAccountId(credential), credential]));
			for (const credential of missing) {
				const id = traeAccountId(credential);
				if (byId.has(id)) continue;
				byId.set(id, {
					...credential,
					source: "dsh"
				});
			}
			await writeOwn(ownPath, [...byId.values()]);
		});
	}
	setSource(storagePath, edition = "auto", accountId) {
		this.storagePathOverride = storagePath;
		this.edition = edition;
		this.accountId = accountId;
		this.inflight = void 0;
	}
	selectAccount(accountId) {
		this.accountId = accountId;
		this.inflight = void 0;
	}
	candidates() {
		if (this.storagePathOverride !== void 0) {
			const edition = this.edition === "auto" ? "cn" : this.edition;
			return [{
				edition,
				path: this.storagePathOverride,
				source: "desktop"
			}, {
				edition,
				path: this.storagePathOverride,
				source: "cli"
			}];
		}
		const all = traeStorageCandidates();
		const cliEdition = "cn";
		return this.edition === "auto" ? all.filter((candidate) => candidate.source === "desktop" || candidate.edition === cliEdition) : all.filter((candidate) => candidate.edition === this.edition && (candidate.source === "desktop" || candidate.edition === cliEdition));
	}
	/**
	* Deterministic default when no account is explicitly selected: the account
	* the Trae desktop app is signed in to RIGHT NOW, else the first discovered
	* one. This is NOT credit-seeking — it never reorders accounts to find one
	* with general credits. The plugin bills exactly the account the user
	* selected, the app's current sign-in when nothing has been selected, and
	* only then the first account.
	*
	* The app's live sign-in outranks the plugin's own refreshed copies (issue
	* #29): after the user switches accounts in Trae, the desktop storage file
	* holds the NEW login while the plugin's copy of the old one still resolves,
	* so a bare `credentials[0]` kept defaulting to a sign-in the app has
	* abandoned — and `dsh-connect-workbuddy`, whose `preferred()` ranks the live
	* file first, followed the app instead. Ordering only: the VALUE behind an
	* account id is still whichever copy expires later (`readAll`), so a refresh
	* the plugin performed is never discarded by this preference.
	*/
	preferred(credentials) {
		const eligible = this.requireTenant ? credentials.filter((credential) => isEnterpriseAccount(credential)) : credentials;
		if (eligible.length === 0) return void 0;
		return eligible.find((credential) => credential.source === "desktop") ?? eligible[0];
	}
	/**
	* The accounts this store is willing to OFFER.
	*
	* Scoped to who this store may bill:
	*   - a consumer store withholds tenant accounts (the enterprise pool is a
	*     separate tab and a separate billing decision), and
	*   - a tenant store withholds personal accounts (they cannot bill that
	*     pool; the tenant gateway answers their chat with 4019).
	*
	* Either filter backs off when it would hide EVERYTHING, so a machine whose
	* only login is on the other side keeps working instead of reading as
	* "signed out".
	*/
	offered(discovered) {
		const eligible = this.requireTenant ? discovered.filter((credential) => isEnterpriseAccount(credential)) : this.hideTenantAccounts ? discovered.filter((credential) => !isEnterpriseAccount(credential)) : discovered;
		return eligible.length > 0 ? eligible : discovered;
	}
	async accounts() {
		await this.mirrorLocalLogins();
		const discovered = await this.readAll();
		const copyIds = /* @__PURE__ */ new Set();
		for (const credential of await this.readOwns()) {
			if (!this.matchesRegion(credential)) continue;
			copyIds.add(traeAccountId(credential));
		}
		const visible = discovered.filter((credential) => copyIds.has(traeAccountId(credential)));
		const offered = this.offered(visible);
		const inUse = this.inUse(discovered, offered);
		/**
		* Never hide the account we are actually billing.
		*
		* An explicit binding outranks the display filter (`inUse` honours it even
		* when the offered list withholds it), and a list whose active row is
		* invisible is worse than no list: the card's "save the selected account"
		* press reads `selected`, so a hidden binding would be rewritten to whichever
		* account merely happened to be DISPLAYED — silently moving the user's
		* billing to an account they never chose. Re-appending it costs one extra
		* row and makes the card tell the truth.
		*/
		const credentials = inUse !== void 0 && !offered.includes(inUse) ? [...offered, inUse] : offered;
		const inUseId = inUse === void 0 ? void 0 : traeAccountId(inUse);
		return credentials.map((credential) => ({
			id: traeAccountId(credential),
			accountName: credential.accountName ?? (credential.userId || `${credential.edition} account`),
			edition: credential.edition,
			enterprise: isEnterpriseAccount(credential),
			region: assertSupportedRegion(regionOfCredential(credential)),
			source: "dsh",
			tokenExpiresAtMs: credential.expiresAtMs,
			...credential.refreshExpiresAtMs === void 0 ? {} : { refreshExpiresAtMs: credential.refreshExpiresAtMs },
			selected: inUseId !== void 0 && traeAccountId(credential) === inUseId
		}));
	}
	/**
	* The credential this store bills, given every credential it can see.
	*
	* This is the ONE resolution rule, and it exists so that `current()` and
	* `accounts()` cannot disagree: `current()` applies it to `readAll()`, and
	* `accounts()` applies the SAME verdict to decide which row reads as
	* `selected`. Deriving that flag independently is exactly how the two drifted
	* apart — and a card that marks a different account than the one the chat
	* bills is worse than no card at all, because a press that "saves the
	* selected account" then rewrites the binding to the account that was only
	* ever DISPLAYED.
	*
	* Order of business:
	*   1. No binding — the detected default (`preferred`) is in use, chosen from
	*      the OFFERED list rather than from every login on the machine. A
	*      consumer store that withholds tenant accounts must not default its
	*      billing to the tenant pool merely because that login sorts first;
	*      withholding is a billing decision, not a display detail.
	*   2. A binding — honour it verbatim, even when the OFFERED list hides that
	*      account. Resolution is never scoped by `hideTenantAccounts`: the user's
	*      explicit choice outranks a display filter.
	*   3. A tenant-scoped store cannot bill through a personal account, and the
	*      tenant gateway only reveals that at the first chat (`4019`). Honour the
	*      binding when it is eligible; otherwise fall back to the preferred
	*      tenant account, which is the one the user's enterprise tab is meant to
	*      use.
	*   4. A saved account can disappear when Trae replaces its local login. Do
	*      NOT silently fall back to a different account: that would bill a
	*      different account than the one the user explicitly selected. Return
	*      undefined so the caller surfaces "no signed-in account" and the user
	*      can re-select, instead of the plugin quietly switching accounts behind
	*      their back.
	*/
	inUse(discovered, offered) {
		if (this.accountId === void 0) return this.preferred(offered);
		const selected = discovered.find((credential) => traeAccountId(credential) === this.accountId);
		if (this.requireTenant && !isEnterpriseAccount(selected)) return this.preferred(offered);
		return selected;
	}
	/**
	* Point this store at one specific account for the NEXT request, without
	* touching the user's saved binding (issue #44).
	*
	* Called by the account pool before each chat request. `undefined` clears the
	* override, which is how switching the pool off immediately restores the
	* binding — no rebind, no settings write, nothing to undo.
	*
	* A rotation is a REQUEST, not an assertion: `current()` honours it only when
	* the account still exists locally and this store's own eligibility rules
	* allow it, and otherwise falls back to the binding. So a rotation can never
	* invent a credential that {@link current} would refuse.
	*/
	setRotatedAccount(accountId) {
		if (this.rotatedAccountId === accountId) return;
		this.rotatedAccountId = accountId;
		this.inflight = void 0;
	}
	/** The rotation currently in effect, for diagnostics and the pool's own card. */
	rotatedAccount() {
		return this.rotatedAccountId;
	}
	/**
	* The credential a rotation points at, or `undefined` when it cannot be
	* honoured (the login was removed from this machine, or a tenant-scoped store
	* refuses a personal account).
	*
	* Never substitutes a different account here: the caller then applies the
	* user's binding, which is the honest answer when the pool's choice is gone.
	*/
	rotated(discovered, offered) {
		const id = this.rotatedAccountId;
		if (id === void 0) return void 0;
		const credential = offered.find((item) => traeAccountId(item) === id) ?? discovered.find((item) => traeAccountId(item) === id);
		if (credential === void 0) return void 0;
		if (this.requireTenant && !isEnterpriseAccount(credential)) return void 0;
		return credential;
	}
	async current() {
		const discovered = await this.readAll();
		const offered = this.offered(discovered);
		const rotated = this.rotated(discovered, offered);
		if (rotated !== void 0) return rotated;
		return this.inUse(discovered, offered);
	}
	/**
	* The stored credential of one specific account, without changing which
	* account this store is bound to (issue #25).
	*
	* The card needs to answer "the account I am bound to has run out of credits
	* — is another account on this machine usable?" and {@link resolve} cannot
	* help: it always returns the BOUND account, and switching the bound account
	* just to read one number would race every in-flight chat request sharing
	* this store, and would persist a selection the user never made.
	*
	* So this is a pure lookup: read-only, no refresh side effects (a stale token
	* is returned as-is and the caller's request then fails honestly), and
	* `accountId` is left untouched. An unknown id yields undefined rather than a
	* fallback, for the same reason {@link current} refuses to fall back.
	*/
	async credentialOf(accountId) {
		if (accountId === "") return void 0;
		return (await this.readAll()).find((credential) => traeAccountId(credential) === accountId);
	}
	/**
	* The PLUGIN'S OWN COPY of one account — never the Trae app's credential.
	*
	* {@link credentialOf} answers from the merged view (copies plus the app's
	* logins) and prefers whichever is fresher. That is right for placing a
	* request, but wrong for HANDING CREDENTIALS OUT: an export must carry the
	* copies this plugin owns and refreshes, not whatever the app happens to have
	* on disk. The two are normally identical — the copy is mirrored from the app
	* — but only the copy is ours, and an account with no copy is not ours to
	* export at all (undefined, no fallback to the app's login).
	*/
	async copyOf(accountId) {
		if (accountId === "") return void 0;
		return (await this.readOwns()).find((credential) => traeAccountId(credential) === accountId);
	}
	/**
	* A SPECIFIC account's credential, refreshed when its access token is due.
	*
	* {@link credentialOf} is a pure lookup and hands back an expired token as-is,
	* which is right for the chat path (that request fails honestly) but wrong for
	* a READ of that account's own data: Trae's access token lives for days while
	* the refresh token lives for months, so a pooled account the user has not
	* used this week reads as "no balance" — the card showed a bare `—` for an
	* account whose refresh token was still good. Only the refresh margin decides
	* here, and a FAILED refresh still yields the stored credential so the caller
	* reports the failure it actually hit instead of inventing "not signed in".
	*
	* This never touches the binding or the rotation: refreshing account B must
	* not make B the account the next chat request bills.
	*/
	async resolveCredentialOf(accountId) {
		const credential = await this.credentialOf(accountId);
		if (credential === void 0) return void 0;
		if (credential.expiresAtMs > Date.now() + this.refreshMarginMs) return credential;
		const pending = this.inflightByAccount.get(accountId);
		if (pending !== void 0) return pending;
		const failedAt = this.refreshFailedAtMs.get(accountId);
		if (failedAt !== void 0 && Date.now() - failedAt < REFRESH_RETRY_MS) return credential;
		const attempt = this.refreshNow(credential).then((refreshed) => {
			this.refreshFailedAtMs.delete(accountId);
			return refreshed;
		}).catch(() => {
			this.refreshFailedAtMs.set(accountId, Date.now());
			return credential;
		}).finally(() => {
			this.inflightByAccount.delete(accountId);
		});
		this.inflightByAccount.set(accountId, attempt);
		return attempt;
	}
	/**
	* Store imported credentials (issue #37), replacing any entry with the same
	* account id and leaving every other entry alone.
	*
	* Why an additive write rather than the refresh path: an imported credential
	* has NO desktop file behind it, so unlike a refresh result it cannot be
	* rediscovered from the machine. If it were written the way a refresh is —
	* as the whole document — importing account B would delete account A, and a
	* later refresh would delete both. `readAll`'s desktop-first preference is
	* therefore also not enough on its own: these entries survive only because
	* `readOwns` reads them back and the dedupe keeps the longest-lived copy.
	*
	* Returns the account ids actually written, so the caller can report how many
	* landed without re-reading the store.
	*/
	async importAccounts(credentials) {
		if (credentials.length === 0) return [];
		const ownPath = this.ownAuthPath();
		const written = [];
		await withFileLock(ownPath, async () => {
			const existing = await this.readOwnForMerge(ownPath);
			if (existing === void 0) return;
			const byId = /* @__PURE__ */ new Map();
			for (const item of existing) byId.set(traeAccountId(item), item);
			for (const credential of credentials) {
				const stored = {
					...credential,
					source: "dsh"
				};
				const id = traeAccountId(stored);
				byId.set(id, stored);
				written.push(id);
			}
			await writeOwn(ownPath, [...byId.values()]);
		});
		if (written.length > 0) {
			this.accountId = written[written.length - 1];
			this.inflight = void 0;
		}
		return written;
	}
	async resolve() {
		const credential = await this.current();
		if (credential === void 0) {
			const first = (await this.unsupportedCredentials().catch(() => []))[0];
			if (first !== void 0) throw new TraeUnsupportedRegionError(first.region);
			throw new Error(`trae: no signed-in account found (${this.candidates().map((item) => item.path).join(" or ")})`);
		}
		if (credential.expiresAtMs > Date.now() + this.refreshMarginMs) return credential;
		this.inflight ??= this.refreshNow(credential).finally(() => {
			this.inflight = void 0;
		});
		return this.inflight;
	}
	async status() {
		try {
			const value = await this.current();
			return value === void 0 ? { state: "signed-out" } : {
				state: "signed-in",
				edition: value.edition,
				expiresAtMs: value.expiresAtMs,
				source: value.source
			};
		} catch {
			return { state: "signed-out" };
		}
	}
	/**
	* Credentials this machine holds for a region this build cannot serve yet.
	*
	* Issue #66: a US credential used to resolve to `ai`, so the panel billed it
	* against the SG gateway and every read answered 401. Now it is excluded from
	* resolution (see `readAll`), which would leave the panel saying "not signed
	* in" on a machine the user knows IS signed in — so the exclusion has to be
	* explainable. This reads exactly the credentials `readAll` refuses to
	* RESOLVE and reports their display identity; nothing here is selectable,
	* billable, or sent anywhere.
	*
	* Scoped to the international bucket: a US install is an international
	* install, so only the `ai` panel (and an unscoped diagnostic store) can be
	* the one missing an account because of it.
	*/
	async unsupportedCredentials() {
		if (this.region !== void 0 && this.region !== "ai") return [];
		const found = /* @__PURE__ */ new Map();
		const consider = (credential) => {
			const region = regionOfCredential(credential);
			if (isSupportedRegion(region)) return;
			const id = traeAccountId(credential);
			if (found.has(id)) return;
			found.set(id, {
				region,
				accountName: credential.accountName ?? (credential.userId || `${credential.edition} account`)
			});
		};
		try {
			for (const credential of (await this.readDesktopAll()).credentials) consider(credential);
		} catch {}
		try {
			for (const credential of await this.readOwns()) consider(credential);
		} catch {}
		return [...found.values()];
	}
	async desktopFilePresent() {
		for (const candidate of this.candidates()) try {
			if ((await stat(candidate.path)).isFile()) return true;
		} catch {}
		return false;
	}
	/**
	* Remove every plugin-owned copy this store could read (per-region file,
	* legacy single file, and their lock siblings); the desktop storage files
	* are untouched. A region store's logout therefore also clears the legacy
	* migration source — deliberate: `logout` is the user's "forget what the
	* plugin stored" action, not a per-account toggle.
	*/
	async logout() {
		for (const path of this.ownCandidates()) {
			await rm(path, { force: true });
			await rm(`${path}.lock`, { force: true });
		}
	}
	/**
	* Remove ONE account from the plugin-owned copy (per-region file, legacy
	* single file), where this store can rewrite the shape it wrote.
	*
	* The desktop storage files are deliberately untouched: their credential is
	* a Trae app login that only Trae can rewrite, so a plugin removing it would
	* corrupt an application state it does not own. `deleteAccount` therefore
	* only ever commits what this plugin persisted — the refreshed copy the
	* store owns — and reports what it did.
	*
	* `stillSignedIn` is true when the SAME account id still resolves to a
	* desktop storage copy, i.e. the account will keep appearing (from Trae's own
	* login) even after the plugin's copy is gone. The card then shows the user
	* where the account really lives instead of implying a deletion that did not
	* take: the account is still signed in Trae, and Trae is the only writer that
	* can remove it.
	*
	* @returns `{ deleted: boolean; stillSignedIn: boolean }` — `deleted` is
	* whether a plugin-owned copy of this account was actually removed;
	* `stillSignedIn` reports a TRAE-owned login that survives it.
	*/
	/**
	* Erases this account's login from Trae's OWN storage files.
	*
	* Deleting only the plugin's copy of an account the app itself is signed in to
	* changes nothing the user can see: the app keeps reporting the account, the
	* row comes back on the next poll, and "delete" looks broken. The only real
	* deletion therefore has to rewrite the app's `storage.json`, which means
	* (a) re-encrypting the values that stay, with Trae's own scheme, and (b)
	* refusing while that app runs — its in-memory state would be flushed back
	* over the file and undo the edit.
	*
	* A backup of every rewritten file is left beside it (`.dsh-backup-<stamp>`),
	* because signing a user's editor out is not something to do without a way back.
	*/
	async deleteDesktopLogins(accountId) {
		const signedOut = [];
		const blocked = [];
		const seen = /* @__PURE__ */ new Set();
		for (const candidate of this.candidates()) {
			if (candidate.source !== "desktop" || seen.has(candidate.path)) continue;
			seen.add(candidate.path);
			const document = await readFile(candidate.path, "utf8").then((text) => JSON.parse(text)).catch(() => void 0);
			if (document === void 0) continue;
			const encoded = document[TRAE_AUTH_STORAGE_KEY];
			if (typeof encoded !== "string") continue;
			let claims;
			try {
				const parsed = parseTraeAuthValue(encoded);
				if (typeof parsed !== "object" || parsed === null) continue;
				claims = parsed;
			} catch {
				continue;
			}
			const credential = normalizeTraeCredential(claims, candidate.edition, "desktop");
			if (credential === void 0 || traeAccountId(credential) !== accountId) continue;
			if ((await this.runningApps().catch(() => /* @__PURE__ */ new Set())).has(candidate.edition)) {
				blocked.push(candidate.edition);
				continue;
			}
			if (await eraseDesktopLogin(candidate.path, document, claims, encoded)) signedOut.push(candidate.edition);
			else blocked.push(candidate.edition);
		}
		return {
			signedOut: [...new Set(signedOut)],
			blocked: [...new Set(blocked)]
		};
	}
	/**
	* Delete this store's COPY of one account.
	*
	* What the plugin shows and bills is the copy, so that is the first thing
	* "delete" removes. The copy alone is not enough: the same login usually also
	* lives in the app's own `storage.json`, and the app keeps reporting it, so
	* the delete then erases that login too (see `deleteDesktopLogins`, which
	* refuses while the app runs and leaves a backup beside every file it
	* rewrites).
	*
	* The catch is the mirror: `accounts()` recreates a copy from any local login
	* that lacks one, so deleting the copy of an account still signed in to Trae
	* would resurrect it on the next poll. A TOMBSTONE records the deletion for
	* exactly that id; the mirror skips it while the app still holds the login and
	* drops the tombstone once it does not, so signing in again later mirrors it
	* again. That is why `stillSignedIn` is reported: it explains that the account
	* still lives in Trae even though the plugin no longer shows it.
	*
	* @returns `{ deleted, stillSignedIn, hadCopy, signedOutApps, blockedApps }` —
	* `deleted` is "this machine no longer carries the account anywhere" (true
	* even when there was never a copy, so a ghost member can be cleared);
	* `stillSignedIn` answers "is it still a live Trae login here?"; `hadCopy` is
	* "did a file actually change?"; `signedOutApps` names the apps whose login
	* was erased; `blockedApps` names the apps that were running, in which case
	* nothing was erased and `deleted` is false.
	*/
	async deleteAccount(accountId) {
		let mutated = false;
		for (const path of this.ownCandidates()) {
			const dropped = await withFileLock(path, async () => {
				const existing = await readFile(path, "utf8").then((text) => parseOwn(text) ?? null, () => null);
				if (existing === null || !existing.some((credential) => traeAccountId(credential) === accountId)) return false;
				const next = existing.filter((credential) => traeAccountId(credential) !== accountId);
				await writeOwn(path, next);
				return true;
			}).catch(() => false);
			mutated = mutated || dropped;
		}
		await this.updateTombstones((ids) => {
			ids.add(accountId);
		});
		if (this.accountId === accountId) {
			this.accountId = void 0;
			this.inflight = void 0;
		}
		const { signedOut, blocked } = await this.deleteDesktopLogins(accountId);
		const stillInOwn = (await this.readOwns()).some((credential) => traeAccountId(credential) === accountId);
		const { credentials: discovered } = await this.readDesktopAll();
		const stillSignedIn = discovered.some((credential) => traeAccountId(credential) === accountId);
		return {
			deleted: !stillInOwn && !stillSignedIn,
			stillSignedIn,
			hadCopy: mutated || signedOut.length > 0,
			signedOutApps: signedOut,
			blockedApps: blocked
		};
	}
	/**
	* Every local credential of this store's region, deduplicated by account id.
	* A region-scoped store sees only its own region's credentials: the other
	* region's accounts are invisible to selection, refresh, and status alike,
	* which is what keeps the two regions' providers from cross-billing.
	*/
	async readAll() {
		const { credentials: desktop } = await this.readDesktopAll();
		const byAccount = /* @__PURE__ */ new Map();
		const consider = (credential) => {
			if (!isSupportedRegion(regionOfCredential(credential))) return;
			if (!this.matchesRegion(credential)) return;
			const id = traeAccountId(credential);
			const incumbent = byAccount.get(id);
			if (incumbent === void 0 || credential.expiresAtMs > incumbent.expiresAtMs) byAccount.set(id, credential);
		};
		for (const credential of desktop) consider(credential);
		for (const own of await this.readOwns()) consider(own);
		return [...byAccount.values()];
	}
	/**
	* Which paths were tried and why each one failed. Read-only and token-free:
	* it exists so a signed-out card can explain itself instead of showing a bare
	* "not signed in", which is undiagnosable on a machine whose layout differs
	* from the ones the plugin was written against.
	*/
	async diagnose() {
		const tried = this.candidates();
		const failures = [];
		for (const candidate of tried) {
			const raw = await readFile(candidate.path, "utf8").then((text) => ({ text }), (error) => ({ error }));
			if ("error" in raw) {
				const code = typeof raw.error === "object" && raw.error !== null && "code" in raw.error ? raw.error.code : void 0;
				failures.push({
					path: candidate.path,
					edition: candidate.edition,
					source: candidate.source,
					reason: code === "ENOENT" ? "missing" : "unreadable",
					...code === "ENOENT" ? {} : { message: String(raw.error) }
				});
				continue;
			}
			try {
				this.credentialFrom(candidate, raw.text);
			} catch (error) {
				failures.push({
					path: candidate.path,
					edition: candidate.edition,
					source: candidate.source,
					reason: "invalid",
					message: error instanceof Error ? error.message : String(error)
				});
			}
		}
		return {
			tried,
			failures
		};
	}
	/** Parse one candidate file's text into a credential, or throw. */
	credentialFrom(candidate, text) {
		let credential;
		if (candidate.source === "cli") {
			if (regionOfEdition(candidate.edition) !== "cn") throw new Error(`Trae CLI tokens are only verified for the CN region; ${candidate.edition} CLI homes are not supported yet`);
			const claims = parseTraeCliToken(text);
			credential = normalizeTraeCredential({
				token: claims.accessToken,
				userId: claims.userId,
				host: CLI_DEFAULT_HOST,
				expiredAt: claims.expiresAtMs
			}, candidate.edition, "cli");
		} else credential = normalizeTraeCredential(parseTraeStorageDocument(text), candidate.edition, "desktop");
		if (credential === void 0) throw new Error(`${candidate.source} candidate could not be normalized into a credential`);
		return credential;
	}
	async readDesktopAll() {
		const credentials = [];
		const failures = [];
		for (const candidate of this.candidates()) try {
			const credential = this.credentialFrom(candidate, await readFile(candidate.path, "utf8"));
			if (!credentials.some((existing) => traeAccountId(existing) === traeAccountId(credential))) credentials.push(credential);
		} catch (error) {
			const code = typeof error === "object" && error !== null && "code" in error ? error.code : void 0;
			failures.push({
				path: candidate.path,
				edition: candidate.edition,
				source: candidate.source,
				reason: code === "ENOENT" ? "missing" : code === void 0 ? "invalid" : "unreadable",
				...code === "ENOENT" || code === void 0 && !(error instanceof Error) ? {} : { message: error instanceof Error ? error.message : String(error) }
			});
			continue;
		}
		return {
			credentials,
			failures
		};
	}
	/**
	* Every readable plugin-owned copy, in candidate order; absent or corrupt
	* files are skipped rather than propagated.
	*/
	async readOwns() {
		const copies = [];
		for (const path of this.ownCandidates()) try {
			const parsed = parseOwn(await readFile(path, "utf8"));
			if (parsed !== void 0) copies.push(...parsed);
		} catch {}
		return copies;
	}
	/**
	* The copies that were found unreadable and moved aside.
	*
	* SCANNED, not remembered: the quarantine file is itself the durable
	* record (its name carries the moment it was taken), so the plugin does not
	* keep a second, parallel ledger that could disagree with the disk. The
	* notice therefore appears exactly as long as the evidence does — and
	* disappears when the user deletes the quarantined copy, which is what
	* "I have dealt with it" means.
	*
	* A notice is a FACT about the user's disk, never about their credentials:
	* it names a path, a size and a count, and the path is the one the plugin
	* owns (inside DSH's own home), never a Trae application directory.
	*/
	async quarantinedCopies() {
		const notices = [];
		const seen = /* @__PURE__ */ new Set();
		for (const path of this.ownCandidates()) {
			const directory = dirname(path);
			const prefix = `${basename(path)}.corrupt-`;
			let entries;
			try {
				entries = await readdir(directory);
			} catch {
				continue;
			}
			for (const name of entries) {
				if (!name.startsWith(prefix)) continue;
				const quarantinedAs = join(directory, name);
				if (seen.has(quarantinedAs)) continue;
				seen.add(quarantinedAs);
				let bytes = 0;
				let accounts;
				try {
					const text = await readFile(quarantinedAs, "utf8");
					bytes = Buffer.byteLength(text);
					accounts = countStoredAccounts(text);
				} catch {}
				notices.push({
					file: path,
					quarantinedAs,
					bytes,
					...accounts === void 0 ? {} : { accounts }
				});
			}
		}
		return notices;
	}
	async refreshNow(credential) {
		if (credential.refreshToken === void 0 || credential.refreshExpiresAtMs !== void 0 && credential.refreshExpiresAtMs <= Date.now()) {
			if (credential.expiresAtMs > Date.now() + 3e4) return credential;
			throw new Error("trae: access token expired and no valid refresh token is available; sign in again in Trae, or if you switched Trae accounts, select the current account in the plugin account list and save");
		}
		try {
			const outcome = await this.refresh(credential);
			const refreshed = {
				...credential,
				accessToken: outcome.accessToken,
				...outcome.refreshToken === void 0 ? {} : { refreshToken: outcome.refreshToken },
				expiresAtMs: outcome.expiresAtMs,
				...outcome.refreshExpiresAtMs === void 0 ? {} : { refreshExpiresAtMs: outcome.refreshExpiresAtMs },
				...outcome.host === void 0 ? {} : { host: outcome.host },
				source: "dsh"
			};
			const ownPath = this.ownAuthPath();
			await withFileLock(ownPath, async () => {
				const existing = await this.readOwnForMerge(ownPath);
				if (existing === void 0) return;
				const refreshedId = traeAccountId(refreshed);
				const entries = existing.filter((item) => traeAccountId(item) !== refreshedId);
				entries.push(refreshed);
				await writeOwn(ownPath, entries);
			});
			return refreshed;
		} catch (error) {
			if (credential.expiresAtMs > Date.now() + 3e4) return credential;
			throw new Error(`trae: token refresh failed and access token is expired (${String(error)}); sign in again in Trae, or if you switched Trae accounts, select the current account in the plugin account list and save`);
		}
	}
};
//#endregion
//#region vendor/trae/src/identity.ts
function nonEmpty(value) {
	return typeof value === "string" && value.trim() !== "" ? value.trim() : void 0;
}
const ICUBE_DC_PREFIX = "iCubeAuthInfo://icube-dc:";
/**
* The one canonical `iCubeAuthInfo://icube-dc:<id>` entry for this install.
*
* A real install can carry MORE THAN ONE such key at once (issue #92): besides
* the numeric did/rdid there is an `aha-`-prefixed ldid. The ldid is NOT the
* value upstream judges — official logs name the numeric suffix as did/rdid
* (`[ICDRS] did:<D>, ldid:aha-…, rdid:<D>`), and sending the aha value returns
* `did_checked_in:false` (docs/USAGE_API_RESEARCH.md). The old code required
* EXACTLY one key, so with both present it returned undefined and the caller
* silently fell back to the telemetry UUID — an id upstream does not know,
* which is how a correct account gets 9074 on check-in.
*
* Selection is by SHAPE only (all digits), never by a guessed digit count: the
* numeric id has been observed as 16 digits, not just 15/19. The rule is
* deliberately conservative — it changes behaviour ONLY for the case that was
* actually broken (several entries at once):
*   - exactly one NUMERIC entry → use it (the did/rdid; an aha ldid beside it is
*     ignored, which is the issue #92 fix);
*   - otherwise, exactly one entry of ANY shape → preserve the old behaviour,
*     so a machine carrying only one aha entry keeps its id AND its keypair and
*     token refresh is not downgraded to the legacy contract;
*   - zero or several entries with no single numeric winner → undefined, and
*     the caller's existing fallback applies unchanged.
*/
function canonicalDeviceCenterEntry(storage) {
	const entries = Object.keys(storage).filter((key) => key.startsWith(ICUBE_DC_PREFIX)).map((key) => ({
		key,
		suffix: key.slice(25)
	})).filter((entry) => entry.suffix !== "");
	const numeric = entries.filter((entry) => /^\d+$/.test(entry.suffix));
	if (numeric.length === 1) return {
		key: numeric[0].key,
		deviceId: numeric[0].suffix
	};
	if (entries.length === 1) return {
		key: entries[0].key,
		deviceId: entries[0].suffix
	};
}
/**
* Read the install's device keypair out of `storage.json`.
*
* Tolerant on purpose: an older install (or one that has never refreshed on the
* new contract) simply has no keypair, and the caller must still be able to
* resolve an identity for the chat/usage paths — only a refresh then degrades.
* A malformed entry is treated as absent rather than failing the read.
*/
function deviceKeyPairOf(storage, resolved) {
	const entry = resolved ?? canonicalDeviceCenterEntry(storage);
	if (entry === void 0) return void 0;
	const encoded = storage[entry.key];
	if (typeof encoded !== "string" || encoded.trim() === "") return void 0;
	try {
		const plaintext = parseTraeAuthValue(encoded);
		if (typeof plaintext !== "object" || plaintext === null || Array.isArray(plaintext)) return void 0;
		const value = plaintext;
		const privateKeyPEM = nonEmpty(value["privateKeyPEM"]);
		const publicKeyPEM = nonEmpty(value["publicKeyPEM"]);
		return privateKeyPEM === void 0 || publicKeyPEM === void 0 ? void 0 : {
			privateKeyPEM,
			publicKeyPEM
		};
	} catch {
		return;
	}
}
/** Read stable identity from Trae-owned files without generating impersonated IDs. */
async function readTraeIdentity(candidate, options = {}) {
	const platform = options.platform ?? process.platform;
	const home = options.home ?? homedir();
	const env = options.env ?? process.env;
	const storage = JSON.parse(await readFile(candidate.path, "utf8"));
	const appRoot = dirname(dirname(dirname(candidate.path)));
	const machineFile = nonEmpty(await readFile(join(appRoot, "machineid"), "utf8").catch(() => ""));
	const telemetryMachine = nonEmpty(storage["telemetry.machineId"]);
	const devDevice = nonEmpty(storage["telemetry.devDeviceId"]);
	const dcEntry = canonicalDeviceCenterEntry(storage);
	const machineId = telemetryMachine ?? machineFile;
	if (machineId === void 0) throw new Error(`Trae ${candidate.edition} has no stable machine identity`);
	const deviceId = dcEntry?.deviceId ?? devDevice ?? createHash("sha256").update(machineId).digest("hex").slice(0, 32);
	const buildVersion = nonEmpty(storage["iCubeLastVersion"]);
	const appName = {
		cn: "Trae CN",
		sg: "Trae",
		solo: "TRAE SOLO CN",
		"solo-sg": "TRAE SOLO"
	}[candidate.edition];
	const productPaths = [];
	if (appName !== void 0 && (platform === "darwin" || platform === "win32")) {
		if (platform === "darwin") productPaths.push(join("/Applications", `${appName}.app`, "Contents", "Resources", "app", "product.json"));
		else {
			const localRoots = [env.LOCALAPPDATA, join(home, "AppData", "Local")].filter((value) => typeof value === "string" && value !== "").filter((value, index, all) => all.indexOf(value) === index);
			for (const root of localRoots) for (const spelling of traeWindowsAppNames(candidate.edition)) productPaths.push(join(root, "Programs", spelling, "resources", "app", "product.json"));
		}
	}
	let product = {};
	for (const path of productPaths) try {
		product = JSON.parse(await readFile(path, "utf8"));
		break;
	} catch {}
	const appVersion = nonEmpty(product["appVersion"]);
	const deviceBrand = platform === "darwin" ? nonEmpty(env["TRAE_DEVICE_BRAND"]) : void 0;
	const deviceCpu = cpus()[0]?.model.split(" ")[0];
	const osVersion = `${platform === "darwin" ? "macOS" : platform === "win32" ? "Windows" : platform} ${release()}`;
	const deviceName = (() => {
		try {
			return nonEmpty(userInfo().username);
		} catch {
			return;
		}
	})();
	const deviceModel = nonEmpty(env["TRAE_DEVICE_MODEL"]);
	const deviceKeyPair = deviceKeyPairOf(storage, dcEntry);
	return {
		edition: candidate.edition,
		machineId,
		deviceId,
		...appVersion === void 0 ? {} : { appVersion },
		...buildVersion === void 0 ? {} : { buildVersion },
		...deviceBrand === void 0 ? {} : { deviceBrand },
		...deviceCpu === void 0 ? {} : { deviceCpu },
		...deviceName === void 0 ? {} : { deviceName },
		...deviceModel === void 0 ? {} : { deviceModel },
		...deviceKeyPair === void 0 ? {} : { deviceKeyPair },
		osVersion,
		platform
	};
}
/** Detect a missing storage file (as opposed to a parse/identity error). */
function isFileMissing(error) {
	return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";
}
/** Prefix of the "no candidate exists on disk" error; see {@link resolveTraeIdentity}. */
const STORAGE_MISSING_PREFIX = "Trae storage was not found";
/**
* Try candidates in order and return the first that yields a valid identity;
* fail hard only when none do. Mirrors the credential store's skip-missing
* semantics so a machine with only SOLO (no CN install) resolves correctly
* instead of pinning the first candidate and throwing on a missing file.
* When every candidate is absent from disk the error names all tried paths;
* a candidate that exists but fails to parse still surfaces its own error.
*/
async function pickTraeStorageIdentity(candidates, options = {}) {
	let lastError;
	let anyPresent = false;
	for (const candidate of candidates) try {
		return await readTraeIdentity(candidate, options);
	} catch (error) {
		lastError = error;
		if (!isFileMissing(error)) anyPresent = true;
	}
	const tried = candidates.map((item) => item.path).join(" or ");
	if (!anyPresent) throw new Error(`${STORAGE_MISSING_PREFIX} (${tried})`);
	throw lastError instanceof Error ? lastError : /* @__PURE__ */ new Error(`Trae identity could not be resolved (${tried})`);
}
/** CLI dotfile home per edition; the CLI keeps its own home, not an Application Support entry. */
const CLI_HOME_BY_EDITION = {
	cn: ".trae-cn",
	solo: ".trae-cn",
	sg: ".trae",
	"solo-sg": ".trae"
};
/**
* Deterministic identity for a machine that only has the Trae CLI (`traecli`).
*
* A CLI-only machine has no desktop `storage.json`, so the desktop identity
* reader has nothing to read — yet the request headers still need stable
* machine/device ids. Everything here comes from identifiers the CLI itself
* persists (never a per-request random value):
*
*   - `argv.json`'s `crash-reporter-id` — a stable per-install UUID the CLI
*     writes on first run; used directly as the device id.
*   - `builtin/ide_version.json`'s `version` — the CLI build, sent as
*     `x-app-version` (the desktop reader gets this from `product.json`).
*   - a SHA-256 over the device id, host name and user name for `machineId`,
*     matching the 64-char hex shape the official clients send.
*
* When `crash-reporter-id` is absent the device id falls back to the same
* hash (still deterministic). A machine with no CLI home at all keeps failing
* loudly — a fabricated identity is worse than a visible "not signed in".
*/
async function readTraeCliIdentity(edition, options = {}) {
	const platform = options.platform ?? process.platform;
	const home = options.home ?? homedir();
	const env = options.env ?? process.env;
	const cliHome = join(home, CLI_HOME_BY_EDITION[edition]);
	const argv = await readJsonFile(join(cliHome, "argv.json"));
	const version = await readJsonFile(join(cliHome, "builtin", "ide_version.json"));
	const crashReporterId = nonEmpty(argv?.["crash-reporter-id"]);
	const host = nonEmpty(env["HOSTNAME"]) ?? await readHostname() ?? "unknown-host";
	const user = nonEmpty(env["USER"]) ?? nonEmpty(env["USERNAME"]) ?? "unknown-user";
	const deviceId = crashReporterId ?? createHash("sha256").update(`trae-cli\0${host}\0${user}`).digest("hex").slice(0, 32);
	const machineId = createHash("sha256").update(`trae-cli-machine\0${deviceId}\0${host}`).digest("hex");
	const appVersion = nonEmpty(version?.["version"]);
	const deviceCpu = cpus()[0]?.model.split(" ")[0];
	const osVersion = `${platform === "darwin" ? "macOS" : platform === "win32" ? "Windows" : platform} ${release()}`;
	return {
		edition,
		machineId,
		deviceId,
		...appVersion === void 0 ? {} : { appVersion },
		...deviceCpu === void 0 ? {} : { deviceCpu },
		osVersion,
		platform
	};
}
/** Read and parse a JSON file, tolerating absence and malformed content. */
async function readJsonFile(path) {
	try {
		const parsed = JSON.parse(await readFile(path, "utf8"));
		return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? parsed : void 0;
	} catch {
		return;
	}
}
/** OS host name, or undefined when unavailable. */
async function readHostname() {
	try {
		const { hostname } = await import("node:os");
		return nonEmpty(hostname());
	} catch {
		return;
	}
}
/**
* Resolve the request identity for one region: the desktop storage identity
* when any desktop install exists, otherwise the CLI home's deterministic
* identity (see {@link readTraeCliIdentity}).
*
* This is the seam the WSL2 / CLI-only case needs: `traecli` writes its token
* to `~/.trae-cn/trae-jwt-token` and no `storage.json` exists anywhere, so
* desktop-only resolution used to fail every directory refresh and chat
* request even though the account itself was found.
*/
async function resolveTraeIdentity(candidates, edition, options = {}) {
	try {
		return await pickTraeStorageIdentity(candidates, options);
	} catch (error) {
		if (!(error instanceof Error) || !error.message.startsWith(STORAGE_MISSING_PREFIX)) throw error;
		return readTraeCliIdentity(edition, options);
	}
}
/** Headers derived from actual persisted identity, never a new random identity per request. */
function identityHeaders(identity) {
	return {
		"x-machine-id": identity.machineId,
		"x-device-id": identity.deviceId,
		"x-device-type": identity.platform === "darwin" ? "mac" : identity.platform === "win32" ? "windows" : identity.platform,
		...identity.deviceBrand === void 0 ? {} : { "x-device-brand": identity.deviceBrand },
		...identity.deviceCpu === void 0 ? {} : { "x-device-cpu": identity.deviceCpu },
		...identity.osVersion === void 0 ? {} : { "x-os-version": identity.osVersion },
		...identity.appVersion === void 0 ? {} : {
			"x-app-version": identity.appVersion,
			"x-ide-version": identity.appVersion
		},
		...identity.buildVersion === void 0 ? {} : {
			"x-app-version-code": identity.buildVersion,
			"x-ide-version-code": identity.buildVersion
		},
		"x-ide-version-type": "stable"
	};
}
//#endregion
//#region vendor/trae/src/refresh.ts
/** Path of the current token-exchange endpoint, relative to the credential host. */
const TRAE_EXCHANGE_TOKEN_PATH = "/trae/api/v3/oauth/ExchangeToken";
/** Path of the superseded endpoint; only reachable as the fallback. */
const TRAE_LEGACY_EXCHANGE_TOKEN_PATH = "/cloudide/api/v3/trae/oauth/ExchangeToken";
/** Shared desktop ClientID; the current contract also uses it for `cn` / `sg`. */
const DESKTOP_CLIENT_ID = "ono9krqynydwx5";
/** SOLO ClientID; every SOLO package uses it, CN and international alike. */
const SOLO_CLIENT_ID = "en1oxy7wnw8j9n";
/** The current contract: `/trae/api/v3`, per-edition ClientID, always proofed. */
const CURRENT_CONTRACT = {
	cn: {
		path: TRAE_EXCHANGE_TOKEN_PATH,
		clientId: DESKTOP_CLIENT_ID,
		platformCode: "IDE_PC"
	},
	sg: {
		path: TRAE_EXCHANGE_TOKEN_PATH,
		clientId: DESKTOP_CLIENT_ID,
		platformCode: "IDE_PC"
	},
	solo: {
		path: TRAE_EXCHANGE_TOKEN_PATH,
		clientId: SOLO_CLIENT_ID,
		platformCode: "SOLO_PC"
	},
	"solo-sg": {
		path: TRAE_EXCHANGE_TOKEN_PATH,
		clientId: SOLO_CLIENT_ID,
		platformCode: "SOLO_PC"
	}
};
/**
* The OAuth host each edition's ExchangeToken actually answers on, when the
* credential itself does not name one (issue #115).
*
* ONLY entries backed by a measurement are listed. The reporter probed every
* candidate host with a deliberately invalid refresh token (no real credential
* spent) and got:
*
*   api.trae.cn                 -> 401 `20101 refresh token is invalid` (endpoint EXISTS)
*   console.enterprise.trae.cn  -> 404 Not Found                       (no endpoint)
*   work.enterprise.trae.cn     -> 405
*   trae-api-cn.mchost.guru     -> 404
*
* So the CN install's OAuth endpoint is `api.trae.cn` REGARDLESS of which
* gateway its chat requests go through — an enterprise account whose chat bills
* through `console.enterprise.trae.cn` still refreshes here. That is why this
* table keys on the EDITION, not on the credential's chat host.
*
* `sg` / `solo-sg` are deliberately absent: their OAuth host is not verified in
* `docs/INTL_SG_EVIDENCE.md`, and guessing one would replace an honest "host is
* missing" with a request to a host that may not exist. An edition missing from
* this table keeps failing loudly.
*/
const DEFAULT_REFRESH_HOST = {
	cn: "https://api.trae.cn",
	solo: "https://api.trae.cn"
};
/**
* The host to exchange a token on: the credential's own when it names one, else
* the measured default for its edition.
*
* A credential saved before the client stopped writing `host` (issue #115) has
* `host: ''` on disk. Without this fallback it could never refresh again — and
* the reporter had 17 such copies, all dead until re-signed-in.
*/
function refreshHostOf(credential) {
	const claimed = typeof credential.host === "string" ? credential.host.trim() : "";
	if (claimed !== "") return claimed;
	const fallback = DEFAULT_REFRESH_HOST[credential.edition];
	if (fallback === void 0) throw new Error("Trae refresh host is missing");
	return fallback;
}
function normalizeHost(host) {
	const value = host.trim();
	if (value === "") throw new Error("Trae refresh host is missing");
	return value.replace(/\/$/, "");
}
/** `OSInfo` value the official client sends (a bare platform word). */
function osInfo(platform = process.platform) {
	return platform === "darwin" ? "mac" : platform === "win32" ? "windows" : platform;
}
/**
* Build the exact string the official client signs.
*
* The separator is a NEWLINE, not a space: the shipped bundle joins the six
* fields with `.join("\n")`. This is load-bearing rather than cosmetic — a
* space-joined message of identical fields is rejected with `20403 Token device
* not match`, which is indistinguishable from a wrong key and sends debugging
* in entirely the wrong direction.
*/
function traeDeviceProofMessage(input) {
	return [
		"POST",
		input.path,
		input.clientId,
		input.refreshToken,
		String(input.timestamp),
		input.nonce
	].join("\n");
}
/**
* Sign a device proof with the install's own private key.
*
* `timestamp`/`nonce` are injectable so tests can pin a deterministic signature;
* the defaults are the whole-second timestamp and 16 random bytes the official
* client uses.
*/
function signTraeDeviceProof(input) {
	const timestamp = input.timestamp ?? Math.floor(Date.now() / 1e3);
	const nonce = input.nonce ?? randomBytes(16).toString("hex");
	const message = traeDeviceProofMessage({
		path: input.path,
		clientId: input.clientId,
		refreshToken: input.refreshToken,
		timestamp,
		nonce
	});
	return {
		Signature: sign("sha256", Buffer.from(message), input.privateKeyPEM).toString("base64"),
		Timestamp: timestamp,
		Nonce: nonce
	};
}
/** The `DeviceInfo` block the current contract sends. */
function traeDeviceInfoBody(contract, device, platform) {
	const os = osInfo(platform);
	return {
		DeviceID: device.deviceId,
		MachineID: device.machineId,
		PlatformCode: contract.platformCode,
		DeviceType: "PC",
		...device.deviceName === void 0 ? {} : { DeviceName: device.deviceName },
		...device.deviceModel === void 0 ? {} : { DeviceModel: device.deviceModel },
		...device.appVersion === void 0 ? {} : { ClientVersion: device.appVersion },
		...device.deviceKeyPair === void 0 ? {} : { DevicePublicKey: device.deviceKeyPair.publicKeyPEM },
		...device.deviceBrand === void 0 ? {} : { DeviceBrand: device.deviceBrand },
		...device.deviceCpu === void 0 ? {} : { DeviceCPU: device.deviceCpu },
		OSInfo: os,
		OSVersion: device.osVersion ?? `${os} ${hostname()}`
	};
}
/** The current contract's complete request body. */
function currentBody(credential, contract, device) {
	return {
		ClientID: contract.clientId,
		ClientSecret: "",
		RefreshToken: credential.refreshToken,
		DeviceInfo: traeDeviceInfoBody(contract, device),
		DeviceProof: signTraeDeviceProof({
			path: contract.path,
			clientId: contract.clientId,
			refreshToken: credential.refreshToken ?? "",
			privateKeyPEM: device.deviceKeyPair.privateKeyPEM
		}),
		...device.appVersion === void 0 ? {} : { IDEVersion: device.appVersion }
	};
}
/**
* The superseded shape, kept as a fallback for installs the current contract
* cannot serve: a machine whose `storage.json` carries no device keypair (an
* older install that has never refreshed on the new contract, or a CLI-only
* home) has nothing to sign a proof with.
*
* The ClientID split is the SAME one the current contract uses, and that is not
* a coincidence — it is enforced by the OAuth CLIENT, not by the endpoint: a
* SOLO-package refresh token is refused by the DESKTOP client with `10101
* refresh token is not matched to the client`, and vice versa, on this path
* exactly as on the current one. Verified 2026-10-11 across all four editions:
* each answers 200 here with its own ClientID and 400 with the other one.
*
* The pre-3.1.0 code hardcoded the desktop ClientID on this path, which is why
* an international SOLO account had no working fallback at all.
*/
function legacyBody(credential, clientId) {
	return {
		ClientID: clientId,
		ClientSecret: "-",
		RefreshToken: credential.refreshToken,
		UserID: credential.userId
	};
}
/** Parse one ExchangeToken response into an outcome, or throw with the reason. */
function outcomeOf(payload, label) {
	const result = payload.Result;
	const accessToken = typeof result?.["Token"] === "string" ? result["Token"] : "";
	if (accessToken === "") throw new Error(`${label} returned no token`);
	const expiry = result?.["TokenExpireAt"];
	const expiresAtMs = typeof expiry === "number" ? expiry : typeof expiry === "string" ? Date.parse(expiry) : NaN;
	if (!Number.isFinite(expiresAtMs)) throw new Error(`${label} returned an invalid expiry`);
	const refreshToken = typeof result?.["RefreshToken"] === "string" && result["RefreshToken"] !== "" ? result["RefreshToken"] : void 0;
	const refreshExpiry = result?.["RefreshExpireAt"];
	const parsedRefreshExpiry = typeof refreshExpiry === "string" ? Date.parse(refreshExpiry) : NaN;
	const refreshExpiresAtMs = typeof refreshExpiry === "number" && Number.isFinite(refreshExpiry) && refreshExpiry > 0 ? refreshExpiry : Number.isFinite(parsedRefreshExpiry) ? parsedRefreshExpiry : void 0;
	return {
		accessToken,
		...refreshToken === void 0 ? {} : { refreshToken },
		expiresAtMs,
		...refreshExpiresAtMs === void 0 ? {} : { refreshExpiresAtMs }
	};
}
/** POST one refresh body and parse it, labelling failures with the path tried. */
async function postExchangeToken(host, path, body, signal, label) {
	const response = await fetch(`${normalizeHost(host)}${path}`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
		signal: signal ?? AbortSignal.timeout(3e4)
	});
	if (!response.ok) throw new Error(`${label} failed (http ${response.status})`);
	return outcomeOf(await response.json(), label);
}
/**
* Exchange a refresh token for a fresh access token.
*
* The CURRENT contract is attempted first whenever it is possible at all — it is
* what the shipped clients use. It needs the install's device keypair; without
* one there is nothing to sign, so the request is skipped rather than sent to be
* rejected with `20405`.
*
* The SUPERSEDED contract is then tried as a fallback, which is what keeps older
* installs and CLI-only machines working; it carries no device block but the
* SAME per-edition ClientID, because that split belongs to the OAuth client
* rather than to the endpoint (see {@link legacyBody}). When both are impossible
* or both fail, the error names every attempt so a "sign in again" verdict is
* diagnosable rather than mysterious.
*/
async function refreshTraeCredential(credential, signal, device) {
	const contract = CURRENT_CONTRACT[credential.edition];
	if (contract === void 0) throw new Error(`Trae ${credential.edition} refresh contract is not verified`);
	if (credential.refreshToken === void 0) throw new Error("Trae refresh token is missing");
	const attempts = [];
	if (device?.deviceKeyPair === void 0) attempts.push(`${contract.path}: no device keypair in this install's storage`);
	else try {
		return await postExchangeToken(refreshHostOf(credential), contract.path, currentBody(credential, contract, device), signal, "Trae token refresh");
	} catch (error) {
		attempts.push(`${contract.path}: ${error instanceof Error ? error.message : String(error)}`);
	}
	try {
		return await postExchangeToken(refreshHostOf(credential), TRAE_LEGACY_EXCHANGE_TOKEN_PATH, legacyBody(credential, contract.clientId), signal, "Trae token refresh (legacy)");
	} catch (error) {
		attempts.push(`${TRAE_LEGACY_EXCHANGE_TOKEN_PATH}: ${error instanceof Error ? error.message : String(error)}`);
	}
	throw new Error(`Trae token refresh failed — ${attempts.join("; ")}`);
}
//#endregion
//#region vendor/trae/src/failure.ts
/**
* A non-2xx answer from a Trae gateway, carrying the status the gateway
* actually sent.
*
* Plain `Error`s are still allowed everywhere (and stay 500 at the route); this
* class exists so the paths that DO know an upstream status can pass it on
* instead of leaving it buried in a message string.
*/
var TraeHttpError = class extends Error {
	status;
	name = "TraeHttpError";
	constructor(status, message) {
		super(message);
		this.status = status;
	}
};
//#endregion
//#region vendor/trae/src/usage.ts
function asNumber(value) {
	return typeof value === "number" && Number.isFinite(value) ? value : void 0;
}
/**
* Normalize an upstream epoch to milliseconds.
*
* The pack's `end_time` arrives in SECONDS while {@link TraeUsagePack.endTimeMs}
* names milliseconds. Measured against a live CN account: `1788340660` is
* 2026-09-02, and reading it as milliseconds would place the pack in 1970 — a
* date that sorts ahead of every real one and reads as "long expired". The
* magnitude test is the same one `auth.ts` applies to stored expiry fields, so
* an upstream that ever switches to milliseconds is passed through instead of
* being multiplied into the year 57000.
*/
function epochToMs(value) {
	if (value === void 0 || !Number.isFinite(value) || value <= 0) return 0;
	return value > 0xe8d4a51000 ? value : value * 1e3;
}
function parseUsageSnapshot(payload) {
	const summaryRaw = payload["usage_summary"];
	const summary = {
		totalAmount: asNumber(summaryRaw?.["total_amount"]) ?? 0,
		consumedAmount: asNumber(summaryRaw?.["consumed_amount"]) ?? 0,
		consumptionRatio: asNumber(summaryRaw?.["consumption_ratio"]) ?? 0
	};
	const trial = payload["trial_status"];
	const packs = [];
	const rawPacks = Array.isArray(payload["user_entitlement_pack_list"]) ? payload["user_entitlement_pack_list"] : [];
	for (const raw of rawPacks) {
		if (typeof raw !== "object" || raw === null) continue;
		const pack = raw;
		const base = pack["entitlement_base_info"];
		const quota = base?.["quota"];
		const usage = pack["usage"];
		const packageQuota = ((base?.["product_extra"])?.["package_extra"])?.["quota"];
		const creditsLimit = asNumber(packageQuota?.["credits_limit"]) ?? asNumber(quota?.["credits_limit"]);
		const consumedCredits = asNumber(usage?.["credits_amount"]);
		const availableEndpoint = asNumber(base?.["available_endpoint"]);
		packs.push({
			displayDesc: typeof pack["display_desc"] === "string" ? pack["display_desc"] : "",
			entitlementId: typeof base?.["entitlement_id"] === "string" ? base["entitlement_id"] : "",
			endTimeMs: epochToMs(asNumber(base?.["end_time"])),
			currency: asNumber(base?.["currency"]) ?? 0,
			...availableEndpoint === void 0 ? {} : { availableEndpoint },
			...creditsLimit === void 0 ? {} : { creditsLimit },
			...consumedCredits === void 0 ? {} : { consumedCredits }
		});
	}
	return {
		isCreditsBilling: payload["is_credits_billing"] === true,
		isDollarUsageBilling: payload["is_dollar_usage_billing"] === true,
		isPayFreshman: payload["is_pay_freshman"] === true,
		inTrial: trial?.["is_in_trial"] === true,
		trialEndTimeMs: asNumber(trial?.["trial_end_time"]) ?? 0,
		summary,
		packs
	};
}
/**
* A client for the verified Trae usage/credits endpoints.
*
* Every method is read-only except {@link TraeUsageClient.claimCheckin}, which
* claims the daily check-in reward — the one deliberate mutation, requested by
* the user from the card and guarded before it is sent.
*/
var TraeUsageClient = class {
	options;
	fetchImpl;
	baseUrl;
	timeoutMs;
	constructor(options) {
		this.options = options;
		this.fetchImpl = options.fetchImpl ?? fetch;
		this.baseUrl = options.baseUrl;
		this.timeoutMs = options.timeoutMs ?? 3e4;
	}
	/**
	* Region of the current credential; `cn` when unresolvable.
	*
	* A US credential throws {@link TraeUnsupportedRegionError} instead of being
	* rounded to the international bucket — issue #66: the rounding is what sent
	* a US token to the SG pay gateway, where the answer is 401.
	*/
	async currentRegion() {
		const credential = await this.options.credential();
		return credential === void 0 ? "cn" : assertSupportedRegion(regionOfCredential(credential));
	}
	/**
	* Pay base for the current credential's region. An explicit baseUrl (tests,
	* diagnostics) pins the endpoint; otherwise CN uses `api.trae.cn` and the
	* international region its own verified pay gateway.
	*/
	async payBase() {
		return this.baseUrl ?? REGION_GATEWAYS[await this.currentRegion()].pay;
	}
	/**
	* Device id for the check-in routes, or undefined when the machine's
	* installation identity cannot be read. Best-effort on purpose: a missing
	* identity must not break the read-only status query, which the upstream
	* answers with or without the header.
	*/
	async deviceIdHeader() {
		try {
			const deviceId = await this.options.deviceId?.();
			return deviceId === void 0 || deviceId === "" ? {} : { "x-device-id": deviceId };
		} catch {
			return {};
		}
	}
	async authedHeaders() {
		const credential = await this.options.credential();
		if (credential === void 0 || credential.accessToken === "") throw new Error("Trae credential is not available; cannot query usage");
		const origin = await this.currentRegion() === "ai" ? "https://www.trae.ai" : "https://www.trae.cn";
		return {
			"Authorization": `Cloud-IDE-JWT ${credential.accessToken}`,
			"Content-Type": "application/json",
			"User-Agent": "Mozilla/5.0",
			"Origin": origin,
			"Referer": `${origin}/`
		};
	}
	async post(path, data, signal, extraHeaders = {}) {
		const headers = {
			...await this.authedHeaders(),
			...extraHeaders
		};
		const response = await this.fetchImpl(`${await this.payBase()}${path}`, {
			method: "POST",
			headers,
			body: JSON.stringify(data),
			signal: signal ?? AbortSignal.timeout(this.timeoutMs)
		});
		if (!response.ok) throw new TraeHttpError(response.status, `Trae usage endpoint ${path} returned HTTP ${response.status}`);
		return await response.json();
	}
	/**
	* Subscription/pay status of an international (ai) account. The CN region
	* never calls this (its contract is unverified there); the ai region uses
	* this instead of the Work-credit `snapshot`.
	*/
	async payStatus(signal) {
		if (await this.currentRegion() !== "ai") throw new Error("Trae pay status is only available for the international (ai) region");
		const payload = await this.post("/trae/api/v1/pay/ide_user_pay_status", {}, signal);
		const flag = (key) => payload[key] === true;
		const trial = typeof payload["trial_status"] === "object" && payload["trial_status"] !== null ? payload["trial_status"] : {};
		const fissionStart = asNumber(payload["solo_fission_start_time"]);
		const fissionExpire = asNumber(payload["solo_fission_expire_time"]);
		const fissionMax = asNumber(payload["solo_fission_max_usage"]);
		const payIdentity = asNumber(payload["user_pay_identity"]);
		const payIdentityStr = typeof payload["user_pay_identity_str"] === "string" && payload["user_pay_identity_str"].trim() !== "" ? payload["user_pay_identity_str"].trim() : void 0;
		return {
			isDollarUsageBilling: flag("is_dollar_usage_billing"),
			hasPackage: flag("has_package"),
			isPayFreshman: flag("is_pay_freshman") || flag("is_pay_freshman_v2"),
			inTrial: trial["is_in_trial"] === true,
			trialEndTimeMs: asNumber(trial["trial_end_time"]) ?? 0,
			enableSoloLite: flag("enable_solo_lite"),
			enableSoloBuilder: flag("enable_solo_builder"),
			enableSoloCoder: flag("enable_solo_coder"),
			enableSoloWeb: flag("enable_solo_web"),
			...payIdentity === void 0 ? {} : { payIdentity },
			...payIdentityStr === void 0 ? {} : { payIdentityStr },
			...fissionStart === void 0 || fissionExpire === void 0 || fissionMax === void 0 ? {} : { fission: {
				startTimeMs: fissionStart,
				expireTimeMs: fissionExpire,
				maxUsage: fissionMax
			} }
		};
	}
	/**
	* The Work-credit endpoints are CN-only. The international region is
	* subscription-based and must read {@link payStatus} instead; guarding here
	* keeps the card's degraded `creditsError` message diagnosable rather than
	* letting an ai credential hit an unverified path on its pay gateway.
	*/
	async requireCnRegion(method) {
		if (await this.currentRegion() !== "cn") throw new Error(`Trae ${method} is only available for the CN region; the international (ai) region uses payStatus`);
	}
	/** Total entitlements / credits and per-pack breakdown. */
	async snapshot(signal) {
		await this.requireCnRegion("usage snapshot");
		return parseUsageSnapshot(await this.post("/trae/api/v2/pay/web_user_ent_usage", { require_usage: true }, signal));
	}
	/**
	* Daily check-in status. Read-only, and answered with or without the device
	* header — the claim is what needs it.
	*
	* The read DOES carry the header whenever this installation has one, and
	* that is deliberate rather than incidental: `did_checked_in` is answered
	* per device, so omitting the header would make a device that already claimed
	* today look identical to one that never has (measured 2026-09-26, see
	* {@link TraeCheckinStatus.didCheckedIn}).
	*/
	async checkinStatus(signal) {
		await this.requireCnRegion("check-in status");
		const headers = await this.deviceIdHeader();
		const payload = await this.post("/trae/api/v2/ug/checkin_credits/status", {}, signal, headers);
		const extraCredits = asNumber(payload["extra_credits"]);
		return {
			checkedIn: payload["checked_in"] === true,
			credits: asNumber(payload["credits"]) ?? 0,
			enabled: payload["enable"] !== false,
			didCheckedIn: payload["did_checked_in"] === true,
			...extraCredits === void 0 || extraCredits <= 0 ? {} : { extraCredits }
		};
	}
	/**
	* Claim today's check-in reward. The ONLY state-changing call in this client.
	*
	* The upstream is idempotent per Beijing day (verified 2026-09-24: repeating
	* the call on an already-claimed day answers `code: 0` while the entitlement
	* total stays byte-identical), so a double click cannot double-grant. The
	* card and its route still guard, because "cannot double-grant" is a property
	* of the upstream we verify rather than one we rely on.
	*
	* A business refusal arrives as HTTP 200 with a non-zero `code` — most often
	* `9004` when the request carries no `x-device-id`. That is reported as
	* `claimed: false` rather than thrown, so the caller can tell "the upstream
	* refused this" apart from "the request never arrived".
	*/
	async claimCheckin(signal) {
		await this.requireCnRegion("check-in claim");
		const headers = await this.deviceIdHeader();
		const payload = await this.post("/trae/api/v2/ug/checkin_credits/claim", {}, signal, headers);
		const code = asNumber(payload["code"]) ?? 0;
		return {
			claimed: code === 0,
			code,
			message: typeof payload["message"] === "string" ? payload["message"].slice(0, 200) : ""
		};
	}
	/** Rewards / activity rules. */
	async activities(signal) {
		await this.requireCnRegion("activities");
		const payload = await this.post("/trae/api/v2/ug/activity/info", {}, signal);
		const rawActivities = Array.isArray(payload["commercial_activities"]) ? payload["commercial_activities"] : [];
		const activities = [];
		for (const raw of rawActivities) {
			if (typeof raw !== "object" || raw === null) continue;
			const rule = raw;
			activities.push({
				activityId: typeof rule["activity_id"] === "string" ? rule["activity_id"] : "",
				enabled: rule["Enabled"] === true,
				activityType: asNumber(rule["activity_type"]) ?? 0,
				startTimeMs: asNumber(rule["start_time_ms"]) ?? 0,
				endTimeMs: asNumber(rule["end_time_ms"]) ?? 0,
				...rule["work_extra"] === void 0 ? {} : { workExtra: rule["work_extra"] }
			});
		}
		return activities;
	}
	/** Convenience: snapshot + check-in + activities in one call (best-effort, non-fatal on missing). */
	async view(signal) {
		const [snapshot, checkin, activities] = await Promise.all([
			this.snapshot(signal),
			this.checkinStatus(signal),
			this.activities(signal)
		]);
		return {
			snapshot,
			checkin,
			activities
		};
	}
};
//#endregion
//#region vendor/trae/src/model-order.ts
/**
* Wire name of the default SOLO chat function.
*
* Lives here rather than in `solo.ts` so this module stays importable from the
* client; `solo.ts` re-exports it, so there is still exactly one definition.
*/
const TRAE_SOLO_FUNCTION = "solo_work_lite";
/**
* The chat functions of one region, in PRIORITY order.
*
* Two consumers read it, and both mean "priority", which is why they can share
* one array: the wire asks these functions in order and the first to list a
* config owns it (`solo.ts`), and the card draws the groups in the same order so
* the row a user sees first is the one the resolver prefers.
*/
const TRAE_CHANNEL_PRIORITY = {
	cn: [
		"solo_work_remote",
		TRAE_SOLO_FUNCTION,
		"solo_agent_remote",
		"chat_v3",
		"solo_coder"
	],
	ai: [
		"solo_work_remote",
		TRAE_SOLO_FUNCTION,
		"solo_agent_remote",
		"chat_v3"
	]
};
//#endregion
//#region vendor/trae/src/protocol.ts
/**
* Numeric version code sent when the persisted build version is not a plain
* integer. The upstream binds `x-app-version-code` / `x-ide-version-code` as a
* number: Trae stores `iCubeLastVersion` as a dotted build string (observed
* `2.3.76922` on TRAE SOLO CN 0.1.56), which the server rejects with
* `4001 ... expr_path=app_version_code, cause=parameter type does not match
* binding data`. Verified 2026-08-29: with a numeric code the same request
* returns HTTP 200 + `text/event-stream` on
* `/api/agent/v3/llm_utils_chat` (`solo_work_lite`).
*
* Only the *format* of this field is normalised. Machine, device and app
* version stay exactly as persisted — nothing here impersonates a device.
*/
const TRAE_VERSION_CODE_FALLBACK = "20260716";
/** Keep a purely numeric build version; fall back when it cannot bind. */
function normalizeTraeVersionCode(buildVersion) {
	if (buildVersion === void 0 || buildVersion.trim() === "") return TRAE_VERSION_CODE_FALLBACK;
	const trimmed = buildVersion.trim();
	return /^\d+$/.test(trimmed) ? trimmed : TRAE_VERSION_CODE_FALLBACK;
}
/**
* Headers shared by every Trae edition. The same shape is accepted by both
* gateways (verified read-only on the international gateway 2026-09-15,
* docs/INTL_SG_EVIDENCE.md §2.3: identical `x-app-id`, identity headers, and
* `Cloud-IDE-JWT` auth), so there is no per-edition branch any more.
*/
function buildTraeHeaders(credential, identity, options = {}) {
	const requestId = options.requestId ?? randomUUID();
	const traceId = requestId.replaceAll("-", "").slice(0, 32);
	const profile = options.profile ?? "agent-task";
	const common = {
		"Authorization": `Cloud-IDE-JWT ${credential.accessToken}`,
		"X-Ide-Token": credential.accessToken,
		"x-plugin-channel": "icube-ai",
		"User-Agent": `Trae/${identity.appVersion ?? identity.buildVersion ?? "unknown"}`,
		"x-app-id": options.appId ?? "6eefa01c-1036-4c7e-9ca5-d891f63bfcd8",
		...identityHeaders(identity),
		"x-app-version-code": normalizeTraeVersionCode(identity.buildVersion),
		"x-ide-version-code": normalizeTraeVersionCode(identity.buildVersion),
		"x-custom-trace-id": traceId,
		"x-flow-traceparent": `04-${traceId}-${traceId.slice(0, 16)}-01`,
		"request-traffic-type": "prod",
		"Content-Type": "application/json"
	};
	if (profile === "native-curl") return {
		"Content-Type": "application/json",
		"request-traffic-type": "prod",
		"x-app-id": options.appId ?? "6eefa01c-1036-4c7e-9ca5-d891f63bfcd8",
		...identityHeaders(identity),
		"x-custom-trace-id": traceId,
		"x-flow-traceparent": `04-${traceId}-${traceId.slice(0, 16)}-01`,
		"X-Ide-Token": credential.accessToken
	};
	if (profile === "model-detail") return {
		...common,
		"Accept": "application/json"
	};
	if (profile === "raw-chat") return {
		...common,
		"Accept": "text/event-stream"
	};
	return {
		...common,
		"X-Cloudide-Token": credential.accessToken,
		"x-uid": credential.userId,
		"x-request-id": requestId,
		"x-trae-request-id": requestId,
		"Accept": "text/event-stream"
	};
}
/** Backwards-compatible alias; the headers are no longer CN-specific. */
const buildTraeCnHeaders = buildTraeHeaders;
function traeEndpoint(baseUrl, path) {
	return `${baseUrl.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
}
//#endregion
//#region vendor/trae/src/raw-chat.ts
/**
* Normalise a tool `parameters` schema from JSON Schema draft-3 style to
* draft-4 style (issue #49).
*
* Draft-3 declared a required property by putting a boolean `required: true`
* INSIDE the property schema:
*
*   { "type": "object", "properties": { "tool": { "type": "string", "required": true } } }
*
* Draft-4 removed the per-property boolean and uses a parent-level string
* array instead: `{ "required": ["tool"] }`. The Trae backends disagree on how
* strictly they check this: the Zhipu backend (glm-5.2) tolerates draft-3
* `required: true`, but the DeepSeek backend (deepseek-v4.1-flash) rejects the
* whole request with `4027 … tools.N.function.parameters/properties/X/required:
* invalid JSON Schema` whenever ANY tool carries the boolean form — and
* `tools.N` are validated as a batch, so one bad schema fails the entire turn
* (issue #49, after #48). Since a model's backend is chosen by the upstream
* router and can change per config, every tool-carrying request must be
* draft-4 clean regardless of which backend the probe last saw.
*
* The rewrite is local, idempotent, and recursive: it lifts each boolean
* `required` up to the enclosing schema's `required` array (merging with any
* array already present), then drops the boolean. Non-object property entries
* are left untouched — draft-4 forbids boolean schemas anyway, so no boolean
* `required` can hide inside them.
*
* Issue #98 added the second half of the same repair: a tool whose `parameters`
* is a bare PROPERTY MAP rather than a schema gets an object root. See
* `looksLikePropertyMap` below for why that shape reaches this function at all.
*/
function normalizeTraeToolSchema(value) {
	return normalizeSchemaNode(value, true);
}
/**
* The recursive worker. `allowWrap` says "an object HERE may be a bare property
* map", and it is set at exactly two places: the value this function was called
* with (a `parameters` value handed in directly), and the value of any
* `parameters` key met on the way down. It is NOT set for a `properties`
* container — that object is also a map of name → schema, so guessing by shape
* alone would rewrap every valid schema's properties and produce
* `{ type: 'object', properties: { properties: … } }`.
*/
function normalizeSchemaNode(value, allowWrap) {
	if (Array.isArray(value)) {
		let changed = false;
		const items = value.map((item) => {
			const next = normalizeSchemaNode(item, false);
			if (next !== item) changed = true;
			return next;
		});
		return changed ? items : value;
	}
	if (typeof value !== "object" || value === null) return value;
	const source = value;
	const result = {};
	for (const [key, entry] of Object.entries(source)) {
		if (key === "required" && typeof entry === "boolean") continue;
		result[key] = normalizeSchemaNode(entry, key === "parameters");
	}
	const properties = source["properties"];
	if (typeof properties === "object" && properties !== null && !Array.isArray(properties)) {
		const promoted = [];
		if (Array.isArray(source["required"])) {
			for (const name of source["required"]) if (typeof name === "string" && !promoted.includes(name)) promoted.push(name);
		}
		for (const [name, property] of Object.entries(properties)) if (typeof property === "object" && property !== null && property["required"] === true && !promoted.includes(name)) promoted.push(name);
		if (promoted.length > 0) result["required"] = promoted;
	} else if (allowWrap && looksLikePropertyMap(source)) {
		const declared = {};
		const promoted = [];
		for (const [name, entry] of Object.entries(result)) {
			declared[name] = compileDslLeaf(entry);
			if (source[name]["required"] === true) promoted.push(name);
		}
		return {
			type: "object",
			properties: declared,
			...promoted.length > 0 ? { required: promoted } : {}
		};
	}
	return JSON.stringify(result) === JSON.stringify(value) ? value : result;
}
/**
* Keys that mean "this object is a SCHEMA or a TOOL RECORD", never a property
* map. Issue #98's shape is a map with only property names as keys, so seeing
* any of these means the object is not one.
*/
/**
* Keys whose VALUE only makes sense as a schema keyword. Used together with a
* shape check, never on its own — see `looksLikePropertyMap`.
*
* `type`, `name`, `description`, `title`, `enum`, `const`, `strict` and `items`
* are deliberately NOT listed: a DSH parameter name is unconstrained, so
* `{ type: { type: 'string' } }` is a perfectly ordinary one-parameter map, and
* judging by key names alone made the repair skip exactly those tools (the
* `400` this issue is about then survived). The decision therefore reads the
* VALUE: a schema's `type` is a string, while a parameter called `type` maps to
* an object. The keys kept here are the ones whose value shape overlaps too
* little to tell apart, so they stay disqualifying.
*/
const SCHEMA_CONTAINER_KEYS = /* @__PURE__ */ new Set(["properties", "parameters"]);
/**
* Whether `value` is DSH's shorthand PARAMETER MAP — `{ field: schema, … }` —
* rather than a JSON Schema (issue #98).
*
* This shape can only reach a Trae request through the raw `ctx.tools.register()`
* seam: it validates `output.schema` but not `definition.parameters`, so a plugin
* that passes the DSL map straight through ships it verbatim, while
* `defineTool()` would have compiled it to `{ type: 'object', properties, … }`.
* Trae's DeepSeek backend requires an object root and rejects the whole batch
* otherwise: `400 tools.15.function.parameters must be a JSON Schema of type object`.
*
* An EMPTY object counts as a map here, not as "not a schema": at the parameters
* position `{}` is what a no-argument tool compiles to, and there is no other
* reading of it. (An empty object on its own is a valid unconstrained schema,
* but only at a property position — which is why the caller, not this function,
* decides whether wrapping is even allowed.)
*
* Everything else is judged by VALUE, not by key name: every entry must itself
* look like a schema, and no entry may be a bare string/number/null. A tool
* record (`function: {...}`) and a leaf (`type: 'string'`) both fail that.
*/
function looksLikePropertyMap(source) {
	const names = Object.keys(source);
	if (names.length === 0) return true;
	for (const name of names) if (SCHEMA_CONTAINER_KEYS.has(name)) return false;
	return names.every((name) => isSchemaLike(source[name]));
}
/** A value that could be the right-hand side of a property entry. */
function isSchemaLike(value) {
	if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
	const record = value;
	if (typeof record["type"] === "string") return true;
	return [
		"properties",
		"items",
		"enum",
		"oneOf",
		"anyOf",
		"allOf"
	].some((key) => Object.hasOwn(record, key));
}
/**
* Compile one DSH DSL property schema to the JSON Schema the wire accepts.
*
* Only the one difference that breaks the request is handled: DSH's `type: 'json'`
* means "any JSON value", which JSON Schema spells as a schema with NO `type`.
* Shipping `type: 'json'` verbatim is rejected by the same strict backend that
* rejects a missing object root (`4027 … must be a JSON Schema`), so it has to be
* dropped here — `defineTool()` does the same via `compileValueSchema`.
*
* Everything else is left alone on purpose: this is a seam guard, not a schema
* compiler. Rewriting more would silently change what a tool accepts.
*/
function compileDslLeaf(value) {
	if (typeof value !== "object" || value === null || Array.isArray(value)) return value;
	const record = value;
	if (record["type"] !== "json") return value;
	const { type: _dropped, ...rest } = record;
	return rest;
}
//#endregion
//#region vendor/trae/src/promo.ts
/** Zone used when upstream omits `off_peak.time_zone` (CN accounts). */
const TRAE_PROMO_DEFAULT_TIME_ZONE = "Asia/Shanghai";
function record$1(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value) ? value : void 0;
}
function finite(value) {
	return typeof value === "number" && Number.isFinite(value) ? value : void 0;
}
function percent(value) {
	const parsed = finite(value);
	return parsed !== void 0 && parsed > 0 && parsed < 100 ? parsed : void 0;
}
function ratePair(raw) {
	const entry = record$1(raw);
	if (entry === void 0) return {};
	const beforeRate = finite(entry["before_consumption_rate"]);
	const rate = finite(entry["consumption_rate"]) ?? finite(entry["after_consumption_rate"]);
	const discountPercent = percent(entry["discount"]);
	return {
		...beforeRate === void 0 || beforeRate <= 0 ? {} : { beforeRate },
		...rate === void 0 || rate <= 0 ? {} : { rate },
		...discountPercent === void 0 ? {} : { discountPercent }
	};
}
function windows(raw) {
	const list = Array.isArray(raw) ? raw : [];
	const parsed = [];
	for (const item of list) {
		const entry = record$1(item);
		if (entry === void 0) continue;
		const weekdays = Array.isArray(entry["weekdays"]) ? entry["weekdays"].filter((day) => Number.isInteger(day) && day >= 1 && day <= 7) : [];
		const startMinute = finite(entry["start_minute"]);
		const endMinute = finite(entry["end_minute"]);
		if (weekdays.length === 0 || startMinute === void 0 || endMinute === void 0) continue;
		if (startMinute < 0 || startMinute > 1439 || endMinute < 1 || endMinute > 1440) continue;
		if (startMinute >= endMinute) continue;
		parsed.push({
			weekdays,
			startMinute,
			endMinute
		});
	}
	return parsed;
}
/**
* Parse one `activity_discount` document.
*
* `value` may be the already-parsed object (both call sites hand us the parent
* object) or the raw JSON string; anything without `enable: true` reads as "no
* promotion" rather than as a rule we might later misjudge.
*/
function parseTraeActivityDiscount(value) {
	let source = value;
	if (typeof source === "string") {
		if (source === "") return void 0;
		try {
			source = JSON.parse(source);
		} catch {
			return;
		}
	}
	const raw = record$1(source);
	if (raw === void 0 || raw["enable"] !== true) return void 0;
	const data = record$1(raw["data"]);
	if (data === void 0) return void 0;
	const subKey = typeof raw["subKey"] === "string" && raw["subKey"] !== "" ? raw["subKey"] : void 0;
	const currentRaw = record$1(data["current"]);
	const currentType = typeof currentRaw?.["discount_type"] === "string" ? currentRaw["discount_type"] : void 0;
	const current = currentRaw === void 0 ? void 0 : {
		...ratePair(currentRaw),
		...currentType === void 0 ? {} : { discountType: currentType }
	};
	const memberRaw = data["member"];
	const member = record$1(memberRaw) === void 0 ? void 0 : ratePair(memberRaw);
	const subsidyRaw = data["subsidy"];
	const subsidy = record$1(subsidyRaw) === void 0 ? void 0 : ratePair(subsidyRaw);
	const offPeakRaw = record$1(data["off_peak"]);
	const offPeak = offPeakRaw === void 0 ? void 0 : {
		...ratePair(offPeakRaw),
		...typeof offPeakRaw["time_zone"] === "string" && offPeakRaw["time_zone"] !== "" ? { timeZone: offPeakRaw["time_zone"] } : {},
		windows: windows(offPeakRaw["time_windows"])
	};
	const parsed = {
		...subKey === void 0 ? {} : { subKey },
		...current === void 0 ? {} : { current },
		...member === void 0 ? {} : { member },
		...offPeak === void 0 ? {} : { offPeak },
		...subsidy === void 0 ? {} : { subsidy }
	};
	return parsed.current === void 0 && parsed.member === void 0 && parsed.offPeak === void 0 && parsed.subsidy === void 0 ? void 0 : parsed;
}
const WEEKDAY_INDEX = {
	Mon: 1,
	Tue: 2,
	Wed: 3,
	Thu: 4,
	Fri: 5,
	Sat: 6,
	Sun: 7
};
/** Wall clock in one named zone: ISO weekday (1–7) plus minutes since midnight. */
function zonedClock(now, timeZone) {
	let parts;
	try {
		parts = new Intl.DateTimeFormat("en-US", {
			timeZone,
			weekday: "short",
			hour: "2-digit",
			minute: "2-digit",
			hourCycle: "h23"
		}).formatToParts(now);
	} catch {
		return;
	}
	let isoWeekday;
	let hour;
	let minute;
	for (const part of parts) if (part.type === "weekday") isoWeekday = WEEKDAY_INDEX[part.value];
	else if (part.type === "hour") hour = Number.parseInt(part.value, 10);
	else if (part.type === "minute") minute = Number.parseInt(part.value, 10);
	if (isoWeekday === void 0 || hour === void 0 || minute === void 0) return void 0;
	if (!Number.isFinite(hour) || !Number.isFinite(minute)) return void 0;
	return {
		isoWeekday,
		minutes: hour % 24 * 60 + minute
	};
}
function clockOf(minutes) {
	const hour = Math.floor(minutes / 60);
	const minute = minutes % 60;
	return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}
function runningWindow(discount, now, defaultTimeZone) {
	const offPeak = discount.offPeak;
	if (offPeak === void 0 || offPeak.windows.length === 0) return void 0;
	const declaredZone = offPeak.timeZone ?? defaultTimeZone;
	let usedZone = declaredZone;
	let clock = zonedClock(now, declaredZone);
	if (clock === void 0 && declaredZone !== defaultTimeZone) {
		usedZone = defaultTimeZone;
		clock = zonedClock(now, defaultTimeZone);
	}
	if (clock === void 0) return void 0;
	const match = offPeak.windows.find((window) => window.weekdays.includes(clock.isoWeekday) && clock.minutes >= window.startMinute && clock.minutes < window.endMinute);
	return match === void 0 ? void 0 : {
		...match,
		timeZone: usedZone
	};
}
/** `subKey` is upstream's machine name; it is the only honest source for "限时". */
function kindOf(discount) {
	const key = discount.subKey ?? "";
	if (key.includes("off_peak")) return "offPeak";
	if (key.includes("subsidy")) return "subsidy";
	if (key.includes("limited")) return "limited";
	const type = discount.current?.discountType ?? "";
	if (type.includes("off")) return "offPeak";
	if (type.includes("limited")) return "limited";
	return "subsidy";
}
/** Pay ratio as upstream would phrase it; falls back to the rates it published. */
function discountOf(price) {
	if (price.discountPercent !== void 0) return price.discountPercent;
	if (price.beforeRate === void 0 || price.rate === void 0) return void 0;
	if (price.beforeRate <= 0 || price.rate >= price.beforeRate) return void 0;
	return Math.round(price.rate / price.beforeRate * 100);
}
/**
* The member price, but only when it beats the rate the badge is already showing.
*
* Two rates on the same base are two ways to reach one price: `member` quoting
* 0.06 beside a live 0.06 is not "another 5 折". Comparing the post-discount
* numbers is the only honest test — a branch with no rate cannot be shown to be
* cheaper, so it is not quoted at all.
*/
function cheaperMemberOf(price, discount) {
	const member = discount.member;
	if (member === void 0 || member.rate === void 0) return void 0;
	if (price.rate === void 0 || member.rate >= price.rate) return void 0;
	const discountPercent = discountOf(member);
	if (discountPercent === void 0) return void 0;
	return {
		rate: member.rate,
		discountPercent
	};
}
function badgeOf(kind, price, discount, window) {
	const discountPercent = discountOf(price);
	if (discountPercent === void 0) return void 0;
	const member = cheaperMemberOf(price, discount);
	return {
		kind,
		discountPercent,
		percentOff: 100 - discountPercent,
		...price.beforeRate === void 0 ? {} : { beforeRate: price.beforeRate },
		...price.rate === void 0 ? {} : { rate: price.rate },
		...member === void 0 ? {} : {
			memberDiscountPercent: member.discountPercent,
			memberRate: member.rate
		},
		...window === void 0 ? {} : {
			fromClock: clockOf(window.startMinute),
			untilClock: clockOf(window.endMinute),
			timeZone: window.timeZone
		}
	};
}
/**
* Decide the one badge (if any) a model shows right now.
*
* `now` is injected so the verdict is testable and so the card, which re-renders
* on its own poll, always judges against the current clock. `defaultTimeZone` is
* the account's zone, used only when upstream omits `off_peak.time_zone`.
*/
function selectTraePromoBadge(discount, now, defaultTimeZone = TRAE_PROMO_DEFAULT_TIME_ZONE) {
	if (discount === void 0) return void 0;
	const current = discount.current;
	if (current !== void 0) {
		if ((current.discountType ?? "none") !== "none" && (current.beforeRate === void 0 || current.rate === void 0 || current.rate < current.beforeRate)) {
			const kind = kindOf(discount);
			const badge = badgeOf(kind, current, discount, kind === "offPeak" ? runningWindow(discount, now, defaultTimeZone) : void 0);
			if (badge !== void 0) return badge;
		}
	}
	const window = runningWindow(discount, now, defaultTimeZone);
	if (window !== void 0 && discount.offPeak !== void 0) {
		if ((discount.current?.discountType ?? "none") === "none" || discountOf(discount.offPeak) !== void 0) return badgeOf("offPeak", discount.offPeak, discount, window);
	}
}
//#endregion
//#region vendor/trae/src/reasoning.ts
/**
* The DSH thinking levels this plugin can carry, in ascending order.
*
* `max` is the fifth level Trae's own client advertises — its bundle ships the
* i18n keys `trae-chat-core.model.reasoning_effort.{low,medium,high,extra_high,max}`
* and `ai.model.reasoning_effort.{low,medium,high,xhigh,max}`, and publishes the
* per-model list from a remote config (`AI.agent.model.reasoning_effort_level_by_agent_model_v2`).
* Leaving it out of this list meant a level the vendor could start serving was
* filtered away at PARSE time, before anything downstream could decide (issue
* #60). Listing it does not fabricate the level: `supported` is still built
* only from what the upstream response actually contains, so a model that does
* not advertise `max` never offers it.
*
* `minimal` is kept for the same reason in reverse — it is a DSH level, so the
* type must be able to represent it even though no CN model has advertised it.
*/
const TRAE_REASONING_EFFORTS = [
	"minimal",
	"low",
	"medium",
	"high",
	"xhigh",
	"max"
];
function parseReasoningCapability(value) {
	if (typeof value !== "object" || value === null || Array.isArray(value)) return void 0;
	const record = value;
	const supported = (Array.isArray(record["reasoning_effort_options"]) ? record["reasoning_effort_options"] : []).filter((item) => typeof item === "string" && TRAE_REASONING_EFFORTS.includes(item));
	const rawDefault = record["default_reasoning_effort"];
	const defaultEffort = typeof rawDefault === "string" && supported.includes(rawDefault) ? rawDefault : void 0;
	if (supported.length === 0 && defaultEffort === void 0) return void 0;
	return {
		supported,
		...defaultEffort === void 0 ? {} : { defaultEffort }
	};
}
//#endregion
//#region vendor/trae/src/fetch-error.ts
/**
* Describe a `fetch` rejection for the transport-failure message (issue #107).
*
* Node's `fetch` throws the SAME `TypeError: fetch failed` for every network
* failure — DNS, connection refused, reset, proxy cut — and keeps the real
* reason (`ENOTFOUND` / `ECONNREFUSED` / `ECONNRESET` / …) in `error.cause`.
* `String(error)` alone therefore made all four indistinguishable in the card,
* the pool record, and the issue report. Append ONLY the short cause code:
* the card's reason line has a 72-char limit, so a full cause message would be
* truncated and read worse than no detail at all.
*
* Only one cause level is read: fetch's cause is the Node socket/DNS error;
* below that is the system errno. A cause without a `code` degrades to its
* constructor name (still more information than the bare `fetch failed`).
* The appended `[CODE]` comes AFTER `fetch failed`, so the
* `/transport error:.*fetch failed/iu` discrimination still matches and the
* `transport error` prefix still marks the failure as retryable.
*/
function describeFetchError(error) {
	const text = String(error);
	const cause = error instanceof Error ? error.cause : void 0;
	const code = cause instanceof Error ? cause.code : void 0;
	if (typeof code === "string" && code !== "") return `${text} [${code}]`;
	const name = cause instanceof Error ? cause.constructor.name : void 0;
	return name === void 0 || name === "Error" ? text : `${text} [${name}]`;
}
//#endregion
//#region vendor/trae/src/upstream.ts
/**
* A failure Trae reported INSIDE an already-200 SSE body, once the answer has
* started crossing the loopback boundary.
*
* Issue #85 is why this is a class rather than a plain `Error`. A refusal that
* arrives before any output can still become a real HTTP status, but one that
* arrives after the headers and the first bytes are gone cannot: the only
* remaining channel is the stream itself. The shim therefore has to tell
* "the upstream throttled this request" apart from "the socket died", and it
* gets that from `kind`/`status` here — the message text alone would have made
* it guess.
*
* `traeCode` is Trae's own numeric code (`3004` for the shared-queue rate
* limit), kept separate from `kind` so a log line can name the upstream code
* without the plugin's reading of it.
*/
var TraeStreamFailure = class extends Error {
	kind;
	status;
	traeCode;
	name = "TraeStreamFailure";
	constructor(message, kind, status, traeCode) {
		super(message);
		this.kind = kind;
		this.status = status;
		this.traeCode = traeCode;
	}
};
//#endregion
//#region vendor/trae/src/trae-sse.ts
function finiteNumber(value) {
	return typeof value === "number" && Number.isFinite(value) ? value : void 0;
}
function nonEmptyString(value) {
	return typeof value === "string" && value.length > 0 ? value : void 0;
}
/**
* Parse `event:error`'s `extra` (a JSON string or object) into quota facts.
* Returns undefined when `extra` is absent or carries none of them.
*/
function parseTraeQuotaExtra(extra) {
	if (extra === null || extra === void 0) return void 0;
	let value = extra;
	if (typeof extra === "string") {
		const text = extra.trim();
		if (text.length === 0) return void 0;
		try {
			value = JSON.parse(text);
		} catch {
			return;
		}
	}
	if (value === null || typeof value !== "object") return void 0;
	const o = value;
	const snapshot = {};
	const quota = finiteNumber(o["quota"]);
	const used = finiteNumber(o["used"]);
	const dimension = nonEmptyString(o["dimension"]);
	const next = finiteNumber(o["next_flash"]);
	if (quota !== void 0) snapshot.quota = quota;
	if (used !== void 0) snapshot.used = used;
	if (dimension !== void 0) snapshot.dimension = dimension;
	if (next !== void 0) snapshot.resetsAtMs = next;
	return Object.keys(snapshot).length > 0 ? snapshot : void 0;
}
/**
* TRAE reports some refusals (notably code 4031) with an empty `message` and
* the real facts inside `extra` (a JSON string carrying quota/used/dimension/
* next_flash). Without this, the error surfaces as a bare
* "TRAE upstream error: TRAE upstream error".
*/
function describeTraeError(extra) {
	if (extra === null || extra === void 0) return void 0;
	const snapshot = parseTraeQuotaExtra(extra);
	if (snapshot !== void 0 && (snapshot.quota !== void 0 || snapshot.used !== void 0)) {
		const parts = [];
		parts.push(`${snapshot.dimension ?? "quota"} quota exhausted (used ${snapshot.used ?? "?"}/${snapshot.quota ?? "?"})`);
		if (snapshot.resetsAtMs !== void 0) parts.push(`resets at ${new Date(snapshot.resetsAtMs).toISOString()}`);
		return parts.join(", ");
	}
	if (typeof extra === "string") {
		const text = extra.trim();
		return text.length > 0 ? text.slice(0, 240) : void 0;
	}
	try {
		const text = JSON.stringify(extra);
		return text !== void 0 ? text.slice(0, 240) : void 0;
	} catch {
		return;
	}
}
/**
* Map TRAE's token_usage frame onto the OpenAI usage shape. Returns undefined
* when the frame carries no token counts.
*/
function traeUsageToOpenAi(raw) {
	if (raw === null || typeof raw !== "object") return void 0;
	const usage = raw;
	const prompt = finiteNumber(usage["prompt_tokens"]) ?? finiteNumber(usage["input_tokens"]);
	const completion = finiteNumber(usage["completion_tokens"]) ?? finiteNumber(usage["output_tokens"]);
	if (prompt === void 0 && completion === void 0) return void 0;
	const total = finiteNumber(usage["total_tokens"]) ?? (prompt ?? 0) + (completion ?? 0);
	const cached = finiteNumber(usage["cache_read_input_tokens"]) ?? finiteNumber(usage["cached_tokens"]);
	const reasoning = finiteNumber(usage["reasoning_tokens"]);
	const out = {};
	if (prompt !== void 0) out["prompt_tokens"] = prompt;
	if (completion !== void 0) out["completion_tokens"] = completion;
	out["total_tokens"] = total;
	if (cached !== void 0) out["prompt_tokens_details"] = { cached_tokens: cached };
	if (reasoning !== void 0) out["completion_tokens_details"] = { reasoning_tokens: reasoning };
	return out;
}
var TraeToOpenAiTranslator = class {
	id;
	model;
	now;
	onCall;
	onQuota;
	sentToolIds = /* @__PURE__ */ new Set();
	buffer = "";
	started = false;
	accepted = false;
	finished = false;
	errored;
	sawToolCall = false;
	constructor(options) {
		this.id = options.id;
		this.model = options.model;
		this.now = options.now ?? (() => Math.floor(Date.now() / 1e3));
		this.onCall = options.onCall;
		this.onQuota = options.onQuota;
	}
	/** True once a terminal `done` frame has been emitted. */
	get isFinished() {
		return this.finished;
	}
	/**
	* Feed raw text. Returns the complete payloads (without the `data: ` prefix
	* or trailing blank line) to forward to the client, in order.
	*/
	push(text) {
		this.buffer += text;
		const out = [];
		for (;;) {
			const match = /\r?\n\r?\n/.exec(this.buffer);
			if (match === null) break;
			const frame = this.buffer.slice(0, match.index);
			this.buffer = this.buffer.slice(match.index + match[0].length);
			this.translateFrame(frame, out);
		}
		return out;
	}
	/**
	* Signal end of input. If the upstream ended cleanly on a `done` frame,
	* returns the remaining payloads including `[DONE]`. If the stream ended
	* without a terminal event, throws a TraeStreamFailure so the shim can write
	* an in-stream error instead of a silent truncation.
	*/
	finish() {
		const out = [];
		if (this.buffer.trim().length > 0) this.translateFrame(this.buffer.trim(), out);
		this.buffer = "";
		if (this.errored !== void 0) throw this.errored;
		if (!this.finished) throw new TraeStreamFailure("upstream stream ended before a completion event; this turn may be incomplete", "server", 500, void 0);
		out.push("[DONE]");
		return out;
	}
	translateFrame(frame, out) {
		let event = "message";
		const dataLines = [];
		for (const line of frame.split(/\r?\n/)) if (line.startsWith("event:")) event = line.slice(6).trim();
		else if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
		if (dataLines.length === 0) return;
		const dataText = dataLines.join("\n");
		if (dataText === "[DONE]") {
			this.finished = true;
			return;
		}
		let data;
		try {
			data = JSON.parse(dataText);
		} catch {
			return;
		}
		if (event !== "error" && !this.accepted) {
			this.accepted = true;
			this.onCall?.();
		}
		if (data !== null && typeof data === "object" && Array.isArray(data["choices"])) {
			if (event !== "output") {
				out.push(dataText);
				return;
			}
		}
		switch (event) {
			case "output":
				this.handleOutput(data, out);
				return;
			case "token_usage": {
				const usage = traeUsageToOpenAi(data);
				if (usage !== void 0) out.push(this.emit({}, void 0, usage));
				return;
			}
			case "done": {
				if (this.finished) return;
				const reason = nonEmptyString((data ?? {})["finish_reason"]);
				const finishReason = this.sawToolCall || reason === "tool_calls" ? "tool_calls" : reason ?? "stop";
				this.finished = true;
				out.push(this.emit({}, finishReason, void 0));
				return;
			}
			case "error": {
				const record = data ?? {};
				const code = finiteNumber(record["code"]);
				const snapshot = parseTraeQuotaExtra(record["extra"]);
				if (snapshot !== void 0) this.onQuota?.(snapshot);
				const detail = [nonEmptyString(record["message"]) ?? describeTraeError(record["extra"]), code !== void 0 ? `code ${code}` : void 0].filter((part) => part !== void 0 && part.length > 0).join(" ");
				this.errored = new TraeStreamFailure(`TRAE upstream error: ${detail.length > 0 ? detail : "unknown upstream error"}`, "client", 400, code);
				throw this.errored;
			}
			default: return;
		}
	}
	handleOutput(data, out) {
		const record = data ?? {};
		const delta = {};
		const reasoning = nonEmptyString(record["reasoning_content"]);
		if (reasoning !== void 0) delta["reasoning_content"] = reasoning;
		const content = nonEmptyString(record["response"]);
		if (content !== void 0) delta["content"] = content;
		const toolCalls = Array.isArray(record["tool_calls"]) ? record["tool_calls"] : [];
		if (toolCalls.length > 0) {
			const deltas = [];
			for (const raw of toolCalls) {
				if (raw === null || typeof raw !== "object") continue;
				const tool = raw;
				const index = finiteNumber(tool["index"]) ?? 0;
				const fn = tool["function_call"] !== null && typeof tool["function_call"] === "object" ? tool["function_call"] : {};
				const id = nonEmptyString(tool["id"]);
				const name = nonEmptyString(fn["name"]);
				const args = nonEmptyString(fn["arguments"]);
				if (id === void 0 && name === void 0 && args === void 0) continue;
				const entry = {
					index,
					type: "function",
					function: {}
				};
				const f = entry["function"];
				if (id !== void 0 && !this.sentToolIds.has(index)) {
					entry["id"] = id;
					this.sentToolIds.add(index);
				}
				if (name !== void 0) f["name"] = name;
				f["arguments"] = args ?? "";
				deltas.push(entry);
				this.sawToolCall = true;
			}
			if (deltas.length > 0) delta["tool_calls"] = deltas;
		}
		if (Object.keys(delta).length === 0) return;
		out.push(this.emit(delta, void 0, void 0));
	}
	emit(delta, finishReason, usage) {
		const withRole = this.started ? delta : {
			role: "assistant",
			...delta
		};
		this.started = true;
		const chunk = {
			id: this.id,
			object: "chat.completion.chunk",
			created: this.now(),
			model: this.model,
			choices: [{
				index: 0,
				delta: withRole,
				finish_reason: finishReason ?? null
			}]
		};
		if (usage !== void 0) chunk["usage"] = usage;
		return JSON.stringify(chunk);
	}
};
/** Wrap a Web ReadableStream body of TRAE frames into OpenAI SSE chunks. */
function translateTraeStreamToOpenAi(body, options) {
	const encoder = new TextEncoder();
	const decoder = new TextDecoder();
	const translator = new TraeToOpenAiTranslator(options);
	const reader = body.getReader();
	return new ReadableStream({
		async pull(controller) {
			for (;;) {
				const { done, value } = await reader.read();
				if (done) {
					const payloads = translator.finish();
					for (const payload of payloads) controller.enqueue(encoder.encode(`data: ${payload}\n\n`));
					controller.close();
					return;
				}
				const payloads = translator.push(decoder.decode(value, { stream: true }));
				if (payloads.length > 0) {
					for (const payload of payloads) controller.enqueue(encoder.encode(`data: ${payload}\n\n`));
					return;
				}
			}
		},
		cancel(reason) {
			return reader.cancel(reason);
		}
	});
}
//#endregion
//#region vendor/trae/src/solo.ts
/**
* `llm_utils_chat` functions to union per region, in priority order.
*
* Trae spreads its callable roster across several SOLO-mode functions, and a
* model is only usable through the one that lists it: `glm-5.3` is absent from
* `solo_work_lite` but present in `solo_work_remote` (verified 2026-09-15 —
* calling it through the former answers `4001 param is invalid`, through the
* latter streams normally). Rather than betting on a single function, the
* directory unions them; the first function to provide a config wins, so the
* order below decides which wire name AND which function a model is called with.
*
* THIS LIST IS NOT "directory functions" — it is the set of functions
* `llm_utils_chat` actually accepts, because ownership here is what the chat
* call replays. `solo_agent` is deliberately ABSENT (measured 2026-10-01 on a
* live SG credential, issue #19): it is a Remote-agent roster function, not a
* chat function. Every model sent with `function: "solo_agent"` — `gpt-5.4`,
* `gpt-5.6-sol`, `gpt-6-astra`, `glm-5.2`, `kimi-k2.7-code` — answered
* `event:error {"code":4011}`, while the same model with the same body answered
* normally under `solo_work_remote` / `solo_work_lite` / `solo_agent_remote`.
* Issue #33 corrected the reading of that code: `4011` is Trae's rate limit on
* the route that was asked (its own text says so, and issue #33's reporter hit
* it on the CORRECT function), and the "this route does not serve that model"
* condition is `4001` — measured on all 22 functions of a live CN credential.
* The conclusion for this list is unchanged either way: a route that refuses
* chat is not a chat route, so `solo_agent` stays out.
*
* Note `get_detail_param` DOES answer `solo_agent` with a 43-entry list, so
* asking it looks helpful while making 8 of the 10 exposed ai-region models
* uncallable: it won precedence and stamped its own name onto configs it
* cannot serve. `solo_agent_remote` is the chat-callable half of that roster
* (it answers `minimax-m3`, `gemini-3.1-pro`, … that no `solo_work_*` lists)
* and therefore takes the last slot — after the two IDE functions that serve
* their shared configs without the Remote plan gate.
*
* `chat_v3` is the widest chat roster of all (measured 2026-10-01 on live
* credentials, issue #19 follow-up): its `get_detail_param` answers 40
* config_names on `ai` — more than any other function except `solo_agent` (43,
* which cannot serve chat). It lists models NO other chat function names, and
* it is joined LAST so it only fills gaps: a config two functions list keeps
* the earlier function, so no precedence is disturbed. The ai models it unlocks
* were each verified callable end-to-end through the plugin's own
* `prepareSoloBody` envelope:
*
*   ai (+6): kimi-k2.7-code, deepseek-v4-flash-0731, deepseek-v3.2,
*            gemini-3-flash-premium, gemini_2.5_flash_premium, Dola-Seed-2.0-Code
*
* CN joins `chat_v3` and `solo_coder` too (2026-10-02). Both are callable there
* — verified per model through `prepareSoloBody`, calling each model under a
* function whose roster names it: `glm-5` / `glm-5.1` / `qwen-3.5` and
* `deepseek-v4-pro` / `deepseek-v4-flash` under `solo_coder`, and
* `doubao-seed-2.0-code` under `solo_coder` / `solo_work_remote` /
* `solo_work_lite`. An earlier note here claimed those three answered `4001`
* "under every function" — that was a measurement error, not an upstream
* refusal: the probe had called them by display id while the chat endpoint needs
* the config_name its owning function returned.
*
* This also corrects an older note that `Doubao-Seed-Code` "has no config_name
* and must stay hidden" (docs/MODEL_MANAGEMENT_DESIGN.md): it does have one,
* under `chat_v3`.
*
* A model in NO chat function's roster is still left to the merge: it ships
* with no wire target and its call fails with a readable upstream message
* rather than being hidden (see mergeTraeModelSources).
*
* The list itself lives in {@link TRAE_CHANNEL_PRIORITY} (`model-order.ts`) and
* is aliased here, not copied: the card groups its rows by these same names in
* this same order.
*/
const TRAE_DIRECTORY_FUNCTIONS = TRAE_CHANNEL_PRIORITY;
const TRAE_SOLO_CHAT_PATH = "/api/agent/v3/llm_utils_chat";
const TRAE_SOLO_MODELS_PATH = "/api/ide/v1/get_detail_param";
function classify(status) {
	if (status === 401 || status === 403) return "authentication";
	if (status === 402) return "hard_credit";
	if (status === 429) return "soft_rate";
	if (status === 404) return "not_found";
	if (status >= 500) return "server";
	return "client";
}
function finitePositive$1(value) {
	return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : void 0;
}
/** Non-chat directory groups whose models are served by the agent chat function. */
const SOLO_AGENT_FUNCTION_ALIASES = {
	solo_agent: "solo_agent_remote",
	solo_agent_lite: "solo_agent_remote"
};
const TRAE_CHAT_FUNCTIONS = /* @__PURE__ */ new Set([
	"solo_work_remote",
	"solo_work_lite",
	"solo_agent_remote",
	"chat_v3",
	"solo_coder"
]);
/**
* Models whose `llm_utils_chat` request must OMIT `config_name`.
*
* Measured 2026-12-18 in trae2api-hub issue #35 / PR #36: sending
* `config_name: "deepseek-v4.1-flash-1214"` answers code 4001
* "We're sorry, the param is invalid. Please try with a valid param.",
* while the same body without `config_name` answers HTTP 200 (routed through
* `solo_agent_remote`). Its sibling models still expect `config_name`, so this
* is a model-specific exception, not a general omission rule.
*/
const TRAE_OMIT_CONFIG_NAME_IDS = /* @__PURE__ */ new Set(["deepseek-v4.1-flash-1214"]);
const TRAE_OMIT_CONFIG_NAME_NAMES = /* @__PURE__ */ new Set(["deepseek-v4.1-flash-1214"]);
/**
* Resolve a catalog row to the wire fields the chat request must carry.
*
* The DSH shim receives a raw OpenAI-shaped body whose `model` is the catalog
* row id. `llm_utils_chat` instead needs (a) the `config_name`/`model` id the
* owning directory function published and (b) that owning `function`; asking
* the default `solo_work_lite` answers 4001 for models listed only under other
* channels (`solo_agent_remote` / `solo_work_remote`). Directory group
* `solo_agent` / `solo_agent_lite` are not chat functions themselves — their
* models answer through `solo_agent_remote` (vendor issue #19, trae2api-hub
* PR #10).
*/
function traeWireTarget(requestedModel, row) {
	const wireModel = row?.wireConfigName?.trim();
	const model = wireModel !== void 0 && wireModel !== "" ? wireModel : requestedModel;
	const identity = model.trim().toLowerCase();
	const nameKey = row?.name?.trim().toLowerCase() ?? "";
	const omitConfigName = TRAE_OMIT_CONFIG_NAME_IDS.has(identity) || TRAE_OMIT_CONFIG_NAME_NAMES.has(nameKey);
	const directoryFunction = row?.wireFunction?.trim();
	const alias = directoryFunction === void 0 || directoryFunction === "" ? void 0 : SOLO_AGENT_FUNCTION_ALIASES[directoryFunction] ?? directoryFunction;
	const functionName = omitConfigName && TRAE_OMIT_CONFIG_NAME_IDS.has(identity) ? "solo_agent_remote" : alias !== void 0 && TRAE_CHAT_FUNCTIONS.has(alias) ? alias : void 0;
	return {
		model,
		...functionName === void 0 ? {} : { function: functionName },
		omitConfigName
	};
}
function prepareSoloBody(source, defaultModel = "glm-5.2", functionName) {
	const input = JSON.parse(source);
	const model = typeof input["model"] === "string" && input["model"].trim() !== "" ? input["model"].trim() : defaultModel;
	const configName = typeof input["config_name"] === "string" && input["config_name"].trim() !== "" ? input["config_name"].trim() : model;
	const omitConfigName = input["omit_config_name"] === true;
	const body = {
		...Array.isArray(input["messages"]) ? { messages: input["messages"] } : {},
		model,
		...omitConfigName ? {} : { config_name: configName },
		function: typeof input["function"] === "string" && input["function"] !== "" ? input["function"] : functionName ?? "solo_work_lite",
		stream: true,
		session_id: typeof input["session_id"] === "string" && input["session_id"].trim() !== "" ? input["session_id"] : randomUUID(),
		...Array.isArray(input["tools"]) ? { tools: input["tools"] } : {},
		...typeof input["reasoning_effort"] === "string" ? { reasoning_effort: input["reasoning_effort"] } : {}
	};
	if (Array.isArray(body["messages"])) for (const raw of body["messages"]) {
		if (typeof raw !== "object" || raw === null) continue;
		const message = raw;
		if (message["role"] === "developer") message["role"] = "system";
		if (typeof message["content"] === "string") message["content"] = [{
			type: "text",
			text: message["content"]
		}];
		if (message["role"] === "assistant" && Array.isArray(message["tool_calls"])) for (const rawCall of message["tool_calls"]) {
			if (typeof rawCall !== "object" || rawCall === null) continue;
			const call = rawCall;
			if (typeof call["function"] === "object" && call["function"] !== null) {
				call["function_call"] = call["function"];
				delete call["function"];
			}
		}
		if (message["role"] === "tool") {
			message["role"] = "tool";
			if (typeof message["tool_call_id"] !== "string" || message["tool_call_id"] === "") throw new Error("Trae SOLO tool message requires tool_call_id");
		}
	}
	if (Array.isArray(body["tools"])) for (const raw of body["tools"]) {
		if (typeof raw !== "object" || raw === null) continue;
		const fn = raw["function"];
		if (typeof fn !== "object" || fn === null) continue;
		const record = fn;
		if (typeof record["parameters"] === "object" && record["parameters"] !== null) record["parameters"] = JSON.stringify(normalizeTraeToolSchema(record["parameters"]));
	}
	return JSON.stringify(body);
}
/**
* Parse this row's `display_contact_config` document.
*
* It is a *string* holding a second JSON document, and three different readers
* (the credit multiplier, the promotion rule, and whatever upstream adds next)
* need it — so it is decoded once here rather than three times.
*/
function wireContactConfig(config) {
	const raw = config["display_contact_config"];
	if (typeof raw !== "string" || raw === "") return void 0;
	let parsed;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return;
	}
	if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return void 0;
	return parsed;
}
/** The promotion rule from `display_contact_config`, when the row carries one. */
function wireActivityDiscount(config) {
	return parseTraeActivityDiscount(wireContactConfig(config)?.["activity_discount"]);
}
/**
* Read the effective credit multiplier from a `get_detail_param` row.
*
* The rate the Trae IDE renders lives in `display_contact_config` — a *string*
* holding a second JSON document — and its `consumption_rate.data.rate` is
* already the post-discount value (verified 2026-09-13, commit 1.4.2: the
* Remote directory reports the undiscounted figure, e.g. `0.8`, while the IDE
* and this field both say `0.08` under a 限时 1 折 promotion — up to a 10x
* difference). The wire figure therefore wins over the Remote one during the
* merge; this parser is what feeds it.
*
* The international (ai) gateway serves no `consumption_rate` anywhere (its
* subscription models carry only `features.cost` tags), so rows without the
* field keep their bare name — parsed-but-absent, never fabricated.
*/
function wireCreditMultiplier(config) {
	const parsed = wireContactConfig(config);
	if (parsed === void 0) return void 0;
	const consumption = parsed["consumption_rate"];
	if (typeof consumption !== "object" || consumption === null) return void 0;
	const entry = consumption;
	if (entry["enable"] !== true) return void 0;
	const data = entry["data"];
	if (typeof data !== "object" || data === null) return void 0;
	return finitePositive$1(data["rate"]);
}
/**
* Thrown by {@link TraeSoloUpstreamClient.fetchModels} when every requested
* directory function answered HTTP 200 but with an EMPTY `config_info_list`
* (no rows at all), so the aggregate roster is empty. This is issue #39's root
* signal: the upstream has published NO SOLO function config for this account /
* route. It is a server-side, usually transient gap — the reporter's roster
* returned empty and later self-resolved with rows per function — NOT a local
* credential, plugin or account fault, and not something to re-login for. The
* caller can catch this type to tell "the upstream published no config" apart
* from "all directory functions errored" (which surfaces as a generic failure).
*/
var TraeEmptySoloDirectory = class extends Error {
	name = "TraeEmptySoloDirectory";
	constructor() {
		super("Trae’s server returned NO SOLO function config (an empty directory for every requested function) — an upstream-side gap that usually clears on its own; retry later instead of re-checking credentials or the plugin");
	}
};
var TraeSoloUpstreamClient = class {
	options;
	fetchImpl;
	constructor(options) {
		this.options = options;
		this.fetchImpl = options.fetchImpl ?? fetch;
	}
	/**
	* Read the callable roster for this credential's region.
	*
	* Every function in {@link TRAE_DIRECTORY_FUNCTIONS} is asked, in order, and
	* their answers are unioned: the first function to list a `config_name` owns
	* it. Trae splits its roster across SOLO modes, and a model is only callable
	* through the function that lists it (glm-5.3 exists solely under
	* `solo_work_remote` on the CN gateway). Asking one function therefore
	* silently hides models that the other one serves. The remote directory
	* remains the merge skeleton, so agent-internal entries (search_agent_*,
	* paygo variants) never surface even though they appear here.
	*/
	async fetchModels(signal) {
		const [credential, identity] = await Promise.all([this.options.credential(), this.options.identity()]);
		const region = assertSupportedRegion(regionOfCredential(credential));
		const base = this.options.baseUrl ?? this.chatBaseOf(credential);
		const headers = {
			...buildTraeCnHeaders(credential, identity),
			Accept: "application/json"
		};
		const byId = /* @__PURE__ */ new Map();
		const failures = [];
		for (const directoryFunction of TRAE_DIRECTORY_FUNCTIONS[region]) {
			let list;
			try {
				const response = await this.fetchImpl(traeEndpoint(base, TRAE_SOLO_MODELS_PATH), {
					method: "POST",
					headers,
					body: JSON.stringify({
						function: directoryFunction,
						config_names: null,
						need_prompt: false,
						current_config_info: null,
						poly_prompt: true,
						mode_type: null,
						agent_type: null
					}),
					signal: signal ?? AbortSignal.timeout(3e4)
				});
				if (!response.ok) throw new Error(`HTTP ${response.status}`);
				const document = await response.json();
				list = Array.isArray(document["config_info_list"]) ? document["config_info_list"] : [];
			} catch (error) {
				failures.push(`${directoryFunction}: ${String(error).slice(0, 80)}`);
				continue;
			}
			this.collectModels(list, directoryFunction, byId);
		}
		const models = [...byId.values()];
		if (models.length === 0) {
			if (failures.length === 0) throw new TraeEmptySoloDirectory();
			throw new Error(`Trae SOLO models response contained no models (${failures.join("; ")})`);
		}
		return models;
	}
	/** Merge one function's config list into the shared catalogue (first wins). */
	collectModels(list, directoryFunction, byId) {
		for (const raw of list) {
			if (typeof raw !== "object" || raw === null) continue;
			const config = raw;
			const id = typeof config["config_name"] === "string" ? config["config_name"] : "";
			if (id === "") continue;
			const display = typeof config["display_config"] === "object" && config["display_config"] !== null ? config["display_config"] : {};
			const details = Array.isArray(config["model_detail_list"]) ? config["model_detail_list"] : [];
			const detail = typeof details[0] === "object" && details[0] !== null ? details[0] : {};
			const rawName = typeof display["display_name"] === "string" ? display["display_name"] : "";
			const contextTokens = typeof config["context_window_tokens"] === "object" && config["context_window_tokens"] !== null ? config["context_window_tokens"] : {};
			const promptMaxTokens = finitePositive$1(detail["prompt_max_tokens"]);
			const devTokens = finitePositive$1(contextTokens["dev"]);
			const contextWindow = promptMaxTokens ?? devTokens;
			const maxTokens = finitePositive$1(detail["max_tokens"]);
			const reasoning = parseReasoningCapability({
				...config,
				...detail
			});
			const creditMultiplier = wireCreditMultiplier(config);
			const activityDiscount = wireActivityDiscount(config);
			const usage = typeof config["usage"] === "string" && config["usage"] !== "" ? config["usage"] : void 0;
			const configSource = typeof config["config_source"] === "number" && Number.isFinite(config["config_source"]) ? config["config_source"] : void 0;
			const existing = byId.get(id);
			if (existing !== void 0) {
				if (existing.name === id && rawName !== "" && rawName !== "-") existing.name = rawName;
				continue;
			}
			byId.set(id, {
				id,
				name: rawName !== "" && rawName !== "-" ? rawName : id,
				...contextWindow === void 0 ? {} : { contextWindow },
				...maxTokens === void 0 ? {} : { maxTokens },
				...reasoning === void 0 ? {} : { reasoning },
				...creditMultiplier === void 0 ? {} : { creditMultiplier },
				...activityDiscount === void 0 ? {} : { activityDiscount },
				...usage === void 0 ? {} : { usage },
				...configSource === void 0 ? {} : { configSource },
				function: directoryFunction
			});
		}
	}
	async chatStream(bodyJson, signal, functionName) {
		let prepared;
		try {
			prepared = prepareSoloBody(bodyJson, void 0, functionName);
		} catch {
			return {
				ok: false,
				status: 400,
				kind: "client",
				message: "invalid JSON request"
			};
		}
		const [credential, identity] = await Promise.all([this.options.credential(), this.options.identity()]);
		const headers = buildTraeCnHeaders(credential, identity);
		let base;
		try {
			assertSupportedRegion(regionOfCredential(credential));
			base = this.options.baseUrl ?? this.chatBaseOf(credential);
		} catch (error) {
			return {
				ok: false,
				status: 503,
				kind: "unconfigured",
				message: error instanceof Error ? error.message : String(error)
			};
		}
		if (this.options.route === "enterprise") try {
			const parsed = JSON.parse(prepared);
			if (parsed["session_id"] === void 0) parsed["session_id"] = randomUUID();
			prepared = JSON.stringify(parsed);
		} catch {
			return {
				ok: false,
				status: 400,
				kind: "client",
				message: "invalid JSON request"
			};
		}
		let response;
		try {
			response = await this.fetchImpl(traeEndpoint(base, TRAE_SOLO_CHAT_PATH), {
				method: "POST",
				headers,
				body: prepared,
				signal: signal ?? AbortSignal.timeout(12e4)
			});
		} catch (error) {
			return {
				ok: false,
				status: 0,
				kind: "server",
				message: `transport error: ${describeFetchError(error)}`
			};
		}
		if (response.ok) {
			/**
			* TRAE's `llm_utils_chat` answers HTTP 200 with its OWN SSE dialect
			* (`event: metadata` / `output` / `token_usage` / `done` / `error`), not
			* OpenAI `choices[0].delta` chunks. Forwarding that stream verbatim is
			* what produced `upstream stream ended before a completion event`
			* (the OpenAI reader below the shim never sees `finish_reason` or
			* `[DONE]`), so the body is translated to OpenAI SSE here, before it
			* crosses the loopback boundary.
			*
			* The enterprise gateway reports a refusal as HTTP 200 whose first SSE
			* frame is `event:error`; the translator turns that into a stream
			* failure in the same pass.
			*/
			const model = requestedWireModel(prepared);
			const { onCall, onQuota } = this.options;
			return {
				ok: true,
				response: translatedTraeResponse(response, model, {
					...onCall === void 0 ? {} : { onCall: () => onCall(credential) },
					...onQuota === void 0 ? {} : { onQuota: (snapshot) => onQuota(credential, snapshot) }
				})
			};
		}
		const text = (await response.text()).slice(0, 1024);
		this.options.log?.("dsh-connect-trae: llm_utils_chat rejected", {
			status: response.status,
			model: JSON.parse(prepared)["model"],
			configName: JSON.parse(prepared)["config_name"],
			reasoningEffort: JSON.parse(prepared)["reasoning_effort"],
			body: text
		});
		return {
			ok: false,
			status: response.status,
			kind: classify(response.status),
			message: text || `Trae SOLO returned HTTP ${response.status}`
		};
	}
	/** Chat gateway for this client's pinned route. */
	chatBaseOf(credential) {
		if (this.options.route === "enterprise") return TRAE_ENTERPRISE_HOST;
		return REGION_GATEWAYS[assertSupportedRegion(regionOfCredential(credential))].chat;
	}
};
/** The wire `model` of an already-prepared body, for echoing in chunks. */
function requestedWireModel(prepared) {
	try {
		const model = JSON.parse(prepared)["model"];
		return typeof model === "string" ? model : "trae";
	} catch {
		return "trae";
	}
}
/**
* Wrap a TRAE 200 response so its TRAE-dialect SSE body is re-emitted as
* OpenAI `chat.completion.chunk` frames ending in `finish_reason` + `[DONE]`.
*
* A stream that ends without a `done` frame makes the translator throw
* `TraeStreamFailure` from the body's `pull`, which the shim turns into an
* in-band OpenAI error (and reports to the account pool).
*/
function translatedTraeResponse(response, model, hooks = {}) {
	const body = response.body;
	if (body === null) return response;
	const translated = translateTraeStreamToOpenAi(body, {
		id: `chatcmpl-${randomUUID()}`,
		model,
		...hooks
	});
	return new Response(translated, {
		status: response.status,
		statusText: response.statusText,
		headers: response.headers
	});
}
//#endregion
//#region vendor/trae/src/model-metadata.ts
function finitePositive(value) {
	return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : void 0;
}
function record(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value) ? value : void 0;
}
function parseFeatures(value) {
	if (typeof value !== "string" || value === "") return void 0;
	try {
		return record(JSON.parse(value));
	} catch {
		return;
	}
}
/**
* Trae's wire effort name -> the DSH thinking level.
*
* The FORWARD half of the mapping; `WIRE_EFFORT_MAP` in `catalog.ts` is its
* exact inverse. Both halves must name the same levels, or a level survives one
* direction and vanishes in the other.
*
* `medium` and `max` are here because Trae's own client advertises them
* (`reasoning_effort.{low,medium,high,extra_high,max}` in its i18n bundle) and
* publishes the per-model list remotely — so the day upstream starts sending
* either, the parser must not filter it away before anything can use it (issue
* #60). Measured 2026-10-25 on a live CN credential, the published options were
* only `light / high / extra_high`; these entries are therefore inert today and
* ready tomorrow, not a claim that the levels are served now.
*
* An unknown name is deliberately ABSENT rather than defaulted: `parse` drops
* it, and the reverse map drops it too, so an unrecognised level can never be
* reported to the user or sent upstream under a name the vendor never said.
*/
const EFFORT_MAP = {
	light: "low",
	medium: "medium",
	high: "high",
	extra_high: "xhigh",
	max: "max"
};
/**
* Parse only capabilities explicitly advertised by Trae's remote model API.
*
* @param groupFunction The `data.list[].function` of the group this raw row
* was read from; attached verbatim so downstream can replay the model's own
* function instead of the `llm_utils_chat` default (see
* {@link TraeDiscoveredModel.function}).
*/
function parseTraeRemoteModel(value, groupFunction) {
	const raw = record(value);
	if (raw === void 0 || typeof raw.name !== "string" || raw.name === "") return void 0;
	const context = record(raw.context_window_tokens);
	const dev = finitePositive(context?.["dev"]);
	const max = raw.max_mode === true ? finitePositive(context?.["max"]) : void 0;
	const features = parseFeatures(raw.features);
	const consumption = record(features?.["consumption_rate"]);
	const consumptionData = record(consumption?.["data"]);
	const creditMultiplier = consumption?.["enable"] === true ? finitePositive(consumptionData?.["rate"]) : void 0;
	const reasoningSupported = record(features?.["reasoning"])?.["enable"] === true;
	const activityDiscount = parseTraeActivityDiscount(features?.["activity_discount"]);
	const reasoningConfig = record(raw.reasoning_effort_config);
	const supported = (Array.isArray(reasoningConfig?.["options"]) ? reasoningConfig["options"] : []).flatMap((option) => {
		if (typeof option !== "string") return [];
		const effort = EFFORT_MAP[option];
		return effort === void 0 ? [] : [effort];
	});
	const rawDefault = reasoningConfig?.["default_level"];
	const mappedDefault = typeof rawDefault === "string" ? EFFORT_MAP[rawDefault] : void 0;
	const defaultEffort = mappedDefault !== void 0 && supported.includes(mappedDefault) ? mappedDefault : void 0;
	return {
		id: raw.name,
		name: typeof raw.display_name === "string" && raw.display_name !== "" ? raw.display_name : raw.name,
		multimodal: raw.multimodal === true,
		...dev === void 0 ? {} : { contextWindow: dev },
		...max === void 0 ? {} : { maxContextWindow: max },
		...creditMultiplier === void 0 ? {} : { creditMultiplier },
		...activityDiscount === void 0 ? {} : { activityDiscount },
		reasoningSupported,
		...supported.length === 0 ? {} : { reasoning: {
			supported,
			...defaultEffort === void 0 ? {} : { defaultEffort }
		} },
		...groupFunction === void 0 || groupFunction === "" ? {} : { function: groupFunction }
	};
}
//#endregion
//#region vendor/trae/src/solo-remote.ts
/**
* Remote-directory functions to ask for, per region.
*
* The remote `/models` answer is **grouped by function** and the groups are not
* interchangeable (measured 2026-10-01, issue #19):
*
* ```
* solo_agent        : 19 models   ← superset; also the ONLY source of
*                                   gpt-6-astra / gpt-5.6-sol|terra|luna /
*                                   glm-5.2 / gpt-5.5 / Seed-2.1-Turbo
* solo_agent_remote : 10 models   ← what this client used to read, and all it
*                                   read: the preferred group only
* ```
*
* `solo_agent` ⊇ `solo_agent_remote`, so reading just the latter hid nine
* models that the Trae IDE does show — exactly what the reporter saw. Both
* groups are therefore requested, and every returned group is unioned.
*
* Asking for a function the gateway does not serve is harmless: unknown names
* are ignored rather than rejected (`solo_work_remote` returns no group on
* `ai`, and the request still answers HTTP 200).
*
* `chat_v3` was added on 2026-10-01 (issue #19 follow-up) because it carries
* three ai-region models that appear in NO other group — `deepseek-v3.2`,
* `gemini-3-flash-premium`, `gemini_2.5_flash_premium` — and those three are
* callable through it (see TRAE_DIRECTORY_FUNCTIONS in solo.ts).
*
* Both regions now ask the SAME group list (2026-10-02). CN previously asked
* only `solo_agent_remote` + `solo_work_remote`, which left its `solo_coder`
* group (12 models) unread — the same shape of miss as the ai one. Every group
* below was measured to exist on both gateways; a region that does not serve a
* name simply returns no group for it, which the union tolerates. Reading costs
* one query and the merge no longer discards rows for lacking a wire match (see
* mergeTraeModelSources), so an unread group is a model silently missing from
* the user's own list — the failure this list exists to prevent.
*
* `builder_v3` is included for the same reason even though neither region's
* current wire lists name it: its rows are real directory entries, and whether
* a paying account can call one is not something this client can determine.
*
* The IDE's own function list is wider still, and issue #46 showed what the
* gap costs. The Trae IDE asks for 22 functions (see TRAE_MODEL_DETAIL_FUNCTIONS
* in model-detail.ts); the list below asked for 7, and the groups the plugin
* did not ask about hid real models. Measured 2026-10-22 on a live CN
* credential: asking the Remote directory for the IDE's list as well returned
* **41** models instead of **33**, and the eight extra rows were real models
* the plugin could not show — `kimi-k2` (the `Kimi-K2-0905` snapshot, which
* lives under `inline_chat` ALONE), `doubao_1_8` (`Doubao-Seed-1.8`),
* `deepseek-V3`, `deepseek-V3.1`, `doubao-2.0-mini`, `glm-4.7`,
* `code-review-judge`, `multimodal_image_kimi-k2.5`.
*
* The five functions added here are the ones that carry a MODEL (as opposed to
* a helper config): `chat`, `inline_chat`, `solo_agent_lite`,
* `solo_design_lite`, `solo_design_remote`. The remaining IDE functions
* (`ui_builder_v2`, `builder`, `solo_builder`, `git_ai`, `utils`,
* `code_reviewer`, `code_review_summary`, `custom_agent_generation`,
* `multimodal`, `system_diagnosis`) are asked too, for the same reason
* `builder_v3` is: a row is a row, and the merge decides what to do with it.
* Asking for a function the gateway does not serve is harmless — unknown
* names are ignored rather than rejected.
*/
const TRAE_REMOTE_DIRECTORY_FUNCTIONS = {
	cn: [
		"solo_agent",
		"solo_agent_remote",
		"solo_work_remote",
		"solo_work_lite",
		"chat_v3",
		"solo_coder",
		"builder_v3",
		"chat",
		"inline_chat",
		"solo_agent_lite",
		"solo_design_lite",
		"solo_design_remote"
	],
	ai: [
		"solo_agent",
		"solo_agent_remote",
		"solo_work_remote",
		"solo_work_lite",
		"chat_v3",
		"solo_coder",
		"builder_v3",
		"chat",
		"inline_chat",
		"solo_agent_lite",
		"solo_design_lite",
		"solo_design_remote"
	]
};
/**
* Backup bases for the model directory, in try order after the official base.
*
* In restricted (proxy-sandboxed) networks the official catalog host
* `solo.trae.cn` is behind a CONNECT rejection while the region's chat gateway
* stays reachable — and that gateway serves the SAME `/api/remote/v1/models`
* endpoint with an identical response shape (verified against
* `https://trae-api-cn.mchost.guru/api/remote/v1` 2026-10-20; `chat` already
* carries `/api/remote/v1`'s parent in {@link REGION_GATEWAYS}). The backup is
* therefore derived from the region's chat base, mirrored on the remote path;
* `ai` shares a single host for chat and remote, so it yields no candidate and
* keeps its single-host behavior. An explicit `baseUrl` disables the chain.
*/
function traeSoloRemoteFallbackBases(region, officialBase) {
	const backupBase = `${REGION_GATEWAYS[region].chat}/api/remote/v1`;
	return backupBase === officialBase ? [] : [backupBase];
}
/**
* Case-folded identity for a directory id.
*
* A local copy of `catalog.ts`'s private `displayKey`: the two hosts of the
* union spell the same model differently (they disagree on at least 3 ids), and
* ids that differ only by case MUST be treated as the same model — otherwise a
* union would list one model twice under two spellings.
*/
function directoryKey(id) {
	return id.trim().toLowerCase();
}
/**
* Of two rows for the SAME model id, the one the catalog should keep.
*
* The gateway groups its directory by function and reports a model's capacity
* per group, with the group order varying between calls. Keeping the strongest
* row makes the published window deterministic. The comparison is
* LEXICOGRAPHIC and must be applied all the way down, or ordering leaks back in
* at the next field:
*
*  0. the kept row must also carry the promotional rule, which the groups
*     disagree about — the rule is copied onto the capacity winner, and of two
*     rules the one that can say more wins (see the comment in the body);
*  1. a row with a Max tier beats one without (`maxContextWindow` is only set
*     when the group reported `max_mode: true` with a positive max);
*  2. two Max rows: the larger max wins;
*  3. max equal (or absent on both): the WIDER dev window wins;
*  4. both equal: keep the incumbent, so the model order stays the gateway's.
*
* Step 3 is not an afterthought. With equal `max` the first version of this
* function stopped and kept the incumbent, which left the dev window decided by
* arrival order — measured 2026-10-05: `glm-5.2` came back as `dev=116000` when
* `chat_v3` won and `dev=200000` when `solo_agent_remote` did, both with
* `max=1000000` (9 of 30 CN models behaved that way, reported by JiewiW on
* Windows). A budgeted model still resolved to 1M either way, but the DEFAULT
* window of an unbudgeted model — what DSH shows and compresses against — was
* a coin flip, which is the same defect this function exists to remove.
*/
function preferStrongerRow(candidate, incumbent) {
	if (incumbent === void 0) return candidate;
	const winner = strongerCapacityRow(candidate, incumbent);
	const rule = richerRule(candidate.activityDiscount, incumbent.activityDiscount);
	if (rule === void 0 || rule === winner.activityDiscount) return winner;
	return {
		...winner,
		activityDiscount: rule
	};
}
/**
* Step 0's tie-break: of two rules for the same model id, the one that can say
* more about this moment. Every parsed rule already passed `enable: true` (see
* parseTraeActivityDiscount), so the ranking is: an upstream "right now"
* discount first, then the rule covering more clock. Two rules that rank EQUAL
* are compared by their canonical content, so the answer depends on the rule
* documents and never on which group the gateway answered first (issue #23).
*/
function richerRule(candidate, incumbent) {
	if (candidate === void 0) return incumbent;
	if (incumbent === void 0) return candidate;
	const score = (rule) => {
		return (rule.current !== void 0 && (rule.current.discountType ?? "none") !== "none" ? 1 : 0) * 1e3 + (rule.offPeak?.windows.length ?? 0);
	};
	const candidateScore = score(candidate);
	const incumbentScore = score(incumbent);
	if (candidateScore !== incumbentScore) return candidateScore > incumbentScore ? candidate : incumbent;
	return canonicalRule(candidate) < canonicalRule(incumbent) ? candidate : incumbent;
}
/**
* Content-only identity for two rules that scored the same.
*
* The score cannot distinguish, say, two `current: none` rules with two windows
* each in different hours — and keeping "whichever arrived first" would let the
* gateway's group order decide whether tonight's badge appears. Key order is
* normalised (the objects are ours, but a caller may hand us a literal), so
* equal documents compare equal and the incumbent is kept unchanged.
*/
function canonicalRule(rule) {
	const canonical = (value) => {
		if (Array.isArray(value)) return value.map((item) => canonical(item));
		if (typeof value !== "object" || value === null) return value;
		return Object.fromEntries(Object.entries(value).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0).map(([key, item]) => [key, canonical(item)]));
	};
	return JSON.stringify(canonical(rule));
}
/** Steps 1–4 of the documented order: the row advertising the stronger capacity. */
function strongerCapacityRow(candidate, incumbent) {
	const candidateMax = candidate.maxContextWindow;
	const incumbentMax = incumbent.maxContextWindow;
	if (candidateMax !== void 0 && incumbentMax === void 0) return candidate;
	if (candidateMax === void 0 && incumbentMax !== void 0) return incumbent;
	if (candidateMax !== void 0 && incumbentMax !== void 0 && candidateMax !== incumbentMax) return candidateMax > incumbentMax ? candidate : incumbent;
	return (candidate.contextWindow ?? 0) > (incumbent.contextWindow ?? 0) ? candidate : incumbent;
}
/**
* Region-scoped request dressing. The CN portal is `solo.trae.cn` with the
* CN locale headers; the international directory lives on the shared
* `coresg-normal.trae.ai` gateway and was verified (2026-09-15) with the
* English/Singapore headers — both forms are accepted, each region keeps the
* shape its own portal sends.
*/
function remoteDressing(region) {
	return region === "ai" ? {
		referer: "https://coresg-normal.trae.ai/",
		timezone: "Asia/Singapore",
		language: "en"
	} : {
		referer: "https://solo.trae.cn/",
		timezone: "Asia/Shanghai",
		language: "zh-cn"
	};
}
/**
* Read-only model catalog client for the SOLO Web API.
*
* This deliberately has no chat/session method: the Remote session protocol
* only exposes a final answer and cannot preserve DSH's structured tool loop.
*/
var TraeSoloRemoteCatalogClient = class TraeSoloRemoteCatalogClient {
	options;
	fetchImpl;
	baseUrl;
	/**
	* The last base that answered the directory with a NON-EMPTY catalog in this
	* process.
	*
	* A proxy-blocked network pays the failing official attempt on EVERY refresh
	* otherwise, so a backup that has served the catalog is tried first on later
	* refreshes. Putting the official base "second" is NOT enough to re-probe it:
	* the loop returns on the first success, so a backup that keeps answering
	* means the official base is never asked again. The official host is
	* therefore re-probed on a COOLDOWN instead (see {@link OFFICIAL_RETRY_MS}):
	* while the cooldown runs the backup is used and the official host is
	* skipped; when it expires the official host is tried FIRST again, so a
	* healed network takes over within one cooldown window rather than never.
	*/
	lastSuccessfulBase;
	/**
	* When the official base may be probed again after a transport/5xx failure,
	* as epoch milliseconds (0 = probe it on the next refresh).
	*/
	officialRetryAtMs = 0;
	/**
	* How long a failing official host is skipped before it is re-probed.
	*
	* Long enough that a blocked network stops paying the failing attempt on
	* every refresh (the point of the fallback), short enough that a healed
	* network takes over without a restart. Each probe costs one connect timeout
	* (30 s) in the worst case, so 5 minutes bounds that to ~1 attempt per 5 min.
	*/
	static OFFICIAL_RETRY_MS = 3e5;
	/**
	* When each extra union host may be asked again after it failed, as epoch
	* milliseconds. Absent = ask it on the next refresh.
	*
	* The official host has {@link OFFICIAL_RETRY_MS} because a blocked network
	* would otherwise pay its failing connect on every refresh; an extra host has
	* the same problem and, since discovery (`discoverModels()`) passes no signal,
	* the same 30 s ceiling. A tenant host that is unreachable from this network
	* would therefore stall every refresh for up to 30 s. Same cooldown, same
	* reasoning — an unhelpful host is skipped for a while instead of retried
	* immediately.
	*/
	extraRetryAtMs = /* @__PURE__ */ new Map();
	unionBaseUrls;
	unionRegion;
	constructor(options) {
		this.options = options;
		this.fetchImpl = options.fetchImpl ?? fetch;
		this.baseUrl = options.baseUrl;
		this.unionBaseUrls = options.unionBaseUrls ?? [];
		this.unionRegion = options.unionRegion;
	}
	async headers(region) {
		const credential = await this.options.credential();
		const dressing = remoteDressing(region);
		return {
			"Authorization": `Cloud-IDE-JWT ${credential.accessToken}`,
			"Content-Type": "application/json",
			"x-trae-client-type": "web",
			"x-trae-user-timezone": dressing.timezone,
			"x-preferenced-language": dressing.language,
			"Referer": dressing.referer,
			"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
		};
	}
	async fetchModels(signal) {
		const credential = await this.options.credential();
		const region = assertSupportedRegion(regionOfCredential(credential));
		const officialBase = this.baseUrl ?? REGION_GATEWAYS[region].remote;
		const headers = await this.headers(region);
		const functions = TRAE_REMOTE_DIRECTORY_FUNCTIONS[region].join(",");
		let lastError;
		let emptyError;
		for (const base of this.candidateBases(region, officialBase)) {
			let response;
			try {
				response = await this.fetchImpl(`${base}/models?functions=${functions}`, {
					headers,
					signal: signal ?? AbortSignal.timeout(3e4)
				});
			} catch (error) {
				if (signal?.aborted) throw error;
				if (base === officialBase) this.officialRetryAtMs = Date.now() + TraeSoloRemoteCatalogClient.OFFICIAL_RETRY_MS;
				lastError = error;
				continue;
			}
			if (!response.ok) {
				if (response.status < 500) throw new TraeHttpError(response.status, `SOLO remote models returned HTTP ${response.status}`);
				if (base === officialBase) this.officialRetryAtMs = Date.now() + TraeSoloRemoteCatalogClient.OFFICIAL_RETRY_MS;
				lastError = /* @__PURE__ */ new Error(`SOLO remote models returned HTTP ${response.status}`);
				continue;
			}
			const json = await response.json();
			const models = this.collectModels(region, json.data?.list ?? []);
			if (models.length === 0) {
				emptyError = /* @__PURE__ */ new Error("SOLO remote models response contained no models");
				lastError = emptyError;
				continue;
			}
			if (base !== officialBase) this.options.log?.(this.lastSuccessfulBase === base ? `model directory served by the remembered fallback host ${base}; the official host (${officialBase}) is re-probed every ${TraeSoloRemoteCatalogClient.OFFICIAL_RETRY_MS / 6e4} minutes` : `model directory served by fallback host ${base}; the official host (${officialBase}) failed this refresh`, { officialBase });
			else this.officialRetryAtMs = 0;
			this.lastSuccessfulBase = base;
			return await this.unionWithExtraHosts(region, credential, headers, models, signal);
		}
		if (emptyError !== void 0) throw emptyError;
		throw lastError instanceof Error ? lastError : new Error(String(lastError));
	}
	/**
	* Union the extra directory hosts' rows into the primary answer (issue #46).
	*
	* The base loop above returns on the FIRST host that answers non-empty, which
	* is correct for a FALLBACK chain but cannot express "these hosts serve
	* different pools" — the primary host answering is exactly the case where the
	* extra host's models would stay invisible forever. Hence a separate read and
	* a merge, not another candidate base (see `unionBaseUrls`).
	*
	* Every extra host is BEST-EFFORT: transport failure, non-2xx, an unreadable
	* body and an empty answer are each logged and skipped. Only an aborted
	* `signal` propagates — that is the caller cancelling, not a host being
	* unhelpful. Failing here must never fail a refresh the primary host already
	* satisfied, which is why a broken extra host costs models, not the catalog.
	* A failure also puts that host on {@link extraRetryAtMs} so a network that
	* cannot reach it stops paying its connect timeout on every refresh.
	*/
	async unionWithExtraHosts(region, credential, headers, primary, signal) {
		if (this.unionBaseUrls.length === 0) return primary;
		if (this.unionRegion !== void 0 && this.unionRegion !== region) return primary;
		if (!isEnterpriseAccount(credential)) return primary;
		const functions = TRAE_REMOTE_DIRECTORY_FUNCTIONS[region].join(",");
		const byKey = /* @__PURE__ */ new Map();
		for (const model of primary) byKey.set(directoryKey(model.id), model);
		for (const base of this.unionBaseUrls) {
			if (base === this.lastSuccessfulBase) continue;
			if ((this.extraRetryAtMs.get(base) ?? 0) > Date.now()) continue;
			let response;
			try {
				response = await this.fetchImpl(`${base}/models?functions=${functions}`, {
					headers,
					signal: signal ?? AbortSignal.timeout(3e4)
				});
			} catch (error) {
				if (signal?.aborted) throw error;
				this.extraRetryAtMs.set(base, Date.now() + TraeSoloRemoteCatalogClient.OFFICIAL_RETRY_MS);
				this.options.log?.(`model directory union host ${base} was unreachable; its models are missing from this refresh`, {
					base,
					error: String(error)
				});
				continue;
			}
			if (!response.ok) {
				this.extraRetryAtMs.set(base, Date.now() + TraeSoloRemoteCatalogClient.OFFICIAL_RETRY_MS);
				this.options.log?.(`model directory union host ${base} answered HTTP ${response.status}; its models are missing from this refresh`, { base });
				continue;
			}
			let extra;
			try {
				const json = await response.json();
				extra = this.collectModels(region, json.data?.list ?? []);
			} catch (error) {
				this.extraRetryAtMs.set(base, Date.now() + TraeSoloRemoteCatalogClient.OFFICIAL_RETRY_MS);
				this.options.log?.(`model directory union host ${base} answered a body that could not be read; its models are missing from this refresh`, {
					base,
					error: String(error)
				});
				continue;
			}
			this.extraRetryAtMs.delete(base);
			let added = 0;
			for (const model of extra) {
				const key = directoryKey(model.id);
				if (byKey.has(key)) continue;
				byKey.set(key, model);
				added += 1;
			}
			const collided = extra.length - added;
			this.options.log?.(`model directory union host ${base} contributed ${added} model(s) the primary directory did not list${collided > 0 ? ` (${collided} collided and kept the primary spelling)` : ""}`, {
				base,
				served: extra.length,
				added
			});
		}
		return [...byKey.values()];
	}
	/**
	* Bases to try for one refresh, in order.
	*
	* While the official host is in its post-failure cooldown the backup hosts go
	* first and the official base is kept LAST as a final chance (so a still-down
	* backup does not fail the whole refresh while the official host happens to
	* be reachable). Once the cooldown expires the official base is first again:
	* that is what lets a healed network take over — the loop returns on the
	* first success, so simply placing the official base second never re-probes
	* it while a backup keeps answering.
	*/
	candidateBases(region, officialBase) {
		if (this.baseUrl !== void 0) return [officialBase];
		const fallbacks = traeSoloRemoteFallbackBases(region, officialBase);
		if (this.officialRetryAtMs <= Date.now()) return [officialBase, ...fallbacks];
		const remembered = this.lastSuccessfulBase;
		return [
			...remembered === void 0 ? [] : [remembered],
			...fallbacks.filter((base) => base !== remembered),
			officialBase
		];
	}
	/**
	* Union every returned group into one deduplicated list, attributing each
	* model to the CHAT function the directory listed it under.
	*
	* Each group is a roster the gateway is willing to serve; a model listed by
	* any of them is a model the IDE can offer, and the wire join downstream (see
	* mergeTraeModelSources) is what decides whether it is actually callable.
	* Restricting this to `solo_agent_remote` dropped the nine models issue #19
	* was opened about.
	*
	* FUNCTION ATTRIBUTION (2026-10-20): a group is the authoritative statement
	* of which SOLO function a model belongs to — the accepted `config_name` is
	* isolated per function (glm-5.3 answers `solo_work_remote` and 4001s under
	* `solo_work_lite`). The wire join prefers its own `get_detail_param`
	* function and falls back to this one when the roster says nothing, which
	* restricted networks often do (measured: an empty `config_info_list` for
	* every chat function but `chat_v3`).
	*
	* ONLY CHAT-CAPABLE GROUPS ARE ATTRIBUTED. `solo_agent` and `builder_v3` are
	* IDE/Remote-agent rosters: asking `llm_utils_chat` with either answers
	* 4011/4001 (measured 2026-10-01 on a live credential, issue #19). A model
	* that appears ONLY there is still not uncallable, though — the SAME models
	* answered normally under `solo_work_remote` / `solo_work_lite` /
	* `solo_agent_remote` (measured the same day, see `TRAE_DIRECTORY_FUNCTIONS`
	* in solo.ts), and the default function is what has always reached them:
	* they are exactly the nine models issue #19's fix exposes (`gpt-5.5`,
	* `gpt-5.6-*`, `gpt-6-astra`, `glm-5.2`, `kimi-k2.7-code`,
	* `Dola-Seed-2.0-Code`, `deepseek-v4-flash-0731` — docs/ISSUE19_DIAGNOSIS.md).
	* Stamping `solo_agent` onto such a row makes every call 4011; DROPPING it
	* undoes issue #19 for exactly the restricted-network users this fallback
	* exists for. It therefore keeps NO function, the bridge falls back to the
	* default chat function exactly as before this change, and a refusal (if the
	* model really is unreachable) comes back as a readable upstream message
	* instead of a silent absence.
	*
	* CHAT GROUPS ARE WALKED IN `TRAE_DIRECTORY_FUNCTIONS` ORDER, not in the
	* request's `functions=` order. That list is the measured precedence of which
	* function serves a shared config, and it is the order the wire roster itself
	* collects in (`solo.ts`) — walking a different order would attribute the
	* same model differently depending on whether the roster answered, and the
	* difference is not cosmetic: `solo_agent_remote` sits after the two
	* `solo_work_*` functions because it is behind the Remote plan gate, so
	* preferring it can turn a free-tier model into a `1005 requires a paid
	* plan` refusal.
	*
	* A model appears in SEVERAL groups and the groups disagree about its
	* capacity, so dedupe keeps the MOST CAPABLE row rather than the first one
	* (issue #23). "First wins" assumed the group order was stable; measured
	* 2026-10-05 on a live CN credential it is not — five calls returned five
	* different orders — so the published window became a coin flip:
	* `Doubao-Seed-2.1-Pro` came back as `116000`/no-Max (`builder_v3`), or
	* `256000`/no-Max (`solo_work_*`), or `256000`/`1000000` (`chat_v3`,
	* `solo_agent*`) depending on which group answered first. The Max tier is
	* the one users enable in the IDE, and `applyContextBudgets` can only raise
	* a window to `maxContextWindow` — so losing that field silently capped
	* every configured 1M model at 256K or less, and DSH compressed far earlier
	* than the chosen budget implied.
	*
	* Ordering rule: a row advertising a Max tier beats one that does not, a
	* larger Max wins over a smaller one, and with no Max on either side the
	* wider dev window wins. Every row for one id carries the same
	* `multimodal` / `reasoning` / credit facts (verified the same day), so
	* choosing on capacity loses no capability. The result no longer depends on
	* the gateway's group order — and the FUNCTION does not either: the winning
	* row's capacity may come from a later group, but the separately-tracked
	* attribution is re-asserted on it.
	*/
	collectModels(region, groups) {
		const byId = /* @__PURE__ */ new Map();
		const attributedFunction = /* @__PURE__ */ new Map();
		/**
		* The function a row may be stamped with: only a CHAT function. A non-chat
		* roster is not "the function this model belongs to" in any sense the chat
		* route can use (see the method note above), so it is not recorded at all.
		*/
		const chatFunctions = new Set(TRAE_DIRECTORY_FUNCTIONS[region]);
		const attribution = (groupFunction) => groupFunction !== void 0 && chatFunctions.has(groupFunction) ? groupFunction : void 0;
		const addGroup = (groupFunction, raws) => {
			const fn = attribution(groupFunction);
			for (const raw of raws) {
				const model = parseTraeRemoteModel(raw, fn);
				if (model === void 0) continue;
				if (fn !== void 0 && !attributedFunction.has(model.id)) attributedFunction.set(model.id, fn);
				byId.set(model.id, preferStrongerRow(model, byId.get(model.id)));
			}
		};
		/**
		* Every group the gateway sent, bucketed BY FUNCTION NAME and kept as a
		* LIST.
		*
		* A name→group `Map` would keep only the LAST group of a name and silently
		* drop the models of every earlier one: nothing documents that the gateway
		* sends a function at most once, and the pre-change code unioned every
		* element of `data.list`, so a repeated name lost real models. Bucketing
		* keeps that union while the walk below still imposes a deterministic
		* order.
		*/
		const byFunction = /* @__PURE__ */ new Map();
		for (const group of groups) {
			const key = group.function ?? "";
			const bucket = byFunction.get(key);
			if (bucket === void 0) byFunction.set(key, [group]);
			else bucket.push(group);
		}
		for (const name of TRAE_DIRECTORY_FUNCTIONS[region]) for (const group of byFunction.get(name) ?? []) addGroup(name, group.models ?? []);
		for (const [name, bucket] of byFunction) {
			if (chatFunctions.has(name)) continue;
			for (const group of bucket) addGroup(name, group.models ?? []);
		}
		return [...byId.values()].map((model) => {
			const fn = attributedFunction.get(model.id);
			return fn === void 0 || fn === model.function ? model : {
				...model,
				function: fn
			};
		});
	}
};
//#endregion
//#region vendor/trae/src/context-budget.ts
/**
* Context-budget arithmetic shared by the HOST (which applies a saved budget to
* the catalog DSH is told about) and the CLIENT card (which renders the radios).
*
* It lives in its own module because the client bundle cannot import
* `catalog.ts` (host-only) and the two sides must agree EXACTLY on which
* windows are selectable: a card that offers a window the host then refuses
* would be a control that silently does nothing.
*/
/**
* The one intermediate budget the card offers, in tokens: 500K.
*
* WHY IT EXISTS: Trae advertises a dev window (typically 200K/256K/272K) and a
* Max window (typically 1M). Switching dev→Max is a 5× jump for a user who
* just wants more room without paying Max-tier pricing for the whole session.
* 500K is the half-way point, and it is only ever offered for a model whose
* Max window is at least that wide.
*
* WHY A CONSTANT AND NOT A PER-MODEL VALUE: this is a LOCAL preference that
* DSH uses to decide when to compress; it is not a Trae-advertised window. The
* value must be sane for every model that can select it, so eligibility is
* gated on `maxContextWindow >= 500000` rather than inventing a window per
* model. `applyContextBudgets` additionally refuses any budget wider than what
* the model advertises, so a stale saved value cannot overflow a shrunken Max.
*/
const TRAE_CONTEXT_BUDGET_MID = 5e5;
/**
* The selectable windows for one model, smallest first: dev, then 500K (only
* when it is a genuine middle step), then Max. Duplicates are dropped so a
* model whose dev window is already 500K offers it once.
*
* A model with no Max window yields exactly one option — its dev window — which
* is what makes the card's radios read-only for such models.
*/
function contextBudgetOptions(model) {
	const dev = model.contextWindow;
	const max = model.maxContextWindow;
	const options = [];
	const push = (value) => {
		if (value === void 0 || value < 1) return;
		if (!options.includes(value)) options.push(value);
	};
	push(dev);
	if (max !== void 0 && max >= 5e5 && (dev === void 0 || 5e5 > dev)) push(TRAE_CONTEXT_BUDGET_MID);
	push(max);
	return options.sort((left, right) => left - right);
}
//#endregion
//#region vendor/trae/src/catalog.ts
/**
* Conservative context capacity used when a row must be advertised with a
* number but states no usable one of its own. Every fallback row and every
* live Trae row is expected to carry its real window; this is the backstop
* that keeps one unsized row from failing the entire provider route
* (`INVALID_MODEL_CONTEXT`).
*
* APPLIED AT EVERY EXIT TOWARD DSH, NOT ONLY IN THE ADAPTER. The pi-ai
* profile's `defaultContextWindow` is read by the kernel's catalog-resolution
* step, which this plugin never runs: it builds its provider BY HAND through
* `createProvider({ models })`, so `Models.getModel()` returns the raw
* `toPiModel` row with no defaulting applied anywhere. Leaving the fallback on
* the profile alone is what produced
* `adapter returned invalid context metadata for provider "trae" model
* "doubao_1.8"` — a row the live directory published without a window reached
* DSH unsized and took the whole `trae` route down (#70).
*
* The model-DISCOVERY callback is a second exit with no adapter in between
* (#72): the host passes its rows through UNVALIDATED, and a settings surface
* adopts one verbatim into a `models` entry, where the schema demands a
* positive integer. So this rule guards the row PRODUCERS here as well.
*/
const FALLBACK_CONTEXT_WINDOW = 2e5;
/**
* The window a row is actually advertised with.
*
* Positive integers pass through untouched — a row's own window is never
* second-guessed. Anything else (missing, `NaN`, `0`, a negative or a
* fractional count from a malformed directory entry) falls back, because DSH
* accepts ONLY a positive integer and rejects the entire provider otherwise.
*
* The fractional case is not hypothetical: the parsers that fill these rows
* gate the field through `finitePositive`, which checks
* `Number.isFinite && > 0` and nothing about integer-ness, so a directory or
* wire roster publishing `200000.5` reaches here intact.
*/
function servedContextWindow(info) {
	const window = info.contextWindow;
	return Number.isInteger(window) && window > 0 ? window : FALLBACK_CONTEXT_WINDOW;
}
/**
* Bootstrap catalog: identity only where current Trae metadata has not been
* fetched yet.
*
* Every id here must be a `config_name` that `llm_utils_chat` actually accepts,
* because this list is served verbatim before the first live refresh lands and
* it is NOT filtered against the wire map (the wire map can only confirm ids it
* happens to know, so filtering would delete the safety net exactly when it is
* needed — see `fallbackModels` in index.ts). The current CN roster was
* verified against the live remote directory on 2026-09-15
* (docs/DS41_CALLABILITY.md): `DeepSeek-V4-Flash-Official` and
* `DeepSeek-V4-Pro-Official` carry the `-Official` suffix, and there is no
* `auto` config_name — an `auto` row was previously served here and would have
* failed on selection.
*
* Every row MUST also carry a positive-integer `contextWindow`. DSH rejects an
* adapter whose model has no usable context (`INVALID_MODEL_CONTEXT`), and that
* failure is per-provider — one bad row takes the whole region offline. These
* rows are exactly the ones served when no live directory is available (no
* install for that region, signed out, or a failed refresh), which is precisely
* when the fallback is doing its job, so a missing field here is fatal rather
* than cosmetic. See docs/ISSUE8_DIAGNOSIS.md.
*/
const FALLBACK_TRAE_MODELS = [
	{
		id: "DeepSeek-V4-Flash-Official",
		name: "DeepSeek-V4-Flash",
		contextWindow: 2e5
	},
	{
		id: "DeepSeek-V4-Pro-Official",
		name: "DeepSeek-V4-Pro",
		contextWindow: 2e5
	},
	{
		id: "glm-5.2",
		name: "GLM-5.2",
		contextWindow: 2e5
	},
	{
		id: "kimi-k2.6",
		name: "Kimi-K2.6",
		contextWindow: 2e5
	}
];
/**
* Bootstrap catalog for the international (ai) region, captured from the
* live `coresg-normal.trae.ai/api/remote/v1/models` directory on 2026-09-15
* (docs/INTL_SG_EVIDENCE.md §3). The two rosters barely overlap (the CN list
* has no Gemini/GPT/MiniMax entries), so an international account must never
* be seeded with the CN list. Like the CN fallback it is replaced by the live
* refresh; image input stays the user's explicit opt-in (`imageModelIds`).
*
* The `contextWindow` values are the measured ones from that same capture
* (`docs/INTL_SG_EVIDENCE.md` §3) and are required for the same reason as the
* CN fallback: without them the whole `trae-global` provider fails to load.
*/
const FALLBACK_TRAE_MODELS_AI = [
	{
		id: "gemini-3.1-pro",
		name: "Gemini-3.1-Pro-Preview",
		contextWindow: 2e5
	},
	{
		id: "gemini-3-flash-solo",
		name: "Gemini-3-Flash-Preview",
		contextWindow: 2e5
	},
	{
		id: "minimax-m3",
		name: "MiniMax-M3",
		contextWindow: 2e5
	},
	{
		id: "minimax-m2.7",
		name: "MiniMax-M2.7",
		contextWindow: 2e5
	},
	{
		id: "kimi-k2.5",
		name: "Kimi-K2.5",
		contextWindow: 2e5
	},
	{
		id: "gpt-5.4",
		name: "GPT-5.4",
		contextWindow: 272e3
	},
	{
		id: "gpt-5.2",
		name: "GPT-5.2",
		contextWindow: 272e3
	}
];
/**
* Static fallback directory for a region. Each region keeps its own model
* slot in settings; the fallback must match the region so an account never
* shows the other region's roster.
*/
function fallbackModelsFor(region) {
	return region === "ai" ? FALLBACK_TRAE_MODELS_AI : FALLBACK_TRAE_MODELS;
}
/** Exact DSH modalities for one catalog entry; absent metadata is text-only. */
function traeInputModalities(model) {
	return [...model.input ?? ["text"]];
}
/**
* Compose the DSH-facing model name: Trae's own model picker renders each
* entry as `Name · x<rate>`, so the credit multiplier is shown inside the
* name. `TraeModelInfo.name` keeps the pure Trae display name — every join
* (wire resolution, callable-key filtering) must keep matching the
* undecorated name; only the model rows handed to DSH (adapter catalog and
* model discovery) use this decorated name.
*
* `withRate` is false for the ENTERPRISE panel. The multiplier is a
* consumer-pool figure — personal credits per token, read from the consumer
* directory — and the tenant pool does not bill against it, so printing it in
* the model picker would price a model the tenant is not charged for. The rate
* is part of the NAME that reaches DSH, which is why this is a parameter here
* and not a rendering decision downstream.
*/
function traeModelDisplayName(model, withRate = true) {
	return !withRate || model.creditMultiplier === void 0 ? model.name : `${model.name} · x${model.creditMultiplier.toFixed(2)}`;
}
/**
* Whether a wire row is a USER-FACING MODEL that the catalog may expose.
*
* Issue #46: the Remote directory is the catalog's SKELETON, but the wire
* roster knows models the skeleton does not — and the skeleton systematically
* omits one whole CLASS of them: the dated snapshot configs
* (`kimi-k2-0905`, `seed-code-pro-0430`, …). Measured 2026-10-22 on a live
* CN credential, the Remote skeleton carried **zero** dated config_names
* while the wire roster carried three, so every one of them was dropped by
* the join and the user could not reach the snapshot the IDE offered them.
*
* A row qualifies only when ALL of the following hold — each test is an
* upstream signal, none of them invented:
*
*  - `usage === 'chat_completion'` — it is a model, not a tool config. The
*    wire roster mixes models with the IDE's own helpers (`summary`,
*    `title_generation`, `fast_apply`, `input_optimization`) and with the
*    account's custom models (`usage: 'custom_model'`); none of those belong
*    in a model picker. Measured: this one test removed 23 of 50 wire-only
*    rows, and every row it removed was a tool or a custom model.
*  - `config_source === 1`, or `2` once the caller opts in — `1` is a Trae
*    preset; `2` is a model the tenant's own enterprise console configured
*    (see `allowTenantConfigured` on {@link mergeTraeModelSources}, which is
*    what decides whether a `2` may pass). `3` is the account's own custom
*    model, carrying the user's own base_url and key: the plugin must not
*    offer to bill a model it does not host, so `3` never passes.
*  - a REAL display name — not empty, not the upstream placeholder `-`, not a
*    bare config identifier (`search_agent_qwen_fast`,
*    `computer_use_subagent`), and not the config's OWN id. A model with no
*    name has nothing to show in the picker.
*
*    A tenant-configured row (`2`) is EXEMPT from the "own id" clause: those
*    rows commonly publish the config_name as the display name, so the clause
*    would reject precisely the rows the opt-in exists to surface. The other
*    name tests still apply to them.
*
* The display-name-collision test lives in the merge itself (it needs the
* Remote rows to compare against); see {@link mergeTraeModelSources}. It is a
* CAPABILITY test there, not a name test: a collision only suppresses a row
* when the equally-named row is at least as capable.
*
* The survivors are exactly the models a user would recognise and the IDE
* offers but the plugin hid: `kimi-k2` / `kimi-k2-0905`, `glm-4.6`,
* `glm-4.7`, `glm-5-turbo`, `minimax-m2`, `minimax-m2.1`, `qwen3-coder`,
* `seed-code-pro-0430`.
*/
function isPromotableWireModel(model) {
	if (model.usage !== "chat_completion") return false;
	if (model.configSource !== 1 && model.configSource !== 2) return false;
	const name = model.name.trim();
	if (name === "" || name === "-") return false;
	if (model.configSource === 2) return true;
	if (name === model.id.trim()) return false;
	if (!name.includes(" ") && name.includes("_")) return false;
	return true;
}
/** Normalise a display name for cross-source joining. */
function displayKey(name) {
	return name.trim().toLowerCase();
}
/**
* DSH thinking level -> the `reasoning_effort` name Trae's wire accepts.
*
* The INVERSE of `EFFORT_MAP` in `model-metadata.ts`, and it must stay an exact
* mirror of it: a level this table does not name has no wire spelling, so it is
* DROPPED rather than guessed (issue #60).
*
* The previous form was a ternary chain ending in a bare `'high'`:
*
*     effort === 'low' ? 'light' : effort === 'xhigh' ? 'extra_high' : 'high'
*
* so EVERY unnamed level was sent as `high`. That is not a harmless default: it
* is a silent downgrade. Trae's own vocabulary carries five levels
* (`low / medium / high / extra_high / max`, verified in the client bundle's
* `reasoning_effort` i18n keys), and its remote config publishes the list per
* model (`AI.agent.model.reasoning_effort_level_by_agent_model_v2`). The day
* upstream starts advertising `max`, a user picking Max would have sent `high`
* — no error, no log, and a cheaper answer than the one they asked for. A
* dropped field lets the upstream apply its own default, which is at least the
* model's real behaviour instead of a wrong claim about it.
*
* Measured 2026-10-25 on a live CN credential (98 directory rows): options are
* `["light","high"]`, `["high","extra_high"]`, `["light","high","extra_high"]`
* or absent — `max` is not published YET, which is exactly why this must not
* wait for it to be.
*/
const WIRE_EFFORT_MAP = {
	low: "light",
	medium: "medium",
	high: "high",
	xhigh: "extra_high",
	max: "max"
};
/**
* Map a model's advertised levels to their wire names, dropping unnamed ones.
*
* `flatMap` rather than `map` + a placeholder: an unmappable level must not
* produce an entry at all, because every consumer reads "is there a value here"
* as "may this level be sent" (see `thinkingLevelMap` in `adapter.ts` and the
* `delete input['reasoning_effort']` fallback in `solo-bridge.ts`).
*/
function wireEffortsOf(supported) {
	return Object.fromEntries(supported.flatMap((effort) => {
		const wire = WIRE_EFFORT_MAP[effort];
		return wire === void 0 ? [] : [[effort, wire]];
	}));
}
/**
* Merge the two Trae model sources into one authoritative catalog.
*
* `remote` (the solo.trae.cn `/models` directory) is the authoritative model
* skeleton: it supplies the display id, display name, context windows, credit
* multiplier, reasoning and multimodal flags. `wire` (from `get_detail_param`)
* supplies the real `llm_utils_chat` `config_name` — the only id the chat
* endpoint actually accepts — plus the authoritative post-discount credit
* multiplier when `display_contact_config` carries one.
*
* A remote row with no wire match is STILL KEPT (decision 2026-10-02, issue
* #19). It previously was dropped, on the reasoning that a row with no
* `config_name` is sent as an invalid one and rejected with 4001. That
* reasoning holds only for the accounts and functions we can measure, and
* measuring is the problem: whether a roster contains a model is ACCOUNT-
* SCOPED, so "no wire entry on a free account" cannot prove a paying account
* cannot call it. Dropping on that evidence silently denied those users models
* their own Trae IDE offers. The row therefore ships, and its call fails
* honestly: the bridge now translates the in-stream refusal into a readable
* error (`4001` → "Trae does not serve this model under the SOLO function the
* request used", `4011` → "Trae throttled the SOLO channel for this account",
* the second one corrected by issue #33 — 4011 is a rate limit, see
* src/solo-bridge.ts), so a user who picks an unusable model is told why instead
* of seeing nothing. This reverses the 2026-08-30 note about `Doubao-Seed-Code`,
* which later turned out to be callable under `chat_v3`.
*
* Credit multiplier precedence: the wire's `display_contact_config` rate wins
* whenever present (it is the post-discount figure the Trae IDE renders — the
* Remote directory can report up to 10x the undiscounted value, see
* `wireCreditMultiplier` in solo.ts); the Remote `consumption_rate` is the
* fallback when the wire row carries none.
*
* Joining is two-tier, in priority order:
*  1. `wire.id` (the `config_name`) equals the remote id — the model's display
*     id is already its wire id (the common case: glm-5.2,
*     DeepSeek-V4-Flash-Official, kimi-k3, …).
*  2. `wire.name` (the `display_name`) equals the remote display name — for
*     models whose display id differs from the wire id across Trae versions.
* When the matched wire `config_name` differs from the remote id it is recorded
* as `wireConfigName`; otherwise it is left undefined (id is already the wire id).
*
* The DISPLAY NAME stays the Remote skeleton's (issue #46). The wire roster
* was measured as a name source and REJECTED: it disagrees with the Trae
* IDE's own roster on 32 of 81 ids, while the skeleton disagrees on 3 of 33.
* The wire roster is function-scoped — the same id carries a different
* `display_name` per function — and the plugin's wire client reads the CHAT
* functions, so it can land on a name the IDE's picker never shows. The wire
* keeps its own roles: the `config_name`, the function, the output cap, the
* multiplier and the promotion rule.
*
* Rows the Remote skeleton does not know but the wire roster does are
* PROMOTED (issue #46) — subject to {@link isPromotableWireModel}. The
* skeleton systematically omits the dated snapshot configs, so without
* promotion every snapshot the IDE offers is unreachable from the plugin.
*
* @param options.allowTenantConfigured - may a `config_source: 2` row (a model
* the tenant's enterprise console configured) be promoted? Opt-in, and only
* the enterprise panel opts in: those rows bill the tenant pool, so surfacing
* them on a consumer panel would offer a model outside the caller's billing
* face. The rows also are not callable through `llm_utils_chat` today — they
* are client-direct with their own base_url (`use_remote_service: false`) and
* the gateway answers `4001` — which the discovery layer does not hide, but
* which is why this is a narrow opt-in rather than a default.
*/
function mergeTraeModelSources(remote, wire, options = {}) {
	const wireByName = /* @__PURE__ */ new Map();
	const wireById = /* @__PURE__ */ new Map();
	for (const model of wire) if (!wireById.has(displayKey(model.id))) wireById.set(displayKey(model.id), model);
	for (const model of wire) if (!wireByName.has(displayKey(model.name))) wireByName.set(displayKey(model.name), model);
	const result = [];
	for (const model of remote) {
		const wireModel = wireById.get(displayKey(model.id)) ?? wireByName.get(displayKey(model.name));
		const creditMultiplier = wireModel?.creditMultiplier ?? model.creditMultiplier;
		const wireFunction = wireModel?.function ?? model.function;
		const activityDiscount = wireModel?.activityDiscount ?? model.activityDiscount;
		result.push({
			id: model.id,
			name: model.name,
			...model.contextWindow === void 0 ? {} : { contextWindow: servedContextWindow(model) },
			...model.maxContextWindow === void 0 ? {} : { maxContextWindow: model.maxContextWindow },
			...creditMultiplier === void 0 ? {} : { creditMultiplier },
			...activityDiscount === void 0 ? {} : { activityDiscount },
			input: ["text"],
			...wireModel?.maxTokens === void 0 ? {} : { maxTokens: wireModel.maxTokens },
			...model.multimodal === void 0 ? {} : { multimodal: model.multimodal },
			reasoningSupported: model.reasoningSupported,
			...model.reasoning === void 0 ? {} : {
				reasoning: model.reasoning,
				reasoningEfforts: wireEffortsOf(model.reasoning.supported)
			},
			...wireModel !== void 0 && wireModel.id !== "" && wireModel.id !== model.id ? { wireConfigName: wireModel.id } : {},
			...wireFunction === void 0 ? {} : { wireFunction },
			...wireModel === void 0 ? { unreachable: true } : {}
		});
	}
	const remoteIds = new Set(remote.map((model) => displayKey(model.id)));
	/**
	* Display name -> the LARGEST context window claimed under it.
	*
	* A name collision does NOT by itself mean "alias". Two rows sharing a
	* display name are sometimes genuinely different models, and the only
	* upstream signal that separates them is capability. Measured 2026-10-22 on
	* a live CN credential:
	*
	*  - `kimi-k2` (28000) and `kimi-k2-0905` (168000) BOTH display as
	*    `Kimi-K2-0905` — and both ANSWER (verified: `kimi-k2-0905` answers
	*    under `solo_coder` and `chat_v3`). Dropping the second one hid a real
	*    168k model behind an equally-named 28k one, which is exactly the
	*    "dated snapshot the IDE offers, the plugin does not" complaint of
	*    issue #46.
	*  - `minimax-m2` (100000, `chat_v3`) and `minimax-m2-auto` (168000,
	*    `solo_coder`) both display as `MiniMax-M2` — again a bigger config
	*    behind an equally-named smaller one.
	*  - `glm-4.7` and `glm-4.7-auto` both display as `GLM-4.7` with IDENTICAL
	*    metadata (100000/16000/`chat_v3`) — a true duplicate, and promoting it
	*    would list one model twice for no gain.
	*  - `glm-5.2_advisor_default` (168000) is SMALLER than the skeleton's
	*    `glm-5.2` (200000), so it is an internal re-routing of a model the user
	*    already has in full — not worth a second row.
	*
	* So the rule is: a collision skips the row UNLESS the new row carries a
	* STRICTLY LARGER context window, in which case the user is being offered
	* capability the equally-named row does not have and hiding it would cost
	* them something real. Names are tracked with their best context so the
	* comparison is always against the strongest claimant, whatever the order.
	*/
	const claimedNames = /* @__PURE__ */ new Map();
	const claim = (name, contextWindow) => {
		const key = displayKey(name);
		if (key === "") return;
		claimedNames.set(key, Math.max(claimedNames.get(key) ?? 0, contextWindow ?? 0));
	};
	for (const model of remote) claim(model.name, model.contextWindow);
	for (const wireModel of wire) {
		if (remoteIds.has(displayKey(wireModel.id))) continue;
		if (wireModel.configSource === 2 && options.allowTenantConfigured !== true) continue;
		if (!isPromotableWireModel(wireModel)) continue;
		const collides = claimedNames.has(displayKey(wireModel.name));
		if (collides && (wireModel.contextWindow ?? 0) <= (claimedNames.get(displayKey(wireModel.name)) ?? 0)) continue;
		/**
		* A surviving collision gets the id appended, because the whole point of
		* promoting it is that the user can TELL IT APART from the equally-named
		* row: two rows rendering as `MiniMax-M2` is a picker that lies about
		* having one model. The id is the `config_name` the bridge sends, so it is
		* also the most actionable disambiguator available.
		*/
		const name = collides ? `${wireModel.name} (${wireModel.id})` : wireModel.name;
		claim(wireModel.name, wireModel.contextWindow);
		claim(name, wireModel.contextWindow);
		result.push({
			id: wireModel.id,
			name,
			...wireModel.contextWindow === void 0 ? {} : { contextWindow: servedContextWindow(wireModel) },
			...wireModel.maxTokens === void 0 ? {} : { maxTokens: wireModel.maxTokens },
			...wireModel.creditMultiplier === void 0 ? {} : { creditMultiplier: wireModel.creditMultiplier },
			...wireModel.activityDiscount === void 0 ? {} : { activityDiscount: wireModel.activityDiscount },
			input: ["text"],
			reasoningSupported: wireModel.reasoning !== void 0,
			...wireModel.reasoning === void 0 ? {} : {
				reasoning: {
					supported: [...wireModel.reasoning.supported],
					...wireModel.reasoning.defaultEffort === void 0 ? {} : { defaultEffort: wireModel.reasoning.defaultEffort }
				},
				reasoningEfforts: wireEffortsOf(wireModel.reasoning.supported)
			},
			...wireModel.function === void 0 ? {} : { wireFunction: wireModel.function }
		});
	}
	return result;
}
/**
* Apply the saved local budget. Trae advertises a dev window and a Max window
* per model, and the card may also offer the 500K middle step (see
* {@link contextBudgetOptions}), so a budget may only switch a model to a
* window that model actually offers — never to a fabricated number, and never
* to something wider than its Max.
*
* Exact matching alone is not enough (issue #128). The same model's Max has
* been observed as both 1_000_000 and 1_064_000 across directory groups. A
* budget saved from the previous catalog as Max must keep meaning Max when the
* live catalog changes that number; otherwise every restart silently drops the
* budget back to dev. The previous catalog is therefore consulted ONLY to
* prove that the saved value was that model's advertised Max. Arbitrary
* near-Max numbers and a stale 500K after Max shrinks are still refused.
*/
function applyContextBudgets(catalog, budgets = {}, previousCatalog = [], onAdjust) {
	const previousById = new Map(previousCatalog.map((model) => [model.id, model]));
	return catalog.map((model) => {
		const budget = budgets[model.id];
		if (budget === void 0) return model;
		const options = contextBudgetOptions(model);
		if (options.includes(budget)) return {
			...model,
			contextWindow: budget
		};
		const previousMax = previousById.get(model.id)?.maxContextWindow;
		const liveMax = model.maxContextWindow;
		if (previousMax !== void 0 && budget === previousMax && liveMax !== void 0 && options.includes(liveMax)) {
			onAdjust?.({
				modelId: model.id,
				saved: budget,
				applied: liveMax
			});
			return {
				...model,
				contextWindow: liveMax
			};
		}
		return model;
	});
}
/**
* Derive the runtime catalog from the last refreshed Trae directory plus the
* user's explicit selection and context budgets. An empty selection falls back
* to the whole directory: a plugin that has never been configured must still
* serve models rather than nothing. This is the single source of truth for
* what DSH actually exposes, so saving only the selection and budgets is
* enough to rebuild it after a restart.
*/
function deriveCatalog(catalog, enabled, budgets = {}, previousCatalog = [], onAdjust) {
	return applyContextBudgets(enabled.size === 0 ? catalog : catalog.filter((model) => enabled.has(model.id)), budgets, previousCatalog, onAdjust);
}
var TraeCatalog = class {
	models;
	/**
	* @param region Seeds the static fallback for this region; each region's
	* provider must never serve the other region's roster before its first live
	* refresh lands.
	*/
	constructor(region = "cn") {
		this.models = fallbackModelsFor(region);
	}
	current() {
		return this.models;
	}
	set(models) {
		if (models.length === 0) throw new Error("trae model catalog cannot be empty");
		this.models = models.map((model) => ({
			...model,
			...model.input === void 0 ? {} : { input: [...model.input] }
		}));
	}
};
//#endregion
//#region vendor/trae/src/shim.ts
const BODY_LIMIT = 67108864;
const LOOPBACK_HOSTS = /* @__PURE__ */ new Set([
	"127.0.0.1",
	"localhost",
	"[::1]"
]);
const STATUS_BY_KIND = {
	authentication: 401,
	hard_credit: 402,
	soft_rate: 429,
	not_found: 502,
	server: 502,
	client: 400,
	unconfigured: 503
};
/**
* Failures that say something about the ACCOUNT and are therefore worth another
* account: a rejected token, a drained quota, a rate limit, a 5xx.
*
* `not_found`, `client` and `unconfigured` are deliberately absent — they say
* something about the request or this build, and replaying them on a second
* account would burn the same error twice while teaching the pool a false fact
* about an account that never got a chance to serve.
*/
const FAILOVER_KINDS = /* @__PURE__ */ new Set([
	"authentication",
	"hard_credit",
	"soft_rate",
	"server"
]);
/**
* Accounts one request may try.
*
* Not "all of them": every attempt costs a round-trip before the user sees a
* byte, and a pool whose every member is down must fail with a reason instead of
* turning one request into a slow tour of the roster.
*/
const MAX_POOL_ATTEMPTS = 3;
/**
* Stamp the catalog row's wire fields onto one chat request body.
*
* The OpenAI-shaped body DSH sends names only the catalog row id; it carries no
* `function` and no `config_name`. `llm_utils_chat` dispatches per function and
* refuses a model asked through the wrong one with code 4001 ("the param is
* invalid"), so the shim — which owns the catalog — resolves the row here and
* forwards the wire `function` / `config_name` (plus the model-specific
* `config_name` omission) to the upstream client. An unknown row is forwarded
* unchanged, preserving the client's own default/fallback behaviour.
*/
function stampWireTarget(raw, parsed, catalog) {
	const requested = typeof parsed.model === "string" ? parsed.model.trim() : "";
	if (requested === "") return raw;
	const key = requested.toLowerCase();
	const rows = catalog.current();
	const row = rows.find((model) => model.id.trim().toLowerCase() === key) ?? rows.find((model) => model.name.trim().toLowerCase() === key);
	if (row === void 0) return raw;
	const target = traeWireTarget(requested, row);
	let body;
	try {
		body = JSON.parse(raw);
	} catch {
		return raw;
	}
	body["model"] = target.model;
	body["config_name"] = target.model;
	if (target.omitConfigName) body["omit_config_name"] = true;
	else delete body["omit_config_name"];
	if (target.function !== void 0) body["function"] = target.function;
	return JSON.stringify(body);
}
function hostnameOfHost(host) {
	let hostname = host.trim().toLowerCase();
	if (hostname.startsWith("[")) {
		const end = hostname.indexOf("]");
		return end === -1 ? hostname : hostname.slice(0, end + 1);
	}
	const colon = hostname.lastIndexOf(":");
	if (colon !== -1 && /^\d+$/.test(hostname.slice(colon + 1))) hostname = hostname.slice(0, colon);
	return hostname;
}
function hostIsLoopback(host) {
	return host !== void 0 && host.trim() !== "" && LOOPBACK_HOSTS.has(hostnameOfHost(host));
}
function originIsLoopback(origin) {
	if (origin === void 0 || origin.trim() === "") return true;
	try {
		const hostname = new URL(origin).hostname;
		return LOOPBACK_HOSTS.has(hostname) || hostname === "::1";
	} catch {
		return false;
	}
}
function writeJson(res, status, body) {
	const payload = JSON.stringify(body);
	res.writeHead(status, {
		"Content-Type": "application/json",
		"Content-Length": Buffer.byteLength(payload)
	});
	res.end(payload);
}
function writeError(res, status, kind, message) {
	writeJson(res, status, { error: {
		message,
		type: kind,
		code: kind
	} });
}
/**
* Write a failure into an SSE body that has already started.
*
* The shape is OpenAI's own in-stream error payload (`data: {"error":{...}}`),
* because that is what an OpenAI-compatible reader understands: the `openai`
* SDK throws an `APIError` whose message is the `error.message` here, and the
* kernel classifies that text. A bare `[DONE]` would claim success; nothing at
* all is the truncated-200 case this exists to end (issue #85).
*
* Deliberately NOT followed by `[DONE]`: this is a failure, and a terminal
* "done" after it would let a client that only looks for the sentinel treat the
* turn as completed.
*/
function writeStreamError(res, failure) {
	const payload = JSON.stringify({ error: {
		message: failure.message,
		type: failure.kind,
		code: failure.kind,
		...failure.traeCode === void 0 ? {} : { trae_code: failure.traeCode }
	} });
	res.write(`data: ${payload}\n\n`);
	res.end();
}
function readBody(req) {
	return new Promise((resolve, reject) => {
		const chunks = [];
		let size = 0;
		req.on("data", (chunk) => {
			size += chunk.length;
			if (size > BODY_LIMIT) {
				reject(/* @__PURE__ */ new Error("request body too large"));
				req.destroy();
			} else chunks.push(chunk);
		});
		req.on("end", () => resolve(Buffer.concat(chunks)));
		req.on("error", reject);
	});
}
function createTraeShim(options) {
	/**
	* Resolve the route table. The single-client form becomes a one-entry table
	* labelled `solo`, so existing call sites and tests keep one code path.
	*/
	const routes = options.routes !== void 0 ? options.routes.map((route) => ({
		...route,
		secret: randomBytes(32).toString("base64url")
	})) : [{
		label: "solo",
		client: options.client,
		secret: randomBytes(32).toString("base64url")
	}];
	const secret = routes[0]?.secret ?? randomBytes(32).toString("base64url");
	const sockets = /* @__PURE__ */ new Set();
	const server = createServer((req, res) => {
		handle(req, res);
	});
	server.on("connection", (socket) => {
		sockets.add(socket);
		socket.once("close", () => sockets.delete(socket));
	});
	const ready = new Promise((resolve, reject) => {
		server.once("listening", resolve);
		server.once("error", reject);
	});
	server.listen(0, "127.0.0.1");
	/** Route whose secret matches the request's bearer, or `undefined`. */
	function routeOf(req) {
		const match = typeof req.headers.authorization === "string" ? /^Bearer\s+(.+)$/i.exec(req.headers.authorization.trim()) : null;
		if (match === null) return void 0;
		const actual = Buffer.from(match[1] ?? "");
		for (const route of routes) {
			const expected = Buffer.from(route.secret);
			if (actual.length === expected.length && timingSafeEqual(actual, expected)) return route;
		}
	}
	/**
	* Run one chat request, failing over across pooled accounts when the account
	* that was chosen cannot serve it (issue #44).
	*
	* The happy path makes exactly one upstream call, so a pool that is switched
	* off — or on, with the first choice healthy — costs nothing but one cheap
	* ranking lookup. A failure is reported to the pool BEFORE the decision to
	* retry, because a rate limit the pool never hears about is a rate limit it
	* will walk straight back into on the next request.
	*/
	async function chatWithFailover(route, raw, signal) {
		const pool = route.pool;
		let client = route.client;
		let accountId = pool === void 0 ? void 0 : await pool.prepare().catch(() => void 0);
		const tried = [];
		for (let attempt = 0;; attempt += 1) {
			const result = await client.chatStream(raw, signal);
			if (result.ok) return {
				kind: "stream",
				response: result.response,
				...accountId === void 0 ? {} : { accountId },
				...pool === void 0 ? {} : { pool }
			};
			const retryable = pool !== void 0 && !signal.aborted && FAILOVER_KINDS.has(result.kind);
			if (retryable && accountId !== void 0) await pool.failed(accountId, result.kind, result.message).catch(() => {});
			const failed = {
				kind: "failed",
				status: STATUS_BY_KIND[result.kind],
				code: result.kind,
				message: result.message
			};
			if (!retryable) return failed;
			if (accountId !== void 0) tried.push(accountId);
			const next = attempt + 1 >= MAX_POOL_ATTEMPTS ? void 0 : await pool.next(tried).catch(() => void 0);
			if (next === void 0) {
				const reason = await pool.shortfall(tried).catch(() => void 0);
				return reason === void 0 ? failed : {
					...failed,
					message: `${failed.message} (${reason})`
				};
			}
			client = next.client;
			accountId = next.accountId;
		}
	}
	async function handle(req, res) {
		try {
			if (!hostIsLoopback(req.headers.host)) return writeError(res, 403, "host_not_allowed", "Host must be loopback");
			if (!originIsLoopback(req.headers.origin)) return writeError(res, 403, "origin_not_allowed", "Origin must be loopback");
			const route = routeOf(req);
			if (route === void 0) return writeError(res, 401, "unauthorized", "Missing or invalid bearer");
			const url = req.url ?? "/";
			if (req.method === "GET" && (url === "/healthz" || url === "/healthz/")) return writeJson(res, 200, { ok: true });
			if (req.method === "GET" && (url === "/v1/models" || url === "/v1/models/")) return writeJson(res, 200, {
				object: "list",
				data: options.catalog.current().map((model) => ({
					id: model.id,
					object: "model",
					created: 0,
					owned_by: "trae"
				}))
			});
			if (req.method === "POST" && (url === "/v1/chat/completions" || url === "/v1/chat/completions/")) {
				if (typeof req.headers["content-type"] !== "string" || !req.headers["content-type"].toLowerCase().startsWith("application/json")) return writeError(res, 415, "unsupported_media_type", "Content-Type must be application/json");
				const raw = (await readBody(req)).toString("utf8");
				try {
					JSON.parse(raw);
				} catch {
					return writeError(res, 400, "invalid_json", "Request body must be valid JSON");
				}
				const parsed = JSON.parse(raw);
				options.logger?.warn("dsh-connect-trae: chat request received", {
					model: parsed.model,
					messages: Array.isArray(parsed.messages) ? parsed.messages.map((message) => typeof message === "object" && message !== null ? message["role"] ?? "?" : "?") : "(none)",
					toolCount: Array.isArray(parsed.tools) ? parsed.tools.length : 0,
					maxTokens: parsed.max_tokens,
					reasoningEffort: parsed.reasoning_effort,
					temperature: parsed.temperature,
					bodyBytes: raw.length
				});
				const controller = new AbortController();
				const abort = () => controller.abort();
				req.once("aborted", abort);
				req.socket.once("close", abort);
				const result = await chatWithFailover(route, stampWireTarget(raw, parsed, options.catalog), controller.signal);
				if (result.kind === "failed") return writeError(res, result.status, result.code, result.message);
				res.writeHead(200, {
					"Content-Type": "text/event-stream",
					"Cache-Control": "no-cache",
					"Connection": "keep-alive",
					"X-Accel-Buffering": "no"
				});
				const body = Readable.fromWeb(result.response.body);
				body.on("error", (error) => {
					const record = error instanceof Error ? {
						name: error.name,
						message: error.message,
						cause: error.cause ? String(error.cause) : void 0
					} : String(error);
					options.logger?.warn("dsh-connect-trae: upstream stream failed", record);
					if (!res.writableEnded) {
						if (error instanceof TraeStreamFailure) {
							if (FAILOVER_KINDS.has(error.kind) && result.accountId !== void 0 && result.pool !== void 0) result.pool.failed(result.accountId, error.kind, error.message).catch(() => {});
							if (controller.signal.aborted) {
								if (!res.writableEnded) res.end();
								return;
							}
							writeStreamError(res, error);
							return;
						}
						res.end();
					}
				});
				body.pipe(res);
				return;
			}
			writeError(res, 404, "not_found", `No such route: ${req.method} ${url}`);
		} catch (error) {
			options.logger?.error("dsh-connect-trae: shim request failed", error);
			if (!res.headersSent) writeError(res, 500, "internal", "Internal shim error");
			else if (!res.writableEnded) res.end();
		}
	}
	return {
		ready,
		baseUrl() {
			const address = server.address();
			if (address === null || typeof address === "string") throw new Error("trae shim is not listening");
			return `http://127.0.0.1:${address.port}`;
		},
		token: () => secret,
		tokenOf(label) {
			if (label === void 0) return secret;
			const route = routes.find((entry) => entry.label === label);
			if (route === void 0) throw new Error(`trae shim has no route named ${label}`);
			return route.secret;
		},
		close: () => new Promise((resolve, reject) => {
			for (const socket of sockets) socket.destroy();
			server.close((error) => error === void 0 ? resolve() : reject(error));
		})
	};
}
//#endregion
//#region vendor/trae/src/model-badge.ts
/**
* The one selector badge this plugin advertises on its own catalog rows.
*
* WHY A BADGE AT ALL, GIVEN THE CAPSULE ALREADY EXISTS. The picker's model label
* is a `single` slot: exactly one component renders, and it is called for EVERY
* provider's rows. Whichever plugin holds that cell is the only thing that can
* draw a sibling's capsule — and it can only draw what the sibling PUBLISHED,
* because `model.badge` is the only channel between them. So a connector that
* writes no badge has bare rows the moment another plugin wins the seat, no
* matter how carefully that plugin reproduces `badge`. See
* `docs/MODEL-LABEL-SPEC.md` (sibling `dsh-connect-workbuddy` repository), whose
* rules this file follows.
*
* UNAVAILABLE HOSTS. On 0.1.x there is no `badge` field at all; the registry
* drops the key and every row renders exactly as before. See `src/adapter.ts`
* for the conditional-spread that keeps this file compiling there.
*
* @module dsh-connect-trae/model-badge
*/
/**
* Why each promotion kind paints the way it does in the picker.
*
* MIRRORS `PROMO_TONES` IN `src/client/TraeModelLabel.tsx`, which is the chip
* this plugin draws on its own rows. The two must agree: when this plugin holds
* the label slot the same row is drawn by that component, and when a SIBLING
* holds it the row is drawn from this badge instead. One row, one colour.
*
* `subsidy` is the only negative-valence kind (`state-error`, red) because it is
* Trae paying part of the bill; `limited` warns, `offPeak` is the mildest.
*/
const PROMO_TONES = {
	subsidy: "warning",
	limited: "warning",
	offPeak: "info"
};
/**
* The badge one catalog row should carry, or `undefined` for none.
*
* WHY THE PROMOTION, AND NOT THE PRICE. A badge is the ONE thing a sibling can
* draw on this plugin's behalf, so it has to be the thing a user would act on.
* "This model is 50% off right now" changes the choice; a price that has been
* identical for months does not.
*
* WHY THE CLOCK IS READ HERE. `activityDiscount` rides along UNRESOLVED on the
* model entry precisely so the judgement happens where the row is drawn
* (`src/promo.ts` explains why freezing it at parse time would leave a night-time
* discount hanging there the next morning). `listModels()` IS that moment on the
* host side — it runs when the host builds the catalog — and the plugin asks the
* host to re-read the catalog via `llm/models-updated` whenever the card's own
* clock crosses a window boundary. So this is not "catalog data that ignores the
* clock"; it is a clock judgement made at each catalog rebuild.
*
* A NOTE ON WHAT WAS TRIED FIRST AND REJECTED. An earlier version advertised
* `creditMultiplier === 0` as "免费"/"Free". It never fired: every path that
* parses upstream's `consumption_rate` runs it through `finitePositive`
* (`src/solo.ts`, `src/model-metadata.ts`), which requires `> 0`, so a rate of
* `0` arrives as `undefined`. A multiplier of exactly `0` can only come from a
* saved `lastCatalog`, never from the live directory. Do not reintroduce a
* price-derived badge from that field.
*
* @param model - the catalog row about to be advertised.
* @param now - the clock the promotion is judged against. Passed in rather than
*        read from `Date.now()` so the caller owns the "one clock for the whole
*        catalog" decision and the tests can move time.
* @returns the badge, or `undefined` — never `null`. A `null` makes the host
*          registry throw inside `listModels`, which drops this provider's
*          ENTIRE catalog into `failures`, not just the decorated row.
*/
function traeModelBadge(model, now) {
	const promo = selectTraePromoBadge(model.activityDiscount, now, TRAE_PROMO_DEFAULT_TIME_ZONE);
	return promo === void 0 ? void 0 : badgeOfPromo(promo);
}
/**
* The picker's wording for one promotion.
*
* WHY THE UPSTREAM'S OWN WORDING AND NOT INVENTED COPY. The chip the plugin
* draws in its own card says "闲时 5 折"; the badge has to be recognisable as the
* same offer, so it reuses the same three phrasings with the same `promoZhe`
* figure. If a future kind has no wording here, it must NOT fall through to a
* generic "优惠" — an unlabelled capsule in the picker is worse than none.
*/
function badgeOfPromo(promo) {
	const zhe = promoZhe(promo.discountPercent);
	const percent = String(promo.percentOff);
	return {
		text: {
			en: PROMO_EN[promo.kind].replace("{percent}", percent),
			zh: PROMO_ZH[promo.kind].replace("{zhe}", zhe)
		},
		tone: PROMO_TONES[promo.kind]
	};
}
/**
* Pay ratio as the "折" figure a Chinese price tag uses: 50 → "5", 25 → "2.5".
*
* Duplicated from `src/client/TraeModelLabel.tsx` ON PURPOSE: that module is a
* client component and importing it from here would pull React into the host
* process. `tests/model-badge.spec.ts` asserts the two produce the same string
* for every percent the directory can publish, so they cannot drift silently.
*/
function promoZhe(discountPercent) {
	const zhe = Math.round(discountPercent * 10) / 100;
	return Number.isInteger(zhe) ? String(zhe) : zhe.toFixed(1);
}
/**
* English wording per kind.
*
* NOT a translation table of the Chinese strings: English has no "折", so the
* discount has to be restated as a percentage. Same number, different grammar.
*
* THE ENGLISH HERE IS SHORTER THAN THE CARD'S, BY DESIGN. `src/client/locales.ts`
* (the chip in this plugin's own settings card) says `Off-peak {percent}% off`;
* the badge cannot, because the picker enforces 12 graphemes and that phrasing is
* 17 at `percent = 100`. A settings row has room for the longer sentence; a
* picker row does not. The Chinese templates, where the two DO match exactly, are
* asserted in `tests/model-badge.spec.ts` — the English difference is deliberate
* and is not drift to "fix".
*/
const PROMO_EN = {
	limited: "Limited {percent}%",
	subsidy: "{percent}% off",
	offPeak: "Offpeak {percent}%"
};
/** Chinese wording per kind, matching the chip this plugin draws in its card. */
const PROMO_ZH = {
	limited: "限时 {zhe} 折",
	subsidy: "{zhe} 折",
	offPeak: "闲时 {zhe} 折"
};
//#endregion
//#region vendor/trae/src/pi-ai-runtime.ts
/**
* Which `@earendil-works/pi-ai` copy THIS plugin resolves at runtime, and which
* context shape that copy consumes (issue #27).
*
* WHY THIS EXISTS. The plugin declares pi-ai as a peer, so the module it
* imports is whatever the install provides — and the two generations consume
* DIFFERENT context shapes:
*
* - **modern** (0.86+): every public entry point calls `normalizeContext()`
*   once, so what reaches a provider is a normalized *transcript*:
*   `{ messages: [ { role: 'system', content, toolsAdded }, … ] }`. The system
*   prompt and the tool declarations live ONLY on that leading system message;
*   the top-level `systemPrompt` / `tools` fields are gone, and the api never
*   reads them back.
* - **legacy** (≤0.85): expects `{ systemPrompt, tools, messages }` and has no
*   branch for a `system` message inside `messages` at all. Its token estimator
*   crashes on one — `estimateMessageTokens` iterates the string `content`
*   character by character and reads `.name` off a character — and its wire
*   converter silently drops it.
*
* The mismatch is reachable in BOTH directions, because DSH itself spans both
* generations (`dsh-llm-pi-ai` ≤0.2.0-rc.1 declares `^0.85.1`; 0.2.0-rc.2 and
* later declare `^0.87.1`, 0.2.1-alpha.2 declares `^1.0.2`, and 0.2.1-rc.1 —
* a later desktop host — declares **`^1.1.0`**, which also stopped reading the
* top-level fields entirely), while this plugin accepts the whole range
* (`>=0.1.7-rc.1 <0.4.0-0`). DSH 0.3.0-rc.1 resolves pi-ai 1.9.x and is covered
* by the same modern branch. Whichever side is newer, the other one is wrong:
*
* | host | resolved api | outcome |
* |---|---|---|
* | legacy | legacy | fine |
* | legacy | modern | no crash, but prompt + tools silently LOST |
* | modern | legacy | CRASH: `Cannot read properties of undefined (reading 'length')` |
* | modern | modern | fine |
*
* THE BOUNDARY IS 0.86, NOT 0.87. Checked against the published tarballs:
* `dist/utils/transcript.js` — and with it `normalizeContext`, the
* `role === 'system'` estimator branch, and the switch away from reading
* `systemPrompt`/`tools` — first appears in **0.86.0**. A `>= 0.87` gate
* misclassifies 0.86.x as legacy and folds a context the modern api consumes
* natively, which deletes the only carrier of the prompt and the tools.
*
* HOW the generation is decided, in order:
*
* 1. **The manifest version** of the copy this plugin resolved. Numeric semver
*    comparison (`minor >= 86`), so `0.86.0` and the already-shipped `1.x` line
*    both land on modern, and `0.9.0` correctly sorts below `0.86.0`.
* 2. **The package's own layout**, when no version could be read: the transcript
*    module sits at `dist/utils/transcript.js` (the exports map's
*    `"./utils/*" → "./dist/utils/*.js"` convention is identical in every
*    published generation, 0.82 through 1.x).
*
* Both checks are deliberately resolver-independent. `import.meta.resolve()` is
* NOT used to answer this question: bundler-style resolvers (vite, and equally
* `vitest` under it) expand the `"./utils/*"` wildcard to a path and return it
* WITHOUT checking that the file exists, so a probe built on it answers "modern"
* for 0.85.1 — the exact false positive that would leave issue #27 unfixed while
* claiming to be capability-based. Reading the package directory cannot be
* fooled that way.
*
* The version is therefore the primary signal, and it also keeps the gate
* forward-compatible for free: a future 2.x needs no change here, whereas a
* file-name check alone would have to know about it.
*
* @module dsh-connect-trae/pi-ai-runtime
*/
let cached;
/** Resolve (once) which pi-ai copy this plugin runs against. */
function piAiRuntimeInfo() {
	cached ??= inspectResolvedPiAi();
	return cached;
}
function inspectResolvedPiAi() {
	const entry = resolveModuleFile();
	const root = entry === void 0 ? void 0 : findPackageRoot(entry);
	const version = root === void 0 ? void 0 : readVersion(root);
	return {
		generation: decidePiAiGeneration(version, root === void 0 ? void 0 : hasTranscriptModule(root)),
		version,
		resolvedFrom: root,
		inspected: root !== void 0
	};
}
/**
* The generation decision table, exported so every branch is pinned by tests
* rather than by a comment here — including the two this development tree can
* never reach (no local copy, and a copy with no readable version), which are
* exactly the states a market install founds its gate on.
*
* @param version - manifest version of the resolved copy, if readable.
* @param transcriptPresent - whether that copy actually ships
*   `dist/utils/transcript.js`; `undefined` when nothing was inspected.
*/
function decidePiAiGeneration(version, transcriptPresent) {
	const byVersion = generationOf(version);
	if (byVersion !== void 0) return byVersion;
	if (transcriptPresent === true) return "modern";
	if (transcriptPresent === false) return "legacy";
	return "modern";
}
/**
* The generation a version string belongs to, or `undefined` when the string
* cannot be read as a version at all.
*
* Only the minor of the `0.x` line matters for the boundary, and `major >= 1`
* is modern by definition (1.0.x is already in use by `dsh-llm-pi-ai@0.2.1-alpha.2`
* and consumes transcripts natively).
*/
function generationOf(version) {
	if (version === void 0) return void 0;
	const match = /^(\d+)\.(\d+)\./u.exec(version);
	if (match === null) return void 0;
	const major = Number(match[1]);
	const minor = Number(match[2]);
	if (major > 0) return "modern";
	return minor >= 86 ? "modern" : "legacy";
}
/**
* Whether the resolved package actually contains the transcript module.
*
* `dist/utils/transcript.js` is the file every modern generation ships and no
* legacy one has (checked: absent in 0.82.1 and 0.85.1; present in 0.86.0,
* 0.86.1, 0.87.1 and 1.0.2). Landing on the file directly, rather than asking a
* resolver to find it, is what keeps this honest under bundler-style resolution
* — see the module docstring.
*/
function hasTranscriptModule(packageRoot) {
	return existsSync(join(packageRoot, "dist", "utils", "transcript.js"));
}
/**
* The file the main entry resolved to; undefined when resolution itself fails.
*
* `import.meta.resolve` (not `require.resolve`): pi-ai's exports map exposes
* "." under the `import` condition only, so the CJS resolver refuses the bare
* specifier outright — the ESM resolver is the one this plugin actually imports
* with, so it is also the one whose answer is meaningful here. Only the package
* LOCATION is taken from it; the generation question is answered from disk.
*/
function resolveModuleFile() {
	try {
		return fileURLToPath(import.meta.resolve("@earendil-works/pi-ai"));
	} catch {
		return;
	}
}
/**
* The package directory owning `moduleFile`: `dist/index.js` sits directly
* inside the package, so walking up from the entry finds its manifest. The
* manifest is claimed only when its `name` matches, so a same-named ancestor (a
* pnpm virtual-store parent, for instance) cannot be misread.
*/
function findPackageRoot(moduleFile) {
	let directory = dirname(moduleFile);
	for (let depth = 0; depth < 4; depth++) {
		if (readManifest(directory)?.name === "@earendil-works/pi-ai") return directory;
		const parent = dirname(directory);
		if (parent === directory) return void 0;
		directory = parent;
	}
}
/** Version from the manifest already located by {@link findPackageRoot}. */
function readVersion(packageRoot) {
	const version = readManifest(packageRoot)?.version;
	return typeof version === "string" ? version : void 0;
}
function readManifest(directory) {
	try {
		const parsed = JSON.parse(readFileSync(join(directory, "package.json"), "utf8"));
		return typeof parsed === "object" && parsed !== null ? parsed : void 0;
	} catch {
		return;
	}
}
//#endregion
//#region vendor/trae/src/default-effort.ts
/**
* Which thinking level a model runs at when the caller names none.
*
* ## Why this module exists
*
* Trae's directory already tells us each model's own default level
* (`reasoning_effort_config.default_level`, parsed into `reasoning.defaultEffort`
* by `model-metadata.ts`) — measured 2026-11-03 on a live CN credential:
* `deepseek-v4.1-flash` says `high`, `glm-5.3` says `xhigh`. The card's meta row
* names the tiers it accepts, so the fact is known.
*
* DSH's model picker nevertheless reads **Default**, because the adapter never
* reports that level upward (`reasoning.defaultEffort` is absent from what
* {@link toPiModel} hands the kernel). The picker therefore cannot say which
* tier a request will run at, and the request itself carries no
* `reasoning_effort` — the upstream falls back to the same level it already
* published, so nothing is broken, but nothing is knowable either, and the user
* has no way to say "always use high on this model, regardless of what Trae
* ships as its default".
*
* ## The three seams that must agree (any one missing and the picker still says Default)
*
* 1. **The adapter** must report the level as `LlmResolvedModelInfo.reasoning.defaultEffort`.
*    The kernel materialises that into every request that names no effort
*    (`dsh-llm` `resolveCallWithInfo`: `const effective = requested ?? reasoning.defaultEffort`),
*    and DSH's model picker takes its "current level" from the same metadata.
* 2. **A per-model saved choice** must survive a settings save. The settings
*    channel rebuilds the whole region document through its schema, so a field
*    absent from that schema is dropped on every save — the failure that once
*    reset `wireConfigName` (see the `modelConfig` schema).
* 3. **The bridge** must translate the level it receives into Trae's wire name.
*    `solo-bridge.ts` already does exactly that through the model's own
*    `reasoningEfforts` table, and deletes the field when the model does not
*    advertise it — so a level is never sent under a name the vendor never said.
*
* ## Precedence
*
* The user's explicit choice > the level upstream declares > this model's own
* middle tier.
*
* @module dsh-connect-trae/default-effort
*/
/**
* The tier to fall back to when a model publishes a tier list but names no
* default of its own and the user has never chosen one.
*
* `medium` is tried first because it is the only middle tier shared by the
* families seen so far. It is deliberately not the only fallback: a model that
* publishes `low / high` (measured on `Doubao-Seed-2.1-Pro` and
* `step-5-preview`) has no `medium` at all, and picking its weakest tier instead
* would silently mean "thinking off" — that is not a fallback, that is the worst
* possible default.
*/
const TRAE_FALLBACK_EFFORT = "medium";
/**
* The tiers a model actually declares, filtered to ones DSH can name.
*
* Upstream's vocabulary is not DSH's: Trae publishes `light / high / extra_high`
* and the parser maps them to `low / high / xhigh` (`EFFORT_MAP`). Anything that
* still fails to land in DSH's six names is dropped rather than passed through —
* a level the kernel cannot name would be rejected with
* `UNSUPPORTED_REASONING_EFFORT` and take the whole request with it.
*
* The result keeps `TRAE_REASONING_EFFORTS` order, so it reads weakest-first.
*/
function declaredEfforts(model) {
	const supported = model.supported ?? [];
	return TRAE_REASONING_EFFORTS.filter((level) => supported.includes(level));
}
/**
* The tier this model should run at when a request names none.
*
* @param model - the model, with the tiers it declares and its upstream default.
* @param saved - the user's per-model choices (model id -> tier). A missing key
*   means the user never chose, which is different from choosing the tier that
*   happens to equal the upstream default.
* @returns a tier **this model declares**, or `undefined` when it declares none.
*/
function defaultEffortFor(model, saved = {}) {
	const declared = declaredEfforts(model);
	if (declared.length === 0) return void 0;
	const asked = saved[model.id];
	const chosen = declared.find((level) => level === asked);
	if (chosen !== void 0) return chosen;
	const upstream = declared.find((level) => level === model.defaultEffort);
	if (upstream !== void 0) return upstream;
	if (declared.includes("medium")) return TRAE_FALLBACK_EFFORT;
	return declared[Math.floor((declared.length - 1) / 2)];
}
/**
* Provider route this bundle owns for the CN **enterprise (tenant)** gateway.
*
* A separate provider id, not a mode switch, because the two pools bill
* differently: a tenant account (`tob_online`) is served by BOTH gateways with
* the SAME credential, and only the enterprise one draws on the enterprise
* pool. Exposing one id would force a per-call guess about who pays.
*
* It never falls back to the consumer pool: picking this provider is the user
* saying "bill the tenant", so a refusal is reported as an error instead of
* being silently re-run against the personal quota.
*/
const TRAE_ENTERPRISE_PROVIDER = "trae-enterprise";
const TRAE_STREAM_IDLE_TIMEOUT_MS = 3e5;
const INERT_AUTH = {
	credentials: {
		async read() {},
		async list() {
			return [];
		},
		async modify() {
			throw new Error("dsh-connect-trae has no pi-ai credential lifecycle");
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
/**
* The image-request policy this hand-built profile hands to `dsh-llm-pi-ai`.
*
* WHY THIS OBJECT IS SPELLED OUT. DSH's own config resolution (`resolveProfiles`
* in `dsh-llm-pi-ai`) defaults every route-level image bound. This plugin never
* runs that path: it builds `ResolvedPiAiProviderProfile` by hand from a live
* Trae catalog, so every field the host expects has to be named here or the
* bound silently does not apply.
*
* `maxRequestImages` / `imageOffloadCountQuantum` joined that contract in DSH
* 0.2.2-rc.1 (the required fields on `ResolvedPiAiProviderProfile`). The count
* bound is what turns a request carrying more images than a route accepts into
* the host's `IMAGE_OFFLOAD_REQUIRED` flow instead of an upstream rejection, and
* the quantum is how many of the oldest occurrences that flow offloads at once.
* Without them the host treats the route as count-unbounded — the pre-0.2.2
* behaviour, which is why 4.8.0 kept working — but the type contract no longer
* compiles, so they are declared here with the host's own defaults (50 / 10).
*
* `imageOffloadCountQuantum` must be a positive integer no greater than
* `maxRequestImages`; 10 ≤ 50 keeps the host's default ratio.
*
* THE PER-IMAGE CAP HAS TWO SPELLINGS, AND BOTH MUST BE STATED (issue #96).
* Up to 0.2.2 the RESOLVED profile carried `requestImageMaxBytes`; from 0.2.3
* the host renamed that field to `maxImageBytes` on the resolved profile
* (`resolveProfiles` maps the CONFIG spelling `requestImageMaxBytes` onto the
* RESOLVED spelling `maxImageBytes`). This route hand-builds its resolved
* profile — it never goes through `resolveProfiles()` — so neither the rename
* nor its default happens for it. Stating both is what keeps the 1 MiB cap on
* both host lines: 0.2.2 reads `requestImageMaxBytes`, 0.2.3 reads
* `maxImageBytes`, and each ignores the key it does not know.
*
* `requestImageBudgetCount` is REQUIRED from 0.2.3, where
* `resolveImageRequestBudget()` divides the aggregate byte budget by it:
*
*   allocated = floor(maxRequestImageBytes / requestImageBudgetCount / 4) * 3
*   cap       = min(allocated, maxImageBytes ?? catalogBytes ?? 1 MiB)
*
* Omitting it divided by `undefined` → `NaN`, and `NaN < 1` is false, so the
* host's own `INVALID_CONFIG` guard did NOT fire: the NaN travelled into the
* attachment layer and came back as `INVALID_ATTACHMENT_REF` ("Image request
* maxImageBytes must be a positive integer"). 0.2.2 never called that function,
* so the missing field was inert there — which is why this only broke on 0.2.3.
*
* THE DIVISOR IS NOT A TASTE SETTING EITHER. The resolved cap is
* `min(share, explicit cap)`, so a divisor whose equal share drops below 1 MiB
* silently replaces the pinned cap with a smaller number nobody chose. Each
* route therefore gets the LARGEST divisor whose share still clears 1 MiB:
*
*   consumer 20 MiB: 14 → 1_123_473   (15 → 1_048_575, ONE BYTE short)
*   enterprise 8 MiB: 5 → 1_258_290   ( 6 → 1_048_575, ONE BYTE short)
*
* The host's own default of 20 would yield 786_432 and 314_571 — the second is
* a 3.3x narrowing of the enterprise per-image cap, from a field nobody would
* look at. A smaller divisor is merely wasteful (it inflates a share the
* explicit cap clamps immediately), so the value is pinned per route rather
* than shared, and the numbers are asserted in tests/adapter-image-budget-023.
*
* The BYTE bound is the one field here that is not a host contract: it has to
* match the gateway at the other end, and the gateways disagree (issue #81).
* See {@link ENTERPRISE_MAX_REQUEST_IMAGE_BYTES}.
*/
const REQUEST_IMAGE_BUDGETS = {
	maxRequestImageBytes: 20971520,
	requestImagePixelBudget: 4194304,
	requestImageMaxBytes: 1048576,
	maxImageBytes: 1048576,
	maxRequestImages: 50,
	imageOffloadCountQuantum: 10,
	requestImageBudgetCount: 14
};
/**
* `requestImageBudgetCount` for the enterprise route.
*
* Separate from {@link REQUEST_IMAGE_BUDGETS} because the divisor depends on
* the route's own `maxRequestImageBytes`: that route carries 8 MiB, so the
* largest divisor keeping its share above 1 MiB is 5, not 14. Reusing 14 there
* would leave 449_388 bytes of share and silently cut the per-image cap to 43%
* of the value the same object declares.
*/
const ENTERPRISE_REQUEST_IMAGE_BUDGET_COUNT = 5;
/**
* Request-image byte bound for the enterprise route, in bytes (8 MiB).
*
* WHY THE HOST DEFAULT IS WRONG HERE. `maxRequestImageBytes` is not a taste
* setting — DSH compares it against the base64 aggregate of every image a
* request re-inlines, and raising `IMAGE_OFFLOAD_REQUIRED` is how the oldest
* images get replaced by placeholders and the request retried. That only works
* if the bound is BELOW what the gateway accepts: a bound above it means the
* host believes an unsendable request fits and sends it anyway.
*
* Measured 2026-11-09 with unauthenticated probes (openresty rejects on body
* size before authentication, so no credentials or credits are involved):
*
*   console.enterprise.trae.cn, /api/agent/v3/create_agent_task AND
*   /api/agent/v3/llm_utils_chat:
*     10_485_758 bytes -> 401        10_485_762 bytes -> 413
*     => the cap is exactly 10 MiB (10_485_760)
*
* The other two regions have no comparable cap: `trae-api-cn.mchost.guru`
* answered 401 at 48 MiB and `coresg-normal.trae.ai` at 20 MiB, so they keep
* the host default — lowering them would offload images those gateways accept.
*
* WHY 8 MiB AND NOT 10. The budget bounds the IMAGES; the request also carries
* the system prompt, tool declarations and message text. 8 MiB leaves 2 MiB of
* envelope. The failure this fixes: a real 15-image session reached 12.32 MB of
* base64 image payload, under the old 20 MiB budget and over the 10 MiB cap,
* and died at step 20 with `413 Request Entity Too Large`.
*
* THE 2 MiB ENVELOPE IS NOT ENOUGH FOR LONG SESSIONS (issue #116). This comment
* used to claim the measured requests "did not come close to" 2 MiB because
* tool declarations are only ~49 KB. That reasoning was wrong: tool
* declarations are FIXED, while the envelope's real occupant — message text —
* grows with the session. A reported 45-image session measured 8,220,408 B of
* base64 images (164 KiB UNDER this budget, so `requiredImageOffload()` returned
* 0 and offload never fired) plus ~2.13 MiB of text, for ~9.97 MiB against the
* 10 MiB cap. Every round then re-sent the same oversized body: permanent 413.
*
* This is NOT fixable by lowering the number. Any fixed envelope loses to text
* that grows without bound; lowering it only moves the cliff. The real defect
* is that `maxRequestImageBytes` bounds a PART while the gateway bounds the
* WHOLE body, and `/compact` cannot help because it replays the same prefix to
* reuse the KV cache — its request is never smaller than the one that failed.
* Reported upstream:
* https://github.com/deepseek-ai/deepseek-harness/discussions/15155
*
* Do NOT read this constant as a safety guarantee for long sessions.
*/
const ENTERPRISE_MAX_REQUEST_IMAGE_BYTES = 8388608;
/**
* Image-request budgets for one route.
*
* The byte bound is region-specific; every other field is shared. Kept as a
* function rather than two constants so the shared fields cannot drift apart.
*
* The enterprise arm overrides TWO fields, and they move together:
* `maxRequestImageBytes` shrinks to 8 MiB for issue #81, and
* `requestImageBudgetCount` shrinks with it so the equal share stays above the
* 1 MiB per-image cap. Overriding only the first would leave the divisor sized
* for a 20 MiB route and let the share — not the cap — decide the limit.
*
* The return type is the profile's own field types rather than
* `typeof REQUEST_IMAGE_BUDGETS`: that constant is `as const`, so its
* `maxRequestImageBytes` is the LITERAL `20_971_520` and the enterprise arm
* would not typecheck against it.
* @param providerId - the route whose gateway will receive the request.
*/
function requestImageBudgets(providerId) {
	return providerId === "trae-enterprise" ? {
		...REQUEST_IMAGE_BUDGETS,
		maxRequestImageBytes: ENTERPRISE_MAX_REQUEST_IMAGE_BYTES,
		requestImageBudgetCount: ENTERPRISE_REQUEST_IMAGE_BUDGET_COUNT
	} : REQUEST_IMAGE_BUDGETS;
}
function toPiModel(info, baseUrl, providerId, withRate = true) {
	return {
		id: info.id,
		name: traeModelDisplayName(info, withRate),
		api: "openai-completions",
		provider: providerId,
		baseUrl,
		input: traeInputModalities(info),
		cost: {
			input: 0,
			output: 0,
			cacheRead: 0,
			cacheWrite: 0
		},
		reasoning: info.reasoningEfforts !== void 0,
		...info.reasoningEfforts === void 0 ? {} : { 
		/**
		* Which DSH levels this model may be asked for, and under which wire name.
		*
		* Every level is read from the model's OWN advertised capability, never
		* hardcoded. `minimal / medium / max` used to be pinned to `null`, so a
		* level the upstream published could not be selected even after it was
		* parsed — the second of the three places issue #60 reported. `null`
		* still means "not offered", which is what a model that does not
		* advertise the level reports: nothing here fabricates a level.
		*
		* `off` stays `null` deliberately: Trae's wire has no "no reasoning"
		* spelling, so an explicit off is not something this provider can send.
		*/
thinkingLevelMap: {
			off: null,
			minimal: info.reasoningEfforts.minimal ?? null,
			low: info.reasoningEfforts.low ?? null,
			medium: info.reasoningEfforts.medium ?? null,
			high: info.reasoningEfforts.high ?? null,
			xhigh: info.reasoningEfforts.xhigh ?? null,
			max: info.reasoningEfforts.max ?? null
		} },
		contextWindow: servedContextWindow(info),
		...info.maxTokens === void 0 ? {} : { maxTokens: info.maxTokens },
		compat: { supportsReasoningEffort: info.reasoningEfforts !== void 0 }
	};
}
function isSystemMessage(message) {
	return typeof message === "object" && message !== null && message.role === "system";
}
/**
* The text of one system message: its `content` (a string, as
* `normalizeContext` writes, or text blocks, which a provider may send back)
* followed by its named `sections` — exactly the join pi-ai's own
* `getSystemMessageText` performs.
*
* `sections` is not decoration: it is the modern transcript's second carrier of
* prompt text ("named, ordered prompt sections rendered verbatim after
* content"). Folding `content` alone would silently drop a prompt that arrives
* section-shaped, which is the same asymmetric-loss failure this adapter exists
* to prevent.
*/
function systemTextOf(message) {
	const parts = [contentTextOf(message.content)];
	const sections = message.sections;
	if (typeof sections === "object" && sections !== null && !Array.isArray(sections)) {
		for (const text of Object.values(sections)) if (typeof text === "string") parts.push(text);
	}
	return parts.filter((part) => part.length > 0).join("\n\n");
}
function contentTextOf(content) {
	if (typeof content === "string") return content;
	if (!Array.isArray(content)) return "";
	const texts = [];
	for (const block of content) {
		if (typeof block !== "object" || block === null) continue;
		const candidate = block;
		if (candidate.type === "text" && typeof candidate.text === "string") texts.push(candidate.text);
	}
	return texts.join("\n\n");
}
/**
* Replay one transcript system message's tool deltas into `state`, the same
* merge pi-ai's own `getCurrentTools` performs: removals first, then additions,
* keyed by name so a mid-conversation redeclaration replaces the original.
*/
function replayToolState(message, state) {
	const removed = message.toolsRemoved;
	if (Array.isArray(removed)) for (const tool of removed) {
		const name = tool?.name;
		if (typeof name === "string") state.delete(name);
	}
	const added = message.toolsAdded;
	if (Array.isArray(added)) for (const tool of added) {
		const name = tool?.name;
		if (typeof name === "string") state.set(name, tool);
	}
}
/**
* Fold a NORMALIZED transcript back into the `{ systemPrompt, tools, messages }`
* shape a LEGACY (≤0.85) api consumes — issue #27's crash and its two silent
* siblings.
*
* WHY (issue #27). 0.86+ normalizes at every public entry point, and DSH's host
* calls `Models.streamSimple()`, so on a modern host the context arriving here
* ALWAYS carries its prompt and its tool declarations on a leading system
* message — the top-level fields are gone. A legacy api has no branch for that
* message: `estimateMessageTokens` iterates the string `content` character by
* character and reads `.name` off a character, throwing
* `Cannot read properties of undefined (reading 'length')` before the request
* is even built. That is what surfaced as `PI_AI_ERROR` with all-zero usage.
*
* The fold must carry MORE than the prompt. `toolsAdded` is the ONLY remaining
* carrier of the tool declarations once `normalizeContext` has run, and a
* legacy api reads tools exclusively from `context.tools` — so lifting the text
* alone would trade a loud crash for a silent one: a model that can never emit
* a `toolCall` because the request declared no tools.
*
* Shape-guarded, not version-guarded: it asks "is there a system message inside
* `messages`?" rather than "which pi-ai is loaded?". A version test would be
* wrong the moment either side moves, and this predicate is an identity for the
* legacy shape, so the ordinary path stays byte-for-byte untouched. WHICH
* branch runs at all IS generation-gated — see {@link withContextAdaptation}.
*
* Returns the SAME object when there is nothing to fold, so a legacy host
* (which never normalizes) pays one `Array.some` and nothing else.
*/
function adaptLegacyPiAiContext(context) {
	if (context === null || typeof context !== "object") return context;
	const messages = Array.isArray(context.messages) ? context.messages : void 0;
	if (messages === void 0) return context;
	if (!messages.some(isSystemMessage)) return context;
	const systemTexts = [];
	const rest = [];
	const toolState = /* @__PURE__ */ new Map();
	for (const message of messages) {
		if (!isSystemMessage(message)) {
			rest.push(message);
			continue;
		}
		const text = systemTextOf(message);
		if (text !== "") systemTexts.push(text);
		replayToolState(message, toolState);
	}
	const texts = [...context.systemPrompt === void 0 || context.systemPrompt === "" ? [] : [context.systemPrompt], ...systemTexts];
	const systemPrompt = texts.length > 0 ? texts.join("\n\n") : void 0;
	const promoted = Array.isArray(context.tools) ? void 0 : [...toolState.values()];
	return {
		...context,
		...systemPrompt === void 0 ? {} : { systemPrompt },
		...promoted === void 0 || promoted.length === 0 ? {} : { tools: promoted },
		messages: rest
	};
}
/**
* Lift the legacy `{ systemPrompt, tools, messages }` shape into the normalized
* transcript a MODERN (0.86+) api consumes — the reverse mismatch, and just as
* silent.
*
* WHY. DSH spans both generations (`dsh-llm-pi-ai` ≤0.2.0-rc.1 pins `^0.85.1`,
* while the 0.2.1-rc.1 desktop host pins `^1.1.0` and still emits the legacy
* envelope from its own `piContext()`)
* while this plugin may resolve a newer copy than its host. A LEGACY host never
* normalizes, so it hands the api the legacy shape; a modern api reads the
* prompt from a leading system message and the tools from its `toolsAdded`, and
* never looks at the top-level fields — so both are dropped without a sound.
* Verified against the published tarballs: the request that reaches the wire
* carries no system turn and `tools: []`. This is exactly the shape that
* `dsh-llm-pi-ai@0.2.1-rc.1` + `pi-ai@1.1.0` would hit unaided, which is why
* the wire-level matrix in `tests/pi-ai-context.spec.ts` pins both directions.
*
* Identity for anything already in transcript shape, and for a context with
* neither a prompt nor tools (pi-ai's own `createInitialSystemMessage` returns
* `undefined` there, keeping an empty transcript empty).
*/
function adaptModernPiAiContext(context) {
	if (context === null || typeof context !== "object") return context;
	const messages = Array.isArray(context.messages) ? context.messages : void 0;
	if (messages === void 0) return context;
	const prompt = context.systemPrompt;
	const tools = Array.isArray(context.tools) && context.tools.length > 0 ? context.tools : void 0;
	if (!(typeof prompt === "string" && prompt.length > 0) && tools === void 0) return context;
	const head = {
		role: "system",
		content: prompt ?? "",
		...tools === void 0 ? {} : { toolsAdded: tools }
	};
	const { systemPrompt: _lifted, tools: _liftedTools, ...rest } = context;
	return {
		...rest,
		messages: [head, ...messages]
	};
}
/**
* Wrap one pi-ai API module so BOTH stream entry points receive a context its
* own generation can consume.
*
* The gate is the copy THIS plugin resolved (see {@link piAiRuntimeInfo}) —
* what the host runs says nothing about it, because a nested copy on disk
* shadows host injection and vice versa. The wrapping is cheap and lazy: only
* `stream`/`streamSimple` are intercepted, the deferred-fetch entry points take
* no context and are passed through untouched, and each adapter function is an
* identity unless the context is actually the other generation's shape. So a
* healthy install does one `Array.some` per request.
*
* THE CAST IS THE CONTRACT (pi-ai 1.1.0). From 1.1.0 `ProviderStreams` takes
* `TranscriptContext`, a BRANDED type whose `unique symbol` member only
* `normalizeContext()` can produce — so a `Context` is no longer assignable and
* `tsc` reports `TS2345` at both call sites below. The brand cannot be acquired
* honestly here, for two reasons that are both deliberate:
*
* 1. This wrapper sits BELOW the normalizer. `Models.stream()`/`streamSimple()`
*    call `normalizeContext()` and hand a real transcript to the provider;
*    `createProvider()` passes it straight through to `api.stream`. So on the
*    modern path `adapt()` is an identity and the value already IS a branded
*    transcript at runtime — the type just cannot see it across that boundary.
* 2. The legacy path REQUIRES an unbranded shape. pi-ai ≤0.85 has no
*    `normalizeContext` and no transcript type at all, so its api expects
*    exactly the `{ systemPrompt, tools, messages }` object `adapt()` returns.
*
* So the value handed to `api` is "a context of the generation that api
* speaks", which no single edition's declared type names. Casting at this one
* boundary is what makes both generations expressible; deriving the type from
* the resolved copy instead would make the wrapper uncompilable against the
* other generation, which is the whole point of having it.
*/
function withContextAdaptation(api, generation) {
	const adapt = generation === "modern" ? adaptModernPiAiContext : adaptLegacyPiAiContext;
	const forApi = (context) => adapt(context);
	return {
		...api,
		stream: (model, context, options) => api.stream(model, forApi(context), options),
		streamSimple: (model, context, options) => api.streamSimple(model, forApi(context), options)
	};
}
/**
* The adapter, with the level each model runs at reported upward and the
* selector badge this plugin advertises on its own rows.
*
* WHY THIS SUBCLASS EXISTS. The kernel asks the adapter for a model's reasoning
* metadata and materialises `reasoning.defaultEffort` into every request that
* names no level (`dsh-llm` `resolveCallWithInfo`), and DSH's model picker reads
* the same field to say which level is current. This plugin knows the answer —
* Trae publishes a per-model default and the user may override it — but the
* hand-built provider cannot express a per-model default through pi-ai's `Model`
* (its shape has one `reasoning: boolean` for the whole row). Reporting it here,
* at the seam the kernel actually consults, is what makes the picker name a
* level instead of `Default`. See `default-effort.ts` for the precedence.
*
* Both overrides are deliberately narrow: each rewrites ONE field of an object
* the parent just built, and only where this plugin genuinely has something to
* say that the parent cannot.
*/
var DefaultEffortAdapter = class extends PiAiAdapter {
	/**
	* The level one model should run at; `undefined` means it offers no reasoning.
	*
	* Read on every resolution rather than captured once, so a catalog refresh or
	* a settings change reaches the very next request without a restart.
	*/
	defaultEffort;
	/**
	* The badge for one advertised row id, judged at a caller-supplied clock;
	* `undefined` means "say nothing".
	*
	* Looked up per row rather than precomputed, for the same reason as
	* `defaultEffort`: `listModels()` is answered from the LIVE catalog, which a
	* refresh can replace between two reads.
	*/
	badgeOf;
	constructor(config, defaultEffort = () => void 0, badgeOf = () => void 0) {
		super(config);
		this.defaultEffort = defaultEffort;
		this.badgeOf = badgeOf;
	}
	/**
	* Attach the selector badge to the rows this provider advertises.
	*
	* WHY OVERRIDE `listModels` SPECIFICALLY: `badge` travels the CATALOG path
	* only. `normalizeModelInfo` (exact-route resolution) does not copy it, and no
	* request or Session event carries it — the host's `LlmRuntime.listModels`
	* is the one place it is read off an adapter and forwarded. `PiAiAdapter`'s
	* own implementation never emits one, so a subclass has to add it here.
	*
	* WHY THE CONDITIONAL SPREAD, AND NOT `{ ...model, badge }`: hosts before
	* 0.2.2 have no `badge` on `LlmModelInfo` at all, and a literal `badge` key
	* would be rejected there as an unknown property — this file has to compile
	* against BOTH host lines. Spreading a variable dodges that check, and the
	* old registry silently drops the key, so a row degrades to exactly the name
	* it had before. `undefined` must therefore express "no badge"; a `null`
	* would throw inside the registry's `badge.text` and take the whole provider
	* out of the catalog (see `model-badge.ts`).
	*
	* ONE CLOCK FOR THE WHOLE CATALOG. `now` is fixed before the map, not inside
	* it: a promotion window can end between two rows, and two models of one
	* directory disagreeing about whether the same offer is running is a bug the
	* user sees as one row decorated and its neighbour not.
	*/
	async listModels(provider) {
		const models = await super.listModels(provider);
		const now = /* @__PURE__ */ new Date();
		return models.map((model) => {
			const badge = this.badgeOf(model.id, now);
			return {
				...model,
				...badge === void 0 ? {} : { badge }
			};
		});
	}
	resolveModel(provider, model, signal) {
		return super.resolveModel(provider, model, signal).then((info) => this.advertiseDefaultEffort(info));
	}
	prepareCall(provider, model, signal) {
		return super.prepareCall(provider, model, signal).then((call) => ({
			...call,
			model: this.advertiseDefaultEffort(call.model)
		}));
	}
	/**
	* Write the level into the model metadata.
	*
	* It must NEVER contradict the tier list: reporting a level the model does not
	* offer makes the kernel reject the request outright with
	* `INVALID_MODEL_REASONING` — far worse than the picker saying `Default`.
	*/
	advertiseDefaultEffort(info) {
		if (info.reasoning === void 0) return info;
		const effort = this.defaultEffort(info.id);
		if (effort === void 0) return info;
		if (!info.reasoning.efforts.some((level) => level.id === effort)) return info;
		if (info.reasoning.defaultEffort === effort) return info;
		return {
			...info,
			reasoning: {
				...info.reasoning,
				defaultEffort: ReasoningEffortId(effort)
			}
		};
	}
};
function createTraeAdapter(options) {
	const providerId = options.provider ?? "trae";
	const providerName = options.displayName ?? "Trae";
	const generation = options.piAiGeneration ?? piAiRuntimeInfo().generation;
	/**
	* The enterprise provider shows no rate: the multiplier belongs to the
	* consumer pool, and this provider bills the tenant pool.
	*/
	const showRate = options.provider !== TRAE_ENTERPRISE_PROVIDER;
	const buildModels = () => options.catalog.current().map((info) => toPiModel(info, `${options.shim.baseUrl()}/v1`, providerId, showRate));
	const provider = {
		...createProvider({
			id: providerId,
			name: providerName,
			auth: { apiKey: {
				name: "Trae loopback secret",
				async resolve({ credential }) {
					const apiKey = credential?.key;
					return apiKey === void 0 || apiKey.length === 0 ? void 0 : {
						auth: { apiKey },
						source: "Trae loopback"
					};
				}
			} },
			models: buildModels(),
			api: withContextAdaptation(openAICompletionsApi(), generation)
		}),
		getModels: () => buildModels()
	};
	const profile = {
		provider: providerId,
		displayName: providerName,
		streamIdleTimeoutMs: TRAE_STREAM_IDLE_TIMEOUT_MS,
		retryPolicy: resolveRetryPolicy(void 0, "dsh-connect-trae retryPolicy"),
		configuredMaxTokens: /* @__PURE__ */ new Map(),
		modelErrors: /* @__PURE__ */ new Map(),
		defaultContextWindow: FALLBACK_CONTEXT_WINDOW,
		...requestImageBudgets(providerId),
		piProvider: provider
	};
	let profiles = /* @__PURE__ */ new Map([[providerId, profile]]);
	/**
	* The level one model should run at, resolved from the LIVE catalog.
	*
	* The catalog, not the saved `lastCatalog`, because `catalog.current()` is
	* what the provider serves and what `toPiModel` sized the tier list from —
	* answering from a different source could name a level that row does not
	* offer, which the kernel rejects.
	*/
	const resolveDefaultEffort = (model) => {
		const info = options.catalog.current().find((entry) => entry.id === model);
		if (info === void 0 || info.reasoning === void 0) return void 0;
		return defaultEffortFor({
			id: info.id,
			supported: info.reasoning.supported,
			defaultEffort: info.reasoning.defaultEffort
		}, options.defaultEfforts?.() ?? {});
	};
	/**
	* The badge for one advertised row, resolved from the LIVE catalog.
	*
	* `catalog.current()` for the same reason `resolveDefaultEffort` reads it:
	* those are the rows this provider actually serves, so the badge describes the
	* promotion running RIGHT NOW rather than one saved earlier.
	*
	* ONE CLOCK PER CALL, NOT PER ROW. `listModels()` maps over every row, so
	* reading `Date.now()` per row would let a window boundary fall between two
	* rows of the same catalog — one model marked "闲时 5 折" and the next not, in
	* the same menu, from the same clock tick that never happened. `listModels`
	* fixes the instant once and passes it here.
	*
	* THE ENTERPRISE ROUTE IS NOT SPECIAL-CASED. The badge now describes a
	* promotion rather than a consumer-pool price, and `activity_discount` is a
	* property of the row's own config, so a tenant row that publishes one is
	* genuinely discounted for that tenant. The `showRate` suppression stays where
	* it belongs: the NAME still omits the multiplier there.
	*/
	const resolveBadge = (model, now) => {
		const info = options.catalog.current().find((entry) => entry.id === model);
		return info === void 0 ? void 0 : traeModelBadge(info, now);
	};
	return {
		adapter: new DefaultEffortAdapter({
			profiles: () => profiles,
			auth: INERT_AUTH,
			resolveApiKey: async () => options.secret ?? options.shim.token(),
			...options.resolveAttachments === void 0 ? {} : { resolveAttachments: options.resolveAttachments }
		}, resolveDefaultEffort, resolveBadge),
		invalidate() {
			profiles = /* @__PURE__ */ new Map([[providerId, profile]]);
		}
	};
}
//#endregion
//#region src/trae-checkin.ts
const beijingDay = (now) => new Date(now + 288e5).toISOString().slice(0, 10);
const accountKey = (id) => createHash("sha256").update(id).digest("hex").slice(0, 24);
/** Single-flight, disk-backed guard. Always reconcile server state before a write. */
function createDailyCheckin(deps) {
	let inflight;
	const run = async () => {
		const now = deps.now?.() ?? Date.now();
		const identity = await deps.account();
		if (identity === void 0) return void 0;
		const account = accountKey(identity);
		const day = beijingDay(now);
		const stored = await deps.read();
		if (stored?.day === day && stored.account === account && ([
			"claimed",
			"already",
			"device-already"
		].includes(stored.outcome) || now < stored.retryAt)) return stored;
		const attempts = stored?.day === day && stored.account === account ? stored.attempts + 1 : 1;
		let outcome = "failed";
		try {
			const status = await deps.status();
			if (status.checkedIn) outcome = "already";
			else if (status.didCheckedIn) outcome = "device-already";
			else if (!status.enabled) outcome = "disabled";
			else {
				const claim = await deps.claim();
				if (claim.claimed) outcome = "claimed";
				else if (claim.code === 9095) outcome = "device-already";
			}
		} catch {}
		const state = {
			day,
			account,
			outcome,
			attempts,
			retryAt: now + Math.min(36e5, 3e5 * 2 ** Math.min(attempts - 1, 4))
		};
		await deps.write(state);
		return state;
	};
	return { run() {
		if (inflight) return inflight;
		inflight = run().finally(() => {
			inflight = void 0;
		});
		return inflight;
	} };
}
//#endregion
//#region src/account-model-route.ts
/** Shared routing syntax; safe to import in both host and browser bundles. */
function accountModelId(account, model) {
	return `account:${encodeURIComponent(account)}:${encodeURIComponent(model)}`;
}
function parseAccountModelId(value) {
	if (!value.startsWith("account:")) return void 0;
	const match = /^account:([^:]+):([^:]+)$/.exec(value);
	if (!match) throw new Error("Invalid account model route");
	try {
		return {
			account: decodeURIComponent(match[1]),
			model: decodeURIComponent(match[2])
		};
	} catch {
		throw new Error("Invalid account model route");
	}
}
//#endregion
//#region src/account-adapter.ts
/** Combine saved account selections while preserving each protocol adapter's wire contract. */
var AccountModelAdapter = class extends LlmAdapter {
	options;
	adapters = /* @__PURE__ */ new Map();
	constructor(options) {
		super();
		this.options = options;
	}
	providerInfo(provider) {
		return this.options.fallback.providerInfo(provider);
	}
	providerRetryPolicy(provider) {
		return this.options.fallback.providerRetryPolicy(provider);
	}
	owns(account) {
		return (account.provider ?? "codebuddy-cli") === this.options.provider;
	}
	async bound(id) {
		const account = (await this.options.accounts.read()).accounts[id];
		if (!account || !this.owns(account)) throw new Error("Model account was removed or is unavailable");
		const adapter = await this.options.adapterFor(id);
		this.adapters.set(id, adapter);
		return adapter;
	}
	async listModels(provider) {
		const document = await this.options.accounts.read();
		const accounts = Object.values(document.accounts).filter((a) => this.owns(a));
		if (accounts.length === 0) return this.options.fallback.listModels(provider);
		return (await Promise.all(accounts.map(async (account) => {
			try {
				const models = await (await this.bound(account.id)).listModels(provider);
				const latest = (await this.options.accounts.read()).accounts[account.id];
				if (!latest || !this.owns(latest)) return [];
				const selected = latest.enabledModels === void 0 ? this.options.defaultModels?.() : latest.enabledModels;
				const all = selected == null || this.options.provider === "codebuddy-cli" && selected.length === 0;
				return models.filter((m) => all || selected.includes(m.id)).map((m) => ({
					...m,
					id: accountModelId(account.id, m.id),
					name: `${m.name} · ${latest.nickname ?? latest.uid ?? latest.id}`
				}));
			} catch {
				return [];
			}
		}))).flat();
	}
	async resolveModel(provider, model, signal) {
		const route = parseAccountModelId(model);
		if (!route) return this.options.fallback.resolveModel(provider, model, signal);
		return {
			...await (await this.bound(route.account)).resolveModel(provider, route.model, signal),
			id: model
		};
	}
	async prepareCall(provider, model, signal) {
		const route = parseAccountModelId(model);
		if (!route) return this.options.fallback.prepareCall(provider, model, signal);
		const prepared = await (await this.bound(route.account)).prepareCall(provider, route.model, signal);
		return {
			model: {
				...prepared.model,
				id: model
			},
			stream: (options) => prepared.stream({
				...options,
				model: route.model
			})
		};
	}
	async *stream(options) {
		yield* (await this.prepareCall(options.provider, options.model, options.signal)).stream(options);
	}
	imageRequestPricing(provider, model) {
		const route = parseAccountModelId(model);
		return (route ? this.adapters.get(route.account) ?? this.options.fallback : this.options.fallback).imageRequestPricing(provider, route?.model ?? model);
	}
	imageRequestTarget(...args) {
		const [provider, model, image] = args;
		const route = parseAccountModelId(model);
		return (route ? this.adapters.get(route.account) ?? this.options.fallback : this.options.fallback).imageRequestTarget(provider, route?.model ?? model, image);
	}
};
//#endregion
//#region src/trae-operations.ts
function whole(value) {
	return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}
/**
* Bring a stored state to "now": reset the counter when the learned window
* ended, or (when no reset instant is known) when the Beijing day changed.
* The learned quota survives the reset so the next window starts with a
* remaining count instead of blanking out.
*/
function normalized(state, nowMs) {
	const day = beijingDay(nowMs);
	if (state === void 0) return {
		day,
		used: 0
	};
	const quota = state.quota === void 0 ? {} : { quota: state.quota };
	const dimension = state.dimension === void 0 ? {} : { dimension: state.dimension };
	if (state.resetsAtMs !== void 0) {
		if (nowMs < state.resetsAtMs) return {
			...state,
			day,
			used: whole(state.used)
		};
		return {
			day,
			used: 0,
			...quota,
			...dimension
		};
	}
	if (state.day !== day) return {
		day,
		used: 0,
		...quota,
		...dimension
	};
	return {
		...state,
		day,
		used: whole(state.used)
	};
}
/**
* Account for one accepted chat call. Only call this once TRAE has accepted
* the request (a refusal such as 4031 does not consume quota).
*/
function recordTraeCall(state, nowMs) {
	const next = normalized(state, nowMs);
	return {
		...next,
		used: next.used + 1
	};
}
/** Merge quota facts from a TRAE `event:error` frame (code 4031). */
function recordTraeQuota(state, snapshot, nowMs) {
	const next = normalized(state, nowMs);
	const upstreamUsed = snapshot.used === void 0 ? void 0 : whole(snapshot.used);
	const used = upstreamUsed === void 0 ? next.used : Math.max(next.used, upstreamUsed);
	const quota = snapshot.quota !== void 0 ? whole(snapshot.quota) : next.quota;
	const dimension = snapshot.dimension ?? next.dimension;
	let resetsAtMs = snapshot.resetsAtMs ?? next.resetsAtMs;
	if (resetsAtMs !== void 0 && resetsAtMs <= nowMs) resetsAtMs = void 0;
	return {
		day: next.day,
		used,
		...quota === void 0 ? {} : { quota },
		...dimension === void 0 ? {} : { dimension },
		...resetsAtMs === void 0 ? {} : { resetsAtMs }
	};
}
/** What the status document and the composer dock show for this account. */
function viewTraeOperations(state, nowMs) {
	const next = normalized(state, nowMs);
	const view = { used: next.used };
	if (next.quota !== void 0) {
		view.quota = next.quota;
		view.remaining = Math.max(0, next.quota - next.used);
	}
	if (next.resetsAtMs !== void 0) view.resetsAtMs = next.resetsAtMs;
	if (next.dimension !== void 0) view.dimension = next.dimension;
	return view;
}
//#endregion
//#region src/trae-integration.ts
async function readJson(path) {
	try {
		return JSON.parse(await readFile(path, "utf8"));
	} catch (error) {
		if (error.code === "ENOENT") return void 0;
		throw new Error("TRAE local state is unreadable");
	}
}
const outcomeMessages = {
	claimed: "今天已领取签到积分",
	already: "今天已签到",
	"device-already": "此设备今天已参与签到",
	disabled: "服务器未开放签到",
	failed: "签到失败，请稍后重试"
};
function traeCredits(snapshot, now = Date.now()) {
	const accounts = snapshot.packs.map((pack) => {
		const total = pack.creditsLimit ?? 0;
		const used = pack.consumedCredits ?? 0;
		const expired = pack.endTimeMs > 0 && pack.endTimeMs <= now;
		return {
			packageCode: pack.entitlementId,
			packageName: pack.displayDesc,
			total,
			size: total,
			used,
			remain: Math.max(0, total - used),
			expired,
			expiringSoon: !expired && pack.endTimeMs > 0 && pack.endTimeMs - now <= 6048e5,
			...pack.endTimeMs > 0 ? { expireAtMs: pack.endTimeMs } : {}
		};
	});
	return {
		total: Math.max(0, snapshot.summary.totalAmount - snapshot.summary.consumedAmount),
		accounts
	};
}
/** One account store and one scheduler; protocol clients remain provider-specific. */
function applyTraeIntegration(ctx, accounts) {
	const home = resolveDshHome();
	const shutdown = new AbortController();
	const signal = () => AbortSignal.any([shutdown.signal, AbortSignal.timeout(3e4)]);
	const identity = () => resolveTraeIdentity(traeStorageCandidates(), "cn");
	const localStore = new TraeCredentialStore({
		region: "cn",
		edition: "cn",
		ownPath: join(home, "codebuddy-trae.auth.json"),
		refresh: async (credential) => refreshTraeCredential(credential, void 0, await identity())
	});
	let selected;
	const catalogs = /* @__PURE__ */ new Map();
	const refreshing = /* @__PURE__ */ new Map();
	const balances = /* @__PURE__ */ new Map();
	const refreshTokens = /* @__PURE__ */ new Map();
	const operations = /* @__PURE__ */ new Map();
	const operationWrites = /* @__PURE__ */ new Map();
	const operationPath = (key) => join(home, `codebuddy-trae.ops.${key}.json`);
	const readOperations = async (key) => {
		const saved = operations.get(key);
		if (saved !== void 0) return saved;
		const stored = await readJson(operationPath(key)).catch(() => void 0);
		if (stored !== void 0) operations.set(key, stored);
		return stored;
	};
	const updateOperations = (key, change) => {
		const next = (operationWrites.get(key) ?? Promise.resolve()).then(async () => {
			const updated = change(await readOperations(key), Date.now());
			operations.set(key, updated);
			await writeFileAtomic(operationPath(key), JSON.stringify(updated, null, 2), { mode: 384 });
		}).catch(() => {});
		operationWrites.set(key, next);
	};
	const operationsFor = async (id) => {
		const owner = (await accounts.read()).accounts[id];
		const uid = owner?.trae?.userId ?? owner?.uid;
		if (uid === void 0) return { used: 0 };
		const key = accountKey(uid);
		await (operationWrites.get(key) ?? Promise.resolve());
		return viewTraeOperations(await readOperations(key), Date.now());
	};
	const chatHooks = {
		onCall: (credential) => {
			updateOperations(accountKey(credential.userId), (state, now) => recordTraeCall(state, now));
		},
		onQuota: (credential, snapshot) => {
			updateOperations(accountKey(credential.userId), (state, now) => recordTraeQuota(state, snapshot, now));
		}
	};
	let invalidate;
	const current = async (id) => {
		const value = (await accounts.read()).accounts[id];
		if (value?.provider !== "trae" || !value.trae) throw new Error("TRAE account not found");
		const token = value.trae;
		if (token.expiresAtMs > Date.now() + 6e4) return token;
		let pending = refreshTokens.get(id);
		if (!pending) {
			pending = (async () => {
				const refreshed = {
					...token,
					...await refreshTraeCredential(token, void 0, await identity()),
					source: "dsh"
				};
				await accounts.updateTrae(id, refreshed);
				return refreshed;
			})().finally(() => {
				refreshTokens.delete(id);
			});
			refreshTokens.set(id, pending);
		}
		return pending;
	};
	const usageFor = (id) => new TraeUsageClient({
		credential: () => current(id),
		deviceId: async () => (await identity()).deviceId
	});
	const refresh = async (id, force = false) => {
		if (!force && Date.now() - (catalogs.get(id)?.at ?? 0) < 3e5) return;
		let pending = refreshing.get(id);
		if (!pending) {
			pending = (async () => {
				const credential = () => current(id);
				const client = new TraeSoloUpstreamClient({
					credential,
					identity
				});
				const remote = new TraeSoloRemoteCatalogClient({ credential });
				const [wire, discovered] = await Promise.all([client.fetchModels(signal()), remote.fetchModels(signal())]);
				const rows = deriveCatalog(mergeTraeModelSources(discovered, wire), /* @__PURE__ */ new Set());
				if ((await accounts.read()).accounts[id]?.provider === "trae") catalogs.set(id, {
					at: Date.now(),
					rows
				});
				invalidate?.();
			})().finally(() => {
				refreshing.delete(id);
			});
			refreshing.set(id, pending);
		}
		await pending;
	};
	const balance = async (id) => {
		const saved = balances.get(id);
		if (saved && Date.now() - saved.at < 3e4) return saved.credits;
		const credits = traeCredits(await usageFor(id).snapshot(signal()));
		balances.set(id, {
			at: Date.now(),
			credits
		});
		return credits;
	};
	const daily = /* @__PURE__ */ new Map();
	const checkIn = async (id) => {
		const token = await current(id);
		let runner = daily.get(id);
		if (!runner) {
			const path = join(home, `codebuddy-trae.checkin.${accountKey(token.userId)}.json`);
			runner = createDailyCheckin({
				account: async () => (await current(id)).userId,
				read: async () => await readJson(path) ?? await readJson(join(home, "codebuddy-trae.checkin.json")),
				write: (state) => writeFileAtomic(path, JSON.stringify(state, null, 2), { mode: 384 }),
				status: () => usageFor(id).checkinStatus(signal()),
				claim: () => usageFor(id).claimCheckin(signal())
			});
			daily.set(id, runner);
		}
		const outcome = (await runner.run())?.outcome ?? "failed";
		const status = outcome === "claimed" ? "ok" : ["already", "device-already"].includes(outcome) ? "already" : "failed";
		await accounts.recordCheckIn(id, beijingDay(Date.now()), status);
		balances.delete(id);
		return {
			status,
			message: outcomeMessages[outcome] ?? outcomeMessages.failed
		};
	};
	const webAccount = async (summary) => {
		let state = await readJson(join(home, `codebuddy-trae.checkin.${accountKey(summary.uid)}.json`)) ?? await readJson(join(home, "codebuddy-trae.checkin.json"));
		if (state?.day !== beijingDay(Date.now()) || state.account !== accountKey(summary.uid)) state = void 0;
		const result = {
			...summary,
			provider: "trae",
			...state?.outcome === "device-already" ? { checkInMessage: "设备今天已参与" } : {},
			checkedInToday: summary.lastCheckIn?.date === beijingDay(Date.now()) && summary.lastCheckIn.result !== "failed" || !!state && [
				"claimed",
				"already",
				"device-already"
			].includes(state.outcome)
		};
		try {
			return {
				...result,
				credits: await balance(summary.id),
				creditUpdatedAtMs: Date.now()
			};
		} catch {
			return {
				...result,
				creditError: "TRAE 积分读取失败，请重新登录或稍后刷新"
			};
		}
	};
	const syncSelected = async () => {
		const document = await accounts.read();
		selected = document.activeId ? document.accounts[document.activeId] : void 0;
		invalidate?.();
	};
	const importLocal = async (activate = true) => {
		const token = await localStore.current();
		if (!token) throw new Error("请先在本机 TRAE 国内版登录，然后再次点击添加账号");
		const credits = traeCredits(await new TraeUsageClient({
			credential: async () => token,
			deviceId: async () => (await identity()).deviceId
		}).snapshot(signal()));
		const id = `trae-${accountKey(token.userId)}`;
		const before = await accounts.read();
		const existing = before.accounts[id];
		const legacy = existing ? void 0 : await readJson(join(home, "codebuddy-trae.preferences.json"));
		await accounts.add({
			...existing,
			id,
			provider: "trae",
			trae: {
				...token,
				source: "dsh"
			},
			uid: token.userId,
			...token.accountName ? { nickname: token.accountName } : {},
			domain: "cn",
			accessToken: token.accessToken,
			refreshToken: token.refreshToken ?? "",
			expiresAtMs: token.expiresAtMs,
			...!existing && legacy ? { enabledModels: legacy.enabled ? legacy.enabledModels : [] } : {}
		});
		const priorCheckIn = await readJson(join(home, "codebuddy-trae.checkin.json"));
		if (!existing?.lastCheckIn && priorCheckIn?.account === accountKey(token.userId) && priorCheckIn.day === beijingDay(Date.now()) && [
			"claimed",
			"already",
			"device-already"
		].includes(priorCheckIn.outcome)) await accounts.recordCheckIn(id, priorCheckIn.day, priorCheckIn.outcome === "claimed" ? "ok" : "already");
		if (activate) await accounts.setActive(id);
		else if (!before.activeId) await accounts.clearActive();
		balances.set(id, {
			at: Date.now(),
			credits
		});
		await syncSelected();
		refresh(id).catch(() => {});
		return webAccount((await accounts.summaries()).find((s) => s.id === id));
	};
	const selection = async () => {
		await syncSelected();
		if (selected?.provider !== "trae") throw new Error("请先在账号管理切换到 TRAE 账号");
		const id = selected.id;
		await refresh(id);
		const enabled = (await accounts.read()).accounts[id]?.enabledModels ?? null;
		return {
			choices: (catalogs.get(id)?.rows ?? []).map((m) => ({
				id: m.id,
				name: m.name,
				enabled: enabled === null || enabled.includes(m.id)
			})),
			restricted: enabled !== null,
			writable: true
		};
	};
	const catalog = new TraeCatalog("cn");
	catalog.current = () => {
		if (selected?.provider !== "trae") return [];
		const rows = catalogs.get(selected.id)?.rows ?? [];
		return selected.enabledModels == null ? rows : rows.filter((m) => selected.enabledModels.includes(m.id));
	};
	const credential = async () => {
		const document = await accounts.read();
		const id = document.activeId;
		if (!id || document.accounts[id]?.provider !== "trae") throw new Error("请先切换到 TRAE 账号");
		return current(id);
	};
	const shim = createTraeShim({
		catalog,
		client: new TraeSoloUpstreamClient({
			credential,
			identity,
			...chatHooks
		})
	});
	const accountShims = /* @__PURE__ */ new Set();
	const accountAdapters = /* @__PURE__ */ new Map();
	const pendingAdapters = /* @__PURE__ */ new Map();
	const adapterFor = async (id) => {
		if (shutdown.signal.aborted) throw new Error("Plugin stopped");
		let pending = pendingAdapters.get(id);
		if (!pending) {
			pending = (async () => {
				const ownCatalog = new TraeCatalog("cn");
				ownCatalog.current = () => catalogs.get(id)?.rows ?? [];
				const ownShim = createTraeShim({
					catalog: ownCatalog,
					client: new TraeSoloUpstreamClient({
						credential: () => current(id),
						identity,
						...chatHooks
					})
				});
				accountShims.add(ownShim);
				await ownShim.ready;
				if (shutdown.signal.aborted) throw new Error("Plugin stopped");
				const own = createTraeAdapter({
					shim: ownShim,
					catalog: ownCatalog,
					displayName: "TRAE",
					resolveAttachments: () => ctx.get("attachments")
				});
				accountAdapters.set(id, own);
				return own;
			})();
			pendingAdapters.set(id, pending);
			pending.catch(() => {
				pendingAdapters.delete(id);
			});
		}
		const own = await pending;
		await refresh(id);
		return own.adapter;
	};
	ctx.effect(() => () => {
		shutdown.abort();
		shim.close();
		for (const ownShim of accountShims) ownShim.close();
	});
	const ready = shim.ready.then(async () => {
		if (shutdown.signal.aborted) return;
		const adapter = createTraeAdapter({
			shim,
			catalog,
			displayName: "TRAE",
			resolveAttachments: () => ctx.get("attachments")
		});
		invalidate = () => {
			adapter.invalidate();
			for (const own of accountAdapters.values()) own.invalidate();
			ctx.emit("llm/models-updated", "trae");
		};
		const release = ctx.llm.registerAdapter(["trae"], new AccountModelAdapter({
			provider: "trae",
			accounts,
			adapterFor,
			fallback: adapter.adapter
		}));
		const directory = ctx.llm.registerConfigurableProviders([{
			provider: "trae",
			displayName: "TRAE",
			settingsNs: "llm-codebuddy-cli",
			settingsPath: [],
			declared: false
		}]);
		ctx.effect(() => () => {
			release();
			directory();
		});
		if (!(await accounts.summaries()).some((s) => s.provider === "trae") && await readJson(join(home, "codebuddy-trae.auth.json"))) await importLocal(false).catch(() => {});
		await syncSelected();
		if (selected?.provider === "trae") await refresh(selected.id);
	}).catch(() => {
		ctx.logger.warn("TRAE initialization failed; reselect or sign in again");
	});
	return {
		ready,
		active: () => selected?.provider === "trae",
		accountChanged: async () => {
			await ready;
			await syncSelected();
			if (selected?.provider === "trae") await refresh(selected.id).catch(() => {});
		},
		login: async () => {
			try {
				return await importLocal();
			} catch {
				throw new Error("TRAE 账号添加失败，请先在本机 TRAE 国内版登录后重试");
			}
		},
		webAccount,
		selection,
		checkIn,
		setModels: async (ids) => {
			const before = (await accounts.read()).activeId;
			const value = await selection();
			if (ids.some((id) => !value.choices.some((m) => m.id === id))) throw new Error("unknown model");
			const id = (await accounts.read()).activeId;
			if (!id || id !== before) throw new Error("账号已切换，请刷新模型页后重试");
			await accounts.setModels(id, [...ids]);
			await syncSelected();
			return selection();
		},
		status: async (accountId) => {
			const document = await accounts.read();
			const id = accountId ?? document.activeId;
			const owner = id ? document.accounts[id] : void 0;
			if (!id || owner?.provider !== "trae") return { status: "signed-out" };
			const base = {
				status: "signed-in",
				nickname: owner.nickname ?? owner.uid,
				domain: "TRAE CN",
				source: "dsh",
				expiresAt: owner.expiresAtMs
			};
			let models;
			try {
				await refresh(id);
				const enabled = (await accounts.read()).accounts[id]?.enabledModels ?? null;
				models = {
					choices: (catalogs.get(id)?.rows ?? []).map((m) => ({
						id: m.id,
						name: m.name,
						enabled: enabled === null || enabled.includes(m.id)
					})),
					restricted: enabled !== null,
					writable: true
				};
			} catch {}
			const catalog = {
				rates: {},
				names: Object.fromEntries((catalogs.get(id)?.rows ?? []).map((m) => [m.id, m.name]))
			};
			const operations = await operationsFor(id);
			try {
				return {
					...base,
					operations,
					catalog,
					...models ? { selection: models } : { modelsUnavailable: true },
					credits: await balance(id)
				};
			} catch {
				return {
					...base,
					operations,
					catalog,
					...models ? { selection: models } : { modelsUnavailable: true },
					creditsError: "TRAE 积分读取失败，请重新登录或稍后刷新"
				};
			}
		},
		stats: async () => {
			await syncSelected();
			if (selected?.provider !== "trae") throw new Error("TRAE account not active");
			const id = selected.id;
			balances.delete(id);
			await balance(id);
			const day = beijingDay(Date.now());
			return {
				status: "partial",
				rangeStart: day,
				rangeEnd: day,
				collectedAt: Date.now(),
				usageUnavailable: true,
				message: "TRAE 接口提供积分包余额，未提供按日、模型及请求明细；这些统计显示为 —。",
				summary: {
					usageToday: null,
					usage7Days: null,
					usageThisMonth: null
				},
				daily: [],
				models: [],
				requests: [],
				accounts: [{
					accountId: selected.id,
					accountName: selected.nickname ?? selected.uid,
					ok: true,
					usageToday: null,
					usage7Days: null,
					usageThisMonth: null
				}],
				detailLimit: 0
			};
		}
	};
}
//#endregion
//#region src/codebuddy-accounts.ts
function createCodeBuddyAccounts(ctx, accounts, fallback, legacy) {
	const entries = /* @__PURE__ */ new Map();
	const shims = /* @__PURE__ */ new Set();
	let stopped = false;
	ctx.effect(() => () => {
		stopped = true;
		for (const shim of shims) shim.close();
	});
	return new AccountModelAdapter({
		provider: "codebuddy-cli",
		accounts,
		fallback: legacy.adapter,
		...fallback.enabledModels ? { defaultModels: fallback.enabledModels } : {},
		adapterFor: async (id) => {
			if (stopped) throw new Error("Plugin stopped");
			let entry = entries.get(id);
			if (!entry) {
				entry = (async () => {
					const client = new CodeBuddyUpstreamClient();
					const store = new CodeBuddyCredentialStore({
						accountStore: accounts,
						accountId: id,
						refresh: (token) => client.refreshToken(token)
					});
					const catalog = new CodeBuddyCatalog();
					catalog.set([]);
					const shim = createCodeBuddyShim({
						store,
						client,
						catalog,
						logger: ctx.logger
					});
					shims.add(shim);
					await shim.ready;
					if (stopped) throw new Error("Plugin stopped");
					const adapter = createCodeBuddyAdapter({
						...fallback,
						store,
						catalog,
						shim,
						enabledModels: () => void 0
					});
					let at = 0;
					let loading;
					const refresh = async () => {
						if (Date.now() - at < 3e5) return;
						loading ??= (async () => {
							const token = await store.resolve();
							const models = await client.fetchModels(token);
							if (!(await accounts.read()).accounts[id]) throw new Error("Account removed");
							catalog.set([...models]);
							at = Date.now();
							adapter.invalidate();
						})().finally(() => {
							loading = void 0;
						});
						await loading;
					};
					return {
						adapter,
						refresh
					};
				})();
				entries.set(id, entry);
				entry.catch(() => {
					entries.delete(id);
				});
			}
			const value = await entry;
			await value.refresh();
			return value.adapter.adapter;
		}
	});
}
//#endregion
//#region src/index.ts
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
	showPluginsConfig: z.boolean().description("Show the CodeBuddy CLI configuration on the Plugins page").default(true).volatile(),
	autoCheckIn: z.boolean().description("Check in every stored CodeBuddy account once per day while DSH is running").default(false).volatile(),
	autoCheckInTime: z.string().description("Local HH:mm time of that daily auto check-in").default("09:00").volatile()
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
	const trae = applyTraeIntegration(ctx, accountStore);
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
	const readLiveConfig = () => {
		const settings = ctx.get("settings");
		if (settings === void 0) return config;
		const namespace = settingsCompatNamespace(ctx);
		const descriptor = settings.describe().find((entry) => String(entry.ns) === namespace);
		if (descriptor === void 0) return config;
		return unwrapConfig(descriptor.value);
	};
	let current = () => readLiveConfig();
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
	const autoCheckIn = () => {
		const stored = current();
		return {
			enabled: stored.autoCheckIn === true,
			time: stored.autoCheckInTime ?? "09:00"
		};
	};
	/**
	* Persist one optional field of the auto-check-in preference.
	*
	* Writing only the fields the caller sent keeps a toggle from resetting the
	* time and a time edit from turning the schedule on. An invalid time is
	* refused here as well as at the route, because the settings document can be
	* edited outside the card.
	*/
	const setAutoCheckIn = async (patch) => {
		const settings = ctx.get("settings");
		if (settings === void 0) return false;
		if (patch.time !== void 0 && !/^([01]\d|2[0-3]):[0-5]\d$/u.test(patch.time)) return false;
		const update = {};
		if (patch.enabled !== void 0) update["autoCheckIn"] = patch.enabled;
		if (patch.time !== void 0) update["autoCheckInTime"] = patch.time;
		if (Object.keys(update).length === 0) return false;
		await settings.update(settingsCompatNamespace(ctx), update);
		return true;
	};
	const accountChanged = async () => {
		await trae.accountChanged();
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
		autoCheckIn,
		setAutoCheckIn,
		settingsWritable: () => ctx.get("settings") !== void 0,
		checkIn: (credential) => client.checkIn(credential),
		refreshToken: (credential) => client.refreshToken(credential),
		fetchUsage: (credential) => client.fetchUsage(credential),
		accountStore,
		trae,
		accountChanged,
		loginStart: (identity) => startOAuthLogin(identity),
		loginPoll: (state, identity) => pollOAuthLogin(state, identity),
		resolveIdentity: () => ensureClientIdentity()
	}));
	installSettingsSectionCompat(ctx, CODEBUDDY_SETTINGS_NS, () => {
		const next = current().authFile;
		store.setCliPath(next);
	});
	let stopped = false;
	ctx.effect(() => () => {
		stopped = true;
		catalogRefresh.stop();
		shim.close();
		clearHostHeartbeat();
	});
	/**
	* The daily auto-check-in scheduler. One-minute tick; the day guard keeps a
	* failing upstream from retrying all day, and a later launch on the same day
	* still catches up because the guard lives in memory.
	*/
	let lastAutoCheckInDate;
	let autoCheckInBusy = false;
	const runScheduledCheckIn = async () => {
		await trae.ready;
		if (stopped || autoCheckInBusy) return;
		if (!isAutoCheckInDue(autoCheckIn(), /* @__PURE__ */ new Date(), lastAutoCheckInDate)) return;
		lastAutoCheckInDate = localDateKey();
		autoCheckInBusy = true;
		try {
			const run = await runAutoCheckIn({
				accountStore,
				checkIn: (credential) => client.checkIn(credential),
				dateFor: (summary, now) => summary.provider === "trae" ? beijingDay(now.getTime()) : localDateKey(now),
				checkInAccount: async (summary) => {
					if (summary.provider === "trae") return trae.checkIn(summary.id);
					const token = await accountStore.credentialFor(summary.id);
					if (token === void 0) throw new Error("Account not found");
					return client.checkIn(token);
				}
			});
			if (run.attempted > 0) ctx.logger.info(`dsh-codebuddy-cli: auto check-in attempted ${String(run.attempted)} (ok ${String(run.ok)}, already ${String(run.already)}, failed ${String(run.failed)})`);
		} catch (error) {
			ctx.logger.warn("dsh-codebuddy-cli: auto check-in failed", error);
		} finally {
			autoCheckInBusy = false;
		}
	};
	const autoCheckInTimer = setInterval(() => {
		runScheduledCheckIn();
	}, 6e4);
	ctx.effect(() => () => {
		clearInterval(autoCheckInTimer);
	});
	runScheduledCheckIn();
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
				releaseAdapter = ctx.llm.registerAdapter([CODEBUDDY_PROVIDER], createCodeBuddyAccounts(ctx, accountStore, {
					shim,
					store,
					catalog,
					enabledModels,
					modelOverrides: () => current().modelOverrides,
					resolveAttachments: () => ctx.get("attachments")
				}, codebuddy));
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
//#endregion
export { CODEBUDDY_AUTH_FILENAME, CODEBUDDY_AUTH_FILE_ENV, CODEBUDDY_HOST_HEARTBEAT_FILENAME, CODEBUDDY_IDE_NAME, CODEBUDDY_IDE_TYPE, CODEBUDDY_PROVIDER, CODEBUDDY_SETTINGS_NS, CODEBUDDY_STREAM_IDLE_TIMEOUT_MS, CODEBUDDY_UNKNOWN_VERSION, CodeBuddyCatalog, CodeBuddyCredentialStore, CodeBuddyUpstreamClient, Config, DEFAULT_DOCK_SEGMENTS, DOCK_SEGMENTS, FALLBACK_CODEBUDDY_MODELS, apply, classifyUpstreamError, clearHostHeartbeat, clientIdentityHeaders, codebuddyHostHeartbeatPath, codebuddyOwnAuthPath, createCodeBuddyAdapter, createCodeBuddyShim, defaultAuthDir, defaultAuthDirCandidates, filterEnabledModels, inject, isHeartbeatProcessAlive, name, normalizeCredits, parseCodeBuddyAuth, prepareChatBody, processStartTimeMs, readHostHeartbeat, regionOf, resolveClientIdentity, resolveCodeBuddyCliVersion, userAgentFor };
