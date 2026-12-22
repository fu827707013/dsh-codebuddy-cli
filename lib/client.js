window.__ModuleLoader__.load({
	id: "dsh-codebuddy-cli",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let react_jsx_runtime = require("react/jsx-runtime");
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
		* Plugin-owned manual catalog refresh route (POST).
		*
		* The catalog is fetched at startup and refreshed on a TTL; this route lets the
		* card trigger an immediate attempt instead of waiting for the next timer. It
		* makes one upstream request, so it shares the mutating-POST gate (loopback
		* Host + loopback Origin + JSON) even though nothing local is written.
		*/
		const CODEBUDDY_CATALOG_REFRESH_PATH = "/plugins/dsh-codebuddy-cli/catalog-refresh";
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
		//#region src/account-model-route.ts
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
		//#region src/client/credit-line.ts
		/**
		* Pure display helpers for the composer credit line, split out of the
		* component so the Node test environment can exercise them without loading
		* the browser-only DSH slot packages.
		*
		* @module dsh-codebuddy-cli/credit-line
		*/
		const DEFAULT_DOCK_SEGMENTS = ["credit", "provider"];
		/**
		* Display spelling of this plugin's provider.
		*
		* A brand name, not translatable copy: the id (`codebuddy-cli`) is a routing
		* key, so the line shows the product spelling instead. Foreign providers have
		* no such table here — their raw provider id is shown as-is.
		*/
		const CODEBUDDY_PROVIDER_LABEL = "CodeBuddy";
		/** Trim fractional noise: one decimal under 100, integers from there on. */
		function scaleText(candidate) {
			return candidate >= 100 ? String(Math.round(candidate)) : String(Math.round(candidate * 10) / 10);
		}
		/**
		* Compact a credit count the way the composer formats tokens (`1.2K`).
		* Mirrors ui-conversation's ContextMeter `formatTokens` thresholds so the two
		* meters read as one family.
		*/
		function formatCompactCredits(value) {
			if (value < 1e3) return String(value);
			if (value < 1e6) return `${scaleText(value / 1e3)}K`;
			return `${scaleText(value / 1e6)}M`;
		}
		/**
		* Build the credit line from the status document's credit section.
		*
		* Packages with no remaining credit drop out (the card already filters the
		* same way); a signed-in document whose billing answer lists nothing renders
		* as empty rather than hiding the meter, so "0" stays visible and the user
		* can tell "exhausted" apart from "not signed in".
		*/
		function buildCreditLine(credits) {
			if (credits === void 0) return null;
			const rows = credits.accounts.filter((account) => account.remain > 0).map((account) => ({
				packageName: account.packageName,
				remain: account.remain
			})).sort((a, b) => b.remain - a.remain);
			const total = credits.total;
			return {
				compact: formatCompactCredits(total),
				total,
				rows,
				empty: rows.length === 0 && total === 0
			};
		}
		/**
		* The selection the composer is about to use: `next` wins over `lastUsed` —
		* it is the selection the next request will use, which is the one the user
		* just picked. An absent projection (no model chosen yet in this session, or
		* the projection has not landed) resolves to null.
		*
		* Every provider/model read ({@link isCodeBuddySelection},
		* {@link currentCodeBuddyRate}, {@link buildDockLine}) goes through this one
		* helper so they cannot drift apart on which selection counts.
		*/
		function currentModelSelection(selection) {
			return selection?.next ?? selection?.lastUsed ?? null;
		}
		/**
		* Whether the current selection belongs to either account provider in this plugin.
		*
		* The dock itself is *not* gated on this (the line stays mounted for every
		* provider so the composer never loses a row); this only decides whether the
		* Account billing work happens: fetching/polling the plugin's status route
		* and resolving a credits multiplier. False while the projection is missing or
		* carries no selection at all. The historical function name remains compatible.
		*/
		function isCodeBuddySelection(selection) {
			const provider = currentModelSelection(selection)?.provider;
			return provider === "codebuddy-cli" || provider === "trae";
		}
		/** Qualified selections query their owner; old sessions retain active-account semantics. */
		function dockStatusPath(selection) {
			const current = currentModelSelection(selection);
			if (!current || !isCodeBuddySelection(selection)) return null;
			try {
				const route = parseAccountModelId(current.model);
				return route ? `${CODEBUDDY_STATUS_PATH}?account=${encodeURIComponent(route.account)}&provider=${encodeURIComponent(current.provider)}` : CODEBUDDY_STATUS_PATH;
			} catch {
				return null;
			}
		}
		/** Never render a balance fetched for a different selection, even before effects run. */
		function dockLoadForPath(current, loaded, load) {
			if (current === null) return { phase: "idle" };
			return current === loaded ? load : { phase: "loading" };
		}
		function rawModelId(model) {
			try {
				return parseAccountModelId(model)?.model ?? model;
			} catch {
				return model;
			}
		}
		/**
		* Resolve the currently selected CodeBuddy model's billing rate and name.
		*
		* Returns null for a foreign provider, an unknown model, or an absent
		* catalog — the panel then omits the rate row rather than guessing.
		*/
		function currentCodeBuddyRate(selection, catalog) {
			const current = currentModelSelection(selection);
			if (current === null || !isCodeBuddySelection(selection)) return null;
			const model = rawModelId(current.model);
			const rate = catalog?.rates[model];
			if (rate === void 0) return null;
			return {
				rate,
				name: catalog?.names[model]
			};
		}
		/** Exact credit figure with thousands separators, e.g. `1,642`. */
		function formatCreditTotal(total) {
			return new Intl.NumberFormat(void 0).format(total);
		}
		/**
		* The credit piece of a CodeBuddy line.
		*
		* Every phase produces copy — loading, signed-out and "billing answer missing"
		* each get their own wording — so the row never collapses to nothing while the
		* status document is unusable.
		*/
		function creditSegment(load, credits) {
			if (credits !== null) return {
				kind: "copy",
				key: "creditTotalCompact",
				params: { total: formatCreditTotal(credits.total) }
			};
			return statusPlaceholderSegment(load, "credit");
		}
		function statusPlaceholderSegment(load, kind) {
			if (load.phase === "idle" || load.phase === "loading") return {
				kind: "copy",
				key: kind === "credit" ? "creditLoading" : "traeOperationsLoading"
			};
			if (load.phase === "ok" && load.value.status !== "signed-in") return {
				kind: "copy",
				key: kind === "credit" ? "creditSignedOut" : "traeOperationsSignedOut"
			};
			return {
				kind: "copy",
				key: kind === "credit" ? "creditUnavailable" : "traeOperationsUnavailable"
			};
		}
		/**
		* TRAE's copy of the first segment: remaining operations once a quota has
		* been learned from an upstream 4031 frame, otherwise how many calls this
		* install has counted today. TRAE never shows a credit balance here — its
		* consumer entitlement meters chat calls, and the credit endpoint reports a
		* separate ledger (activity rewards) that does not bound usage.
		*/
		function operationsSegment(load, operations) {
			if (operations !== void 0 && operations.remaining !== void 0) return {
				kind: "copy",
				key: "traeOperationsCompact",
				params: { remain: String(operations.remaining) }
			};
			if (operations !== void 0) return {
				kind: "copy",
				key: "traeOperationsUsed",
				params: { used: String(operations.used) }
			};
			return statusPlaceholderSegment(load, "operations");
		}
		/**
		* Compose the composer line for whatever the session currently has selected.
		*
		* Always returns a renderable line — that is the point: the composer keeps one
		* stable row whether the user is on a CodeBuddy model, on another provider, or
		* has not picked a model yet.
		*
		* Which pieces appear is the operator's choice (`dockSegments`), filtered here
		* in render order: `credit`, `provider`, `model`, `rate`. The filter only ever
		* REMOVES pieces — a segment whose data is unavailable still drops out on its
		* own terms, so ticking `rate` never invents a multiplier the catalog lacks and
		* ticking `credit` on a foreign provider never claims a CodeBuddy figure.
		*
		* - CodeBuddy selection: credit state, then provider, model and (only when the
		*   catalog knows it) the multiplier.
		* - Any other provider: provider and model as the projection spells them. No
		*   credit piece (the figure is CodeBuddy-only) and no multiplier — the generic
		*   DSH ModelCatalog carries no rate field, so inventing one would be a lie.
		* - No selection yet: a single placeholder piece, so the row still has content
		*   — unless the operator turned every segment off, which is a deliberate
		*   "show nothing" and is honoured.
		*/
		function buildDockLine(selection, load, enabled = DEFAULT_DOCK_SEGMENTS) {
			const current = currentModelSelection(selection);
			const codeBuddy = isCodeBuddySelection(selection);
			const trae = current?.provider === "trae";
			const status = load.phase === "ok" ? load.value : void 0;
			const credits = codeBuddy && !trae && status?.status === "signed-in" ? buildCreditLine(status.credits) : null;
			const operations = trae && status?.status === "signed-in" ? status.operations : void 0;
			const rate = codeBuddy ? currentCodeBuddyRate(selection, status?.catalog) : null;
			const on = (name) => enabled.includes(name);
			const segments = [];
			if (codeBuddy && on("credit")) segments.push(trae ? operationsSegment(load, operations) : creditSegment(load, credits));
			if (current === null) {
				if (enabled.length > 0) segments.push({
					kind: "copy",
					key: "dockNoModel"
				});
				return {
					segments,
					codeBuddy,
					credits,
					rate
				};
			}
			if (on("provider")) segments.push({
				kind: "copy",
				key: "dockProvider",
				params: { provider: current.provider === "trae" ? "TRAE" : codeBuddy ? CODEBUDDY_PROVIDER_LABEL : current.provider }
			});
			if (on("model")) segments.push({
				kind: "copy",
				key: "dockModel",
				params: { model: (codeBuddy ? status?.catalog?.names[rawModelId(current.model)] : void 0) ?? rawModelId(current.model) }
			});
			if (rate !== null && on("rate")) segments.push({
				kind: "text",
				text: rate.rate
			});
			return {
				segments,
				codeBuddy,
				credits,
				rate
			};
		}
		//#endregion
		//#region \0dsh-css:C:\Users\Admin\Downloads\dsh-codebuddy-cli\src\client\CodeBuddyPluginCard.module.css.mjs
		const css = ".TjASEG_section{min-width:0;color:var(--dsw-alias-label-primary);flex-direction:column;gap:16px;padding:8px 0;font-size:13px;line-height:22px;display:flex;container-type:inline-size}.TjASEG_group{flex-direction:column;gap:8px;min-width:0;display:flex}.TjASEG_panelStack{--cb-chart-1:var(--dsw-alias-brand-primary);--cb-chart-2:var(--dsw-alias-state-success-primary);--cb-chart-3:var(--dsw-alias-state-business-primary);--cb-chart-4:var(--dsw-alias-state-warn-primary);--cb-chart-5:var(--dsw-alias-state-error-primary);--cb-chart-6:color-mix(in srgb, var(--dsw-alias-brand-primary) 65%, var(--dsw-alias-state-business-primary));--cb-chart-7:color-mix(in srgb, var(--dsw-alias-state-success-primary) 65%, var(--dsw-alias-state-business-primary));--cb-chart-8:color-mix(in srgb, var(--dsw-alias-state-warn-primary) 60%, var(--dsw-alias-brand-primary));flex-direction:column;gap:16px;min-width:0;display:flex}.TjASEG_stack{flex-direction:column;gap:12px;min-width:0;display:flex}.TjASEG_groupTitle{color:var(--dsw-alias-label-primary);margin:0;font-size:13px;font-weight:500;line-height:22px}.TjASEG_card,.TjASEG_statsPanelCard,.TjASEG_statsSummaryGrid{border:.5px solid var(--dsw-alias-settings-card-stroke);border-radius:var(--dsw-radius-xl);background:var(--dsw-alias-settings-card-fill);min-width:0}.TjASEG_cardPadded{padding:12px 16px}.TjASEG_row{box-sizing:border-box;justify-content:space-between;align-items:center;gap:16px;min-height:40px;padding:8px 16px;display:flex}.TjASEG_row+.TjASEG_row{border-top:.5px solid var(--dsw-alias-border-l2)}.TjASEG_rowText{flex-direction:column;flex:1;gap:2px;min-width:0;display:flex}.TjASEG_rowTitle{color:var(--dsw-alias-label-primary);font-size:14px;font-weight:400;line-height:22px}.TjASEG_rowHint{color:var(--dsw-alias-label-tertiary);margin:0;font-size:12px;line-height:18px}.TjASEG_cardCaption{padding:10px 16px 2px}.TjASEG_button,.TjASEG_buttonSecondary,.TjASEG_refresh{appearance:none;box-sizing:border-box;border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md);height:36px;color:var(--dsw-alias-label-primary);font:inherit;white-space:nowrap;cursor:pointer;background:0 0;justify-content:center;align-items:center;gap:6px;padding:0 14px;font-size:14px;font-weight:400;line-height:22px;display:inline-flex}@media (hover:hover){.TjASEG_button:hover:not(:disabled),.TjASEG_buttonSecondary:hover:not(:disabled),.TjASEG_refresh:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}}.TjASEG_button:disabled,.TjASEG_buttonSecondary:disabled,.TjASEG_refresh:disabled{opacity:.4;cursor:default}.TjASEG_button:focus-visible,.TjASEG_buttonSecondary:focus-visible,.TjASEG_refresh:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}.TjASEG_buttonPrimary,.TjASEG_choiceSave{appearance:none;box-sizing:border-box;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-button-primary-fill);height:36px;color:var(--dsw-alias-label-primary-foreground);font:inherit;white-space:nowrap;cursor:pointer;border:.5px solid #0000;justify-content:center;align-items:center;padding:0 16px;font-size:14px;font-weight:500;line-height:22px;display:inline-flex}@media (hover:hover){.TjASEG_buttonPrimary:hover:not(:disabled),.TjASEG_choiceSave:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}}.TjASEG_buttonPrimary:disabled,.TjASEG_choiceSave:disabled{opacity:.4;cursor:default}.TjASEG_buttonPrimary:focus-visible,.TjASEG_choiceSave:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}.TjASEG_buttonCompact{height:32px;padding:0 12px;font-size:13px;line-height:20px}.TjASEG_iconButton{appearance:none;border-radius:var(--dsw-radius-sm);width:28px;height:28px;color:var(--dsw-alias-label-secondary);font:inherit;cursor:pointer;background:0 0;border:0;flex:none;justify-content:center;align-items:center;padding:0;font-size:15px;line-height:1;display:inline-flex}@media (hover:hover){.TjASEG_iconButton:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}}.TjASEG_iconButton:disabled{opacity:.4;cursor:default}.TjASEG_iconButton:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}.TjASEG_menuItem:focus-visible,.TjASEG_statsFilterItem:focus-visible,.TjASEG_statsRangeTab:focus-visible,.TjASEG_statsDetailTab:focus-visible,.TjASEG_accountCardViewAll:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px;border-radius:var(--dsw-radius-sm)}.TjASEG_field{flex-direction:column;gap:6px;min-width:0;display:flex}.TjASEG_fieldLabel{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}.TjASEG_textarea,.TjASEG_select{box-sizing:border-box;border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);width:100%;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px}.TjASEG_select{height:32px;padding:0 10px}.TjASEG_textarea{resize:vertical;min-height:72px;padding:8px 10px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;line-height:18px}.TjASEG_select{width:auto;min-width:180px;padding-right:6px}.TjASEG_textarea:focus,.TjASEG_select:focus{border-color:var(--dsw-alias-state-business-primary);outline:none}.TjASEG_textarea::placeholder{color:var(--dsw-alias-label-tertiary)}@media (pointer:coarse){.TjASEG_textarea,.TjASEG_select{font-size:16px}}.TjASEG_formGrid{flex-direction:column;gap:12px;padding:14px 16px;display:flex}.TjASEG_formActions{flex-wrap:wrap;align-items:center;gap:8px;padding-top:4px;display:flex}.TjASEG_switch{box-sizing:border-box;corner-shape:round;background:var(--dsw-alias-border-l3);cursor:pointer;border:0;border-radius:999px;flex:none;width:36px;height:20px;padding:2px;position:relative}.TjASEG_switch[aria-checked=true]{background:var(--dsw-alias-brand-primary)}.TjASEG_switch:disabled{cursor:default;opacity:.5}.TjASEG_switch:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}.TjASEG_switchThumb{corner-shape:round;background:var(--dsw-alias-switch-thumb);border-radius:50%;width:16px;height:16px;transition:transform .12s;display:block}.TjASEG_switch[aria-checked=true] .TjASEG_switchThumb{background:var(--dsw-alias-label-primary-foreground);transform:translate(16px)}.TjASEG_checkControl{flex:none;display:inline-flex;position:relative}.TjASEG_checkbox,.TjASEG_choiceBox,.TjASEG_entriesCheckbox{appearance:none;box-sizing:border-box;border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-xs);background:var(--dsw-alias-bg-layer-1);width:16px;height:16px;cursor:inherit;flex:none;margin:0}.TjASEG_checkMark{visibility:hidden;pointer-events:none;width:12px;height:12px;color:var(--dsw-alias-label-primary-foreground);margin:auto;display:flex;position:absolute;inset:0}.TjASEG_checkbox:checked+.TjASEG_checkMark,.TjASEG_choiceBox:checked+.TjASEG_checkMark,.TjASEG_entriesCheckbox:checked+.TjASEG_checkMark{visibility:visible}.TjASEG_checkbox:checked,.TjASEG_choiceBox:checked,.TjASEG_entriesCheckbox:checked{border-color:var(--dsw-alias-button-primary-fill);background:var(--dsw-alias-button-primary-fill)}.TjASEG_checkbox:focus-visible,.TjASEG_choiceBox:focus-visible,.TjASEG_entriesCheckbox:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}@media (forced-colors:active){.TjASEG_checkbox,.TjASEG_choiceBox,.TjASEG_entriesCheckbox{appearance:auto}.TjASEG_checkMark{visibility:hidden}}.TjASEG_identityRow{align-items:center;gap:12px;min-width:0;padding:12px 16px;display:flex}.TjASEG_avatar{corner-shape:round;background:var(--dsw-alias-bg-skeleton);width:32px;height:32px;color:var(--dsw-alias-label-secondary);border-radius:50%;flex:none;justify-content:center;align-items:center;font-size:13px;font-weight:600;line-height:1;display:flex}.TjASEG_identityCopy{flex-direction:column;flex:1;gap:2px;min-width:0;display:flex}.TjASEG_identityName{color:var(--dsw-alias-label-primary);text-overflow:ellipsis;white-space:nowrap;font-size:14px;font-weight:500;line-height:22px;overflow:hidden}.TjASEG_identityMeta{color:var(--dsw-alias-label-tertiary);text-overflow:ellipsis;white-space:nowrap;font-size:12px;line-height:18px;overflow:hidden}.TjASEG_tabBar{border-bottom:.5px solid var(--dsw-alias-border-l2);scrollbar-width:none;gap:4px;margin:0;padding:0;display:flex;overflow-x:auto}.TjASEG_tabBar::-webkit-scrollbar{display:none}.TjASEG_tab{appearance:none;font:inherit;cursor:pointer;color:var(--dsw-alias-label-tertiary);white-space:nowrap;background:0 0;border:0;border-bottom:2px solid #0000;flex:none;margin-bottom:-.5px;padding:6px 10px 8px;font-size:13px;font-weight:400;line-height:22px}@media (hover:hover){.TjASEG_tab:hover{color:var(--dsw-alias-label-primary)}}.TjASEG_tab:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px;border-radius:6px 6px 0 0}.TjASEG_tabActive{color:var(--dsw-alias-label-primary);border-bottom-color:var(--dsw-alias-brand-primary);font-weight:500}.TjASEG_emptyState{text-align:center;flex-direction:column;justify-content:center;align-items:center;gap:16px;padding:32px 16px;display:flex}.TjASEG_emptyAvatar{corner-shape:round;background:var(--dsw-alias-bg-skeleton);width:40px;height:40px;color:var(--dsw-alias-label-tertiary);border-radius:50%;justify-content:center;align-items:center;display:flex}.TjASEG_emptyTitle{color:var(--dsw-alias-label-primary);margin:0;font-size:14px;font-weight:500;line-height:22px}.TjASEG_emptyDesc{max-width:420px;color:var(--dsw-alias-label-tertiary);margin:0;font-size:12px;line-height:18px}.TjASEG_emptyActions{flex-wrap:wrap;justify-content:center;align-items:center;gap:10px;display:flex}.TjASEG_listCard{flex-direction:column;min-width:0;display:flex}.TjASEG_listRow{box-sizing:border-box;cursor:pointer;align-items:center;gap:12px;min-height:44px;padding:10px 16px;display:flex}.TjASEG_listRow+.TjASEG_listRow{border-top:.5px solid var(--dsw-alias-border-l2)}@media (hover:hover){.TjASEG_listRow:hover{background:var(--dsw-alias-interactive-bg-hover)}}.TjASEG_listRowStatic,.TjASEG_listRowStatic:hover{cursor:default;background:0 0}.TjASEG_listText{flex-direction:column;flex:1;gap:2px;min-width:0;display:flex}.TjASEG_listTitle{color:var(--dsw-alias-label-primary);text-overflow:ellipsis;white-space:nowrap;font-size:14px;line-height:22px;overflow:hidden}.TjASEG_listHint{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}.TjASEG_listMeta{color:var(--dsw-alias-label-tertiary);flex-wrap:wrap;flex:none;align-items:center;gap:6px;font-size:12px;line-height:18px;display:inline-flex}.TjASEG_progressTrack{corner-shape:round;background:var(--dsw-alias-bg-skeleton);border-radius:999px;height:6px;overflow:hidden}.TjASEG_progressFill{border-radius:inherit;background:var(--dsw-alias-brand-primary);height:100%}.TjASEG_badge{corner-shape:round;white-space:nowrap;background:color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent);color:var(--dsw-alias-state-success-primary);border-radius:999px;align-items:center;padding:1px 8px;font-size:11px;font-weight:500;line-height:17px;display:inline-flex}.TjASEG_chipNeutral{background:var(--dsw-alias-bg-skeleton);color:var(--dsw-alias-label-secondary)}.TjASEG_chipWarning{background:color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent);color:var(--dsw-alias-state-warn-primary)}.TjASEG_chipError{background:color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent);color:var(--dsw-alias-state-error-primary)}.TjASEG_bodyText{color:var(--dsw-alias-label-secondary);margin:8px 0 0;font-size:13px;line-height:22px}.TjASEG_bodyError{color:var(--dsw-alias-state-error-primary);margin:8px 0 0;font-size:13px;line-height:22px}.TjASEG_hintInline{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}.TjASEG_quotaLabel{min-width:0;color:var(--dsw-alias-label-primary);justify-content:space-between;align-items:center;gap:12px;font-size:14px;line-height:22px;display:flex}.TjASEG_choiceList{flex-direction:column;min-width:0;display:flex}.TjASEG_choiceRow{box-sizing:border-box;cursor:pointer;min-height:44px;color:var(--dsw-alias-label-primary);align-items:center;gap:10px;padding:10px 16px;font-size:13px;line-height:20px;display:flex}.TjASEG_choiceRow+.TjASEG_choiceRow{border-top:.5px solid var(--dsw-alias-border-l2)}.TjASEG_choiceRowDisabled,.TjASEG_choiceRowDisabled:hover{cursor:default;opacity:.5;background:0 0}.TjASEG_choiceName{text-overflow:ellipsis;white-space:nowrap;min-width:0;color:var(--dsw-alias-label-primary);flex:1;overflow:hidden}.TjASEG_choiceMeta{color:var(--dsw-alias-label-tertiary);flex-wrap:wrap;flex:none;align-items:center;gap:6px;font-size:12px;line-height:18px;display:inline-flex}.TjASEG_choiceActions{border-top:.5px solid var(--dsw-alias-border-l2);flex-wrap:wrap;align-items:center;gap:8px;padding:10px 16px;display:flex}.TjASEG_cardShell{border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-xl);background:var(--dsw-alias-bg-layer-2);list-style:none;transition:border-color .16s}@media (hover:hover){.TjASEG_cardShell:hover{border-color:var(--dsw-alias-label-dimmed)}}.TjASEG_cardShellOpen{border-color:var(--dsw-alias-label-dimmed)}.TjASEG_header{appearance:none;width:100%;font:inherit;color:inherit;text-align:left;cursor:pointer;border-radius:var(--dsw-radius-xl);background:0 0;border:0;align-items:center;gap:12px;padding:14px 16px;display:flex}.TjASEG_header:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}.TjASEG_headText{flex-direction:column;flex:1;gap:4px;min-width:0;display:flex}.TjASEG_name{color:var(--dsw-alias-label-primary);font-size:15px;font-weight:600;line-height:1.4}.TjASEG_description{color:var(--dsw-alias-label-tertiary);font-size:13px;line-height:1.5}.TjASEG_chevron{color:var(--dsw-alias-label-tertiary);flex:none;transition:transform .16s}.TjASEG_chevronOpen{transform:rotate(180deg)}.TjASEG_cardBody{border-top:.5px solid var(--dsw-alias-border-l2);margin:0 16px;padding-bottom:12px}.TjASEG_accountGrid{grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px;margin-top:4px;display:grid}@container (width<=620px){.TjASEG_accountGrid{grid-template-columns:minmax(0,1fr)}}.TjASEG_accountToolbar{flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;display:flex}.TjASEG_toolbarActions{flex-wrap:wrap;align-items:center;gap:8px;display:flex}.TjASEG_accountCard{border:.5px solid var(--dsw-alias-settings-card-stroke);border-radius:var(--dsw-radius-xl);background:var(--dsw-alias-settings-card-fill);flex-direction:column;min-width:0;display:flex}.TjASEG_accountCardHeader{border-bottom:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-xl) var(--dsw-radius-xl) 0 0;align-items:center;gap:10px;padding:12px 16px;display:flex}.TjASEG_accountCardActiveHeader{background:color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, transparent)}.TjASEG_accountAvatar{corner-shape:round;background:var(--dsw-alias-bg-skeleton);width:32px;height:32px;color:var(--dsw-alias-label-tertiary);border-radius:50%;flex:none;justify-content:center;align-items:center;font-size:13px;font-weight:600;line-height:1;display:flex}.TjASEG_accountCardName{min-width:0;color:var(--dsw-alias-label-primary);text-overflow:ellipsis;white-space:nowrap;flex:1;font-size:14px;font-weight:500;line-height:22px;overflow:hidden}.TjASEG_accountCardChips{flex-wrap:wrap;gap:4px;margin-top:4px;display:flex}.TjASEG_accountCardBody{flex-direction:column;gap:12px;padding:12px 16px;display:flex}.TjASEG_accountCardCreditRow{flex-wrap:wrap;align-items:baseline;gap:8px;display:flex}.TjASEG_accountCardCreditTotal{font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary);font-size:18px;font-weight:510;line-height:28px}.TjASEG_accountCardCreditMeta{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}.TjASEG_accountCardCreditUpdated{color:var(--dsw-alias-label-tertiary);white-space:nowrap;margin-left:auto;font-size:12px;line-height:18px}.TjASEG_accountCardSectionLabel{color:var(--dsw-alias-label-tertiary);font-size:12px;font-weight:500;line-height:18px}.TjASEG_accountCardResource{min-width:0}.TjASEG_accountCardResourceRow{grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:8px;font-size:12px;line-height:18px;display:grid}.TjASEG_accountCardResourceRemain{corner-shape:round;background:var(--dsw-alias-bg-skeleton);font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary);border-radius:999px;padding:1px 8px;font-weight:500}.TjASEG_accountCardResourceName{text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary);overflow:hidden}.TjASEG_accountCardResourceExpiry{white-space:nowrap;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-tertiary)}.TjASEG_accountCardResourceExpirySoon{color:var(--dsw-alias-state-warn-primary)}.TjASEG_accountCardResourceExpiryExpired{color:var(--dsw-alias-state-error-primary)}.TjASEG_accountCardViewAll{appearance:none;font:inherit;cursor:pointer;width:fit-content;color:var(--dsw-alias-brand-primary);text-align:left;background:0 0;border:0;padding:0;font-size:12px;font-weight:500;line-height:18px}@media (hover:hover){.TjASEG_accountCardViewAll:hover{text-underline-offset:3px;text-decoration:underline}}.TjASEG_accountCardFooter{border-top:.5px solid var(--dsw-alias-border-l2);align-items:center;gap:8px;padding:10px 16px;display:flex}.TjASEG_accountCardActivePill{corner-shape:round;color:var(--dsw-alias-brand-primary);background:color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent);border-radius:999px;align-items:center;gap:6px;padding:3px 10px;font-size:12px;font-weight:500;line-height:18px;display:inline-flex}.TjASEG_accountCardCheckInOk{color:var(--dsw-alias-state-success-primary);font-size:12px;font-weight:500;line-height:18px}.TjASEG_accountCardCheckInFail{color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:18px}.TjASEG_menu{z-index:50;border-radius:var(--dsw-radius-md);background:var(--dsw-specific-menu,var(--dsw-alias-bg-layer-1,#fff));min-width:160px;box-shadow:var(--dsw-elevation-prominent,0 8px 24px #00000029), 0 0 0 .5px var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);padding:4px;font-size:13px;line-height:20px;position:absolute;top:calc(100% + 4px);right:0}.TjASEG_menuItem{appearance:none;font:inherit;cursor:pointer;border-radius:var(--dsw-radius-sm);width:100%;color:var(--dsw-alias-label-secondary);text-align:left;background:0 0;border:0;align-items:center;gap:6px;padding:6px 8px;font-size:13px;line-height:20px;display:flex}@media (hover:hover){.TjASEG_menuItem:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}}.TjASEG_menuItem:disabled{opacity:.4;cursor:default}.TjASEG_menuItemDanger{color:var(--dsw-alias-state-error-primary)}@media (hover:hover){.TjASEG_menuItemDanger:hover:not(:disabled){background:color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent);color:var(--dsw-alias-state-error-primary)}}.TjASEG_menuError{color:var(--dsw-alias-state-error-primary);padding:4px 8px;font-size:12px;line-height:18px}.TjASEG_statsSummaryGrid{grid-template-columns:repeat(4,minmax(0,1fr));gap:0;margin-top:0;display:grid;overflow:hidden}.TjASEG_statsMetric{text-align:center;flex-direction:column;justify-content:center;align-items:center;gap:2px;padding:14px 8px;display:flex}.TjASEG_statsMetric+.TjASEG_statsMetric{border-left:.5px solid var(--dsw-alias-border-l2)}@container (width<=620px){.TjASEG_statsSummaryGrid{grid-template-columns:repeat(2,minmax(0,1fr))}.TjASEG_statsMetric:nth-child(odd){border-left:0}.TjASEG_statsMetric:nth-child(n+3){border-top:.5px solid var(--dsw-alias-border-l2)}}.TjASEG_statsMetricLabel{color:var(--dsw-alias-label-tertiary);align-items:center;gap:4px;font-size:12px;font-weight:400;line-height:18px;display:inline-flex}.TjASEG_statsMetricValue{font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary);font-size:18px;font-weight:510;line-height:28px}.TjASEG_statsPanelCard{margin-top:0;padding:12px 16px}.TjASEG_statsPanelHeader{flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:10px;display:flex}.TjASEG_statsPanelTitle{color:var(--dsw-alias-label-primary);font-size:13px;font-weight:500;line-height:22px}.TjASEG_statsRangeTabs,.TjASEG_statsDetailTabs{border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-skeleton);gap:2px;width:fit-content;padding:2px;display:inline-flex}.TjASEG_statsRangeTab,.TjASEG_statsDetailTab{appearance:none;font:inherit;cursor:pointer;border-radius:var(--dsw-radius-sm);height:26px;color:var(--dsw-alias-label-tertiary);white-space:nowrap;background:0 0;border:0;padding:0 10px;font-size:12px;line-height:18px}@media (hover:hover){.TjASEG_statsRangeTab:hover,.TjASEG_statsDetailTab:hover{color:var(--dsw-alias-label-primary)}}.TjASEG_statsRangeTabActive,.TjASEG_statsDetailTabActive{background:var(--dsw-alias-settings-card-fill);color:var(--dsw-alias-label-primary);font-weight:500;box-shadow:0 1px 2px #00000014}.TjASEG_statsModelRows{flex-direction:column;gap:12px;display:flex}.TjASEG_statsModelRow{min-width:0}.TjASEG_statsModelRowHead{justify-content:space-between;align-items:baseline;gap:12px;display:flex}.TjASEG_statsModelRowName{text-overflow:ellipsis;white-space:nowrap;min-width:0;color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;overflow:hidden}.TjASEG_statsModelRowMeta{white-space:nowrap;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;font-size:12px;line-height:18px}.TjASEG_statsModelRowMeta strong{color:var(--dsw-alias-label-primary);font-weight:500}.TjASEG_statsTableWrap{margin-top:8px;overflow-x:auto}.TjASEG_statsTable{border-collapse:collapse;width:100%;font-size:12px;line-height:18px}.TjASEG_statsTable th{text-align:left;color:var(--dsw-alias-label-tertiary);border-bottom:.5px solid var(--dsw-alias-border-l2);white-space:nowrap;padding:6px 8px;font-weight:500}.TjASEG_statsTable td{border-bottom:.5px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);vertical-align:top;padding:6px 8px}.TjASEG_statsTable td:first-child,.TjASEG_statsTable th:first-child{padding-left:0}.TjASEG_statsTable tr:last-child td{border-bottom:0}.TjASEG_statsAlert{border-radius:var(--dsw-radius-md);color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2);border:.5px solid var(--dsw-alias-border-l3);flex-wrap:wrap;align-items:center;gap:8px;padding:10px 12px;font-size:12px;line-height:18px;display:flex}.TjASEG_statsAlertWarning{color:var(--dsw-alias-state-warn-primary);background:color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, transparent);border-color:color-mix(in srgb, var(--dsw-alias-state-warn-primary) 25%, transparent)}.TjASEG_statsAlertError{color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent);border-color:color-mix(in srgb, var(--dsw-alias-state-error-primary) 25%, transparent)}.TjASEG_statsFilterButton{appearance:none;border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm);max-width:200px;height:28px;color:var(--dsw-alias-label-secondary);font:inherit;cursor:pointer;background:0 0;align-items:center;gap:6px;padding:0 10px;font-size:12px;line-height:18px;display:inline-flex}@media (hover:hover){.TjASEG_statsFilterButton:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover)}}.TjASEG_statsFilterButton:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}.TjASEG_statsFilterMenu{z-index:60;border-radius:var(--dsw-radius-md);min-width:180px;max-height:280px;color:var(--dsw-alias-label-secondary);background:var(--dsw-specific-menu,var(--dsw-alias-bg-layer-1,#fff));box-shadow:var(--dsw-elevation-prominent,0 8px 24px #00000029), 0 0 0 .5px var(--dsw-alias-border-l1);padding:4px;font-size:13px;line-height:20px;position:absolute;top:calc(100% + 4px);right:0;overflow-y:auto}.TjASEG_statsFilterItem{appearance:none;font:inherit;cursor:pointer;border-radius:var(--dsw-radius-sm);width:100%;color:var(--dsw-alias-label-secondary);text-align:left;background:0 0;border:0;align-items:center;gap:8px;padding:6px 8px;font-size:13px;line-height:20px;display:flex}@media (hover:hover){.TjASEG_statsFilterItem:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}}.TjASEG_statsFilterCheck{color:var(--dsw-alias-brand-primary);flex:none;font-weight:600}.TjASEG_statsChartLegend{color:var(--dsw-alias-label-secondary);flex-wrap:wrap;justify-content:center;gap:12px;margin-top:10px;font-size:12px;line-height:18px;display:flex}.TjASEG_statsChartLegendItem{align-items:center;gap:5px;display:inline-flex}.TjASEG_statsChartLegendSwatch{border-radius:2px;width:8px;height:8px}.TjASEG_statsChartTooltip{z-index:40;border-radius:var(--dsw-radius-md);min-width:170px;max-width:260px;color:var(--dsw-alias-label-secondary);background:var(--dsw-specific-menu,var(--dsw-alias-bg-layer-1,#fff));box-shadow:var(--dsw-elevation-prominent,0 8px 24px #0000002e), 0 0 0 .5px var(--dsw-alias-border-l1);pointer-events:none;padding:8px 10px;font-size:12px;line-height:18px;position:absolute;top:6px;left:8px}.TjASEG_statsChartTooltipTitle{color:var(--dsw-alias-label-primary);margin-bottom:4px;font-size:12px;font-weight:500;line-height:18px}.TjASEG_statsChartTooltipTotal{color:var(--dsw-alias-label-tertiary);margin-bottom:6px;font-size:11px;line-height:17px}.TjASEG_statsChartTooltipRow{align-items:center;gap:6px;min-width:0;display:flex}.TjASEG_statsChartTooltipName{text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0;overflow:hidden}.TjASEG_statsChartTooltipValue{font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary);flex:none;font-weight:500}.TjASEG_panelPage{box-sizing:border-box;height:100%;padding:32px clamp(24px,4vw,48px) 48px;overflow:auto}.TjASEG_panelPage>*{width:100%;max-width:960px;margin-inline:auto}.TjASEG_panelMasthead{align-items:center;gap:12px;margin-bottom:8px;display:flex}.TjASEG_panelBack{flex:none;gap:4px;padding:0 10px 0 8px}.TjASEG_panelTitle{min-width:0;color:var(--dsw-alias-label-primary);text-overflow:ellipsis;white-space:nowrap;margin:0;font-size:16px;font-weight:500;line-height:24px;overflow:hidden}.TjASEG_entries{flex-direction:column;gap:16px;min-width:0;display:flex}.TjASEG_entriesLoading{color:var(--dsw-alias-label-tertiary);padding:12px 0;font-size:13px;line-height:22px}.TjASEG_entriesIntro{color:var(--dsw-alias-label-tertiary);margin:0;font-size:12px;line-height:18px}.TjASEG_entriesList{border:.5px solid var(--dsw-alias-settings-card-stroke);border-radius:var(--dsw-radius-xl);background:var(--dsw-alias-settings-card-fill);flex-direction:column;margin:0;padding:0;list-style:none;display:flex;overflow:hidden}.TjASEG_entriesRow{margin:0;padding:0}.TjASEG_entriesRow+.TjASEG_entriesRow{border-top:.5px solid var(--dsw-alias-border-l2)}.TjASEG_entriesLabel{box-sizing:border-box;cursor:pointer;align-items:center;gap:12px;min-height:44px;padding:10px 16px;display:flex}@media (hover:hover){.TjASEG_entriesLabel:hover{background:var(--dsw-alias-interactive-bg-hover)}}.TjASEG_entriesLabelLocked,.TjASEG_entriesLabelLocked:hover{cursor:default;background:0 0}.TjASEG_entriesText{flex-direction:column;flex:1;gap:2px;min-width:0;display:flex}.TjASEG_entriesTitle{color:var(--dsw-alias-label-primary);font-size:14px;line-height:22px}.TjASEG_entriesHint{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}.TjASEG_entriesLocked{corner-shape:round;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-skeleton);vertical-align:1px;border-radius:999px;margin-left:6px;padding:1px 8px;font-size:11px;line-height:17px}.TjASEG_entriesError{color:var(--dsw-alias-state-error-primary);margin:0;font-size:12px;line-height:18px}.TjASEG_entriesSaved{color:var(--dsw-alias-state-success-primary);margin:0;font-size:12px;line-height:18px}.TjASEG_entriesNote{color:var(--dsw-alias-label-tertiary);margin:0;font-size:12px;line-height:18px}";
		const tagId = "dsh-codebuddy-cli/CodeBuddyPluginCard.module.css";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId) + "]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "dsh-codebuddy-cli";
			tag.dataset.pluginCss = tagId;
			tag.textContent = css;
			document.head.appendChild(tag);
		}
		var CodeBuddyPluginCard_module_css_default = {
			"accountAvatar": "TjASEG_accountAvatar",
			"accountCard": "TjASEG_accountCard",
			"accountCardActiveHeader": "TjASEG_accountCardActiveHeader",
			"accountCardActivePill": "TjASEG_accountCardActivePill",
			"accountCardBody": "TjASEG_accountCardBody",
			"accountCardCheckInFail": "TjASEG_accountCardCheckInFail",
			"accountCardCheckInOk": "TjASEG_accountCardCheckInOk",
			"accountCardChips": "TjASEG_accountCardChips",
			"accountCardCreditMeta": "TjASEG_accountCardCreditMeta",
			"accountCardCreditRow": "TjASEG_accountCardCreditRow",
			"accountCardCreditTotal": "TjASEG_accountCardCreditTotal",
			"accountCardCreditUpdated": "TjASEG_accountCardCreditUpdated",
			"accountCardFooter": "TjASEG_accountCardFooter",
			"accountCardHeader": "TjASEG_accountCardHeader",
			"accountCardName": "TjASEG_accountCardName",
			"accountCardResource": "TjASEG_accountCardResource",
			"accountCardResourceExpiry": "TjASEG_accountCardResourceExpiry",
			"accountCardResourceExpiryExpired": "TjASEG_accountCardResourceExpiryExpired",
			"accountCardResourceExpirySoon": "TjASEG_accountCardResourceExpirySoon",
			"accountCardResourceName": "TjASEG_accountCardResourceName",
			"accountCardResourceRemain": "TjASEG_accountCardResourceRemain",
			"accountCardResourceRow": "TjASEG_accountCardResourceRow",
			"accountCardSectionLabel": "TjASEG_accountCardSectionLabel",
			"accountCardViewAll": "TjASEG_accountCardViewAll",
			"accountGrid": "TjASEG_accountGrid",
			"accountToolbar": "TjASEG_accountToolbar",
			"avatar": "TjASEG_avatar",
			"badge": "TjASEG_badge",
			"bodyError": "TjASEG_bodyError",
			"bodyText": "TjASEG_bodyText",
			"button": "TjASEG_button",
			"buttonCompact": "TjASEG_buttonCompact",
			"buttonPrimary": "TjASEG_buttonPrimary",
			"buttonSecondary": "TjASEG_buttonSecondary",
			"card": "TjASEG_card",
			"cardBody": "TjASEG_cardBody",
			"cardCaption": "TjASEG_cardCaption",
			"cardPadded": "TjASEG_cardPadded",
			"cardShell": "TjASEG_cardShell",
			"cardShellOpen": "TjASEG_cardShellOpen",
			"checkControl": "TjASEG_checkControl",
			"checkMark": "TjASEG_checkMark",
			"checkbox": "TjASEG_checkbox",
			"chevron": "TjASEG_chevron",
			"chevronOpen": "TjASEG_chevronOpen",
			"chipError": "TjASEG_chipError",
			"chipNeutral": "TjASEG_chipNeutral",
			"chipWarning": "TjASEG_chipWarning",
			"choiceActions": "TjASEG_choiceActions",
			"choiceBox": "TjASEG_choiceBox",
			"choiceList": "TjASEG_choiceList",
			"choiceMeta": "TjASEG_choiceMeta",
			"choiceName": "TjASEG_choiceName",
			"choiceRow": "TjASEG_choiceRow",
			"choiceRowDisabled": "TjASEG_choiceRowDisabled",
			"choiceSave": "TjASEG_choiceSave",
			"description": "TjASEG_description",
			"emptyActions": "TjASEG_emptyActions",
			"emptyAvatar": "TjASEG_emptyAvatar",
			"emptyDesc": "TjASEG_emptyDesc",
			"emptyState": "TjASEG_emptyState",
			"emptyTitle": "TjASEG_emptyTitle",
			"entries": "TjASEG_entries",
			"entriesCheckbox": "TjASEG_entriesCheckbox",
			"entriesError": "TjASEG_entriesError",
			"entriesHint": "TjASEG_entriesHint",
			"entriesIntro": "TjASEG_entriesIntro",
			"entriesLabel": "TjASEG_entriesLabel",
			"entriesLabelLocked": "TjASEG_entriesLabelLocked",
			"entriesList": "TjASEG_entriesList",
			"entriesLoading": "TjASEG_entriesLoading",
			"entriesLocked": "TjASEG_entriesLocked",
			"entriesNote": "TjASEG_entriesNote",
			"entriesRow": "TjASEG_entriesRow",
			"entriesSaved": "TjASEG_entriesSaved",
			"entriesText": "TjASEG_entriesText",
			"entriesTitle": "TjASEG_entriesTitle",
			"field": "TjASEG_field",
			"fieldLabel": "TjASEG_fieldLabel",
			"formActions": "TjASEG_formActions",
			"formGrid": "TjASEG_formGrid",
			"group": "TjASEG_group",
			"groupTitle": "TjASEG_groupTitle",
			"headText": "TjASEG_headText",
			"header": "TjASEG_header",
			"hintInline": "TjASEG_hintInline",
			"iconButton": "TjASEG_iconButton",
			"identityCopy": "TjASEG_identityCopy",
			"identityMeta": "TjASEG_identityMeta",
			"identityName": "TjASEG_identityName",
			"identityRow": "TjASEG_identityRow",
			"listCard": "TjASEG_listCard",
			"listHint": "TjASEG_listHint",
			"listMeta": "TjASEG_listMeta",
			"listRow": "TjASEG_listRow",
			"listRowStatic": "TjASEG_listRowStatic",
			"listText": "TjASEG_listText",
			"listTitle": "TjASEG_listTitle",
			"menu": "TjASEG_menu",
			"menuError": "TjASEG_menuError",
			"menuItem": "TjASEG_menuItem",
			"menuItemDanger": "TjASEG_menuItemDanger",
			"name": "TjASEG_name",
			"panelBack": "TjASEG_panelBack",
			"panelMasthead": "TjASEG_panelMasthead",
			"panelPage": "TjASEG_panelPage",
			"panelStack": "TjASEG_panelStack",
			"panelTitle": "TjASEG_panelTitle",
			"progressFill": "TjASEG_progressFill",
			"progressTrack": "TjASEG_progressTrack",
			"quotaLabel": "TjASEG_quotaLabel",
			"refresh": "TjASEG_refresh",
			"row": "TjASEG_row",
			"rowHint": "TjASEG_rowHint",
			"rowText": "TjASEG_rowText",
			"rowTitle": "TjASEG_rowTitle",
			"section": "TjASEG_section",
			"select": "TjASEG_select",
			"stack": "TjASEG_stack",
			"statsAlert": "TjASEG_statsAlert",
			"statsAlertError": "TjASEG_statsAlertError",
			"statsAlertWarning": "TjASEG_statsAlertWarning",
			"statsChartLegend": "TjASEG_statsChartLegend",
			"statsChartLegendItem": "TjASEG_statsChartLegendItem",
			"statsChartLegendSwatch": "TjASEG_statsChartLegendSwatch",
			"statsChartTooltip": "TjASEG_statsChartTooltip",
			"statsChartTooltipName": "TjASEG_statsChartTooltipName",
			"statsChartTooltipRow": "TjASEG_statsChartTooltipRow",
			"statsChartTooltipTitle": "TjASEG_statsChartTooltipTitle",
			"statsChartTooltipTotal": "TjASEG_statsChartTooltipTotal",
			"statsChartTooltipValue": "TjASEG_statsChartTooltipValue",
			"statsDetailTab": "TjASEG_statsDetailTab",
			"statsDetailTabActive": "TjASEG_statsDetailTabActive",
			"statsDetailTabs": "TjASEG_statsDetailTabs",
			"statsFilterButton": "TjASEG_statsFilterButton",
			"statsFilterCheck": "TjASEG_statsFilterCheck",
			"statsFilterItem": "TjASEG_statsFilterItem",
			"statsFilterMenu": "TjASEG_statsFilterMenu",
			"statsMetric": "TjASEG_statsMetric",
			"statsMetricLabel": "TjASEG_statsMetricLabel",
			"statsMetricValue": "TjASEG_statsMetricValue",
			"statsModelRow": "TjASEG_statsModelRow",
			"statsModelRowHead": "TjASEG_statsModelRowHead",
			"statsModelRowMeta": "TjASEG_statsModelRowMeta",
			"statsModelRowName": "TjASEG_statsModelRowName",
			"statsModelRows": "TjASEG_statsModelRows",
			"statsPanelCard": "TjASEG_statsPanelCard",
			"statsPanelHeader": "TjASEG_statsPanelHeader",
			"statsPanelTitle": "TjASEG_statsPanelTitle",
			"statsRangeTab": "TjASEG_statsRangeTab",
			"statsRangeTabActive": "TjASEG_statsRangeTabActive",
			"statsRangeTabs": "TjASEG_statsRangeTabs",
			"statsSummaryGrid": "TjASEG_statsSummaryGrid",
			"statsTable": "TjASEG_statsTable",
			"statsTableWrap": "TjASEG_statsTableWrap",
			"switch": "TjASEG_switch",
			"switchThumb": "TjASEG_switchThumb",
			"tab": "TjASEG_tab",
			"tabActive": "TjASEG_tabActive",
			"tabBar": "TjASEG_tabBar",
			"textarea": "TjASEG_textarea",
			"toolbarActions": "TjASEG_toolbarActions"
		};
		//#endregion
		//#region src/client/ui.tsx
		/**
		* Local UI primitives for the plugin's browser surface.
		*
		* The host ships equivalent controls in `@deepseek-ai/dsh-client-ui-primitives`,
		* but a plugin that imports that package takes a runtime dependency on a
		* Harness Client bundle. These are small, dependency-free copies of the host's
		* own markup and theme tokens, so the plugin stays styled like the host without
		* linking another Client package.
		*
		* @module dsh-codebuddy-cli/client/ui
		*/
		/** The toggle switch, mirroring the host `Switch` (36×20 track, 16px thumb). */
		function Switch({ checked, onChange, label, disabled = false, title }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				type: "button",
				role: "switch",
				"aria-checked": checked,
				"aria-label": label,
				title,
				disabled,
				className: CodeBuddyPluginCard_module_css_default.switch,
				onClick: (event) => {
					event.stopPropagation();
					onChange(!checked);
				},
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { className: CodeBuddyPluginCard_module_css_default.switchThumb })
			});
		}
		/** A left chevron for the sidebar panel's back control. */
		function ChevronLeft() {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
				width: "14",
				height: "14",
				viewBox: "0 0 16 16",
				fill: "none",
				"aria-hidden": "true",
				focusable: "false",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
					d: "M10 3.5 5.5 8l4.5 4.5",
					stroke: "currentColor",
					strokeWidth: "1.5",
					strokeLinecap: "round",
					strokeLinejoin: "round"
				})
			});
		}
		/** A neutral avatar with an account glyph, for the signed-out empty state. */
		function UserGlyph() {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
				width: "18",
				height: "18",
				viewBox: "0 0 16 16",
				fill: "none",
				"aria-hidden": "true",
				focusable: "false",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
					cx: "8",
					cy: "5.5",
					r: "2.5",
					stroke: "currentColor",
					strokeWidth: "1.3"
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
					d: "M3.5 13.5c.6-2.4 2.4-3.6 4.5-3.6s3.9 1.2 4.5 3.6",
					stroke: "currentColor",
					strokeWidth: "1.3",
					strokeLinecap: "round"
				})]
			});
		}
		/** Join class names, skipping empties (CSS-module lookups are `string | undefined`). */
		function cx$3(...names) {
			return names.filter((name) => name !== void 0 && name !== "").join(" ");
		}
		//#endregion
		//#region src/client/AccountCard.tsx
		/**
		* Account card (workbuddy-switch style) and the OAuth sign-in entry point.
		*
		* Each stored CodeBuddy account renders as one card: an avatar block, the
		* display name with a masked identity, status chips (checked-in, token
		* expired, suggested priority), the aggregated credit total with the number
		* of packages and a refresh time, the soon-to-expire resource bars with
		* expiry dates and progress, and a footer with "set as current" (or the
		* active pill). The card also opens an "all packages" dialog and a small
		* action menu (refresh token / manual check-in / delete).
		*
		* The account grid header carries the "OAuth sign in to add account" button,
		* which starts the polling login and opens the auth URL in a new tab.
		*
		* @module dsh-codebuddy-cli/client/account-card
		*/
		function cx$2(...names) {
			return names.filter((name) => name !== void 0 && name !== "").join(" ");
		}
		/** Format a number with thousands separators. */
		function formatNumber$2(value) {
			return new Intl.NumberFormat(void 0).format(value);
		}
		/** Format an epoch-ms date as `MM/DD 到期` or `长期有效`. */
		function formatExpiry(expireAtMs) {
			if (expireAtMs === void 0) return "";
			const date = new Date(expireAtMs);
			if (Number.isNaN(date.getTime())) return "";
			return `${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")}`;
		}
		/** Format a full date for the packages dialog. */
		function formatFullDate(expireAtMs) {
			if (expireAtMs === void 0) return "";
			const date = new Date(expireAtMs);
			if (Number.isNaN(date.getTime())) return "";
			return `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")}`;
		}
		/** Resource packages with remaining > 0, sorted by expiry (earliest first). */
		function usableResources(credits) {
			if (credits === void 0) return [];
			return credits.accounts.filter((account) => account.remain > 0).map((account, index) => ({
				account,
				index
			})).sort((left, right) => {
				const le = left.account.expireAtMs ?? Number.POSITIVE_INFINITY;
				const re = right.account.expireAtMs ?? Number.POSITIVE_INFINITY;
				return le === re ? left.index - right.index : le - re;
			}).map((entry) => entry.account);
		}
		/** One resource bar row: remaining chip, name, expiry, progress. */
		function ResourceBar({ resource, t }) {
			const percent = resource.total > 0 ? Math.max(0, Math.min(100, resource.remain / resource.total * 100)) : 0;
			const expiryClass = resource.expired ? CodeBuddyPluginCard_module_css_default.accountCardResourceExpiryExpired : resource.expiringSoon ? CodeBuddyPluginCard_module_css_default.accountCardResourceExpirySoon : void 0;
			const expiryText = resource.expired ? t("accountCardExpired") : resource.expiringSoon ? t("accountCardExpiresIn7d") : resource.expireAtMs !== void 0 ? t("accountCardExpiresAt", { date: formatExpiry(resource.expireAtMs) }) : t("accountCardLongLived");
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: CodeBuddyPluginCard_module_css_default.accountCardResource,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: CodeBuddyPluginCard_module_css_default.accountCardResourceRow,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: CodeBuddyPluginCard_module_css_default.accountCardResourceRemain,
							children: formatNumber$2(resource.remain)
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: CodeBuddyPluginCard_module_css_default.accountCardResourceName,
							title: resource.packageName,
							children: resource.packageName
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: cx$2(CodeBuddyPluginCard_module_css_default.accountCardResourceExpiry, expiryClass),
							children: expiryText
						})
					]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: CodeBuddyPluginCard_module_css_default.progressTrack,
					style: { marginTop: 4 },
					role: "progressbar",
					"aria-label": resource.packageName,
					"aria-valuemin": 0,
					"aria-valuemax": 100,
					"aria-valuenow": percent,
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: CodeBuddyPluginCard_module_css_default.progressFill,
						style: {
							width: `${percent}%`,
							...resource.expiringSoon || resource.expired ? { background: "var(--dsw-alias-state-warn-primary, #d97706)" } : {}
						}
					})
				})]
			});
		}
		/** Small status chip (badge), styled by the shared token chips. */
		function Chip({ tone, children }) {
			const toneClass = tone === "success" ? void 0 : tone === "warning" ? CodeBuddyPluginCard_module_css_default.chipWarning : tone === "danger" ? CodeBuddyPluginCard_module_css_default.chipError : CodeBuddyPluginCard_module_css_default.chipNeutral;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: cx$2(CodeBuddyPluginCard_module_css_default.badge, toneClass),
				children
			});
		}
		/** Account card component. */
		function AccountCard({ account, onChanged, t }) {
			const [resourcesOpen, setResourcesOpen] = (0, react.useState)(false);
			const [busy, setBusy] = (0, react.useState)(false);
			const [menuOpen, setMenuOpen] = (0, react.useState)(false);
			const [menuError, setMenuError] = (0, react.useState)(void 0);
			const [checkInNote, setCheckInNote] = (0, react.useState)(void 0);
			const mounted = (0, react.useRef)(true);
			const menuRef = (0, react.useRef)(null);
			const name = account.nickname ?? account.uid ?? t("accountCardUnnamed");
			const expired = account.expiresAtMs > 0 && account.expiresAtMs < Date.now();
			const resources = usableResources(account.credits);
			const visible = resources.slice(0, 2);
			const all = resources;
			(0, react.useEffect)(() => {
				mounted.current = true;
				return () => {
					mounted.current = false;
				};
			}, []);
			(0, react.useEffect)(() => {
				if (!menuOpen) return;
				const onPointer = (event) => {
					if (menuRef.current !== null && !menuRef.current.contains(event.target)) setMenuOpen(false);
				};
				const onKey = (event) => {
					if (event.key === "Escape") setMenuOpen(false);
				};
				document.addEventListener("pointerdown", onPointer, true);
				document.addEventListener("keydown", onKey);
				return () => {
					document.removeEventListener("pointerdown", onPointer, true);
					document.removeEventListener("keydown", onKey);
				};
			}, [menuOpen]);
			(0, react.useEffect)(() => {
				if (!resourcesOpen) return;
				const onKey = (event) => {
					if (event.key === "Escape") setResourcesOpen(false);
				};
				document.addEventListener("keydown", onKey);
				return () => {
					document.removeEventListener("keydown", onKey);
				};
			}, [resourcesOpen]);
			const run = async (path, body) => {
				setBusy(true);
				setMenuError(void 0);
				try {
					const response = await fetch(path, {
						method: "POST",
						headers: {
							"content-type": "application/json",
							accept: "application/json"
						},
						credentials: "same-origin",
						body: JSON.stringify(body)
					});
					if (!response.ok) {
						const detail = await response.json().catch(() => void 0);
						const message = typeof detail?.error === "string" ? detail.error : `HTTP ${String(response.status)}`;
						throw new Error(message);
					}
					onChanged();
				} catch (cause) {
					if (mounted.current) setMenuError(cause instanceof Error ? cause.message : t("requestFailed"));
				} finally {
					if (mounted.current) setBusy(false);
				}
			};
			const runCheckIn = async () => {
				setBusy(true);
				setMenuError(void 0);
				setCheckInNote(void 0);
				try {
					const response = await fetch(CODEBUDDY_CHECKIN_PATH, {
						method: "POST",
						headers: {
							"content-type": "application/json",
							accept: "application/json"
						},
						credentials: "same-origin",
						body: JSON.stringify({ id: account.id })
					});
					const body = await response.json().catch(() => void 0);
					if (!response.ok) {
						const detail = typeof body?.error === "string" ? body.error : `HTTP ${String(response.status)}`;
						throw new Error(detail);
					}
					if (mounted.current) setCheckInNote(body);
					onChanged();
				} catch (cause) {
					if (mounted.current) setMenuError(cause instanceof Error ? cause.message : t("requestFailed"));
				} finally {
					if (mounted.current) setBusy(false);
				}
			};
			const checkInFeedback = () => {
				if (checkInNote === void 0) return null;
				if (checkInNote.status === "ok" || checkInNote.status === "already") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: CodeBuddyPluginCard_module_css_default.accountCardCheckInOk,
					children: t(checkInNote.status === "ok" ? "checkInSuccess" : "checkInAlready")
				});
				return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: CodeBuddyPluginCard_module_css_default.accountCardCheckInFail,
					children: t("checkInFailed", { message: checkInNote.message })
				});
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("article", {
				className: CodeBuddyPluginCard_module_css_default.accountCard,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
						className: cx$2(CodeBuddyPluginCard_module_css_default.accountCardHeader, account.active ? CodeBuddyPluginCard_module_css_default.accountCardActiveHeader : void 0),
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: CodeBuddyPluginCard_module_css_default.accountAvatar,
								"aria-hidden": "true",
								children: name.charAt(0).toUpperCase()
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								style: {
									minWidth: 0,
									flex: 1
								},
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
									className: CodeBuddyPluginCard_module_css_default.accountCardName,
									title: name,
									children: name
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: CodeBuddyPluginCard_module_css_default.accountCardChips,
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Chip, {
											tone: "neutral",
											children: account.provider === "trae" ? "TRAE" : "CodeBuddy"
										}),
										account.checkedInToday === true ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Chip, {
											tone: "success",
											children: account.checkInMessage ?? t("accountCardCheckedIn")
										}) : account.checkedInToday === false ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Chip, {
											tone: "neutral",
											children: t("accountCardNotCheckedIn")
										}) : null,
										expired ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Chip, {
											tone: "danger",
											children: t("accountCardTokenExpired")
										}) : null
									]
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								ref: menuRef,
								style: {
									position: "relative",
									flex: "none"
								},
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: CodeBuddyPluginCard_module_css_default.iconButton,
									"aria-label": t("accountCardMore"),
									title: t("accountCardMore"),
									onClick: () => {
										setMenuOpen(!menuOpen);
									},
									children: "⋯"
								}), menuOpen ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: CodeBuddyPluginCard_module_css_default.menu,
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
											type: "button",
											className: CodeBuddyPluginCard_module_css_default.menuItem,
											disabled: busy,
											onClick: () => {
												setMenuOpen(false);
												run(CODEBUDDY_SWITCH_ACCOUNT_PATH, { id: account.id });
											},
											children: t("accountCardSetActive")
										}),
										account.checkedInToday !== true ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
											type: "button",
											className: CodeBuddyPluginCard_module_css_default.menuItem,
											disabled: busy,
											onClick: () => {
												setMenuOpen(false);
												runCheckIn();
											},
											children: t("accountCardCheckIn")
										}) : null,
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
											type: "button",
											className: cx$2(CodeBuddyPluginCard_module_css_default.menuItem, CodeBuddyPluginCard_module_css_default.menuItemDanger),
											disabled: busy,
											onClick: () => {
												setMenuOpen(false);
												if (window.confirm(t("accountConfirmDelete"))) run(CODEBUDDY_DELETE_ACCOUNT_PATH, { id: account.id });
											},
											children: t("accountCardDelete")
										}),
										menuError !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
											className: CodeBuddyPluginCard_module_css_default.menuError,
											children: menuError
										}) : null
									]
								}) : null]
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("section", {
						className: CodeBuddyPluginCard_module_css_default.accountCardBody,
						children: account.creditError !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: {
								display: "flex",
								alignItems: "center",
								gap: 8,
								fontSize: 13,
								color: "var(--dsw-alias-state-error-primary)"
							},
							children: [
								t("accountCardCreditError"),
								": ",
								account.creditError
							]
						}) : account.credits === void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							style: {
								fontSize: 13,
								color: "var(--dsw-alias-label-secondary)"
							},
							children: t("accountCardCreditWaiting")
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: CodeBuddyPluginCard_module_css_default.accountCardCreditRow,
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: CodeBuddyPluginCard_module_css_default.accountCardCreditTotal,
										children: formatNumber$2(account.credits.total)
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: CodeBuddyPluginCard_module_css_default.accountCardCreditMeta,
										children: t("accountCardPackageCount", { count: String(account.credits.accounts.length) })
									}),
									account.creditUpdatedAtMs !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: CodeBuddyPluginCard_module_css_default.accountCardCreditUpdated,
										children: t("accountCardUpdatedAt", { time: formatTime(account.creditUpdatedAtMs) })
									}) : null
								]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: CodeBuddyPluginCard_module_css_default.accountCardSectionLabel,
								children: t("accountCardExpiringSoon")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								style: {
									display: "flex",
									flexDirection: "column",
									gap: 8,
									marginTop: 6
								},
								children: visible.length > 0 ? visible.map((resource, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ResourceBar, {
									resource,
									t
								}, `${resource.packageName}-${String(index)}`)) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									style: {
										fontSize: 12,
										color: "var(--dsw-alias-label-tertiary)"
									},
									children: t("accountCardNoCredit")
								})
							})] }),
							all.length > 2 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
								type: "button",
								className: CodeBuddyPluginCard_module_css_default.accountCardViewAll,
								onClick: () => {
									setResourcesOpen(true);
								},
								children: [t("accountCardViewAll"), " →"]
							}) : null
						] })
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("footer", {
						className: CodeBuddyPluginCard_module_css_default.accountCardFooter,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: {
								display: "flex",
								alignItems: "center",
								gap: 8,
								minWidth: 0,
								flex: 1
							},
							children: [checkInFeedback(), account.checkedInToday !== true ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: cx$2(CodeBuddyPluginCard_module_css_default.button, CodeBuddyPluginCard_module_css_default.buttonCompact),
								disabled: busy,
								onClick: () => {
									runCheckIn();
								},
								children: busy ? t("checkingIn") : t("accountCardCheckIn")
							}) : null]
						}), account.active ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: CodeBuddyPluginCard_module_css_default.accountCardActivePill,
							children: t("accountCardActive")
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: cx$2(CodeBuddyPluginCard_module_css_default.button, CodeBuddyPluginCard_module_css_default.buttonCompact),
							disabled: busy,
							onClick: () => {
								run(CODEBUDDY_SWITCH_ACCOUNT_PATH, { id: account.id });
							},
							children: t("accountCardSetActive")
						})]
					}),
					resourcesOpen ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						style: dialogBackdropStyle,
						onClick: () => {
							setResourcesOpen(false);
						},
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: dialogStyle,
							role: "dialog",
							"aria-modal": "true",
							"aria-label": t("accountCardAllPackages"),
							onClick: (event) => event.stopPropagation(),
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
									style: {
										margin: "0 0 4px",
										fontSize: 14,
										fontWeight: 600,
										color: "var(--dsw-alias-label-primary)"
									},
									children: t("accountCardAllPackages")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									style: {
										margin: "0 0 12px",
										fontSize: 12,
										color: "var(--dsw-alias-label-secondary)"
									},
									children: t("accountCardPackagesOf", {
										name,
										count: String(all.length)
									})
								}),
								all.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									style: {
										padding: "12px 0",
										textAlign: "center",
										fontSize: 13,
										color: "var(--dsw-alias-label-secondary)"
									},
									children: t("accountCardNoCredit")
								}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									style: {
										display: "flex",
										flexDirection: "column",
										gap: 10,
										maxHeight: "60vh",
										overflowY: "auto"
									},
									children: all.map((resource, index) => {
										const percent = resource.total > 0 ? Math.max(0, Math.min(100, resource.remain / resource.total * 100)) : 0;
										const expiryText = resource.expired ? t("accountCardExpired") : resource.expiringSoon ? t("accountCardExpiresIn7d") : resource.expireAtMs !== void 0 ? t("accountCardExpiresAt", { date: formatFullDate(resource.expireAtMs) }) : t("accountCardLongLived");
										return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											style: {
												display: "flex",
												alignItems: "flex-start",
												justifyContent: "space-between",
												gap: 8
											},
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
												style: { minWidth: 0 },
												children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
													style: {
														fontSize: 13,
														fontWeight: 500,
														color: "var(--dsw-alias-label-primary)",
														overflow: "hidden",
														textOverflow: "ellipsis",
														whiteSpace: "nowrap"
													},
													children: resource.packageName
												}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
													style: {
														fontSize: 11,
														color: "var(--dsw-alias-label-secondary)",
														marginTop: 2
													},
													children: expiryText
												})]
											}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
												style: {
													flex: "none",
													textAlign: "right",
													fontSize: 12
												},
												children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
													style: {
														fontWeight: 500,
														color: "var(--dsw-alias-label-primary)"
													},
													children: [
														formatNumber$2(resource.remain),
														" / ",
														formatNumber$2(resource.total)
													]
												}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
													style: {
														fontSize: 11,
														color: "var(--dsw-alias-label-secondary)",
														marginTop: 2
													},
													children: t("accountCardUsed", { used: formatNumber$2(resource.used) })
												})]
											})]
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
											className: CodeBuddyPluginCard_module_css_default.progressTrack,
											style: { marginTop: 6 },
											children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
												className: CodeBuddyPluginCard_module_css_default.progressFill,
												style: { width: `${percent}%` }
											})
										})] }, `${resource.packageName}-${String(index)}`);
									})
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: CodeBuddyPluginCard_module_css_default.button,
									style: { marginTop: 14 },
									onClick: () => {
										setResourcesOpen(false);
									},
									children: t("collapse")
								})
							]
						})
					}) : null
				]
			});
		}
		const dialogBackdropStyle = {
			position: "fixed",
			inset: 0,
			zIndex: 1e3,
			background: "var(--dsw-alias-bg-mask-1, rgba(0,0,0,0.32))",
			backdropFilter: "var(--dsw-mask-blur, none)",
			display: "flex",
			alignItems: "center",
			justifyContent: "center",
			padding: 24
		};
		const dialogStyle = {
			boxSizing: "border-box",
			width: "min(440px, 100%)",
			padding: 20,
			borderRadius: "var(--dsw-radius-panel)",
			background: "var(--dsw-alias-bg-layer-2)",
			boxShadow: "var(--dsw-elevation-prominent, 0 8px 24px rgba(0,0,0,0.16))",
			fontSize: 13,
			lineHeight: "22px",
			color: "var(--dsw-alias-label-secondary)"
		};
		/** Format an epoch-ms time as `HH:MM`. */
		function formatTime(ms) {
			const date = new Date(ms);
			if (Number.isNaN(date.getTime())) return "—";
			return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
		}
		/** The account grid: a "sign in" button plus one card per stored account. */
		function AccountCards({ accounts, onChanged, t }) {
			const [loginState, setLoginState] = (0, react.useState)({ phase: "idle" });
			const [loginProvider, setLoginProvider] = (0, react.useState)("codebuddy-cli");
			const [importOpen, setImportOpen] = (0, react.useState)(false);
			const [importState, setImportState] = (0, react.useState)({ phase: "idle" });
			const [importRefresh, setImportRefresh] = (0, react.useState)("");
			const [importAccess, setImportAccess] = (0, react.useState)("");
			const [importDomain, setImportDomain] = (0, react.useState)("cn");
			const [batchRunning, setBatchRunning] = (0, react.useState)(false);
			const [batchNote, setBatchNote] = (0, react.useState)(void 0);
			const mounted = (0, react.useRef)(true);
			(0, react.useEffect)(() => {
				mounted.current = true;
				return () => {
					mounted.current = false;
				};
			}, []);
			(0, react.useEffect)(() => {
				if (loginState.phase !== "polling") return;
				const controller = new AbortController();
				const startTime = Date.now();
				const poll = async () => {
					if (Date.now() - startTime > 3e5) {
						if (mounted.current) setLoginState({
							phase: "done",
							error: t("accountLoginTimeout")
						});
						return;
					}
					try {
						const body = await (await fetch(CODEBUDDY_LOGIN_POLL_PATH, {
							method: "POST",
							headers: {
								"content-type": "application/json",
								accept: "application/json"
							},
							credentials: "same-origin",
							body: JSON.stringify({ state: loginState.state }),
							...controller.signal.aborted ? {} : { signal: controller.signal }
						})).json().catch(() => void 0);
						if (body === void 0) return;
						if (body.done) {
							if (body.error !== void 0) {
								if (mounted.current) setLoginState({
									phase: "done",
									error: t("accountLoginFailed", { message: body.error })
								});
							} else {
								if (mounted.current) setLoginState({ phase: "idle" });
								onChanged();
							}
							return;
						}
					} catch {}
					await new Promise((resolve) => setTimeout(resolve, 5e3));
					if (!controller.signal.aborted && mounted.current) poll();
				};
				poll();
				return () => {
					controller.abort();
				};
			}, [
				loginState,
				onChanged,
				t
			]);
			const startLogin = async () => {
				setLoginState({ phase: "starting" });
				try {
					const response = await fetch(CODEBUDDY_LOGIN_START_PATH, {
						method: "POST",
						headers: {
							"content-type": "application/json",
							accept: "application/json"
						},
						credentials: "same-origin",
						body: JSON.stringify({ provider: loginProvider })
					});
					const body = await response.json().catch(() => void 0);
					if (response.ok && body?.ok === true && body.account !== void 0) {
						setLoginState({ phase: "idle" });
						onChanged();
						return;
					}
					if (body === void 0 || !body.ok || body.authUrl === void 0 || body.state === void 0) {
						const error = body?.error ?? `HTTP ${response.status}`;
						setLoginState({
							phase: "done",
							error: t("accountLoginFailed", { message: error })
						});
						return;
					}
					window.open(body.authUrl, "_blank", "noopener");
					setLoginState({
						phase: "polling",
						authUrl: body.authUrl,
						state: body.state
					});
				} catch (cause) {
					setLoginState({
						phase: "done",
						error: t("accountLoginFailed", { message: cause instanceof Error ? cause.message : t("requestFailed") })
					});
				}
			};
			/**
			* Submit the pasted token pair.
			*
			* The form stays open on failure and keeps the user's input, so a mistyped
			* token can be corrected without re-pasting everything; it closes only once
			* the Host reports the account was stored.
			*/
			const submitImport = async () => {
				const refreshToken = importRefresh.trim();
				if (refreshToken === "") {
					setImportState({
						phase: "done",
						error: t("accountImportNeedRefresh")
					});
					return;
				}
				setImportState({ phase: "busy" });
				try {
					const response = await fetch(CODEBUDDY_IMPORT_ACCOUNT_PATH, {
						method: "POST",
						headers: {
							"content-type": "application/json",
							accept: "application/json"
						},
						credentials: "same-origin",
						body: JSON.stringify({
							refreshToken,
							...importAccess.trim() === "" ? {} : { accessToken: importAccess.trim() },
							domain: importDomain === "global" ? "workbuddy.ai" : "www.codebuddy.cn"
						})
					});
					const body = await response.json().catch(() => void 0);
					if (body === void 0) {
						setImportState({
							phase: "done",
							error: `HTTP ${response.status}`
						});
						return;
					}
					if (!body.ok) {
						setImportState({
							phase: "done",
							error: t("accountImportFailed", { message: body.error ?? `HTTP ${response.status}` })
						});
						return;
					}
					if (!mounted.current) return;
					setImportRefresh("");
					setImportAccess("");
					setImportState({ phase: "idle" });
					setImportOpen(false);
					onChanged();
				} catch (cause) {
					setImportState({
						phase: "done",
						error: t("accountImportFailed", { message: cause instanceof Error ? cause.message : t("requestFailed") })
					});
				}
			};
			const pendingCheckIn = accounts.filter((account) => account.checkedInToday !== true);
			const runCheckInAll = async () => {
				if (batchRunning || pendingCheckIn.length === 0) return;
				setBatchRunning(true);
				setBatchNote(void 0);
				let ok = 0;
				let already = 0;
				let failed = 0;
				for (const account of pendingCheckIn) try {
					const response = await fetch(CODEBUDDY_CHECKIN_PATH, {
						method: "POST",
						headers: {
							"content-type": "application/json",
							accept: "application/json"
						},
						credentials: "same-origin",
						body: JSON.stringify({ id: account.id })
					});
					if (!response.ok) {
						failed += 1;
						continue;
					}
					const status = (await response.json().catch(() => void 0))?.status;
					if (status === "ok") ok += 1;
					else if (status === "already") already += 1;
					else failed += 1;
				} catch {
					failed += 1;
				}
				if (mounted.current) {
					setBatchRunning(false);
					setBatchNote(t("checkInAllSummary", {
						ok: String(ok),
						already: String(already),
						failed: String(failed)
					}));
				}
				onChanged();
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: CodeBuddyPluginCard_module_css_default.group,
				children: [
					accounts.length > 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: CodeBuddyPluginCard_module_css_default.accountToolbar,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: CodeBuddyPluginCard_module_css_default.rowHint,
							style: { margin: 0 },
							children: t("accountPanelHint")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: CodeBuddyPluginCard_module_css_default.toolbarActions,
							children: [
								accounts.length > 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: cx$2(CodeBuddyPluginCard_module_css_default.button, CodeBuddyPluginCard_module_css_default.buttonCompact),
									disabled: batchRunning || pendingCheckIn.length === 0,
									onClick: () => {
										runCheckInAll();
									},
									children: batchRunning ? t("checkingIn") : pendingCheckIn.length === 0 ? t("checkInAllDone") : t("checkInAll")
								}) : null,
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
									"aria-label": t("accountLoginProvider"),
									value: loginProvider,
									disabled: loginState.phase === "starting" || loginState.phase === "polling",
									onChange: (event) => {
										setLoginProvider(event.target.value === "trae" ? "trae" : "codebuddy-cli");
									},
									className: CodeBuddyPluginCard_module_css_default.select,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
										value: "codebuddy-cli",
										children: "CodeBuddy"
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
										value: "trae",
										children: t("accountProviderTrae")
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: cx$2(CodeBuddyPluginCard_module_css_default.button, CodeBuddyPluginCard_module_css_default.buttonCompact),
									onClick: () => {
										setImportOpen((open) => !open);
										setImportState({ phase: "idle" });
									},
									children: t("accountImportOpen")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: cx$2(CodeBuddyPluginCard_module_css_default.button, CodeBuddyPluginCard_module_css_default.buttonPrimary, CodeBuddyPluginCard_module_css_default.buttonCompact),
									disabled: loginState.phase === "starting" || loginState.phase === "polling",
									onClick: () => {
										startLogin();
									},
									children: loginState.phase === "starting" ? t("accountLoginStarting") : loginState.phase === "polling" ? t("accountLoginPolling") : loginProvider === "trae" ? t("accountCardAddTrae") : t("accountCardAdd")
								})
							]
						})]
					}), batchNote === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: CodeBuddyPluginCard_module_css_default.rowHint,
						style: { margin: 0 },
						role: "status",
						children: batchNote
					})] }) : null,
					importOpen ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: CodeBuddyPluginCard_module_css_default.card,
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: CodeBuddyPluginCard_module_css_default.formGrid,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: CodeBuddyPluginCard_module_css_default.rowHint,
									style: { margin: 0 },
									children: t("accountImportHint")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
									className: CodeBuddyPluginCard_module_css_default.field,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: CodeBuddyPluginCard_module_css_default.fieldLabel,
										children: t("accountImportRefreshLabel")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
										className: CodeBuddyPluginCard_module_css_default.textarea,
										value: importRefresh,
										onChange: (event) => {
											setImportRefresh(event.target.value);
										},
										rows: 3,
										spellCheck: false,
										autoComplete: "off",
										disabled: importState.phase === "busy"
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
									className: CodeBuddyPluginCard_module_css_default.field,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: CodeBuddyPluginCard_module_css_default.fieldLabel,
										children: t("accountImportAccessLabel")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
										className: CodeBuddyPluginCard_module_css_default.textarea,
										value: importAccess,
										onChange: (event) => {
											setImportAccess(event.target.value);
										},
										rows: 3,
										spellCheck: false,
										autoComplete: "off",
										placeholder: t("accountImportAccessPlaceholder"),
										disabled: importState.phase === "busy"
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
									className: CodeBuddyPluginCard_module_css_default.field,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: CodeBuddyPluginCard_module_css_default.fieldLabel,
										children: t("accountImportDomainLabel")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
										className: CodeBuddyPluginCard_module_css_default.select,
										value: importDomain,
										onChange: (event) => {
											setImportDomain(event.target.value === "global" ? "global" : "cn");
										},
										disabled: importState.phase === "busy",
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
											value: "cn",
											children: t("accountImportDomainCn")
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
											value: "global",
											children: t("accountImportDomainGlobal")
										})]
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: CodeBuddyPluginCard_module_css_default.formActions,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: cx$2(CodeBuddyPluginCard_module_css_default.button, CodeBuddyPluginCard_module_css_default.buttonPrimary),
										disabled: importState.phase === "busy",
										onClick: () => {
											submitImport();
										},
										children: importState.phase === "busy" ? t("accountImportSubmitting") : t("accountImportSubmit")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: CodeBuddyPluginCard_module_css_default.button,
										disabled: importState.phase === "busy",
										onClick: () => {
											setImportOpen(false);
											setImportState({ phase: "idle" });
										},
										children: t("accountImportCancel")
									})]
								}),
								importState.phase === "busy" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: CodeBuddyPluginCard_module_css_default.rowHint,
									style: { margin: 0 },
									children: t("accountImportWorking")
								}) : null,
								importState.phase === "done" && importState.error !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: CodeBuddyPluginCard_module_css_default.bodyError,
									style: { margin: 0 },
									children: importState.error
								}) : null,
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: CodeBuddyPluginCard_module_css_default.rowHint,
									style: { margin: 0 },
									children: t("accountImportStoredNote")
								})
							]
						})
					}) : null,
					loginState.phase === "polling" ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
						className: CodeBuddyPluginCard_module_css_default.rowHint,
						style: { margin: 0 },
						children: [
							t("accountLoginPolling"),
							" ",
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: cx$2(CodeBuddyPluginCard_module_css_default.button, CodeBuddyPluginCard_module_css_default.buttonCompact),
								onClick: () => {
									window.open(loginState.authUrl, "_blank", "noopener");
								},
								children: t("accountLoginOpen")
							})
						]
					}) : null,
					loginState.phase === "done" && loginState.error !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: CodeBuddyPluginCard_module_css_default.bodyError,
						style: { margin: 0 },
						children: loginState.error
					}) : null,
					accounts.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: CodeBuddyPluginCard_module_css_default.emptyState,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: CodeBuddyPluginCard_module_css_default.emptyAvatar,
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(UserGlyph, {})
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: CodeBuddyPluginCard_module_css_default.emptyTitle,
								children: t("accountPanelHeading")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: CodeBuddyPluginCard_module_css_default.emptyDesc,
								children: t("accountCardNoAccounts")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: CodeBuddyPluginCard_module_css_default.emptyActions,
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
										"aria-label": t("accountLoginProvider"),
										value: loginProvider,
										disabled: loginState.phase === "starting" || loginState.phase === "polling",
										onChange: (event) => {
											setLoginProvider(event.target.value === "trae" ? "trae" : "codebuddy-cli");
										},
										className: CodeBuddyPluginCard_module_css_default.select,
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
											value: "codebuddy-cli",
											children: "CodeBuddy"
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
											value: "trae",
											children: t("accountProviderTrae")
										})]
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: cx$2(CodeBuddyPluginCard_module_css_default.button, CodeBuddyPluginCard_module_css_default.buttonSecondary, CodeBuddyPluginCard_module_css_default.buttonCompact),
										onClick: () => {
											setImportOpen((open) => !open);
											setImportState({ phase: "idle" });
										},
										children: t("accountImportOpen")
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: cx$2(CodeBuddyPluginCard_module_css_default.button, CodeBuddyPluginCard_module_css_default.buttonPrimary),
										disabled: loginState.phase === "starting" || loginState.phase === "polling",
										onClick: () => {
											startLogin();
										},
										children: loginState.phase === "starting" ? t("accountLoginStarting") : loginState.phase === "polling" ? t("accountLoginPolling") : loginProvider === "trae" ? t("accountCardAddTrae") : t("accountCardAdd")
									})
								]
							})
						]
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: CodeBuddyPluginCard_module_css_default.accountGrid,
						children: accounts.map((account) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(AccountCard, {
							account,
							onChanged,
							t
						}, account.id))
					})
				]
			});
		}
		//#endregion
		//#region src/client/entry-switches.ts
		/**
		* Which built-in entry points the host says to render.
		*
		* The client entry registers its slots inside `apply()`, before any component
		* mounts, so this has to be resolved there and not in a hook. Three surfaces are
		* switchable (settings row, sidebar row + panel, Plugins-page configuration) and
		* each defaults to on, so a host that never stored a preference — or a route
		* that answers with an error — keeps the behaviour of an untouched install.
		*
		* The read is a plain `fetch` against the same-origin route the rest of this
		* plugin already uses. It is deliberately best-effort: if the host is a headless
		* profile with no web server, or the request fails, the client must still
		* register everything rather than disappear. A plugin that vanishes because one
		* GET failed is worse than one showing an entry the operator meant to hide.
		*
		* @module dsh-codebuddy-cli/client/entry-switches
		*/
		/** The host-side route that reads and writes these switches. */
		const CODEBUDDY_ENTRY_SWITCHES_PATH = "/plugins/dsh-codebuddy-cli/entry-switches";
		/** Every surface on — what an install without a stored preference gets. */
		const ALL_ENTRIES_ON = {
			settingsSection: true,
			sidebarPanel: true,
			pluginsConfig: true
		};
		function asBoolean(value, fallback) {
			return typeof value === "boolean" ? value : fallback;
		}
		/**
		* Read the switches from the host.
		*
		* Always resolves: a transport error, a non-JSON body, or a host that answers
		* 501 (no settings provider) all fall back to "everything on". The caller can
		* therefore await this without a try/catch.
		*/
		async function readEntrySwitches() {
			try {
				const response = await fetch(CODEBUDDY_ENTRY_SWITCHES_PATH, { headers: { "Accept": "application/json" } });
				if (!response.ok) return { ...ALL_ENTRIES_ON };
				const body = await response.json();
				if (typeof body !== "object" || body === null) return { ...ALL_ENTRIES_ON };
				const record = body;
				return {
					settingsSection: asBoolean(record["settingsSection"], true),
					sidebarPanel: asBoolean(record["sidebarPanel"], true),
					pluginsConfig: asBoolean(record["pluginsConfig"], true)
				};
			} catch {
				return { ...ALL_ENTRIES_ON };
			}
		}
		/**
		* Write one switch back to the host.
		*
		* Resolves the host's authoritative state on success — the tab renders that
		* rather than its own guess, because the host may refuse a field (it rejects
		* `settingsSection: false`) and the toggle must snap back to reality. On
		* failure it resolves the reason, which the tab shows next to the row.
		*/
		async function writeEntrySwitch(patch) {
			try {
				const response = await fetch(CODEBUDDY_ENTRY_SWITCHES_PATH, {
					method: "POST",
					headers: {
						"Content-Type": "application/json",
						"Accept": "application/json"
					},
					body: JSON.stringify(patch)
				});
				const body = await response.json().catch(() => void 0);
				if (!response.ok) return {
					ok: false,
					message: typeof body === "object" && body !== null && typeof body["error"] === "string" ? String(body["error"]) : `HTTP ${response.status}`
				};
				if (typeof body !== "object" || body === null) return {
					ok: true,
					next: {
						...ALL_ENTRIES_ON,
						...patch
					}
				};
				const record = body;
				return {
					ok: true,
					next: {
						settingsSection: asBoolean(record["settingsSection"], patch.settingsSection ?? true),
						sidebarPanel: asBoolean(record["sidebarPanel"], patch.sidebarPanel ?? true),
						pluginsConfig: asBoolean(record["pluginsConfig"], patch.pluginsConfig ?? true)
					}
				};
			} catch (error) {
				return {
					ok: false,
					message: String(error)
				};
			}
		}
		//#endregion
		//#region src/client/CodeBuddyEntriesTab.tsx
		/**
		* The `入口` (entries) tab: which built-in surfaces this plugin renders.
		*
		* It lives inside the plugin's own configuration page because the switches have
		* to be reachable from somewhere that cannot itself be switched off. The sidebar
		* panel is that place: `sidebar.panellist` is declared by `ui-sidebar`, a host
		* module no bundle disables, so the panel survives the deployment shape that
		* motivated #17. Turning the sidebar row off therefore still leaves the settings
		* dialog row (equally host-declared) able to bring it back.
		*
		* The write is a plain POST to the host route; the switches only take effect the
		* next time the client entry runs (`apply()` decides registrations), so the tab
		* says so instead of pretending the change is instant.
		*/
		const ROWS = [
			{
				key: "sidebarPanel",
				title: "entriesSidebar",
				hint: "entriesSidebarHint"
			},
			{
				key: "settingsSection",
				title: "entriesSettings",
				hint: "entriesSettingsHint",
				locked: true
			},
			{
				key: "pluginsConfig",
				title: "entriesPlugins",
				hint: "entriesPluginsHint"
			}
		];
		/**
		* The switches tab body.
		*
		* Reads the host state on mount rather than trusting the value that decided this
		* render: the entry may have been registered from a stale read, and showing the
		* real stored state is what makes the toggle honest.
		*/
		function CodeBuddyEntriesTab({ t }) {
			const [state, setState] = (0, react.useState)(void 0);
			const [busy, setBusy] = (0, react.useState)(void 0);
			const [error, setError] = (0, react.useState)(void 0);
			const [saved, setSaved] = (0, react.useState)(false);
			(0, react.useEffect)(() => {
				let live = true;
				readEntrySwitches().then((next) => {
					if (live) setState(next);
				});
				return () => {
					live = false;
				};
			}, []);
			const toggle = (0, react.useCallback)(async (key, value) => {
				setBusy(key);
				setError(void 0);
				setSaved(false);
				const result = await writeEntrySwitch({ [key]: value });
				if (result.ok) {
					setState(result.next);
					setSaved(true);
				} else {
					setError(result.message);
					setState(await readEntrySwitches());
				}
				setBusy(void 0);
			}, []);
			if (state === void 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: CodeBuddyPluginCard_module_css_default.entriesLoading,
				children: t("entriesLoading")
			});
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: CodeBuddyPluginCard_module_css_default.entries,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: CodeBuddyPluginCard_module_css_default.entriesIntro,
						children: t("entriesIntro")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
						className: CodeBuddyPluginCard_module_css_default.entriesList,
						children: ROWS.map((row) => {
							const checked = state[row.key];
							const locked = row.locked === true;
							const label = t(row.title);
							return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("li", {
								className: CodeBuddyPluginCard_module_css_default.entriesRow,
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: cx$3(CodeBuddyPluginCard_module_css_default.entriesLabel, locked ? CodeBuddyPluginCard_module_css_default.entriesLabelLocked : void 0),
									onClick: locked || busy !== void 0 ? void 0 : () => {
										toggle(row.key, !checked);
									},
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
										className: CodeBuddyPluginCard_module_css_default.entriesText,
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
											className: CodeBuddyPluginCard_module_css_default.entriesTitle,
											children: [label, locked ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: CodeBuddyPluginCard_module_css_default.entriesLocked,
												children: t("entriesLocked")
											}) : null]
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: CodeBuddyPluginCard_module_css_default.entriesHint,
											children: t(row.hint)
										})]
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Switch, {
										checked: locked ? true : checked,
										disabled: busy !== void 0 || locked,
										label,
										onChange: (next) => {
											toggle(row.key, next);
										}
									})]
								})
							}, row.key);
						})
					}),
					error === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
						className: CodeBuddyPluginCard_module_css_default.entriesError,
						children: [t("entriesFailed"), error]
					}),
					saved ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: CodeBuddyPluginCard_module_css_default.entriesSaved,
						children: t("entriesSaved")
					}) : null,
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: CodeBuddyPluginCard_module_css_default.entriesNote,
						children: t("entriesReloadNote")
					})
				]
			});
		}
		//#endregion
		//#region src/client/CreditStatsPanel.tsx
		/**
		* Credit statistics panel (workbuddy-switch style).
		*
		* Renders the aggregated official usage for all stored accounts: a summary
		* card (remaining credit / today / 7-day / month), a daily trend chart with
		* per-account filtering and a stacked model chart, a per-model breakdown, and
		* a detail panel with the credit packages and the recent request list.
		*
		* Each of the trend / model / detail cards carries its own account filter
		* (dropdown menu) and the trend + model cards carry their own range switch,
		* mirroring the workbuddy-switch statistics page.
		*
		* Data comes from the plugin's `/plugins/dsh-codebuddy-cli/credit-stats`
		* route. The panel refreshes the official usage on demand (POST with
		* `refresh: true`).
		*
		* @module dsh-codebuddy-cli/client/credit-stats-panel
		*/
		function cx$1(...names) {
			return names.filter((name) => name !== void 0 && name !== "").join(" ");
		}
		function formatNumber$1(value) {
			if (value === null || value === void 0 || !Number.isFinite(value)) return "—";
			return new Intl.NumberFormat(void 0, { maximumFractionDigits: 2 }).format(value);
		}
		function formatChartDate(date) {
			return date.slice(5).replace("-", "/");
		}
		function formatDateTime(ts) {
			if (ts === null || ts === void 0) return "—";
			const date = new Date(ts);
			if (Number.isNaN(date.getTime())) return "—";
			return `${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
		}
		const RANGES = [
			{
				key: "30d",
				labelKey: "statsTrendRange30d"
			},
			{
				key: "today",
				labelKey: "statsTrendRangeToday"
			},
			{
				key: "7d",
				labelKey: "statsTrendRange7d"
			},
			{
				key: "month",
				labelKey: "statsTrendRangeMonth"
			}
		];
		function dateKey(date) {
			const pad = (v) => String(v).padStart(2, "0");
			return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
		}
		function daysAgo(days) {
			const date = /* @__PURE__ */ new Date();
			date.setHours(12, 0, 0, 0);
			date.setDate(date.getDate() - days);
			return dateKey(date);
		}
		/** Filter a daily series to the selected range. */
		function chartPoints(daily, range) {
			const today = dateKey(/* @__PURE__ */ new Date());
			const first = range === "today" ? today : range === "7d" ? daysAgo(6) : daysAgo(29);
			return daily.filter((point) => {
				if (range === "month") return point.date.startsWith(`${today.slice(0, 7)}-`);
				return point.date >= first && point.date <= today;
			});
		}
		/** Sum usage across a daily series. */
		function sumUsage(daily) {
			return daily.reduce((sum, point) => sum + point.usage, 0);
		}
		/** Inline Users icon (no external icon dependency). */
		function UsersIcon() {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
				viewBox: "0 0 24 24",
				width: "14",
				height: "14",
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "2",
				strokeLinecap: "round",
				strokeLinejoin: "round",
				"aria-hidden": "true",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
						cx: "9",
						cy: "7",
						r: "4"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M22 21v-2a4 4 0 0 0-3-3.87" }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M16 3.13a4 4 0 0 1 0 7.75" })
				]
			});
		}
		/**
		* Account filter dropdown (workbuddy-switch style). Each statistics card owns
		* its own filter state; `allowAll: false` hides the "all accounts" option so
		* the detail card forces a single-account view. Exported so the remaining-
		* credit tab can reuse the same control.
		*/
		function AccountFilterMenu({ accounts, accountFilter, onAccountFilterChange, t, allowAll = true, ariaLabel }) {
			const [open, setOpen] = (0, react.useState)(false);
			const rootRef = (0, react.useRef)(null);
			(0, react.useEffect)(() => {
				if (!open) return;
				const onPointer = (event) => {
					if (rootRef.current !== null && !rootRef.current.contains(event.target)) setOpen(false);
				};
				const onKey = (event) => {
					if (event.key === "Escape") setOpen(false);
				};
				document.addEventListener("pointerdown", onPointer, true);
				document.addEventListener("keydown", onKey);
				return () => {
					document.removeEventListener("pointerdown", onPointer, true);
					document.removeEventListener("keydown", onKey);
				};
			}, [open]);
			const active = accountFilter !== null && accounts.some((a) => a.accountId === accountFilter) ? accounts.find((a) => a.accountId === accountFilter) : void 0;
			const effective = active !== void 0 ? active.accountId : null;
			const label = active !== void 0 ? active.accountName ?? active.accountId : allowAll ? t("statsTrendAllAccounts") : accounts[0] !== void 0 ? accounts[0].accountName ?? accounts[0].accountId : t("statsTrendAllAccounts");
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				ref: rootRef,
				style: {
					position: "relative",
					flex: "none"
				},
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
					type: "button",
					className: CodeBuddyPluginCard_module_css_default.statsFilterButton,
					onClick: () => {
						setOpen(!open);
					},
					"aria-label": ariaLabel,
					"aria-haspopup": "menu",
					"aria-expanded": open,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(UsersIcon, {}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						style: {
							maxWidth: 150,
							overflow: "hidden",
							textOverflow: "ellipsis",
							whiteSpace: "nowrap"
						},
						children: label
					})]
				}), open ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: CodeBuddyPluginCard_module_css_default.statsFilterMenu,
					role: "menu",
					children: [allowAll ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
						type: "button",
						role: "menuitem",
						className: CodeBuddyPluginCard_module_css_default.statsFilterItem,
						onClick: () => {
							onAccountFilterChange(null);
							setOpen(false);
						},
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: {
								flex: 1,
								minWidth: 0,
								overflow: "hidden",
								textOverflow: "ellipsis",
								whiteSpace: "nowrap"
							},
							children: t("statsTrendAllAccounts")
						}), effective === null ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: CodeBuddyPluginCard_module_css_default.statsFilterCheck,
							children: "✓"
						}) : null]
					}) : null, accounts.map((account) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
						type: "button",
						role: "menuitem",
						className: CodeBuddyPluginCard_module_css_default.statsFilterItem,
						onClick: () => {
							onAccountFilterChange(account.accountId);
							setOpen(false);
						},
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: {
								flex: 1,
								minWidth: 0,
								overflow: "hidden",
								textOverflow: "ellipsis",
								whiteSpace: "nowrap"
							},
							children: account.accountName ?? account.accountId
						}), effective === account.accountId ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: CodeBuddyPluginCard_module_css_default.statsFilterCheck,
							children: "✓"
						}) : null]
					}, account.accountId))]
				}) : null]
			});
		}
		/**
		* Model colour ramp. Every step is declared on `.panelStack` as a theme token
		* (or a mix of two), so the chart follows light/dark instead of falling back to
		* fixed hex values on a token the host does not define.
		*/
		const MODEL_COLORS = [
			"var(--cb-chart-1)",
			"var(--cb-chart-2)",
			"var(--cb-chart-3)",
			"var(--cb-chart-4)",
			"var(--cb-chart-5)",
			"var(--cb-chart-6)",
			"var(--cb-chart-7)",
			"var(--cb-chart-8)"
		];
		const MAX_MODELS = 5;
		/** Build stacked chart data: top models by consumption, the rest folded into the localized "other" series. */
		function buildStackedChart(daily, otherLabel) {
			const totals = /* @__PURE__ */ new Map();
			for (const point of daily) for (const model of point.models ?? []) totals.set(model.model, (totals.get(model.model) ?? 0) + model.credit);
			const top = [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, MAX_MODELS).map(([model]) => model);
			const points = daily.map((point) => {
				const entry = {
					date: point.date,
					total: point.usage
				};
				for (const model of point.models ?? []) {
					const key = top.includes(model.model) ? model.model : otherLabel;
					entry[key] = (typeof entry[key] === "number" ? entry[key] : 0) + model.credit;
				}
				return entry;
			});
			const models = [...top];
			if (points.some((point) => point[otherLabel] !== void 0)) models.push(otherLabel);
			return {
				models,
				points
			};
		}
		/** A stacked bar chart drawn as inline SVG (no chart library in the plugin). */
		function StackedTrendChart({ points, models, t }) {
			const [hover, setHover] = (0, react.useState)(null);
			if (points.length === 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				style: {
					padding: "14px 0",
					textAlign: "center",
					fontSize: 12,
					color: "var(--dsw-alias-label-tertiary)"
				},
				children: t("statsTrendNoData")
			});
			const series = models.length > 0 ? models : ["total"];
			const segmentLabel = (model) => model === "total" ? t("statsTrendTotalLabel") : model;
			const width = 680;
			const height = 200;
			const chartBottom = 178;
			const max = Math.max(...points.map((p) => p.total), 1);
			const slotWidth = width / points.length;
			const barWidth = Math.min(40, Math.max(4, slotWidth * .55));
			const columnX = (index) => index * slotWidth + (slotWidth - barWidth) / 2;
			const gridLines = [
				.25,
				.5,
				.75,
				1
			];
			const bars = points.map((point, index) => {
				const x = columnX(index);
				const stackTop = chartBottom;
				const visible = series.map((model, mi) => ({
					model,
					mi,
					value: typeof point[model] === "number" ? point[model] : 0
				})).filter((segment) => segment.value > 0);
				return visible.map((segment, si) => {
					const h = segment.value / max * 170;
					const isTop = si === visible.length - 1;
					const y = stackTop - visible.slice(0, si).reduce((sum, s) => sum + s.value / max * 170, 0) - h;
					return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
						x,
						y,
						width: barWidth,
						height: Math.max(1, h),
						style: { fill: MODEL_COLORS[segment.mi % MODEL_COLORS.length] ?? MODEL_COLORS[0] },
						rx: isTop ? 3 : 0,
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("title", { children: `${point.date} · ${segmentLabel(segment.model)} ${formatNumber$1(segment.value)}` })
					}, `${point.date}-${segment.model}`);
				});
			});
			const hovered = hover !== null ? points[hover] : void 0;
			const hoveredModels = hovered !== void 0 ? series.map((model, mi) => ({
				model,
				color: MODEL_COLORS[mi % MODEL_COLORS.length] ?? MODEL_COLORS[0],
				value: typeof hovered[model] === "number" ? hovered[model] : 0
			})).filter((segment) => segment.value > 0) : [];
			const hoveredTotal = hoveredModels.reduce((sum, segment) => sum + segment.value, 0);
			const labelIndices = [.../* @__PURE__ */ new Set([
				0,
				Math.floor((points.length - 1) / 2),
				points.length - 1
			])];
			const tooltipLeft = hover === null ? "8px" : `clamp(0px, ${String((hover + .5) / points.length * 100)}%, calc(100% - 220px))`;
			const renderTooltip = () => {
				if (hovered === void 0) return null;
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: CodeBuddyPluginCard_module_css_default.statsChartTooltip,
					role: "status",
					style: { left: tooltipLeft },
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: CodeBuddyPluginCard_module_css_default.statsChartTooltipTitle,
							children: t("statsTrendTooltipTitle", { date: formatChartDate(hovered.date) })
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: CodeBuddyPluginCard_module_css_default.statsChartTooltipTotal,
							children: t("statsTrendTooltipTotal", { usage: formatNumber$1(hoveredTotal) })
						}),
						hoveredModels.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: CodeBuddyPluginCard_module_css_default.statsChartTooltipRow,
							style: { color: "var(--dsw-alias-label-tertiary)" },
							children: t("statsTrendTooltipNone")
						}) : hoveredModels.map((segment) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: CodeBuddyPluginCard_module_css_default.statsChartTooltipRow,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: CodeBuddyPluginCard_module_css_default.statsChartLegendSwatch,
									style: { backgroundColor: segment.color },
									"aria-hidden": "true"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: CodeBuddyPluginCard_module_css_default.statsChartTooltipName,
									children: segmentLabel(segment.model)
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: CodeBuddyPluginCard_module_css_default.statsChartTooltipValue,
									children: formatNumber$1(segment.value)
								})
							]
						}, segment.model))
					]
				});
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: { position: "relative" },
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
						viewBox: `0 0 ${width} ${height}`,
						style: {
							width: "100%",
							height: "auto",
							display: "block"
						},
						role: "img",
						"aria-label": t("statsTrendTitle"),
						children: [
							gridLines.map((fraction) => {
								const gy = chartBottom - fraction * 170;
								return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("line", {
									x1: 0,
									x2: width,
									y1: gy,
									y2: gy,
									strokeWidth: 1,
									strokeDasharray: "3 3",
									style: { stroke: "var(--dsw-alias-border-l2)" }
								}, fraction);
							}),
							bars,
							points.map((point, index) => {
								const x = index * slotWidth;
								return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
									x,
									y: 0,
									width: slotWidth,
									height,
									fill: "transparent",
									style: { cursor: "pointer" },
									onMouseEnter: () => {
										setHover(index);
									},
									onMouseLeave: () => {
										setHover(null);
									}
								}, `hit-${point.date}`);
							})
						]
					}),
					renderTooltip(),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						style: {
							display: "flex",
							justifyContent: "space-between",
							marginTop: 2
						},
						children: labelIndices.map((pointIndex, labelIndex) => {
							const point = points[pointIndex];
							if (point === void 0) return null;
							return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: {
									fontSize: 10,
									color: "var(--dsw-alias-label-tertiary)",
									whiteSpace: "nowrap"
								},
								children: formatChartDate(point.date)
							}, `label-${labelIndex}`);
						})
					}),
					series.length > 1 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: CodeBuddyPluginCard_module_css_default.statsChartLegend,
						children: series.map((model, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							className: CodeBuddyPluginCard_module_css_default.statsChartLegendItem,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: CodeBuddyPluginCard_module_css_default.statsChartLegendSwatch,
								style: { backgroundColor: MODEL_COLORS[index % MODEL_COLORS.length] ?? MODEL_COLORS[0] },
								"aria-hidden": "true"
							}), segmentLabel(model)]
						}, model))
					}) : null
				]
			});
		}
		/** One model row with a ratio bar. */
		function ModelRow({ model, totalCredit, totalRequests, t }) {
			const percent = (totalCredit > 0 ? model.credit / totalCredit : totalRequests > 0 ? model.requestCount / totalRequests : 0) * 100;
			const label = model.model === "—" ? t("statsModelUnknown") : model.model;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: CodeBuddyPluginCard_module_css_default.statsModelRow,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: CodeBuddyPluginCard_module_css_default.statsModelRowHead,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: CodeBuddyPluginCard_module_css_default.statsModelRowName,
						title: label,
						children: label
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
						className: CodeBuddyPluginCard_module_css_default.statsModelRowMeta,
						children: [t("statsModelLine", {
							credit: formatNumber$1(model.credit),
							count: formatNumber$1(model.requestCount)
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", {
							style: { marginLeft: 4 },
							children: percent < .05 ? "<0.1%" : `${percent.toFixed(1)}%`
						})]
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: CodeBuddyPluginCard_module_css_default.progressTrack,
					style: { marginTop: 5 },
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: CodeBuddyPluginCard_module_css_default.progressFill,
						style: { width: `${Math.min(100, Math.max(0, percent))}%` }
					})
				})]
			});
		}
		/** The recent-requests table. */
		function UsageTable({ requests, showAccount, t }) {
			if (requests.length === 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				style: {
					padding: "16px 0",
					textAlign: "center",
					fontSize: 13,
					color: "var(--dsw-alias-label-secondary)"
				},
				children: t("statsDetailNoOfficial")
			});
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: CodeBuddyPluginCard_module_css_default.statsTableWrap,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("table", {
					className: CodeBuddyPluginCard_module_css_default.statsTable,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tr", { children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: t("statsUsageRequestTime") }),
						showAccount ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: t("statsUsageAccount") }) : null,
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", {
							style: { textAlign: "right" },
							children: t("statsUsageConsumed")
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: t("statsUsageModel") }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: t("statsUsageClient") }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: t("statsUsageRequestId") })
					] }) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("tbody", { children: requests.map((request) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tr", { children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
							style: {
								whiteSpace: "nowrap",
								color: "var(--dsw-alias-label-tertiary)"
							},
							children: request.requestTime
						}),
						showAccount ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
							style: {
								maxWidth: 130,
								overflow: "hidden",
								textOverflow: "ellipsis",
								whiteSpace: "nowrap"
							},
							title: request.accountName,
							children: request.accountName ?? request.accountId
						}) : null,
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
							style: {
								textAlign: "right",
								fontWeight: 500,
								color: "var(--dsw-alias-brand-primary)"
							},
							children: formatNumber$1(request.credit)
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
							style: {
								maxWidth: 160,
								overflow: "hidden",
								textOverflow: "ellipsis",
								whiteSpace: "nowrap"
							},
							title: request.model,
							children: request.model
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
							style: {
								maxWidth: 100,
								overflow: "hidden",
								textOverflow: "ellipsis",
								whiteSpace: "nowrap"
							},
							title: request.client,
							children: request.client
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
							style: {
								fontFamily: "monospace",
								fontSize: 10,
								color: "var(--dsw-alias-label-tertiary)",
								maxWidth: 160,
								overflow: "hidden",
								textOverflow: "ellipsis",
								whiteSpace: "nowrap"
							},
							title: request.requestId,
							children: request.requestId
						})
					] }, `${request.requestId}-${request.requestTime}`)) })]
				})
			});
		}
		/** Credit packages of one (or all) accounts as progress rows. */
		function CreditResources({ accounts, selectedId, t }) {
			const visible = selectedId === null ? accounts : accounts.filter((a) => a.id === selectedId);
			if (visible.length === 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				style: {
					padding: "16px 0",
					textAlign: "center",
					fontSize: 13,
					color: "var(--dsw-alias-label-secondary)"
				},
				children: t("statsDetailNoStats")
			});
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: visible.map((account) => {
				const name = account.nickname ?? account.uid ?? account.id;
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [selectedId === null ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					style: {
						fontSize: 12,
						fontWeight: 500,
						color: "var(--dsw-alias-label-primary)",
						padding: "8px 0 4px"
					},
					children: name
				}) : null, /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CreditResourcesInner, {
					credits: account.credits,
					t
				})] }, account.id);
			}) });
		}
		function CreditResourcesInner({ credits, t }) {
			if (credits === void 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				style: {
					padding: "12px 0",
					fontSize: 13,
					color: "var(--dsw-alias-label-secondary)"
				},
				children: t("statsDetailNoPackages")
			});
			const resources = credits.accounts.filter((account) => account.remain > 0);
			if (resources.length === 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				style: {
					padding: "12px 0",
					fontSize: 13,
					color: "var(--dsw-alias-label-secondary)"
				},
				children: t("accountCardNoCredit")
			});
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				style: {
					display: "flex",
					flexDirection: "column",
					gap: 8,
					padding: "8px 0"
				},
				children: resources.map((resource, index) => {
					const percent = resource.total > 0 ? Math.max(0, Math.min(100, resource.remain / resource.total * 100)) : 0;
					const expiryText = resource.expired ? t("accountCardExpired") : resource.expiringSoon ? t("accountCardExpiresIn7d") : resource.expireAtMs !== void 0 ? t("statsResourceExpires", { date: `${String(new Date(resource.expireAtMs).getMonth() + 1).padStart(2, "0")}/${String(new Date(resource.expireAtMs).getDate()).padStart(2, "0")}` }) : t("accountCardLongLived");
					return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: CodeBuddyPluginCard_module_css_default.statsModelRowHead,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: CodeBuddyPluginCard_module_css_default.statsModelRowName,
							title: resource.packageName,
							children: resource.packageName
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							className: CodeBuddyPluginCard_module_css_default.statsModelRowMeta,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("strong", { children: [
								formatNumber$1(resource.remain),
								" / ",
								formatNumber$1(resource.total)
							] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: { marginLeft: 4 },
								children: expiryText
							})]
						})]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: CodeBuddyPluginCard_module_css_default.progressTrack,
						style: { marginTop: 5 },
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: CodeBuddyPluginCard_module_css_default.progressFill,
							style: { width: `${percent}%` }
						})
					})] }, `${resource.packageName}-${String(index)}`);
				})
			});
		}
		/** Find the usage account backing a filter selection (for per-account series). */
		function usageAccountFor(status, accountId) {
			if (accountId === null) return void 0;
			return status.accounts.find((account) => account.accountId === accountId);
		}
		/**
		* The credit-statistics panel. Fetches the aggregated document on mount,
		* exposes a manual refresh (POST refresh:true), and renders the summary,
		* trend chart, model breakdown and detail tabs — each with its own account
		* filter like the workbuddy-switch statistics page.
		*/
		function CreditStatsPanel({ accounts, onChanged, t }) {
			const [load, setLoad] = (0, react.useState)({ phase: "loading" });
			const [trendRange, setTrendRange] = (0, react.useState)("30d");
			const [trendAccount, setTrendAccount] = (0, react.useState)(null);
			const [modelRange, setModelRange] = (0, react.useState)("30d");
			const [modelAccount, setModelAccount] = (0, react.useState)(null);
			const [detailAccount, setDetailAccount] = (0, react.useState)(null);
			const [detailTab, setDetailTab] = (0, react.useState)("credits");
			const mounted = (0, react.useRef)(true);
			(0, react.useEffect)(() => {
				mounted.current = true;
				return () => {
					mounted.current = false;
				};
			}, []);
			const fetchStats = (0, react.useCallback)(async (refresh) => {
				setLoad({ phase: "loading" });
				try {
					const response = await fetch(CODEBUDDY_CREDIT_STATS_PATH, {
						method: refresh ? "POST" : "GET",
						headers: refresh ? {
							"content-type": "application/json",
							accept: "application/json"
						} : { accept: "application/json" },
						credentials: "same-origin",
						...refresh ? { body: JSON.stringify({ refresh: true }) } : {}
					});
					if (!response.ok) throw new Error(`HTTP ${response.status}`);
					const value = await response.json();
					if (mounted.current) setLoad({
						phase: "ok",
						value
					});
					if (refresh) onChanged();
				} catch (error) {
					if (mounted.current) setLoad({
						phase: "error",
						message: error instanceof Error ? error.message : t("requestFailed")
					});
				}
			}, [onChanged, t]);
			(0, react.useEffect)(() => {
				fetchStats(false);
			}, [fetchStats]);
			const lastValue = (0, react.useRef)(void 0);
			if (load.phase === "ok") lastValue.current = load.value;
			const status = load.phase === "ok" ? load.value : lastValue.current;
			const filterAccounts = status !== void 0 && status.accounts.length > 0 ? status.accounts.map((account) => ({
				accountId: account.accountId,
				accountName: account.accountName
			})) : accounts.map((account) => ({
				accountId: account.id,
				accountName: account.nickname ?? account.uid ?? account.id
			}));
			const effectiveTrendAccount = trendAccount !== null && status !== void 0 && status.accounts.some((a) => a.accountId === trendAccount) ? trendAccount : null;
			const trendUsageAccount = status !== void 0 ? usageAccountFor(status, effectiveTrendAccount) : void 0;
			const trendPoints = chartPoints(status !== void 0 ? effectiveTrendAccount !== null ? trendUsageAccount?.ok === true ? trendUsageAccount.daily ?? [] : [] : status.daily : [], trendRange);
			const stacked = buildStackedChart(trendPoints, t("statsTrendOther"));
			const hasModelDetail = trendPoints.some((point) => (point.models?.length ?? 0) > 0);
			const chartModels = stacked.models.length > 1 && hasModelDetail ? stacked.models : ["total"];
			const chartData = chartModels.length > 1 ? stacked.points : trendPoints.map((point) => ({
				date: point.date,
				total: point.usage
			}));
			const effectiveModelAccount = modelAccount !== null && status !== void 0 && status.accounts.some((a) => a.accountId === modelAccount) ? modelAccount : null;
			const modelUsageAccount = status !== void 0 ? usageAccountFor(status, effectiveModelAccount) : void 0;
			const modelBasePoints = status !== void 0 ? chartPoints(effectiveModelAccount !== null ? modelUsageAccount?.ok === true ? modelUsageAccount.daily ?? [] : [] : status.daily, modelRange) : [];
			const modelMap = /* @__PURE__ */ new Map();
			for (const point of modelBasePoints) for (const item of point.models ?? []) {
				const entry = modelMap.get(item.model) ?? {
					requestCount: 0,
					credit: 0
				};
				entry.requestCount += item.requestCount;
				entry.credit += item.credit;
				modelMap.set(item.model, entry);
			}
			const modelRows = [...modelMap.entries()].map(([model, value]) => ({
				model,
				requestCount: value.requestCount,
				credit: value.credit
			})).sort((a, b) => b.credit - a.credit || b.requestCount - a.requestCount || a.model.localeCompare(b.model));
			const modelTotalCredit = modelRows.reduce((sum, m) => sum + m.credit, 0);
			const modelTotalRequests = modelRows.reduce((sum, m) => sum + m.requestCount, 0);
			const effectiveDetailAccount = detailAccount !== null && accounts.some((a) => a.id === detailAccount) ? detailAccount : accounts[0]?.id ?? null;
			const detailShowAccount = accounts.length > 1;
			const detailRequests = status !== void 0 ? effectiveDetailAccount !== null ? status.requests.filter((r) => r.accountId === effectiveDetailAccount) : status.requests : [];
			const summaryCards = status === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: CodeBuddyPluginCard_module_css_default.statsSummaryGrid,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(SummaryMetric, {
						label: t("statsRemaining"),
						value: formatNumber$1(accounts.reduce((sum, a) => sum + (a.credits?.total ?? 0), 0))
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(SummaryMetric, {
						label: t("statsTodayUsage"),
						value: formatNumber$1(status.summary.usageToday)
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(SummaryMetric, {
						label: t("stats7dUsage"),
						value: formatNumber$1(status.summary.usage7Days)
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(SummaryMetric, {
						label: t("statsMonthUsage"),
						value: formatNumber$1(status.summary.usageThisMonth)
					})
				]
			});
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: CodeBuddyPluginCard_module_css_default.panelStack,
				"aria-busy": load.phase === "loading",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: {
							display: "flex",
							alignItems: "center",
							justifyContent: "space-between",
							gap: 8,
							flexWrap: "wrap"
						},
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: CodeBuddyPluginCard_module_css_default.groupTitle,
							children: t("statsHeading")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: cx$1(CodeBuddyPluginCard_module_css_default.button, CodeBuddyPluginCard_module_css_default.buttonCompact),
							disabled: load.phase === "loading",
							onClick: () => {
								fetchStats(true);
							},
							children: load.phase === "loading" ? t("statsRefreshing") : t("statsRefresh")
						})]
					}),
					load.phase === "error" ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: cx$1(CodeBuddyPluginCard_module_css_default.statsAlert, CodeBuddyPluginCard_module_css_default.statsAlertError),
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [
							t("statsLoadFailed"),
							": ",
							load.message
						] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: cx$1(CodeBuddyPluginCard_module_css_default.button, CodeBuddyPluginCard_module_css_default.buttonCompact),
							onClick: () => {
								fetchStats(true);
							},
							children: t("statsRetry")
						})]
					}) : null,
					load.phase === "loading" && status === void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						style: {
							display: "flex",
							alignItems: "center",
							gap: 8,
							padding: "20px 0",
							fontSize: 13,
							color: "var(--dsw-alias-label-secondary)"
						},
						children: t("statsLoading")
					}) : status !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
						accounts.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: CodeBuddyPluginCard_module_css_default.statsAlert,
							children: t("statsNoAccounts")
						}) : null,
						status.status !== "complete" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: cx$1(CodeBuddyPluginCard_module_css_default.statsAlert, CodeBuddyPluginCard_module_css_default.statsAlertWarning),
							children: status.status === "partial" ? `${t("statsOfficialPartial")} — ${t("statsOfficialPartialDetail", {
								ok: String(status.accounts.filter((a) => a.ok).length),
								total: String(status.accounts.length)
							})}` : t("statsOfficialUnavailable")
						}) : null,
						summaryCards,
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: CodeBuddyPluginCard_module_css_default.statsPanelCard,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: CodeBuddyPluginCard_module_css_default.statsPanelHeader,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: CodeBuddyPluginCard_module_css_default.statsPanelTitle,
										children: t("statsTrendTitle")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										style: {
											display: "flex",
											alignItems: "center",
											gap: 8,
											flexWrap: "wrap"
										},
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(AccountFilterMenu, {
											accounts: filterAccounts,
											accountFilter: effectiveTrendAccount,
											onAccountFilterChange: setTrendAccount,
											t,
											ariaLabel: t("statsFilterTrend")
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
											className: CodeBuddyPluginCard_module_css_default.statsRangeTabs,
											children: RANGES.map((option) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: cx$1(CodeBuddyPluginCard_module_css_default.statsRangeTab, trendRange === option.key ? CodeBuddyPluginCard_module_css_default.statsRangeTabActive : void 0),
												onClick: () => {
													setTrendRange(option.key);
												},
												"aria-pressed": trendRange === option.key,
												children: t(option.labelKey)
											}, option.key))
										})]
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									style: {
										fontSize: 12,
										color: "var(--dsw-alias-label-tertiary)",
										marginBottom: 8
									},
									children: t("statsTrendFromOfficial", {
										start: status.rangeStart,
										end: status.rangeEnd
									})
								}),
								effectiveTrendAccount !== null && (trendUsageAccount === void 0 || trendUsageAccount.ok !== true) ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									style: {
										padding: "14px 0",
										textAlign: "center",
										fontSize: 13,
										color: "var(--dsw-alias-label-secondary)"
									},
									children: t("statsTrendAccountUnavailable")
								}) : chartData.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									style: {
										padding: "14px 0",
										textAlign: "center",
										fontSize: 12,
										color: "var(--dsw-alias-label-tertiary)"
									},
									children: t("statsTrendNoData")
								}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(StackedTrendChart, {
									points: chartData,
									models: chartModels,
									t
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									style: {
										display: "flex",
										justifyContent: "space-between",
										marginTop: 8,
										fontSize: 12,
										color: "var(--dsw-alias-label-secondary)"
									},
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("statsTrendTotal", { usage: formatNumber$1(sumUsage(trendPoints)) }) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("statsDataUpdatedAt", { time: formatDateTime(status.collectedAt) }) })]
								})] })
							]
						}),
						status.models.length > 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: CodeBuddyPluginCard_module_css_default.statsPanelCard,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: CodeBuddyPluginCard_module_css_default.statsPanelHeader,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: CodeBuddyPluginCard_module_css_default.statsPanelTitle,
									children: t("statsModelHeading")
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									style: {
										display: "flex",
										alignItems: "center",
										gap: 8,
										flexWrap: "wrap"
									},
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											style: {
												fontSize: 12,
												color: "var(--dsw-alias-label-secondary)"
											},
											children: t("statsModelCount", { count: String(modelRows.length) })
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)(AccountFilterMenu, {
											accounts: filterAccounts,
											accountFilter: effectiveModelAccount,
											onAccountFilterChange: setModelAccount,
											t,
											ariaLabel: t("statsFilterModel")
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
											className: CodeBuddyPluginCard_module_css_default.statsRangeTabs,
											children: RANGES.map((option) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: cx$1(CodeBuddyPluginCard_module_css_default.statsRangeTab, modelRange === option.key ? CodeBuddyPluginCard_module_css_default.statsRangeTabActive : void 0),
												onClick: () => {
													setModelRange(option.key);
												},
												"aria-pressed": modelRange === option.key,
												children: t(option.labelKey)
											}, option.key))
										})
									]
								})]
							}), effectiveModelAccount !== null && (modelUsageAccount === void 0 || modelUsageAccount.ok !== true) ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								style: {
									padding: "16px 0",
									textAlign: "center",
									fontSize: 13,
									color: "var(--dsw-alias-label-secondary)"
								},
								children: t("statsTrendAccountUnavailable")
							}) : modelRows.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								style: {
									padding: "16px 0",
									textAlign: "center",
									fontSize: 13,
									color: "var(--dsw-alias-label-secondary)"
								},
								children: t("statsModelEmpty")
							}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									style: {
										display: "flex",
										justifyContent: "space-between",
										fontSize: 12,
										color: "var(--dsw-alias-label-secondary)",
										marginBottom: 8
									},
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("statsModelTotal", {
										requests: formatNumber$1(modelTotalRequests),
										credit: formatNumber$1(modelTotalCredit)
									}) })
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: CodeBuddyPluginCard_module_css_default.statsModelRows,
									children: modelRows.slice(0, 8).map((model) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ModelRow, {
										model,
										totalCredit: modelTotalCredit,
										totalRequests: modelTotalRequests,
										t
									}, model.model))
								}),
								modelRows.length > 8 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									style: {
										margin: "10px 0 0",
										fontSize: 11,
										color: "var(--dsw-alias-label-tertiary)"
									},
									children: t("statsModelMore", { limit: "8" })
								}) : null
							] })]
						}) : null,
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: CodeBuddyPluginCard_module_css_default.statsPanelCard,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: CodeBuddyPluginCard_module_css_default.statsPanelHeader,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: CodeBuddyPluginCard_module_css_default.statsPanelTitle,
										children: t("statsDetailHeading")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										style: {
											display: "flex",
											alignItems: "center",
											gap: 8,
											flexWrap: "wrap"
										},
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(AccountFilterMenu, {
											accounts: filterAccounts,
											accountFilter: effectiveDetailAccount,
											onAccountFilterChange: setDetailAccount,
											t,
											ariaLabel: t("statsFilterDetail"),
											allowAll: false
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											style: {
												fontSize: 12,
												color: "var(--dsw-alias-label-tertiary)"
											},
											children: t("statsDetailRecentCollected", { time: formatDateTime(status.collectedAt) })
										})]
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: CodeBuddyPluginCard_module_css_default.statsDetailTabs,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: cx$1(CodeBuddyPluginCard_module_css_default.statsDetailTab, detailTab === "credits" ? CodeBuddyPluginCard_module_css_default.statsDetailTabActive : void 0),
										onClick: () => {
											setDetailTab("credits");
										},
										children: t("statsDetailCredits")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: cx$1(CodeBuddyPluginCard_module_css_default.statsDetailTab, detailTab === "requests" ? CodeBuddyPluginCard_module_css_default.statsDetailTabActive : void 0),
										onClick: () => {
											setDetailTab("requests");
										},
										children: t("statsDetailRequests")
									})]
								}),
								detailTab === "credits" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CreditResources, {
									accounts,
									selectedId: effectiveDetailAccount,
									t
								}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(UsageTable, {
									requests: detailRequests,
									showAccount: detailShowAccount,
									t
								})
							]
						})
					] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						style: {
							padding: "20px 0",
							textAlign: "center",
							fontSize: 13,
							color: "var(--dsw-alias-label-tertiary)"
						},
						children: t("statsNone")
					})
				]
			});
		}
		function SummaryMetric({ label, value }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: CodeBuddyPluginCard_module_css_default.statsMetric,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: CodeBuddyPluginCard_module_css_default.statsMetricLabel,
					children: label
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: CodeBuddyPluginCard_module_css_default.statsMetricValue,
					children: value
				})]
			});
		}
		//#endregion
		//#region src/client/CodeBuddyPluginCard.tsx
		/** CodeBuddy status card: the body shared by the Plugins page and the Settings tab. */
		/**
		* The daily check-in preference. Both writes carry only the field being
		* changed, so toggling the switch never resets a chosen time and editing the
		* time never enables the schedule.
		*/
		function AutoCheckInSetting({ value, writable, onSaved, t }) {
			const enabled = value?.enabled === true;
			const storedTime = value?.time ?? "09:00";
			const [busy, setBusy] = (0, react.useState)(false);
			const [error, setError] = (0, react.useState)(void 0);
			const [saved, setSaved] = (0, react.useState)(false);
			const [draft, setDraft] = (0, react.useState)(void 0);
			const timeId = (0, react.useId)();
			const time = draft ?? storedTime;
			const save = async (patch) => {
				setBusy(true);
				setError(void 0);
				setSaved(false);
				try {
					const response = await fetch(CODEBUDDY_AUTO_CHECK_IN_PATH, {
						method: "POST",
						headers: {
							"content-type": "application/json",
							accept: "application/json"
						},
						credentials: "same-origin",
						body: JSON.stringify(patch)
					});
					if (!response.ok) {
						const detail = await response.json().catch(() => void 0);
						const message = typeof detail?.error === "string" ? detail.error : `HTTP ${String(response.status)}`;
						throw new Error(message);
					}
					setDraft(void 0);
					setSaved(true);
					onSaved();
				} catch (cause) {
					setError(cause instanceof Error ? cause.message : t("requestFailed"));
				} finally {
					setBusy(false);
				}
			};
			const disabled = !writable || busy;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: CodeBuddyPluginCard_module_css_default.group,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
						className: CodeBuddyPluginCard_module_css_default.groupTitle,
						children: t("autoCheckInHeading")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: CodeBuddyPluginCard_module_css_default.card,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: CodeBuddyPluginCard_module_css_default.row,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								className: CodeBuddyPluginCard_module_css_default.rowText,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: CodeBuddyPluginCard_module_css_default.rowTitle,
									children: t("autoCheckInLabel")
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: CodeBuddyPluginCard_module_css_default.rowHint,
									children: t("autoCheckInHint")
								})]
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Switch, {
								checked: enabled,
								disabled,
								label: t("autoCheckInLabel"),
								onChange: (next) => {
									save({ enabled: next });
								}
							})]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: CodeBuddyPluginCard_module_css_default.row,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
								className: CodeBuddyPluginCard_module_css_default.fieldLabel,
								htmlFor: timeId,
								children: t("autoCheckInTimeLabel")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								id: timeId,
								type: "time",
								className: CodeBuddyPluginCard_module_css_default.select,
								value: time,
								disabled: disabled || !enabled,
								onChange: (event) => {
									const next = event.currentTarget.value;
									setSaved(false);
									setError(void 0);
									setDraft(next === storedTime ? void 0 : next);
									if (next === "" || !/^([01]\d|2[0-3]):[0-5]\d$/u.test(next) || next === storedTime) return;
									save({ time: next });
								},
								onBlur: () => {
									if (draft === void 0) return;
									if (!/^([01]\d|2[0-3]):[0-5]\d$/u.test(draft)) setDraft(void 0);
								}
							})]
						})]
					}),
					saved ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: CodeBuddyPluginCard_module_css_default.rowHint,
						role: "status",
						children: t("autoCheckInSaved")
					}) : null,
					writable ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: CodeBuddyPluginCard_module_css_default.rowHint,
						children: t("autoCheckInReadOnly")
					}),
					error === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: CodeBuddyPluginCard_module_css_default.bodyError,
						children: t("autoCheckInFailed", { message: error })
					})
				]
			});
		}
		const POLL_INTERVAL_MS = 6e4;
		/**
		* Join CSS-module class names, skipping empties. The css-module declaration
		* types every lookup as `string | undefined` under noUncheckedIndexedAccess
		* (the host package sits behind clsx's tolerant signature; this card avoids
		* the extra dependency with the same two-line helper).
		*/
		function cx(...names) {
			return names.filter((name) => name !== void 0 && name !== "").join(" ");
		}
		/** Localize an upstream promotional badge label, with an unknown-badge fallback. */
		function modelBadgeLabel(badge, t) {
			if (badge === "限时免费") return t("badgeLimitedFree");
			if (badge === "夜间折扣") return t("badgeNightDiscount");
			return badge;
		}
		function formatNumber(value) {
			return new Intl.NumberFormat(void 0).format(value);
		}
		function progressFillStyle(percent) {
			return { width: `${Math.max(0, Math.min(100, percent))}%` };
		}
		/** One billing package as a labeled progress bar. */
		function CreditBar({ label, remain, size, t }) {
			const detail = size > 0 ? t("exactRemaining", {
				remain: formatNumber(remain),
				size: formatNumber(size)
			}) : t("creditPackageUnknownSize", { remain: formatNumber(remain) });
			const percent = size > 0 ? remain / size * 100 : 100;
			const display = new Intl.NumberFormat(void 0, { maximumFractionDigits: 1 }).format(percent);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: CodeBuddyPluginCard_module_css_default.quotaLabel,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: label }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("percentRemaining", { percent: display }) })]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: CodeBuddyPluginCard_module_css_default.progressTrack,
					role: "progressbar",
					"aria-label": label,
					"aria-valuemin": 0,
					"aria-valuemax": 100,
					"aria-valuenow": percent,
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: CodeBuddyPluginCard_module_css_default.progressFill,
						style: progressFillStyle(percent)
					})
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: CodeBuddyPluginCard_module_css_default.bodyText,
					children: detail
				})
			] });
		}
		/**
		* One model offer row: name, promotional badges, and the billing rate.
		*/
		function ModelOfferRow({ model, t }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: cx(CodeBuddyPluginCard_module_css_default.listRow, CodeBuddyPluginCard_module_css_default.listRowStatic),
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: CodeBuddyPluginCard_module_css_default.listText,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: CodeBuddyPluginCard_module_css_default.listTitle,
						children: model.name
					}), model.credits === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: CodeBuddyPluginCard_module_css_default.listHint,
						children: t("rate", { rate: model.credits })
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: CodeBuddyPluginCard_module_css_default.listMeta,
					children: [model.badges?.map((badge) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: CodeBuddyPluginCard_module_css_default.badge,
						children: modelBadgeLabel(badge, t)
					}, badge)), model.free === true ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: CodeBuddyPluginCard_module_css_default.badge,
						children: t("freeModel")
					}) : null]
				})]
			});
		}
		/**
		* The enabled-model checkbox list.
		*
		* The draft lives here rather than in the parent's status state because the
		* card polls the status route every minute while open: folding the selection
		* into that polled document would overwrite a half-made choice each time a poll
		* landed. The draft seeds from the Host's answer, survives polls, and is
		* re-seeded only when the user saves or the Host's own selection changes.
		*/
		function ModelSelection({ selection, catalogSource, onSaved, t }) {
			const hostKey = selection.choices.filter((choice) => choice.enabled).map((choice) => choice.id).join(",");
			const [draft, setDraft] = (0, react.useState)(() => selection.choices.filter((choice) => choice.enabled).map((choice) => choice.id));
			const [seeded, setSeeded] = (0, react.useState)(hostKey);
			const [saving, setSaving] = (0, react.useState)(false);
			const [saved, setSaved] = (0, react.useState)(false);
			const [savedKey, setSavedKey] = (0, react.useState)(void 0);
			const [error, setError] = (0, react.useState)(void 0);
			if (seeded !== hostKey) {
				setSeeded(hostKey);
				setDraft(selection.choices.filter((choice) => choice.enabled).map((choice) => choice.id));
				setSaved(hostKey === savedKey);
			}
			const checked = new Set(draft);
			const all = selection.choices.length;
			const wire = draft.length === all ? [] : draft;
			const stored = selection.choices.filter((choice) => choice.enabled).map((choice) => choice.id);
			const dirty = selection.restricted ? draft.length !== stored.length || draft.some((id) => !stored.includes(id)) : draft.length !== all;
			const toggle = (id) => {
				setSaved(false);
				setError(void 0);
				setDraft((current) => current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]);
			};
			const save = async () => {
				setSaving(true);
				setError(void 0);
				try {
					const response = await fetch(CODEBUDDY_MODELS_PATH, {
						method: "POST",
						headers: {
							"content-type": "application/json",
							accept: "application/json"
						},
						credentials: "same-origin",
						body: JSON.stringify({ enabledModels: wire })
					});
					if (!response.ok) {
						const detail = await response.json().catch(() => void 0);
						const message = typeof detail?.error === "string" ? detail.error : `HTTP ${String(response.status)}`;
						throw new Error(message);
					}
					const landed = (await response.json().catch(() => void 0))?.selection;
					setSavedKey(landed === void 0 ? void 0 : landed.choices.filter((choice) => choice.enabled).map((choice) => choice.id).join(","));
					setSaved(true);
					onSaved?.();
				} catch (cause) {
					setError(cause instanceof Error ? cause.message : t("requestFailed"));
				} finally {
					setSaving(false);
				}
			};
			const disabled = !selection.writable || saving;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: CodeBuddyPluginCard_module_css_default.group,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
						className: CodeBuddyPluginCard_module_css_default.groupTitle,
						children: t("tabModels")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: CodeBuddyPluginCard_module_css_default.card,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: CodeBuddyPluginCard_module_css_default.cardCaption,
								children: [
									catalogSource === "fallback" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: CodeBuddyPluginCard_module_css_default.bodyError,
										style: { margin: 0 },
										children: t("catalogFallbackNotice")
									}) : null,
									selection.staleIds === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: CodeBuddyPluginCard_module_css_default.bodyError,
										style: { margin: 0 },
										children: t("optionalModelsStale", {
											count: String(selection.staleIds.length),
											ids: selection.staleIds.join(", ")
										})
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: CodeBuddyPluginCard_module_css_default.rowHint,
										children: selection.restricted ? t("optionalModelsHint") : t("optionalModelsAllHint")
									}),
									catalogSource === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										style: {
											display: "flex",
											alignItems: "center",
											gap: 8,
											flexWrap: "wrap",
											marginTop: 8
										},
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CatalogRefreshButton, {
											onRefreshed: onSaved,
											t
										})
									})
								]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: CodeBuddyPluginCard_module_css_default.choiceList,
								children: selection.choices.map((choice) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
									className: disabled ? cx(CodeBuddyPluginCard_module_css_default.choiceRow, CodeBuddyPluginCard_module_css_default.choiceRowDisabled) : cx(CodeBuddyPluginCard_module_css_default.choiceRow),
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
											className: CodeBuddyPluginCard_module_css_default.checkControl,
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
												type: "checkbox",
												className: CodeBuddyPluginCard_module_css_default.checkbox,
												checked: checked.has(choice.id),
												disabled,
												onChange: () => {
													toggle(choice.id);
												}
											}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
												className: CodeBuddyPluginCard_module_css_default.checkMark,
												viewBox: "0 0 12 12",
												"aria-hidden": "true",
												focusable: "false",
												children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
													d: "M2.5 6.2l2.4 2.4 4.6-4.9",
													fill: "none",
													stroke: "currentColor",
													strokeWidth: "1.5",
													strokeLinecap: "round",
													strokeLinejoin: "round"
												})
											})]
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: CodeBuddyPluginCard_module_css_default.choiceName,
											children: choice.name
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
											className: CodeBuddyPluginCard_module_css_default.choiceMeta,
											children: [choice.badges?.map((badge) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: CodeBuddyPluginCard_module_css_default.badge,
												children: modelBadgeLabel(badge, t)
											}, badge)), choice.credits === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("rate", { rate: choice.credits }) })]
										})
									]
								}, choice.id))
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: CodeBuddyPluginCard_module_css_default.choiceActions,
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: cx(CodeBuddyPluginCard_module_css_default.button, CodeBuddyPluginCard_module_css_default.buttonPrimary),
										disabled: disabled || !dirty,
										onClick: () => {
											save();
										},
										children: saving ? t("optionalModelsSaving") : t("optionalModelsSave")
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: cx(CodeBuddyPluginCard_module_css_default.button, CodeBuddyPluginCard_module_css_default.buttonCompact),
										disabled: disabled || draft.length === all,
										onClick: () => {
											setSaved(false);
											setDraft(selection.choices.map((choice) => choice.id));
										},
										children: t("optionalModelsSelectAll")
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: cx(CodeBuddyPluginCard_module_css_default.button, CodeBuddyPluginCard_module_css_default.buttonCompact),
										disabled: disabled || draft.length === 0,
										onClick: () => {
											setSaved(false);
											setDraft([]);
										},
										children: t("optionalModelsClear")
									}),
									saved && !dirty ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: CodeBuddyPluginCard_module_css_default.hintInline,
										role: "status",
										children: t("optionalModelsSaved")
									}) : null
								]
							})
						]
					}),
					!selection.writable ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: CodeBuddyPluginCard_module_css_default.rowHint,
						children: t("optionalModelsReadOnly")
					}) : null,
					selection.writable && draft.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: CodeBuddyPluginCard_module_css_default.rowHint,
						children: t("optionalModelsEmptyWarning")
					}) : null,
					error === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: CodeBuddyPluginCard_module_css_default.bodyError,
						children: t("optionalModelsSaveFailed", { message: error })
					})
				]
			});
		}
		/**
		* The manual catalog refresh button.
		*
		* The catalog keeps itself fresh (retry with backoff, then a TTL), but a user
		* who just logged in or fixed a network problem should not have to wait for
		* the timer: this runs one attempt immediately and re-reads the status
		* document on success. The answer is deliberately not trusted for the new
		* catalog itself — the status read is the single source of truth.
		*/
		function CatalogRefreshButton({ onRefreshed, t }) {
			const [busy, setBusy] = (0, react.useState)(false);
			const [failed, setFailed] = (0, react.useState)(void 0);
			const [done, setDone] = (0, react.useState)(false);
			const run = async () => {
				setBusy(true);
				setFailed(void 0);
				setDone(false);
				try {
					const response = await fetch(CODEBUDDY_CATALOG_REFRESH_PATH, {
						method: "POST",
						headers: {
							"content-type": "application/json",
							accept: "application/json"
						},
						credentials: "same-origin",
						body: "{}"
					});
					const body = await response.json().catch(() => void 0);
					const ok = body?.ok;
					const message = body?.error;
					if (!response.ok || ok !== true) throw new Error(typeof message === "string" ? message : `HTTP ${String(response.status)}`);
					setDone(true);
					onRefreshed?.();
				} catch (cause) {
					setFailed(cause instanceof Error ? cause.message : t("requestFailed"));
				} finally {
					setBusy(false);
				}
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					className: cx(CodeBuddyPluginCard_module_css_default.button, CodeBuddyPluginCard_module_css_default.buttonCompact),
					disabled: busy,
					onClick: () => {
						run();
					},
					children: busy ? t("catalogRefreshing") : t("catalogRefresh")
				}),
				done ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: CodeBuddyPluginCard_module_css_default.hintInline,
					role: "status",
					children: t("catalogRefreshed")
				}) : null,
				failed === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: CodeBuddyPluginCard_module_css_default.bodyError,
					style: { margin: 0 },
					children: t("catalogRefreshFailed", { message: failed })
				})
			] });
		}
		/**
		* The composer-line preference: whether the row shows on a foreign provider,
		* and which pieces it renders.
		*
		* Two independent choices share one block rather than two headings:
		*
		* - Visibility (#6): the dock row is shared with the host's session-stats strip,
		*   so while a non-CodeBuddy provider is selected it costs width without
		*   carrying any credit figure. Whether that trade is worth it depends on the
		*   window, so the choice is the operator's.
		* - Segments (#14): `provider` is the only place the provider name appears —
		*   the composer's own picker shows the model but not where it comes from — so
		*   it stays on by default. `model` repeats that picker and is off by default;
		*   it was the segment pushing the host's stats into ellipsis. `credit` is the
		*   row's purpose. `rate` only renders when the catalog knows the multiplier.
		*
		* Every write sends the whole segment set (the Host persists it in render
		* order), and the block re-seeds from the answer instead of trusting the
		* optimistic flip.
		*/
		function DockPreference({ value, segments, writable, onSaved, t }) {
			const hostVisible = value ?? true;
			const hostSegments = segments === void 0 ? DEFAULT_DOCK_SEGMENTS : segments;
			const [checked, setChecked] = (0, react.useState)(hostVisible);
			const [chosen, setChosen] = (0, react.useState)(hostSegments);
			const [seededVisible, setSeededVisible] = (0, react.useState)(hostVisible);
			const [seededSegments, setSeededSegments] = (0, react.useState)(hostSegments.join(","));
			const [saving, setSaving] = (0, react.useState)(false);
			const [saved, setSaved] = (0, react.useState)(false);
			const [error, setError] = (0, react.useState)(void 0);
			const segmentsKey = hostSegments.join(",");
			if (seededVisible !== hostVisible && !saving) {
				setSeededVisible(hostVisible);
				setChecked(hostVisible);
			}
			if (seededSegments !== segmentsKey && !saving) {
				setSeededSegments(segmentsKey);
				setChosen(hostSegments);
			}
			const post = async (body) => {
				const response = await fetch(CODEBUDDY_DOCK_PREFERENCE_PATH, {
					method: "POST",
					headers: {
						"content-type": "application/json",
						accept: "application/json"
					},
					credentials: "same-origin",
					body: JSON.stringify(body)
				});
				if (!response.ok) {
					const detail = await response.json().catch(() => void 0);
					const message = typeof detail?.error === "string" ? detail.error : `HTTP ${String(response.status)}`;
					throw new Error(message);
				}
				const answer = await response.json().catch(() => void 0);
				const landedVisible = answer?.showDockOnOtherProviders;
				if (typeof landedVisible === "boolean") {
					setChecked(landedVisible);
					setSeededVisible(landedVisible);
				}
				const landedSegments = answer?.dockSegments;
				if (Array.isArray(landedSegments)) {
					const known = landedSegments.filter((item) => typeof item === "string" && CODEBUDDY_DOCK_SEGMENTS.includes(item));
					setChosen(known);
					setSeededSegments(known.join(","));
				}
			};
			const saveVisibility = async (next) => {
				const previous = checked;
				setChecked(next);
				setSaving(true);
				setSaved(false);
				setError(void 0);
				try {
					await post({ showDockOnOtherProviders: next });
					setSaved(true);
					onSaved?.();
				} catch (cause) {
					setChecked(previous);
					setError(cause instanceof Error ? cause.message : t("requestFailed"));
				} finally {
					setSaving(false);
				}
			};
			const toggleSegment = async (segment, on) => {
				const previous = chosen;
				const next = CODEBUDDY_DOCK_SEGMENTS.filter((name) => name === segment ? on : chosen.includes(name));
				setChosen(next);
				setSaving(true);
				setSaved(false);
				setError(void 0);
				try {
					await post({ dockSegments: [...next] });
					setSaved(true);
					onSaved?.();
				} catch (cause) {
					setChosen(previous);
					setError(cause instanceof Error ? cause.message : t("requestFailed"));
				} finally {
					setSaving(false);
				}
			};
			const segmentLabel = {
				credit: "dockSegmentCredit",
				provider: "dockSegmentProvider",
				model: "dockSegmentModel",
				rate: "dockSegmentRate"
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: CodeBuddyPluginCard_module_css_default.group,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
						className: CodeBuddyPluginCard_module_css_default.groupTitle,
						children: t("dockPreferenceHeading")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: CodeBuddyPluginCard_module_css_default.card,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: CodeBuddyPluginCard_module_css_default.row,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: CodeBuddyPluginCard_module_css_default.rowText,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: CodeBuddyPluginCard_module_css_default.rowTitle,
										children: t("dockPreferenceLabel")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: CodeBuddyPluginCard_module_css_default.rowHint,
										children: t("dockPreferenceHint")
									})]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Switch, {
									checked,
									disabled: !writable || saving,
									label: t("dockPreferenceLabel"),
									onChange: (next) => {
										saveVisibility(next);
									}
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: CodeBuddyPluginCard_module_css_default.row,
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: CodeBuddyPluginCard_module_css_default.rowText,
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: CodeBuddyPluginCard_module_css_default.rowHint,
										children: t("dockSegmentsHint")
									})
								})
							}),
							CODEBUDDY_DOCK_SEGMENTS.map((segment) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: CodeBuddyPluginCard_module_css_default.row,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: CodeBuddyPluginCard_module_css_default.rowText,
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: CodeBuddyPluginCard_module_css_default.rowTitle,
										children: t(segmentLabel[segment])
									})
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Switch, {
									checked: chosen.includes(segment),
									disabled: !writable || saving,
									label: t(segmentLabel[segment]),
									onChange: (on) => {
										toggleSegment(segment, on);
									}
								})]
							}, segment)),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: CodeBuddyPluginCard_module_css_default.row,
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: CodeBuddyPluginCard_module_css_default.rowText,
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: CodeBuddyPluginCard_module_css_default.rowHint,
										children: t("dockSegmentsEmpty")
									})
								})
							})
						]
					}),
					saving ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: CodeBuddyPluginCard_module_css_default.rowHint,
						role: "status",
						children: t("dockPreferenceSaving")
					}) : null,
					saved && !saving ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: CodeBuddyPluginCard_module_css_default.rowHint,
						role: "status",
						children: t("dockPreferenceSaved")
					}) : null,
					writable ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: CodeBuddyPluginCard_module_css_default.rowHint,
						children: t("dockPreferenceReadOnly")
					}),
					error === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: CodeBuddyPluginCard_module_css_default.bodyError,
						children: t("dockPreferenceSaveFailed", { message: error })
					})
				]
			});
		}
		/** Render CodeBuddy sign-in state and the tabbed panel as one expandable card. */
		/**
		* The working body shared by both configuration surfaces.
		*
		* Owns the status read, the polling loop and the tab panels. The card below
		* mounts it inside a collapsible shell; `CodeBuddyConfigPage` mounts it
		* directly on the Plugins page. Extracted rather than duplicated so the two
		* surfaces cannot drift on what they show or when they poll.
		*/
		function CodeBuddyConfigBody({ t }) {
			if (t === void 0) throw new Error("CodeBuddy plugin card requires its translation function");
			const [tab, setTab] = (0, react.useState)("accounts");
			const [status, setStatus] = (0, react.useState)({ status: "signed-out" });
			const [busy, setBusy] = (0, react.useState)(false);
			const [remainingAccount, setRemainingAccount] = (0, react.useState)(null);
			const mounted = (0, react.useRef)(true);
			const tabBaseId = (0, react.useId)();
			const tabRefs = (0, react.useRef)(/* @__PURE__ */ new Map());
			(0, react.useEffect)(() => {
				mounted.current = true;
				return () => {
					mounted.current = false;
				};
			}, []);
			const refresh = (0, react.useCallback)(async (signal) => {
				try {
					const response = await fetch(CODEBUDDY_STATUS_PATH, {
						headers: { accept: "application/json" },
						credentials: "same-origin",
						...signal === void 0 ? {} : { signal }
					});
					const value = await response.json().catch(() => void 0);
					if (!response.ok) throw new Error(`HTTP ${response.status}`);
					if (mounted.current && signal?.aborted !== true) setStatus(value);
				} catch (error) {
					if (mounted.current && signal?.aborted !== true) setStatus({
						status: "error",
						message: error instanceof Error ? error.message : t("requestFailed")
					});
				}
			}, [t]);
			const handleChanged = (0, react.useCallback)(() => {
				refresh();
			}, [refresh]);
			(0, react.useEffect)(() => {
				const controller = new AbortController();
				refresh(controller.signal);
				return () => {
					controller.abort();
				};
			}, [refresh]);
			(0, react.useEffect)(() => {
				if (status.status !== "signed-in") return;
				const controller = new AbortController();
				const timer = window.setInterval(() => {
					refresh(controller.signal);
				}, POLL_INTERVAL_MS);
				return () => {
					window.clearInterval(timer);
					controller.abort();
				};
			}, [refresh, status.status]);
			const manualRefresh = async () => {
				setBusy(true);
				try {
					await refresh();
				} finally {
					if (mounted.current) setBusy(false);
				}
			};
			t("title");
			const accounts = "accounts" in status && status.accounts !== void 0 ? status.accounts : [];
			const signedIn = status.status === "signed-in";
			const activeAccount = accounts.find((account) => account.active);
			const statsAccounts = activeAccount?.provider === "trae" ? [activeAccount] : accounts.filter((account) => account.provider !== "trae");
			const remainingOptions = accounts.map((account) => ({
				accountId: account.id,
				accountName: account.nickname ?? account.uid ?? account.id
			}));
			const effectiveRemainingAccount = remainingAccount !== null && accounts.some((a) => a.id === remainingAccount) ? remainingAccount : accounts[0]?.id ?? null;
			const remainingCredits = effectiveRemainingAccount !== null ? accounts.find((a) => a.id === effectiveRemainingAccount)?.credits : void 0;
			const remainingBars = remainingCredits === void 0 ? [] : remainingCredits.accounts.filter((account) => account.remain > 0);
			const tabs = [
				{
					key: "accounts",
					label: t("tabAccounts")
				},
				{
					key: "models",
					label: t("tabModels")
				},
				{
					key: "stats",
					label: t("tabCreditStats")
				},
				{
					key: "remaining",
					label: t("tabRemaining")
				},
				{
					key: "entries",
					label: t("tabEntries")
				}
			];
			/**
			* Roving-tabindex keyboard model for the tab strip: arrows move selection and
			* focus, Home/End jump to the ends. Without it the strip is five buttons that
			* only Tab can traverse, and the off-screen fifth tab is unreachable.
			*/
			const onTabKeyDown = (event, index) => {
				const keys = tabs.map((entry) => entry.key);
				const last = keys.length - 1;
				let next;
				if (event.key === "ArrowRight") next = index === last ? 0 : index + 1;
				else if (event.key === "ArrowLeft") next = index === 0 ? last : index - 1;
				else if (event.key === "Home") next = 0;
				else if (event.key === "End") next = last;
				if (next === void 0) return;
				event.preventDefault();
				const key = keys[next];
				setTab(key);
				tabRefs.current.get(key)?.focus();
			};
			const statusName = signedIn ? status.nickname !== void 0 && status.nickname !== "" ? status.nickname : "CodeBuddy CLI" : status.status === "error" ? t("requestFailed") : t("signedOut");
			const expiry = signedIn && status.expiresAt !== void 0 ? t("accessTokenExpires", { time: new Intl.DateTimeFormat(void 0, {
				dateStyle: "medium",
				timeStyle: "short"
			}).format(new Date(status.expiresAt)) }) : void 0;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: CodeBuddyPluginCard_module_css_default.section,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: CodeBuddyPluginCard_module_css_default.card,
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: CodeBuddyPluginCard_module_css_default.identityRow,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: CodeBuddyPluginCard_module_css_default.avatar,
									"aria-hidden": "true",
									children: signedIn ? statusName.charAt(0).toUpperCase() : "C"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: CodeBuddyPluginCard_module_css_default.identityCopy,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: CodeBuddyPluginCard_module_css_default.identityName,
										role: status.status === "error" ? "status" : void 0,
										children: signedIn ? t("signedInAs", { nickname: statusName }) : statusName
									}), expiry === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: CodeBuddyPluginCard_module_css_default.identityMeta,
										children: expiry
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: cx(CodeBuddyPluginCard_module_css_default.button, CodeBuddyPluginCard_module_css_default.buttonCompact),
									disabled: busy,
									onClick: () => {
										manualRefresh();
									},
									children: busy ? t("refreshing") : t("refresh")
								})
							]
						})
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: CodeBuddyPluginCard_module_css_default.tabBar,
						role: "tablist",
						"aria-label": t("accountPanelHeading"),
						children: tabs.map((item, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							role: "tab",
							id: `${tabBaseId}-tab-${item.key}`,
							"aria-controls": `${tabBaseId}-panel-${item.key}`,
							"aria-selected": tab === item.key,
							tabIndex: tab === item.key ? 0 : -1,
							ref: (element) => {
								if (element === null) tabRefs.current.delete(item.key);
								else tabRefs.current.set(item.key, element);
							},
							className: cx(CodeBuddyPluginCard_module_css_default.tab, tab === item.key ? CodeBuddyPluginCard_module_css_default.tabActive : void 0),
							onClick: () => {
								setTab(item.key);
							},
							onKeyDown: (event) => {
								onTabKeyDown(event, index);
							},
							children: item.label
						}, item.key))
					}),
					tab === "accounts" ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						role: "tabpanel",
						id: `${tabBaseId}-panel-accounts`,
						"aria-labelledby": `${tabBaseId}-tab-accounts`,
						className: CodeBuddyPluginCard_module_css_default.panelStack,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(AutoCheckInSetting, {
							value: status.status === "error" ? void 0 : status.autoCheckIn,
							writable: status.status !== "error" && status.autoCheckInWritable === true,
							onSaved: () => {
								refresh();
							},
							t
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(AccountCards, {
							accounts,
							onChanged: handleChanged,
							t
						})]
					}) : null,
					tab === "models" ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						role: "tabpanel",
						id: `${tabBaseId}-panel-models`,
						"aria-labelledby": `${tabBaseId}-tab-models`,
						className: CodeBuddyPluginCard_module_css_default.panelStack,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DockPreference, {
								value: status.status === "error" ? void 0 : status.showDockOnOtherProviders,
								segments: status.status === "error" ? void 0 : status.dockSegments,
								writable: status.status !== "error" && status.showDockOnOtherProvidersWritable === true && status.dockSegmentsWritable === true,
								onSaved: () => {
									refresh();
								},
								t
							}),
							signedIn && status.selection !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ModelSelection, {
								selection: status.selection,
								catalogSource: status.catalogSource,
								onSaved: () => {
									refresh();
								},
								t
							}) : null,
							signedIn && status.selection === void 0 && status.modelsUnavailable === true ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: CodeBuddyPluginCard_module_css_default.rowHint,
								children: t("optionalModelsUnavailable")
							}) : null,
							signedIn && status.models !== void 0 && status.models.length > 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: CodeBuddyPluginCard_module_css_default.group,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
									className: CodeBuddyPluginCard_module_css_default.groupTitle,
									children: t("modelsHeading")
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: cx(CodeBuddyPluginCard_module_css_default.card, CodeBuddyPluginCard_module_css_default.listCard),
									children: status.models.map((model) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ModelOfferRow, {
										model,
										t
									}, model.id))
								})]
							}) : null
						]
					}) : null,
					tab === "stats" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						role: "tabpanel",
						id: `${tabBaseId}-panel-stats`,
						"aria-labelledby": `${tabBaseId}-tab-stats`,
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CreditStatsPanel, {
							accounts: statsAccounts,
							onChanged: handleChanged,
							t
						})
					}) : null,
					tab === "remaining" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						role: "tabpanel",
						id: `${tabBaseId}-panel-remaining`,
						"aria-labelledby": `${tabBaseId}-tab-remaining`,
						className: CodeBuddyPluginCard_module_css_default.panelStack,
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: CodeBuddyPluginCard_module_css_default.group,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
									className: CodeBuddyPluginCard_module_css_default.groupTitle,
									children: t("creditsHeading")
								}),
								signedIn && accounts.length > 1 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									style: {
										display: "flex",
										alignItems: "center",
										gap: 8
									},
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(AccountFilterMenu, {
										accounts: remainingOptions,
										accountFilter: effectiveRemainingAccount,
										onAccountFilterChange: setRemainingAccount,
										t,
										ariaLabel: t("creditsFilterAccount"),
										allowAll: false
									})
								}) : null,
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: cx(CodeBuddyPluginCard_module_css_default.card, CodeBuddyPluginCard_module_css_default.cardPadded),
									children: [
										signedIn ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
											className: CodeBuddyPluginCard_module_css_default.rowHint,
											children: t("creditSignedOut")
										}),
										signedIn && remainingCredits !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
											className: CodeBuddyPluginCard_module_css_default.stack,
											children: remainingBars.map((account, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CreditBar, {
												label: account.packageName,
												remain: account.remain,
												size: account.size,
												t
											}, `${account.packageName}-${String(index)}`))
										}) : null,
										signedIn && effectiveRemainingAccount !== null && remainingCredits === void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
											className: CodeBuddyPluginCard_module_css_default.rowHint,
											children: t("creditLoading")
										}) : null,
										signedIn && effectiveRemainingAccount !== null && remainingCredits !== void 0 && remainingBars.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
											className: CodeBuddyPluginCard_module_css_default.rowHint,
											children: t("creditEmpty")
										}) : null
									]
								})
							]
						})
					}) : null,
					tab === "entries" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						role: "tabpanel",
						id: `${tabBaseId}-panel-entries`,
						"aria-labelledby": `${tabBaseId}-tab-entries`,
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CodeBuddyEntriesTab, { t })
					}) : null
				]
			});
		}
		//#endregion
		//#region src/client/CodeBuddyConfigPage.tsx
		/**
		* The bundle/row configuration DSH renders on the Plugins page.
		*
		* DSH only ever asks keyed configuration entries for `view: 'page'` (the
		* bundle configuration renders between the description and the components;
		* the row configuration opens from the list row's configure control), but the
		* slot contract still types `view` as the full union, so the `summary` branch
		* stays an explicit null rather than an unreachable render of the whole body.
		*/
		function CodeBuddyConfigPage({ view, t }) {
			if (view !== "page") return null;
			if (t === void 0) throw new Error("CodeBuddy config page requires its translation function");
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CodeBuddyConfigBody, { t });
		}
		//#endregion
		//#region src/client/CodeBuddyPanel.tsx
		/**
		* Sidebar panel page: the CodeBuddy configuration rendered as a full `main`
		* panel rather than a settings dialog.
		*
		* Why this exists (issue #17): the Plugins-page card and the old settings
		* plugin tab depended on slots that a deployment could leave undeclared, so
		* `slots.inject` never ran and the card was unreachable with no error at all.
		* DSH 0.3 removed the old plugin tab entirely. `sidebar.panellist` is declared
		* by `ui-sidebar`, and `main` by `ui-layout`; both are host modules a bundle
		* has no reason to disable, so this route survives as an independent entry.
		*
		* Clicking the sidebar row is handled by the HOST (`ui-sidebar` calls
		* `layout.selectPanel(id)` itself). Getting back out is NOT: the host's
		* `MainPanel` renders the slot with no chrome at all, so a panel that does not
		* draw its own way back strands the user on a page with no exit. `ui-layout`
		* keeps the conversation at the null panel id, so leaving is
		* `layout.selectPanel(null)`.
		*/
		/**
		* The panel body.
		*
		* `selectPanel` renders exactly one keyed `main` entry at a time, so this is a
		* page rather than a collapsible card. The masthead carries the title and the
		* way back, because the sidebar row's own label is only visible while the
		* sidebar is wide.
		*
		* The page is the SAME body every other surface renders — accounts / models /
		* credit stats / remaining credit, plus the `入口` switches as a fifth tab of
		* that one strip. It deliberately does not stack a second tab bar on top: the
		* switches are one more page of the same card, not a separate navigation level.
		*/
		function CodeBuddyPanel({ t, close }) {
			if (t === void 0) throw new Error("CodeBuddy panel requires its translation function");
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: CodeBuddyPluginCard_module_css_default.panelPage,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: CodeBuddyPluginCard_module_css_default.panelMasthead,
					children: [close === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
						type: "button",
						className: cx$3(CodeBuddyPluginCard_module_css_default.button, CodeBuddyPluginCard_module_css_default.buttonCompact, CodeBuddyPluginCard_module_css_default.panelBack),
						onClick: close,
						"aria-label": t("backToConversation"),
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChevronLeft, {}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("backToConversation") })]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
						className: CodeBuddyPluginCard_module_css_default.panelTitle,
						children: t("title")
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CodeBuddyConfigBody, { t })]
			});
		}
		/**
		* The settings-dialog page body.
		*
		* Same content as the sidebar panel minus the masthead: the settings shell draws
		* its own title and close control around a `settings.section` entry, so adding a
		* second back button there would duplicate the host's chrome.
		*/
		function CodeBuddySettingsPage({ t }) {
			if (t === void 0) throw new Error("CodeBuddy settings page requires its translation function");
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CodeBuddyConfigBody, { t });
		}
		/**
		* The sidebar row's glyph.
		*
		* The host renders this inside an `aria-hidden` span and gives the button its
		* accessible name from the row's `label`, so the mark is decorative: no title,
		* no text. `size` is supplied by the sidebar and differs between the wide (16)
		* and collapsed (18) states, which is why it is forwarded rather than fixed.
		*
		* Drawn inline instead of importing an icon: the plugin already ships no icon
		* dependency, and one glyph does not justify adding one. The shape is a terminal
		* prompt (`>_`), which reads as "CLI" at both sizes.
		*/
		function CodeBuddyPanelGlyph(props) {
			const size = props.size ?? 16;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
				width: size,
				height: size,
				viewBox: "0 0 16 16",
				fill: "none",
				focusable: "false",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
					d: "M3.5 4.5 6.5 8l-3 3.5",
					stroke: "currentColor",
					strokeWidth: "1.5",
					strokeLinecap: "round",
					strokeLinejoin: "round"
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
					d: "M8.5 11.5h4",
					stroke: "currentColor",
					strokeWidth: "1.5",
					strokeLinecap: "round"
				})]
			});
		}
		//#endregion
		//#region src/client/CodeBuddyCreditDock.tsx
		/**
		* The composer credit line: one compact row mounted on
		* `conversation.composer.dock` — the same slot the host's session-stats strip
		* occupies, so the figure sits directly under the input box beside the token
		* statistics, styled to read as one family (tertiary 13px text, tabular
		* numbers, same variable palette).
		*
		* The row is present by default whatever the session has selected: it names the
		* current provider and model, and for a CodeBuddy selection prefixes the
		* owning account's remaining credit and appends the model's billing multiplier.
		* TRAE selections use their own account balance without a guessed multiplier. Loading,
		* signed-out and error states each have their own wording rather than
		* collapsing the row, so the composer's layout never shifts.
		*
		* On a foreign provider the row carries no CodeBuddy figure — only the provider
		* and model name — and since it shares the dock's flex line with the host's
		* session-stats strip, that extra segment can push the host's rounds and token
		* figures into ellipsis on a narrow viewport (#6). Hiding it in that case is
		* therefore a setting (`showDockOnOtherProviders`, default on) rather than a
		* silent behaviour change: the operator decides between the extra context and
		* the reclaimed width.
		*
		* Clicking opens a small menu-surface panel (same surface vocabulary as the
		* composer's context-occupancy panel) with per-package progress rows, the
		* selected model's billing rate, and a manual refresh. The panel is
		* CodeBuddy-only — for another provider the row is plain text, because this
		* plugin has no billing figures to show for it.
		*/
		const REFRESH_INTERVAL_MS = 6e4;
		const rootStyle = {
			position: "relative",
			display: "block",
			width: "fit-content",
			textAlign: "center",
			maxWidth: "var(--dsh-chat-content-width, 48rem)",
			margin: "0 auto",
			boxSizing: "border-box",
			padding: "1px calc(var(--dsh-composer-side-clearance, 0px) + 8px)",
			fontSize: "calc(var(--dsh-content-font-size-secondary, 13px) - 1px)",
			lineHeight: "calc(20px + var(--dsh-content-font-delta-secondary, 0px))",
			color: "var(--dsw-alias-label-tertiary)",
			whiteSpace: "nowrap"
		};
		/**
		* One-line ellipsis for the credit text.
		*
		* Split out from {@link rootStyle} so the clipping applies to the text instead
		* of to the panel's containing block. `minWidth: 0` lets it shrink inside the
		* flex/block chain rather than forcing the row wider than its space.
		*
		* The pieces are flex items rather than one pre-joined string: the label word
		* ("Provider"/"Model") and the value after it get different colors, and only a
		* per-piece layout can express that.
		*/
		const lineStyle = {
			display: "flex",
			alignItems: "center",
			gap: 4,
			minWidth: 0,
			overflow: "hidden",
			whiteSpace: "nowrap"
		};
		/**
		* The label word ahead of a provider or model value.
		*
		* Dimmer than the value: it is a caption ("Provider"), while the name after it
		* is the fact. `label-dimmed` is the host's weakest text token, one step below
		* the tertiary the rest of the line rests at.
		*/
		const dockLabelStyle = {
			color: "var(--dsw-alias-label-dimmed)",
			flex: "none"
		};
		/** The provider/model name itself: brighter than the line's resting tertiary. */
		const dockValueStyle = {
			color: "var(--dsw-alias-label-secondary)",
			minWidth: 0,
			overflow: "hidden",
			textOverflow: "ellipsis"
		};
		/** The `·` between pieces: the line's resting tertiary, kept out of the gap. */
		const dockSeparatorStyle = {
			color: "var(--dsw-alias-label-tertiary)",
			flex: "none"
		};
		/**
		* Split a rendered segment into its caption and value.
		*
		* The localized copy is `Provider {provider}` / `Model {model}` in every
		* locale, so the value is located by the param that produced it rather than by
		* slicing a fixed offset. Anything without such a param (credit figures, the
		* multiplier, loading copy) renders as one plain piece.
		*/
		function dockParts(segment, t) {
			if (segment.kind === "text") return {
				label: null,
				value: segment.text
			};
			const copy = t(segment.key, segment.params);
			const value = segment.params?.provider ?? segment.params?.model;
			if (typeof value !== "string" || value.length === 0) return {
				label: null,
				value: copy
			};
			const index = copy.indexOf(value);
			if (index <= 0) return {
				label: null,
				value: copy
			};
			return {
				label: copy.slice(0, index).trimEnd(),
				value: copy.slice(index)
			};
		}
		/** Renders the dock line as colored pieces on one baseline. */
		function DockLineText({ segments, t }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				style: lineStyle,
				children: segments.map((segment, index) => {
					const parts = dockParts(segment, t);
					return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react.Fragment, { children: [index === 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						style: dockSeparatorStyle,
						children: "·"
					}), parts.label === null ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						style: dockValueStyle,
						children: parts.value
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						style: dockLabelStyle,
						children: parts.label
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						style: dockValueStyle,
						children: parts.value
					})] })] }, index);
				})
			});
		}
		const triggerStyle = {
			all: "unset",
			cursor: "pointer",
			font: "inherit",
			color: "inherit"
		};
		const panelStyle = {
			position: "absolute",
			bottom: "calc(100% + 8px)",
			left: "50%",
			transform: "translateX(-50%)",
			zIndex: 100,
			boxSizing: "border-box",
			width: 264,
			padding: 12,
			borderRadius: 12,
			background: "var(--dsw-specific-menu, var(--dsw-alias-bg-layer-1, #fff))",
			boxShadow: "var(--dsw-elevation-prominent, 0 8px 24px rgba(0, 0, 0, 0.16)), 0 0 0 1px var(--dsw-alias-border-l1, rgba(0,0,0,0.06))",
			fontSize: 12,
			lineHeight: "20px",
			color: "var(--dsw-alias-label-secondary)",
			textAlign: "left",
			whiteSpace: "normal",
			cursor: "default"
		};
		const panelHeadingStyle = {
			margin: 0,
			display: "flex",
			alignItems: "baseline",
			justifyContent: "space-between",
			gap: 6,
			fontSize: 12,
			color: "var(--dsw-alias-label-primary)",
			fontWeight: 500
		};
		const panelBigStyle = {
			fontSize: 20,
			lineHeight: "26px",
			fontWeight: 600,
			fontVariantNumeric: "tabular-nums",
			color: "var(--dsw-alias-label-primary)"
		};
		const modelRowStyle = {
			display: "flex",
			justifyContent: "space-between",
			gap: 12,
			marginTop: 2,
			color: "var(--dsw-alias-label-secondary)"
		};
		const rowStyle = {
			marginTop: 8,
			display: "flex",
			flexDirection: "column",
			gap: 8,
			maxHeight: 180,
			overflowY: "auto"
		};
		const rowHeadStyle = {
			display: "flex",
			justifyContent: "space-between",
			gap: 12
		};
		const trackStyle = {
			height: 4,
			borderRadius: 999,
			background: "var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.08))",
			overflow: "hidden"
		};
		const emptyNoteStyle = {
			margin: "8px 0 0",
			color: "var(--dsw-alias-label-tertiary)"
		};
		const errorStyle = {
			...emptyNoteStyle,
			color: "var(--dsw-alias-state-error-primary, #d92d20)"
		};
		const footerStyle = {
			margin: "10px 0 0",
			display: "flex",
			justifyContent: "flex-end"
		};
		const linkStyle = {
			all: "unset",
			cursor: "pointer",
			color: "var(--dsw-alias-brand-primary, #1677ff)",
			fontSize: 12
		};
		/** Compact per-package progress row. */
		function PackageRow({ account, t }) {
			const percent = account.size > 0 ? Math.max(0, Math.min(100, account.remain / account.size * 100)) : null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: rowHeadStyle,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: account.packageName }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					style: { fontVariantNumeric: "tabular-nums" },
					children: t("creditPackageRemain", {
						remain: new Intl.NumberFormat(void 0).format(account.remain),
						...account.size > 0 ? { size: new Intl.NumberFormat(void 0).format(account.size) } : {}
					})
				})]
			}), percent === null ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				style: {
					...trackStyle,
					marginTop: 4
				},
				role: "progressbar",
				"aria-label": account.packageName,
				"aria-valuemin": 0,
				"aria-valuemax": 100,
				"aria-valuenow": percent,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { style: {
					width: `${percent}%`,
					height: "100%",
					background: "var(--dsw-alias-brand-primary, #1677ff)"
				} })
			})] });
		}
		/**
		* The composer dock entry: reads the session's `modelSelection` projection and
		* hands the current provider verdict to the always-mounted {@link CreditDockBody}.
		*
		* There is deliberately no provider gate at this level: the body keeps its hooks
		* mounted across provider switches so `codeBuddy` can flip without changing the
		* hook order. The body switches its own behaviour on that flag — outside this
		* plugin's provider it starts no status request, keeps no interval and closes
		* the panel, leaving only the setting-controlled visibility of the row itself.
		*/
		function CodeBuddyCreditDock({ useProjection, useSession, t }) {
			if (t === void 0) throw new Error("CodeBuddy credit dock requires its translation function");
			const selection = useProjection("modelSelection");
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CreditDockBody, {
				selection,
				codeBuddy: isCodeBuddySelection(selection),
				useSession,
				t
			});
		}
		/**
		* The dock's stateful half: always mounted, so the composer keeps exactly one
		* row no matter which provider the session is on.
		*/
		function CreditDockBody({ selection, codeBuddy, useSession, t }) {
			const running = useSession((snapshot) => snapshot.running);
			const statusPath = dockStatusPath(selection);
			const [loaded, setLoaded] = (0, react.useState)({
				path: null,
				load: { phase: "idle" }
			});
			const load = dockLoadForPath(statusPath, loaded.path, loaded.load);
			const currentPath = (0, react.useRef)(statusPath);
			currentPath.current = statusPath;
			const requestSequence = (0, react.useRef)(0);
			const [open, setOpen] = (0, react.useState)(false);
			const mounted = (0, react.useRef)(true);
			const rootRef = (0, react.useRef)(null);
			(0, react.useEffect)(() => {
				mounted.current = true;
				return () => {
					mounted.current = false;
				};
			}, []);
			const [showOnOtherProviders, setShowOnOtherProviders] = (0, react.useState)(true);
			const [dockSegments, setDockSegments] = (0, react.useState)(DEFAULT_DOCK_SEGMENTS);
			(0, react.useEffect)(() => {
				let live = true;
				const read = async () => {
					try {
						const response = await fetch(CODEBUDDY_STATUS_PATH, {
							headers: { accept: "application/json" },
							credentials: "same-origin"
						});
						if (!response.ok) return;
						const value = await response.json();
						const flag = value?.showDockOnOtherProviders;
						if (live && typeof flag === "boolean") setShowOnOtherProviders(flag);
						const segments = value?.dockSegments;
						if (live && Array.isArray(segments)) {
							const known = segments.filter((item) => typeof item === "string" && CODEBUDDY_DOCK_SEGMENTS.includes(item));
							if (known.length === segments.length) setDockSegments(known);
						}
					} catch {}
				};
				read();
				return () => {
					live = false;
				};
			}, []);
			const refresh = (0, react.useCallback)(async () => {
				if (statusPath === null) return;
				const sequence = ++requestSequence.current;
				const apply = (load) => {
					if (mounted.current && currentPath.current === statusPath && sequence === requestSequence.current) setLoaded({
						path: statusPath,
						load
					});
				};
				try {
					const response = await fetch(statusPath, {
						headers: { accept: "application/json" },
						credentials: "same-origin"
					});
					const value = await response.json().catch(() => void 0);
					if (!response.ok) throw new Error(`HTTP ${response.status}`);
					apply({
						phase: "ok",
						value
					});
				} catch (error) {
					apply({
						phase: "error",
						message: error instanceof Error ? error.message : t("requestFailed")
					});
				}
			}, [statusPath, t]);
			(0, react.useEffect)(() => {
				setOpen(false);
				if (statusPath === null) return;
				setLoaded({
					path: statusPath,
					load: { phase: "loading" }
				});
				refresh();
				const timer = window.setInterval(() => {
					refresh();
				}, REFRESH_INTERVAL_MS);
				return () => {
					window.clearInterval(timer);
					requestSequence.current++;
				};
			}, [statusPath, refresh]);
			const wasRunning = (0, react.useRef)(false);
			(0, react.useEffect)(() => {
				if (codeBuddy && wasRunning.current && !running) {
					const timer = window.setTimeout(() => {
						refresh();
					}, 2e3);
					wasRunning.current = running;
					return () => {
						window.clearTimeout(timer);
					};
				}
				wasRunning.current = running;
			}, [
				running,
				codeBuddy,
				refresh
			]);
			(0, react.useEffect)(() => {
				if (!open) return;
				const onPointerDown = (event) => {
					if (event.target instanceof Node && rootRef.current?.contains(event.target) === true) return;
					setOpen(false);
				};
				const onKeyDown = (event) => {
					if (event.key === "Escape") setOpen(false);
				};
				document.addEventListener("pointerdown", onPointerDown);
				document.addEventListener("keydown", onKeyDown);
				return () => {
					document.removeEventListener("pointerdown", onPointerDown);
					document.removeEventListener("keydown", onKeyDown);
				};
			}, [open]);
			if (!codeBuddy && !showOnOtherProviders) return null;
			const configured = dockSegments ?? DEFAULT_DOCK_SEGMENTS;
			if (configured.length === 0) return null;
			const line = buildDockLine(selection, load, configured);
			const status = load.phase === "ok" && load.value.status === "signed-in" ? load.value : void 0;
			const credits = line.credits;
			if (!(credits !== null)) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				ref: rootRef,
				style: rootStyle,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DockLineText, {
					segments: line.segments,
					t
				})
			});
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				ref: rootRef,
				style: rootStyle,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					style: triggerStyle,
					"aria-haspopup": "dialog",
					"aria-expanded": open,
					"aria-label": t("creditPanelAria"),
					onClick: () => {
						setOpen(!open);
					},
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DockLineText, {
						segments: line.segments,
						t
					})
				}), open ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					style: panelStyle,
					role: "dialog",
					"aria-label": t("creditPanelAria"),
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: panelHeadingStyle,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("creditsHeading") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: panelBigStyle,
								children: formatCreditTotal(credits.total)
							})]
						}),
						line.rate === null ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: modelRowStyle,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: line.rate.name ?? t("creditModelFallback") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: { fontVariantNumeric: "tabular-nums" },
								children: t("creditRate", { rate: line.rate.rate })
							})]
						}),
						credits.rows.length > 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							style: rowStyle,
							children: status?.credits?.accounts.filter((account) => account.remain > 0).map((account, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PackageRow, {
								account,
								t
							}, `${account.packageName}-${String(index)}`))
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							style: emptyNoteStyle,
							children: t("creditEmpty")
						}),
						status?.creditsError === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							style: errorStyle,
							children: t("creditsError", { message: status.creditsError })
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							style: footerStyle,
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								style: linkStyle,
								onClick: () => {
									refresh();
								},
								children: t("refresh")
							})
						})
					]
				}) : null]
			});
		}
		//#endregion
		//#region src/client/locales.ts
		/** Plugin-card copy registered under the settings.codebuddy-cli locale namespace. */
		const en = {
			title: "DSH CodeBuddy CLI Connect",
			tabLabel: "CodeBuddy CLI",
			backToConversation: "Back to chat",
			entriesIntro: "Choose which built-in entry points this plugin shows. Every switch is on by default.",
			entriesLoading: "Loading entry switches…",
			entriesSidebar: "Sidebar row",
			entriesSidebarHint: "A CodeBuddy CLI row in the main sidebar, opening this page.",
			entriesSettings: "Settings dialog row",
			entriesSettingsHint: "Always on — this is the entry that can switch the others back on.",
			entriesLocked: "Always on",
			entriesPlugins: "Plugins page configuration",
			entriesPluginsHint: "The configuration block inside this plugin card on the Plugins page.",
			entriesSaved: "Saved.",
			entriesFailed: "Could not save: ",
			entriesReloadNote: "Reload the page for a change to take effect — entries are registered at startup.",
			intro: "Use the models included in the CodeBuddy CLI directly in DSH — zero configuration, ready out of the box.",
			expand: "Expand",
			collapse: "Collapse",
			loading: "Loading account…",
			signedOut: "Not signed in",
			signedInAs: "Signed in as {nickname}",
			accessTokenExpires: "Access token expires {time} (refresh is automatic)",
			creditsHeading: "Remaining credit",
			percentRemaining: "{percent}% remaining",
			exactRemaining: "{remain} / {size} remaining",
			creditPackageUnknownSize: "{remain} remaining",
			creditsError: "Credit unavailable: {message}",
			refresh: "Refresh",
			refreshing: "Refreshing…",
			requestFailed: "Request failed",
			modelsHeading: "Model offers",
			freeModel: "Free",
			badgeLimitedFree: "Limited-time free",
			badgeNightDiscount: "Night discount",
			rate: "{rate} credits per message",
			creditTotalCompact: "Credits {total}",
			creditRate: "· {rate}",
			creditLoading: "Credits …",
			traeOperationsCompact: "Remaining {remain} operations",
			traeOperationsUsed: "Used {used} today",
			traeOperationsLoading: "Operations …",
			traeOperationsSignedOut: "Operations — not signed in",
			traeOperationsUnavailable: "Operations unavailable",
			creditSignedOut: "Credits — not signed in",
			creditUnavailable: "Credits unavailable",
			dockProvider: "Provider {provider}",
			dockModel: "Model {model}",
			dockNoModel: "No model selected",
			creditPanelAria: "CodeBuddy credit details",
			creditPackageRemain: "{remain} / {size}",
			creditModelFallback: "Current model",
			creditEmpty: "No remaining credit.",
			creditsFilterAccount: "Filter remaining credit by account",
			optionalModelsHint: "Check the models to offer in the model pickers. Unchecked models stay usable in sessions already set to them.",
			optionalModelsAllHint: "Every model is offered. Uncheck the ones you do not want in the picker.",
			optionalModelsSelectAll: "Select all",
			optionalModelsClear: "Clear",
			optionalModelsSave: "Save",
			optionalModelsSaving: "Saving…",
			optionalModelsSaved: "Saved",
			optionalModelsReadOnly: "This profile stores no settings, so the selection cannot be saved.",
			optionalModelsEmptyWarning: "No model checked — saving this keeps every model offered.",
			optionalModelsSaveFailed: "Could not save the selection: {message}",
			optionalModelsUnavailable: "The model catalog could not be loaded. Reopen this tab to retry.",
			optionalModelsStale: "The saved selection has {count} model id(s) that are not in the current catalog: {ids}. Check the models you want to keep and save again.",
			catalogFallbackNotice: "The model catalog is the built-in static fallback and may be out of date. The plugin is retrying in the background; use \"Refresh catalog\" to try now.",
			catalogRefresh: "Refresh catalog",
			catalogRefreshing: "Refreshing…",
			catalogRefreshed: "Catalog refreshed",
			catalogRefreshFailed: "Could not refresh the catalog: {message}",
			dockPreferenceHeading: "Composer credit line",
			dockPreferenceLabel: "Also show the line on other providers",
			dockPreferenceHint: "On a CodeBuddy model the line shows your remaining credit and the model multiplier. On any other provider it only names the current provider and model, and since it shares a row with the session stats it can squeeze those figures on a narrow window. Turn this off to reclaim that space.",
			dockPreferenceSaving: "Saving…",
			dockPreferenceSaved: "Saved",
			dockPreferenceReadOnly: "This profile stores no settings, so the preference cannot be saved.",
			dockPreferenceSaveFailed: "Could not save the preference: {message}",
			dockSegmentsHint: "Choose what the line shows. The provider name is the only place it appears — the model picker shows the model but not where it comes from — so it stays on by default. The model name repeats that picker, which is why it is off.",
			dockSegmentCredit: "Remaining credit",
			dockSegmentProvider: "Provider name",
			dockSegmentModel: "Model name",
			dockSegmentRate: "Credit rate per call",
			dockSegmentsEmpty: "Untick everything to show no line at all.",
			checkingIn: "Checking in…",
			checkInSuccess: "Checked in",
			checkInAlready: "Already checked in today",
			checkInFailed: "Check-in failed: {message}",
			checkInAll: "Check in all",
			checkInAllDone: "Checked in",
			checkInAllSummary: "{ok} new · {already} already · {failed} failed",
			autoCheckInHeading: "Daily auto check-in",
			autoCheckInLabel: "Check in once a day",
			autoCheckInTimeLabel: "Time",
			autoCheckInHint: "Runs while DSH is open. If the app is closed at that minute, the next launch that day catches up.",
			autoCheckInSaved: "Saved",
			autoCheckInReadOnly: "This profile stores no settings, so the schedule cannot be saved.",
			autoCheckInFailed: "Could not save the schedule: {message}",
			accountPanelHeading: "Accounts",
			accountPanelHint: "Switch or remove CodeBuddy accounts added through OAuth login.",
			accountLoginProvider: "Sign-in provider",
			accountProviderTrae: "TRAE (China)",
			accountLoginStarting: "Starting…",
			accountLoginPolling: "Waiting for sign-in…",
			accountLoginOpen: "Open login page",
			accountLoginTimeout: "Login timed out, please try again",
			accountLoginFailed: "Login failed: {message}",
			accountConfirmDelete: "Remove this account? This cannot be undone.",
			tabAccounts: "Accounts",
			tabModels: "Available models",
			tabCreditStats: "Credit statistics",
			tabRemaining: "Remaining credit",
			tabEntries: "Entries",
			accountCardAdd: "Sign in to add account",
			accountCardAddTrae: "Add TRAE account",
			accountImportOpen: "Add by pasting tokens",
			accountImportHint: "Paste the refresh_token from CodeBuddy. The refresh token is the long-lived credential, so it is the one that matters — an access token alone expires and cannot be renewed.",
			accountImportRefreshLabel: "refresh_token (required)",
			accountImportAccessLabel: "access_token (optional)",
			accountImportAccessPlaceholder: "Optional — the Host refreshes it anyway",
			accountImportDomainLabel: "Login region",
			accountImportDomainCn: "China (codebuddy.cn)",
			accountImportDomainGlobal: "Global (workbuddy.ai)",
			accountImportSubmit: "Verify and add",
			accountImportSubmitting: "Verifying…",
			accountImportCancel: "Cancel",
			accountImportWorking: "Checking the token against the upstream service…",
			accountImportFailed: "Could not add the account: {message}",
			accountImportNeedRefresh: "Paste a refresh_token first.",
			accountImportStoredNote: "Nothing is saved unless the check succeeds.",
			accountCardNoAccounts: "No accounts yet. Sign in below to add your first CodeBuddy account.",
			statsTrendOther: "Other",
			accountCardSetActive: "Set as current",
			accountCardActive: "Current",
			accountCardMore: "More account actions",
			accountCardCheckIn: "Check in",
			accountCardDelete: "Delete account",
			accountCardTokenExpired: "Token expired",
			accountCardCheckedIn: "Checked in",
			accountCardNotCheckedIn: "Not checked in",
			accountCardUpdatedAt: "{time} updated",
			accountCardExpiringSoon: "Expiring soon",
			accountCardViewAll: "View all credit packages",
			accountCardNoCredit: "No available credit",
			accountCardAllPackages: "All credit packages",
			accountCardPackagesOf: "{name} · {count} packages",
			accountCardExpired: "Expired",
			accountCardExpiresIn7d: "Expires within 7 days",
			accountCardExpiresAt: "Expires {date}",
			accountCardLongLived: "Long-lived",
			accountCardUsed: "Used {used}",
			accountCardCreditWaiting: "Waiting for credit…",
			accountCardCreditError: "Credit unavailable",
			accountCardPackageCount: "{count} packages",
			statsHeading: "Credit statistics",
			statsRefresh: "Refresh statistics",
			statsRefreshing: "Refreshing…",
			statsLoading: "Collecting account credits and loading statistics…",
			statsNone: "No statistics yet. Click refresh to try again.",
			statsLoadFailed: "Failed to load statistics",
			statsRetry: "Retry",
			statsNoAccounts: "No current account yet. Sign in or add an account in the Accounts tab first.",
			statsOfficialUnavailable: "Official usage unavailable",
			statsOfficialPartial: "Some accounts not synced",
			statsOfficialPartialDetail: "{ok} of {total} current accounts synced; failed accounts show \"—\".",
			statsRemaining: "Remaining credit",
			statsTodayUsage: "Today usage",
			stats7dUsage: "7-day usage",
			statsMonthUsage: "Month usage",
			statsTrendTitle: "Official credit usage",
			statsTrendRange30d: "30 days",
			statsTrendRangeToday: "Today",
			statsTrendRange7d: "7 days",
			statsTrendRangeMonth: "This month",
			statsTrendAllAccounts: "All accounts",
			statsTrendTotal: "Total {usage} credits for this range",
			statsTrendNoData: "No usage data for this range.",
			statsTrendTooltipTotal: "Total {usage} credits",
			statsTrendTooltipNone: "No usage on this day.",
			statsTrendTooltipTitle: "{date} usage",
			statsTrendTotalLabel: "Total usage",
			statsModelUnknown: "Unknown model",
			statsModelLine: "{credit} credits · {count} requests",
			statsResourceExpires: "Expires {date}",
			accountCardUnnamed: "Unnamed account",
			statsFilterTrend: "Filter trend by account",
			statsFilterModel: "Filter models by account",
			statsFilterDetail: "Filter details by account",
			statsTrendFromOfficial: "From CodeBuddy official request usage · {start} to {end}",
			statsTrendAccountUnavailable: "Official usage for this account is unavailable.",
			statsDataUpdatedAt: "Updated {time}",
			statsModelEmpty: "No model usage details available for this range.",
			statsModelHeading: "By model",
			statsModelCount: "{count} models",
			statsModelTotal: "{requests} requests · {credit} credits total",
			statsModelMore: "Showing the {limit} most-used models; the rest are still counted in the totals above.",
			statsDetailHeading: "Credit details",
			statsDetailCredits: "Credit details",
			statsDetailRequests: "Request usage",
			statsDetailRecentCollected: "Recently collected {time}",
			statsDetailNoPackages: "No resource packages for this account.",
			statsDetailNoStats: "No account statistics.",
			statsDetailNoOfficial: "No official request usage for this account.",
			statsUsageRequestTime: "Request time",
			statsUsageAccount: "Account",
			statsUsageConsumed: "Consumed",
			statsUsageModel: "Model",
			statsUsageClient: "Client",
			statsUsageRequestId: "Request ID"
		};
		const zh = {
			title: "DSH CodeBuddy CLI Connect",
			tabLabel: "CodeBuddy CLI",
			backToConversation: "返回会话",
			entriesIntro: "选择本插件显示哪些入口。全部默认开启。",
			entriesLoading: "正在读取入口配置…",
			entriesSidebar: "侧边栏入口",
			entriesSidebarHint: "在主侧边栏显示 CodeBuddy CLI 行，点击打开本页。",
			entriesSettings: "设置弹窗入口",
			entriesSettingsHint: "始终开启——这是能把其他入口重新打开的入口。",
			entriesLocked: "始终开启",
			entriesPlugins: "插件页配置入口",
			entriesPluginsHint: "在插件页本插件卡片里显示配置区块。",
			entriesSaved: "已保存。",
			entriesFailed: "保存失败：",
			entriesReloadNote: "入口在启动时注册，改动后需要刷新页面才生效。",
			intro: "在 DSH 中直接使用 CodeBuddy CLI 包含的模型，开箱即用，无需额外配置。",
			expand: "展开",
			collapse: "收起",
			loading: "正在读取账号…",
			signedOut: "未登录",
			signedInAs: "已登录：{nickname}",
			accessTokenExpires: "访问令牌 {time} 过期（自动续期）",
			creditsHeading: "剩余积分",
			percentRemaining: "剩余 {percent}%",
			exactRemaining: "剩余 {remain} / {size}",
			creditPackageUnknownSize: "剩余 {remain}",
			creditsError: "积分查询失败：{message}",
			refresh: "刷新",
			refreshing: "正在刷新…",
			requestFailed: "请求失败",
			modelsHeading: "模型优惠",
			freeModel: "免费",
			badgeLimitedFree: "限时免费",
			badgeNightDiscount: "夜间折扣",
			rate: "{rate} 积分/次",
			creditTotalCompact: "积分 {total}",
			creditRate: "· {rate}",
			creditLoading: "积分 …",
			traeOperationsCompact: "剩余 {remain} 次",
			traeOperationsUsed: "今日已用 {used} 次",
			traeOperationsLoading: "次数 …",
			traeOperationsSignedOut: "次数 — 未登录",
			traeOperationsUnavailable: "次数不可用",
			creditSignedOut: "积分 — 未登录",
			creditUnavailable: "积分不可用",
			dockProvider: "Provider {provider}",
			dockModel: "Model {model}",
			dockNoModel: "未选择模型",
			creditPanelAria: "CodeBuddy 积分明细",
			creditPackageRemain: "{remain} / {size}",
			creditModelFallback: "当前模型",
			creditEmpty: "暂无剩余积分。",
			creditsFilterAccount: "按账号筛选剩余积分",
			optionalModelsHint: "勾选要在模型选择器里出现的模型。未勾选的模型不会消失，已经选定它的会话仍可继续使用。",
			optionalModelsAllHint: "当前提供全部模型。取消勾选即可把不需要的模型从选择器里收起来。",
			optionalModelsSelectAll: "全选",
			optionalModelsClear: "清空",
			optionalModelsSave: "保存",
			optionalModelsSaving: "正在保存…",
			optionalModelsSaved: "已保存",
			optionalModelsReadOnly: "当前 profile 不存储配置，无法保存该选择。",
			optionalModelsEmptyWarning: "未勾选任何模型——这样保存等同于提供全部模型。",
			optionalModelsSaveFailed: "保存失败：{message}",
			optionalModelsUnavailable: "模型目录没有加载成功，重新打开本页签会再试一次。",
			optionalModelsStale: "已保存的选择中有 {count} 个 model id 不在当前目录中：{ids}。请重新勾选要保留的模型并保存。",
			catalogFallbackNotice: "当前模型目录是内置静态兜底清单，可能已过期。插件正在后台重试；也可以点「刷新模型目录」立即重试。",
			catalogRefresh: "刷新模型目录",
			catalogRefreshing: "正在刷新…",
			catalogRefreshed: "模型目录已刷新",
			catalogRefreshFailed: "刷新模型目录失败：{message}",
			dockPreferenceHeading: "输入框积分条",
			dockPreferenceLabel: "切换到其它 provider 时也显示这一行",
			dockPreferenceHint: "选中 CodeBuddy 模型时，这一行显示剩余积分与模型倍率。切换到其它 provider 后，它只显示当前的 provider 与模型名；由于它与会话统计共用一行，窗口较窄时会挤占轮次与 token 的显示宽度。关闭此项即可把这部分宽度让回去。",
			dockPreferenceSaving: "正在保存…",
			dockPreferenceSaved: "已保存",
			dockPreferenceReadOnly: "当前 profile 不存储配置，无法保存该偏好。",
			dockPreferenceSaveFailed: "保存失败：{message}",
			dockSegmentsHint: "选择这一行显示哪些内容。Provider 名只在这里出现——输入框的模型选择器显示模型但不显示它来自哪个 Provider，所以默认保留；模型名与那个选择器重复，因此默认关闭。",
			dockSegmentCredit: "剩余积分",
			dockSegmentProvider: "Provider 名",
			dockSegmentModel: "模型名",
			dockSegmentRate: "每次调用积分倍率",
			dockSegmentsEmpty: "全部取消勾选后，这一行将完全不显示。",
			checkingIn: "签到中…",
			checkInSuccess: "签到成功",
			checkInAlready: "今天已签到",
			checkInFailed: "签到失败：{message}",
			checkInAll: "一键签到",
			checkInAllDone: "已签到",
			checkInAllSummary: "新签 {ok} · 已签 {already} · 失败 {failed}",
			autoCheckInHeading: "每日自动签到",
			autoCheckInLabel: "每天自动签到",
			autoCheckInTimeLabel: "签到时间",
			autoCheckInHint: "仅在 DSH 打开期间生效；该时刻未运行的话，当天再次启动时会补签。",
			autoCheckInSaved: "已保存",
			autoCheckInReadOnly: "当前 profile 不存储配置，无法保存签到计划。",
			autoCheckInFailed: "保存签到计划失败：{message}",
			accountPanelHeading: "账号管理",
			accountPanelHint: "切换或删除通过 OAuth 登录添加的 CodeBuddy 账号。",
			accountLoginProvider: "登录账号来源",
			accountProviderTrae: "TRAE 国内版",
			accountLoginStarting: "正在启动…",
			accountLoginPolling: "等待登录…",
			accountLoginOpen: "打开登录页",
			accountLoginTimeout: "登录超时，请重试",
			accountLoginFailed: "登录失败：{message}",
			accountConfirmDelete: "确定删除此账号？此操作不可撤销。",
			tabAccounts: "账号管理",
			tabModels: "可选模型",
			tabCreditStats: "积分统计",
			tabRemaining: "剩余积分",
			tabEntries: "入口",
			accountCardAdd: "登录并添加账号",
			accountCardAddTrae: "添加 TRAE 账号",
			accountImportOpen: "粘贴 Token 添加",
			accountImportHint: "粘贴 CodeBuddy 的 refresh_token。refresh_token 是长期凭证，是关键的那个——单独一个 access_token 会过期且无法续期。",
			accountImportRefreshLabel: "refresh_token（必填）",
			accountImportAccessLabel: "access_token（可选）",
			accountImportAccessPlaceholder: "可选——插件会自行刷新",
			accountImportDomainLabel: "登录区域",
			accountImportDomainCn: "国内（codebuddy.cn）",
			accountImportDomainGlobal: "国际（workbuddy.ai）",
			accountImportSubmit: "验证并添加",
			accountImportSubmitting: "验证中…",
			accountImportCancel: "取消",
			accountImportWorking: "正在向上游服务验证该 Token…",
			accountImportFailed: "添加失败：{message}",
			accountImportNeedRefresh: "请先粘贴 refresh_token。",
			accountImportStoredNote: "验证不通过则不会保存任何内容。",
			accountCardNoAccounts: "暂无账号。点击下方按钮登录并添加第一个 CodeBuddy 账号。",
			statsTrendOther: "其他",
			accountCardSetActive: "设为当前",
			accountCardActive: "当前",
			accountCardMore: "更多账号操作",
			accountCardCheckIn: "手动签到",
			accountCardDelete: "删除账号",
			accountCardTokenExpired: "Token 已过期",
			accountCardCheckedIn: "已签到",
			accountCardNotCheckedIn: "未签到",
			accountCardUpdatedAt: "{time} 更新",
			accountCardExpiringSoon: "即将到期",
			accountCardViewAll: "查看全部积分包",
			accountCardNoCredit: "暂无可用积分",
			accountCardAllPackages: "全部积分包",
			accountCardPackagesOf: "{name} · 共 {count} 个积分包",
			accountCardExpired: "已到期",
			accountCardExpiresIn7d: "7 天内到期",
			accountCardExpiresAt: "{date} 到期",
			accountCardLongLived: "长期有效",
			accountCardUsed: "已用 {used}",
			accountCardCreditWaiting: "等待积分数据…",
			accountCardCreditError: "积分查询失败",
			accountCardPackageCount: "{count} 个积分包",
			statsHeading: "积分统计",
			statsRefresh: "刷新统计",
			statsRefreshing: "正在刷新…",
			statsLoading: "正在采集账号积分并加载统计…",
			statsNone: "暂无统计数据，请点击刷新重试。",
			statsLoadFailed: "统计加载失败",
			statsRetry: "重试",
			statsNoAccounts: "暂无当前账号。请先在「账号管理」扫码登录或添加账号。",
			statsOfficialUnavailable: "官方用量暂不可用",
			statsOfficialPartial: "部分账号官方用量未同步",
			statsOfficialPartialDetail: "已同步 {ok}/{total} 个当前账号；失败账号的官方数值显示为\"—\"。",
			statsRemaining: "剩余积分",
			statsTodayUsage: "今日消耗",
			stats7dUsage: "近 7 天消耗",
			statsMonthUsage: "本月消耗",
			statsTrendTitle: "官方积分消耗",
			statsTrendRange30d: "近 30 天",
			statsTrendRangeToday: "今天",
			statsTrendRange7d: "近 7 天",
			statsTrendRangeMonth: "本月",
			statsTrendAllAccounts: "所有账号",
			statsTrendTotal: "当前口径合计 {usage} 积分",
			statsTrendNoData: "当前范围暂无积分消耗",
			statsTrendTooltipTotal: "合计 {usage} 积分",
			statsTrendTooltipNone: "当天暂无消耗",
			statsTrendTooltipTitle: "{date} 消耗",
			statsTrendTotalLabel: "总消耗",
			statsModelUnknown: "未知模型",
			statsModelLine: "{credit} 积分 · {count} 次",
			statsResourceExpires: "{date} 到期",
			accountCardUnnamed: "未命名账号",
			statsFilterTrend: "按账号筛选趋势",
			statsFilterModel: "按账号筛选模型分类",
			statsFilterDetail: "按账号筛选积分明细",
			statsTrendFromOfficial: "来自 CodeBuddy 官方请求用量 · {start} 至 {end}",
			statsTrendAccountUnavailable: "该账号官方用量暂不可用。",
			statsDataUpdatedAt: "数据更新于 {time}",
			statsModelEmpty: "当前范围暂无可展示的模型消耗明细。",
			statsModelHeading: "按模型分类",
			statsModelCount: "{count} 个模型",
			statsModelTotal: "共 {requests} 次请求 · 合计 {credit} 积分",
			statsModelMore: "已展示消耗最高的 {limit} 个模型，其余模型仍计入上方合计。",
			statsDetailHeading: "积分明细",
			statsDetailCredits: "积分明细",
			statsDetailRequests: "请求用量",
			statsDetailRecentCollected: "最近采集 {time}",
			statsDetailNoPackages: "该账号暂无资源包。",
			statsDetailNoStats: "暂无账号统计。",
			statsDetailNoOfficial: "该账号暂无官方请求用量。",
			statsUsageRequestTime: "请求时间",
			statsUsageAccount: "账号",
			statsUsageConsumed: "消耗",
			statsUsageModel: "模型",
			statsUsageClient: "客户端",
			statsUsageRequestId: "请求 ID"
		};
		//#endregion
		//#region src/client/index.tsx
		/** Stable browser-plugin name. */
		const name = "dsh-codebuddy-cli-client";
		/**
		* The sidebar row id and its `main` panel key.
		*
		* One value for both: `ui-sidebar` calls `layout.selectPanel(id)` with the row's
		* `id`, and the layout renders the `main` entry whose `key` matches it. Keeping
		* them as a single constant is what stops the pair drifting into a dead row.
		*/
		const SIDEBAR_PANEL_ID = "dsh-codebuddy-cli";
		/**
		* Client services required by these contributions.
		*
		* DSH 0.1.2 removed `@deepseek-ai/dsh-client-runtime` (the package that used to
		* hold the browser `ClientContext` alias and the `slots` service). The services
		* relied on here now come from narrower packages: the `slots` registry moved to
		* `@deepseek-ai/dsh-client-ui-renderer` and `locale` stayed in
		* `@deepseek-ai/dsh-client-locale`. Both are named in the package's
		* `dsh.client.inject` list, so cordis has activated them before this plugin's
		* fiber starts.
		*
		* `dsh.client.inject` additionally lists the packages that DECLARE the slots
		* registered below, because a slot registration is only typed and resolved when
		* its declaring package is part of the client graph. Adding a registration
		* without adding its declarer there makes the whole client entry fail to
		* resolve — the symptom is a bare `client ✗` from a package reload while the
		* host provider keeps working. `plugins.bundle.config` / `plugins.row.config`
		* are declared by `@deepseek-ai/dsh-client-ui-plugin-manager`, and
		* `settings.section` by `@deepseek-ai/dsh-client-ui-settings-general`.
		*
		* `layout` is a SERVICE, not a slot declarer, and the two lists are independent:
		* `dsh.client.inject` orders package loading, while this list decides which
		* services cordis injects into `ctx`. Without `layout` here `ctx.layout` is
		* `undefined`, so the panel's Back control threw on every click while React's
		* production build swallowed the error — a button that looked wired and did
		* nothing. `dsh-mnemon`, which implements the same sidebar-panel pattern,
		* injects `layout` for exactly this reason.
		*/
		const inject = [
			"slots",
			"locale",
			"layout"
		];
		/**
		* Register card copy and every browser surface this plugin contributes.
		*
		* Each surface registers inside its own guard. They are independent — a Settings
		* tab, a composer row, and two Plugins-page views — so one host rejecting a slot
		* must not take the others down. That is what #17 exposed: with a single outer
		* try/catch, a slot whose declaring package was disabled left no trace beyond one
		* console line, and every later registration in the same body silently never ran.
		*
		* A failure here degrades to a `console.error` instead of throwing into the DSH
		* loader (which would raise the red "Failed to load plugins" banner). The host
		* provider keeps working regardless: the `codebuddy` model channel is untouched,
		* and `dsh-codebuddy-cli status` reports host health via the heartbeat file.
		*
		* NOTE: the guard shape is mirrored in `tests/client-fallback.spec.ts`, because the
		* real client entry imports browser-only DSH packages that cannot load in the Node
		* test environment. That test replicates this structure rather than importing it.
		* If you change the guarded body or the `console.error` text, update the mirrored
		* `apply()` there too, or the fallback test silently diverges.
		*/
		function apply(ctx) {
			const attempt = (label, register) => {
				try {
					register();
				} catch (error) {
					console.error(`[dsh-codebuddy-cli] ${label} failed to register (host provider unaffected):`, error);
				}
			};
			const namespace = "settings.codebuddy-cli";
			ctx.effect(() => ctx.locale.register(namespace, {
				zh,
				en
			}), "dsh-codebuddy-cli: settings copy");
			const t = ctx.locale.bind(namespace);
			/**
			* Register the switchable surfaces once the host has answered.
			*
			* `apply()` cannot await, so the entries a switch controls are registered from
			* a resolved promise. Two things make that safe:
			*
			* - The read is wrapped in `ctx.effect`, so if the fiber unloads while the
			*   fetch is still in flight the callback never touches a disposed context
			*   (`slots.inject` throws `INACTIVE_EFFECT` there) and the registrations are
			*   torn down with everything else belonging to this plugin.
			* - `inject` waits for its declaring package regardless of when it is called,
			*   so a slot registered a tick late still lands in the ledger long before a
			*   user can open a panel.
			*
			* The alternative — register everything and hide the markup — is NOT
			* equivalent: a hidden sidebar row still occupies a line in the host's own
			* list, which is exactly what the switch exists to remove.
			*
			* A read failure yields `ALL_ENTRIES_ON`, so a headless or unreachable host
			* shows the full plugin rather than nothing.
			*/
			ctx.effect(() => {
				let live = true;
				readEntrySwitches().then((entries) => {
					if (!live) return;
					if (entries.pluginsConfig) {
						attempt("bundle configuration page", () => {
							ctx.slots.inject("plugins.bundle.config", () => ctx.slots.register({
								name: "plugins.bundle.config",
								key: "dsh-codebuddy-cli",
								locale: namespace,
								inject: () => ({ t })
							}, CodeBuddyConfigPage));
						});
						attempt("row configuration page", () => {
							ctx.slots.inject("plugins.row.config", () => ctx.slots.register({
								name: "plugins.row.config",
								key: "dsh-codebuddy-cli#llm-codebuddy-cli",
								locale: namespace,
								inject: () => ({ t })
							}, CodeBuddyConfigPage));
						});
					}
					if (entries.settingsSection) attempt("settings section", () => {
						ctx.slots.inject("settings.section", () => ctx.slots.register({
							name: "settings.section",
							id: SIDEBAR_PANEL_ID,
							order: 50,
							label: () => t("tabLabel"),
							locale: namespace,
							inject: () => ({ t })
						}, CodeBuddySettingsPage));
					});
					if (entries.sidebarPanel) attempt("sidebar panel", () => {
						ctx.slots.inject("main", () => ctx.slots.register({
							name: "main",
							key: SIDEBAR_PANEL_ID,
							locale: namespace,
							inject: () => ({
								t,
								close: () => {
									ctx.layout.selectPanel(null);
								}
							})
						}, CodeBuddyPanel));
						ctx.slots.inject("sidebar.panellist", () => ctx.slots.register({
							name: "sidebar.panellist",
							id: SIDEBAR_PANEL_ID,
							order: 10,
							label: () => t("tabLabel"),
							locale: namespace
						}, CodeBuddyPanelGlyph));
					});
				});
				return () => {
					live = false;
				};
			}, "dsh-codebuddy-cli: entry switches");
			attempt("composer dock", () => {
				const creditT = t;
				ctx.slots.inject("conversation.composer.dock", () => ctx.slots.register({
					name: "conversation.composer.dock",
					id: "codebuddy-credits",
					order: 20,
					locale: namespace,
					inject: () => ({ t: creditT })
				}, CodeBuddyCreditDock));
			});
		}
		//#endregion
		exports.apply = apply;
		exports.inject = inject;
		exports.name = name;
		return module.exports;
	}
});
