window.__ModuleLoader__.load({
	id: "dsh-codebuddy-cli",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		require("@deepseek-ai/dsh-client-ui-primitives");
		let react_jsx_runtime = require("react/jsx-runtime");
		//#region \0dsh-css:C:\Users\Admin\Downloads\ezxss\dsh-plugins\dsh-codebuddy-cli-src\src\client\CodeBuddyPluginCard.module.css.mjs
		const css = ".YwDRtq_card{border:.5px solid var(--dsw-alias-border-l4);background:var(--dsw-alias-bg-layer-3);border-radius:16px;list-style:none;transition:border-color .16s,background .16s}.YwDRtq_card:hover{border-color:var(--dsw-alias-label-dimmed)}.YwDRtq_cardOpen{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-label-dimmed)}.YwDRtq_header{appearance:none;width:100%;font:inherit;color:inherit;text-align:left;cursor:pointer;background:0 0;border:0;border-radius:12px;align-items:center;gap:12px;padding:14px 16px;display:flex}.YwDRtq_header:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}.YwDRtq_headText{flex-direction:column;flex:1;gap:4px;min-width:0;display:flex}.YwDRtq_name{color:var(--dsw-alias-label-primary);font-size:15px;font-weight:600;line-height:1.4}.YwDRtq_description{color:var(--dsw-alias-label-tertiary);font-size:13px;line-height:1.5}.YwDRtq_chevron{color:var(--dsw-alias-label-tertiary);flex:none;transition:transform .16s}.YwDRtq_chevronOpen{transform:rotate(180deg)}.YwDRtq_body{border-top:.5px solid var(--dsw-alias-border-l2);margin:0 16px;padding-bottom:8px}.YwDRtq_bodyBlock{margin:12px 0 0}.YwDRtq_stickyHead{z-index:4;background:var(--dsw-alias-bg-layer-2);border-radius:0 0 4px 4px;margin:0 -16px;padding:0 16px 12px;position:sticky;top:0}.YwDRtq_bodyRow{flex-wrap:nowrap;justify-content:space-between;align-items:center;gap:12px;min-width:0;display:flex}.YwDRtq_bodyActions{flex:none;align-items:center;gap:8px;margin-left:auto;display:flex}.YwDRtq_panels{max-height:min(62vh,560px);margin-top:10px}.YwDRtq_scrollHost{flex-direction:column;min-height:0;display:flex;position:relative}.YwDRtq_scrollBody{overscroll-behavior:contain;scrollbar-width:none;flex:auto;min-height:0;overflow:hidden auto}.YwDRtq_scrollBody::-webkit-scrollbar{width:0;height:0}.YwDRtq_scrollOverlay{pointer-events:none;z-index:6;width:8px;position:absolute;top:2px;bottom:2px;right:2px}.YwDRtq_scrollThumb{background:var(--dsw-alias-label-dimmed);opacity:.5;border-radius:3px;width:6px;position:absolute;right:0}.YwDRtq_panel .YwDRtq_panels{max-height:none}.YwDRtq_fabRow{z-index:5;pointer-events:none;justify-content:space-between;align-items:center;gap:8px;display:flex;position:sticky;bottom:6px}.YwDRtq_fabNote{pointer-events:auto;border:.5px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-2);max-width:70%;color:var(--dsw-alias-label-secondary);border-radius:999px;padding:5px 10px;font-size:12px;line-height:1.5}.YwDRtq_fabActions{pointer-events:auto;flex-wrap:wrap;gap:8px;min-width:0;display:flex}.YwDRtq_fabSlot{pointer-events:auto;align-items:center;gap:8px;margin-left:auto;display:flex}.YwDRtq_fabAction{border:.5px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);cursor:pointer;border-radius:999px;padding:5px 12px;font-size:12px;line-height:18px}.YwDRtq_fabAction:hover:not(:disabled){background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary)}.YwDRtq_fabAction:disabled{opacity:.5;cursor:default}.YwDRtq_fab{pointer-events:auto;appearance:none;background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary-foreground,#fff);font:inherit;cursor:pointer;border:1px solid #0000;border-radius:999px;align-items:center;gap:6px;padding:8px 14px;font-size:13px;font-weight:600;line-height:1.4;display:inline-flex;box-shadow:0 6px 16px #00000052}.YwDRtq_fab:hover:not(:disabled){filter:brightness(1.08)}.YwDRtq_fab:disabled{cursor:default;opacity:.55;box-shadow:none}.YwDRtq_fab:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}.YwDRtq_bodyText{color:var(--dsw-alias-label-secondary);margin:8px 0 0;font-size:13px;line-height:1.5}.YwDRtq_bodyError{color:var(--dsw-alias-label-error);margin:8px 0 0;font-size:13px;line-height:1.5}.YwDRtq_statusDot{box-sizing:border-box;corner-shape:round;border-radius:50%;flex:none;width:8px;height:8px;display:inline-block}.YwDRtq_statusDotSignedIn{background:var(--dsw-alias-state-success-primary)}.YwDRtq_statusDotError{background:var(--dsw-alias-label-error)}.YwDRtq_statusDotSignedOut{background:var(--dsw-alias-label-dimmed)}.YwDRtq_statusLine{min-width:0;color:var(--dsw-alias-label-primary);align-items:center;gap:6px;font-size:14px;font-weight:500;line-height:22px;display:inline-flex}.YwDRtq_refresh{appearance:none;border:1px solid var(--dsw-alias-border-l2);font:inherit;cursor:pointer;color:var(--dsw-alias-label-secondary);background:0 0;border-radius:8px;padding:5px 14px;font-size:13px;line-height:1.5}.YwDRtq_refresh:hover:not(:disabled){color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-label-dimmed)}.YwDRtq_refresh:disabled{opacity:.4;cursor:default}.YwDRtq_refresh:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}.YwDRtq_settingsStack{flex-direction:column;display:flex}.YwDRtq_settingsSection{border-top:.5px solid var(--dsw-alias-border-l2);flex-direction:column;gap:10px;padding:16px 0 18px;display:flex}.YwDRtq_settingsSection:first-child{border-top:0;padding-top:4px}.YwDRtq_sectionTitle{color:var(--dsw-alias-label-primary);margin:0;font-size:14px;font-weight:600;line-height:20px}.YwDRtq_sectionCaption{color:var(--dsw-alias-label-tertiary);margin:0;font-size:12px;line-height:18px}.YwDRtq_quotaList{flex-direction:column;gap:12px;margin:12px 0 0;display:flex}.YwDRtq_quotaLabel{color:var(--dsw-alias-label-secondary);justify-content:space-between;gap:12px;font-size:13px;line-height:20px;display:flex}.YwDRtq_progressTrack{corner-shape:round;background:var(--dsw-alias-bg-layer-2);border-radius:999px;height:6px;overflow:hidden}.YwDRtq_progressFill{border-radius:inherit;background:var(--dsw-alias-brand-primary);height:100%}.YwDRtq_modelGrid{grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:8px 0 0;display:grid}@media (width<=640px){.YwDRtq_modelGrid{grid-template-columns:repeat(2,minmax(0,1fr))}}.YwDRtq_choiceRow{border:.5px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-3);cursor:default;min-width:0;color:var(--dsw-alias-label-secondary);border-radius:10px;flex-direction:column;align-items:stretch;gap:2px;padding:8px 10px;font-size:13px;line-height:18px;transition:border-color .16s,background .16s;display:flex}.YwDRtq_choiceRow:hover{border-color:var(--dsw-alias-label-dimmed);background:var(--dsw-alias-bg-layer-2)}.YwDRtq_choiceHead{cursor:pointer;align-items:flex-start;gap:8px;min-width:0;display:flex}.YwDRtq_choiceRowDisabled{cursor:default;opacity:.5}.YwDRtq_choiceRowDisabled:hover{border-color:var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-3)}.YwDRtq_choiceBox{width:14px;height:14px;accent-color:var(--dsw-alias-brand-primary);flex:none;margin:2px 0 0}.YwDRtq_choiceName{text-overflow:ellipsis;white-space:nowrap;min-width:0;color:var(--dsw-alias-label-primary);flex:auto;overflow:hidden}.YwDRtq_choiceMeta{min-width:0;color:var(--dsw-alias-label-tertiary);flex-wrap:wrap;align-items:center;gap:6px;margin-left:22px;display:inline-flex}.YwDRtq_choiceActions{z-index:5;pointer-events:none;flex-wrap:wrap;justify-content:flex-end;align-items:center;gap:8px;margin:10px 0 0;display:flex;position:sticky;bottom:6px}.YwDRtq_choiceActions>*{pointer-events:auto}.YwDRtq_choiceSaved{color:var(--dsw-alias-label-secondary);margin-right:auto;font-size:12px;line-height:18px}.YwDRtq_badge{corner-shape:round;white-space:nowrap;background:var(--dsw-alias-state-success-subtle,#22a06b1f);color:var(--dsw-alias-state-success-primary,#22a06b);border-radius:999px;align-items:center;padding:1px 8px;font-size:11px;font-weight:500;line-height:17px;display:inline-flex}.YwDRtq_tabBar{border-bottom:.5px solid var(--dsw-alias-border-l2);gap:2px;margin:12px 0 0;padding-bottom:1px;display:flex;overflow-x:auto}.YwDRtq_tab{appearance:none;font:inherit;cursor:pointer;color:var(--dsw-alias-label-secondary);white-space:nowrap;background:0 0;border:0;border-radius:8px 8px 0 0;padding:7px 12px;font-size:13px;font-weight:500;line-height:1.5;position:relative}.YwDRtq_tab:hover{color:var(--dsw-alias-label-primary)}.YwDRtq_tab:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}.YwDRtq_tabActive{color:var(--dsw-alias-label-primary);font-weight:600}.YwDRtq_tabActive:after{content:\"\";background:var(--dsw-alias-brand-primary);border-radius:2px;height:2px;position:absolute;bottom:-1px;left:12px;right:12px}.YwDRtq_accountGrid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:12px;display:grid}@media (width<=520px){.YwDRtq_accountGrid{grid-template-columns:minmax(0,1fr)}}.YwDRtq_accountCard{border:.5px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-2);border-radius:14px;flex-direction:column;min-width:0;display:flex;overflow:hidden}.YwDRtq_accountCardHeader{border-bottom:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-3);align-items:center;gap:10px;padding:12px 14px;display:flex}.YwDRtq_accountCardActiveHeader{background:color-mix(in srgb, var(--dsw-alias-brand-primary) 6%, var(--dsw-alias-bg-layer-3))}.YwDRtq_accountAvatar{width:40px;height:40px;color:var(--dsw-alias-label-primary-foreground,#fff);background:var(--dsw-alias-brand-primary);border-radius:50%;flex:none;justify-content:center;align-items:center;font-size:15px;font-weight:600;display:flex}.YwDRtq_accountCardName{min-width:0;color:var(--dsw-alias-label-primary);text-overflow:ellipsis;white-space:nowrap;flex:1;font-size:14px;font-weight:600;line-height:1.4;overflow:hidden}.YwDRtq_accountCardChips{flex-wrap:wrap;gap:4px;margin-top:6px;display:flex}.YwDRtq_accountCardBody{flex-direction:column;gap:10px;padding:12px 14px;display:flex}.YwDRtq_accountCardCreditRow{align-items:baseline;gap:8px;display:flex}.YwDRtq_accountCardCreditTotal{font-variant-numeric:tabular-nums;letter-spacing:-.02em;color:var(--dsw-alias-label-primary);font-size:22px;font-weight:600;line-height:1}.YwDRtq_accountCardCreditMeta{color:var(--dsw-alias-label-secondary);font-size:12px}.YwDRtq_accountCardCreditUpdated{color:var(--dsw-alias-label-tertiary);white-space:nowrap;margin-left:auto;font-size:12px}.YwDRtq_accountCardSectionLabel{color:var(--dsw-alias-label-tertiary);font-size:11px;font-weight:500}.YwDRtq_accountCardResource{min-width:0}.YwDRtq_accountCardResourceRow{grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:8px;font-size:12px;display:grid}.YwDRtq_accountCardResourceRemain{background:var(--dsw-alias-bg-layer-3);font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary);border-radius:8px;padding:2px 8px;font-weight:500}.YwDRtq_accountCardResourceName{text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary);overflow:hidden}.YwDRtq_accountCardResourceExpiry{white-space:nowrap;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-tertiary)}.YwDRtq_accountCardResourceExpirySoon{color:var(--dsw-alias-state-warning-primary,#d97706)}.YwDRtq_accountCardResourceExpiryExpired{color:var(--dsw-alias-label-error)}.YwDRtq_accountCardViewAll{appearance:none;font:inherit;cursor:pointer;width:fit-content;color:var(--dsw-alias-brand-primary);text-align:left;background:0 0;border:0;padding:0;font-size:12px;font-weight:500}.YwDRtq_accountCardViewAll:hover{color:var(--dsw-alias-brand-primary-hover,var(--dsw-alias-brand-primary));text-decoration:underline}.YwDRtq_accountCardFooter{border-top:.5px solid var(--dsw-alias-border-l2);align-items:center;gap:8px;padding:8px 14px;display:flex}.YwDRtq_accountCardActivePill{color:var(--dsw-alias-brand-primary);background:color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent);border:.5px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 25%, transparent);border-radius:999px;align-items:center;gap:6px;padding:3px 10px;font-size:12px;font-weight:500;display:inline-flex}.YwDRtq_accountCardCheckInOk{color:var(--dsw-alias-state-success-primary,#22a06b);font-size:12px;font-weight:500}.YwDRtq_accountCardCheckInFail{color:var(--dsw-alias-label-error);font-size:12px}.YwDRtq_statsSummaryGrid{border:.5px solid var(--dsw-alias-border-l3);border-radius:14px;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:0;margin-top:12px;display:grid;overflow:hidden}.YwDRtq_statsMetric{text-align:center;flex-direction:column;justify-content:center;align-items:center;gap:4px;padding:14px 8px;display:flex}.YwDRtq_statsMetricLabel{color:var(--dsw-alias-label-secondary);align-items:center;gap:4px;font-size:12px;font-weight:500;display:inline-flex}.YwDRtq_statsMetricValue{font-variant-numeric:tabular-nums;letter-spacing:-.02em;color:var(--dsw-alias-label-primary);font-size:22px;font-weight:600;line-height:1.1}.YwDRtq_statsPanelCard{border:.5px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-2);border-radius:14px;margin-top:12px;padding:12px 14px}.YwDRtq_statsPanelHeader{flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;display:flex}.YwDRtq_statsPanelTitle{color:var(--dsw-alias-label-primary);font-size:13px;font-weight:600}.YwDRtq_statsRangeTabs{background:var(--dsw-alias-bg-layer-3);border-radius:8px;gap:2px;padding:2px;display:inline-flex}.YwDRtq_statsRangeTab{appearance:none;font:inherit;cursor:pointer;color:var(--dsw-alias-label-secondary);background:0 0;border:0;border-radius:6px;padding:4px 8px;font-size:12px}.YwDRtq_statsRangeTab:hover{color:var(--dsw-alias-label-primary)}.YwDRtq_statsRangeTabActive{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-weight:500;box-shadow:0 1px 2px #00000014}.YwDRtq_statsModelRows{flex-direction:column;gap:10px;margin-top:8px;display:flex}.YwDRtq_statsModelRow{min-width:0}.YwDRtq_statsModelRowHead{justify-content:space-between;align-items:center;gap:8px;font-size:12px;display:flex}.YwDRtq_statsModelRowName{text-overflow:ellipsis;white-space:nowrap;min-width:0;color:var(--dsw-alias-label-primary);font-weight:500;overflow:hidden}.YwDRtq_statsModelRowMeta{white-space:nowrap;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}.YwDRtq_statsModelRowMeta strong{color:var(--dsw-alias-label-primary);font-weight:600}.YwDRtq_statsDetailTabs{background:var(--dsw-alias-bg-layer-3);border-radius:8px;gap:2px;width:fit-content;margin-top:8px;padding:2px;display:flex}.YwDRtq_statsDetailTab{appearance:none;font:inherit;cursor:pointer;color:var(--dsw-alias-label-secondary);background:0 0;border:0;border-radius:6px;padding:4px 10px;font-size:12px}.YwDRtq_statsDetailTab:hover{color:var(--dsw-alias-label-primary)}.YwDRtq_statsDetailTabActive{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-weight:500;box-shadow:0 1px 2px #00000014}.YwDRtq_statsTableWrap{margin-top:8px;overflow-x:auto}.YwDRtq_statsTable{border-collapse:collapse;width:100%;font-size:12px}.YwDRtq_statsTable th{text-align:left;color:var(--dsw-alias-label-secondary);border-bottom:.5px solid var(--dsw-alias-border-l2);white-space:nowrap;padding:6px 8px;font-weight:500}.YwDRtq_statsTable td{border-bottom:.5px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);vertical-align:top;padding:6px 8px}.YwDRtq_statsTable td:first-child,.YwDRtq_statsTable th:first-child{padding-left:0}.YwDRtq_statsTable tr:last-child td{border-bottom:0}.YwDRtq_statsAlert{color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-3);border:.5px solid var(--dsw-alias-border-l2);border-radius:10px;align-items:flex-start;gap:8px;margin-top:12px;padding:10px 12px;font-size:12px;line-height:1.5;display:flex}.YwDRtq_statsAlertWarning{color:var(--dsw-alias-state-warning-primary,#b45309);background:color-mix(in srgb, var(--dsw-alias-state-warning-primary,#b45309) 8%, transparent);border-color:color-mix(in srgb, var(--dsw-alias-state-warning-primary,#b45309) 25%, transparent)}.YwDRtq_statsAlertError{color:var(--dsw-alias-label-error);background:color-mix(in srgb, var(--dsw-alias-label-error) 8%, transparent);border-color:color-mix(in srgb, var(--dsw-alias-label-error) 25%, transparent)}.YwDRtq_statsFilterButton{appearance:none;border:.5px solid var(--dsw-alias-border-l2);font:inherit;cursor:pointer;color:var(--dsw-alias-label-secondary);background:0 0;border-radius:8px;align-items:center;gap:6px;max-width:200px;padding:4px 10px;font-size:12px;line-height:1.5;display:inline-flex}.YwDRtq_statsFilterButton:hover{color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-label-dimmed)}.YwDRtq_statsFilterMenu{z-index:60;min-width:180px;max-height:280px;color:var(--dsw-alias-label-secondary);background:var(--dsw-specific-menu,var(--dsw-alias-bg-layer-1,#fff));box-shadow:var(--dsw-elevation-prominent,0 8px 24px #00000029), 0 0 0 1px var(--dsw-alias-border-l1,#0000000f);border-radius:10px;padding:4px;font-size:12px;line-height:20px;position:absolute;top:calc(100% + 4px);right:0;overflow-y:auto}.YwDRtq_statsFilterItem{appearance:none;font:inherit;cursor:pointer;width:100%;color:var(--dsw-alias-label-secondary);text-align:left;background:0 0;border:0;border-radius:6px;align-items:center;gap:8px;padding:5px 8px;font-size:12px;display:flex}.YwDRtq_statsFilterItem:hover{background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary)}.YwDRtq_statsFilterCheck{color:var(--dsw-alias-brand-primary);flex:none;font-weight:600}.YwDRtq_statsChartLegend{color:var(--dsw-alias-label-secondary);flex-wrap:wrap;justify-content:center;gap:12px;margin-top:10px;font-size:12px;display:flex}.YwDRtq_statsChartLegendItem{align-items:center;gap:5px;display:inline-flex}.YwDRtq_statsChartLegendSwatch{border-radius:2px;width:8px;height:8px}.YwDRtq_statsChartTooltip{z-index:40;min-width:170px;max-width:260px;color:var(--dsw-alias-label-secondary);background:var(--dsw-specific-menu,var(--dsw-alias-bg-layer-1,#fff));box-shadow:var(--dsw-elevation-prominent,0 8px 24px #0000002e), 0 0 0 1px var(--dsw-alias-border-l1,#0000000f);pointer-events:none;border-radius:10px;padding:8px 10px;font-size:12px;line-height:18px;position:absolute;top:6px;left:8px}.YwDRtq_statsChartTooltipTitle{color:var(--dsw-alias-label-primary);margin-bottom:4px;font-size:12px;font-weight:600}.YwDRtq_statsChartTooltipTotal{color:var(--dsw-alias-label-tertiary);margin-bottom:6px;font-size:11px}.YwDRtq_statsChartTooltipRow{align-items:center;gap:6px;min-width:0;display:flex}.YwDRtq_statsChartTooltipName{text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0;overflow:hidden}.YwDRtq_statsChartTooltipValue{font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary);flex:none;font-weight:500}.YwDRtq_panel{box-sizing:border-box;flex-direction:column;height:100%;padding:16px 24px 32px;display:flex;overflow:hidden}.YwDRtq_panelScroll{flex:auto;min-height:0}.YwDRtq_panelMasthead{border-bottom:1px solid var(--dsw-alias-divider);align-items:center;gap:12px;margin-bottom:4px;padding-bottom:12px;display:flex}.YwDRtq_panelBack{appearance:none;font:inherit;color:var(--dsw-alias-label-secondary);cursor:pointer;background:0 0;border:0;border-radius:8px;flex:none;align-items:center;gap:4px;margin-left:-4px;padding:4px 8px 4px 4px;display:inline-flex}.YwDRtq_panelBack:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-secondary)}.YwDRtq_panelBack:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}.YwDRtq_panelTitle{color:var(--dsw-alias-label-primary);text-overflow:ellipsis;white-space:nowrap;min-width:0;margin:0;font-size:1rem;font-weight:600;overflow:hidden}.YwDRtq_entriesLoading{color:var(--dsw-alias-label-secondary,#666);padding:16px 20px;font-size:13px}.YwDRtq_entriesIntro{color:var(--dsw-alias-label-secondary,#666);margin:0;font-size:13px;line-height:1.6}.YwDRtq_entriesList{flex-direction:column;gap:2px;margin:0;padding:0;list-style:none;display:flex}.YwDRtq_entriesRow{margin:0;padding:0}.YwDRtq_entriesLabel{cursor:pointer;border-radius:8px;align-items:flex-start;gap:10px;padding:10px 12px;display:flex}.YwDRtq_entriesLabel:hover{background:var(--dsw-alias-bg-l2,#00000008)}.YwDRtq_entriesCheckbox{cursor:pointer;flex:none;width:16px;height:16px;margin-top:2px}.YwDRtq_entriesText{flex-direction:column;gap:2px;min-width:0;display:flex}.YwDRtq_entriesTitle{color:var(--dsw-alias-label-primary,#111);font-size:13px;line-height:1.5}.YwDRtq_entriesHint{color:var(--dsw-alias-label-secondary,#666);font-size:12px;line-height:1.5}.YwDRtq_entriesError{color:var(--dsw-alias-label-error,#c62828);margin:0;font-size:12px;line-height:1.5}.YwDRtq_entriesSaved{color:var(--dsw-alias-state-success-primary,#2e7d32);margin:0;font-size:12px;line-height:1.5}.YwDRtq_entriesLocked{color:var(--dsw-alias-label-secondary,#666);background:var(--dsw-alias-bg-l2,#0000000f);vertical-align:1px;border-radius:4px;margin-left:6px;padding:0 6px;font-size:11px;line-height:16px}.YwDRtq_contextInput{width:88px;font:inherit;text-align:right;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-l1,#00000008);border:1px solid var(--dsw-alias-line-1,#0000001f);border-radius:6px;flex:none;padding:3px 6px;font-size:12px;line-height:18px}.YwDRtq_contextInput:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}.YwDRtq_contextInput:disabled{opacity:.5}.YwDRtq_contextField{color:var(--dsw-alias-label-tertiary);flex-wrap:wrap;align-items:center;gap:6px;margin-left:22px;font-size:12px;line-height:18px;display:flex}.YwDRtq_contextFieldLabel{flex:none}.YwDRtq_contextInputTile{width:76px;padding:1px 6px}.YwDRtq_contextFieldSaved{color:var(--dsw-alias-label-secondary)}.YwDRtq_staleNote{color:var(--dsw-alias-label-error);font-size:12px;line-height:18px}.YwDRtq_contextFieldFixed{color:var(--dsw-alias-label-secondary)}.YwDRtq_dockSegmentGrid{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 16px;margin-top:8px;display:grid}.YwDRtq_autoCheckIn{margin-top:18px}.YwDRtq_autoCheckInRow{flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px 16px;margin-top:8px;display:flex}.YwDRtq_autoCheckInToggle{cursor:pointer;align-items:center;gap:8px;font-size:13px;line-height:18px;display:inline-flex}.YwDRtq_autoCheckInCheckbox{accent-color:var(--dsw-alias-brand-primary);flex:none}.YwDRtq_autoCheckInTime{font:inherit;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-line-1);border-radius:6px;padding:2px 6px;font-size:13px;line-height:18px}.YwDRtq_autoCheckInTime:disabled{opacity:.5}.YwDRtq_autoCheckInHint{color:var(--dsw-alias-label-tertiary);margin:6px 0 0;font-size:12px;line-height:18px}.YwDRtq_autoCheckInSaved{color:var(--dsw-alias-label-secondary);margin-left:8px;font-size:12px;line-height:18px}.YwDRtq_contextFieldError{color:var(--dsw-alias-label-error);cursor:help}.YwDRtq_contextReset{appearance:none;font:inherit;color:var(--dsw-alias-label-tertiary);cursor:pointer;background:0 0;border:0;border-radius:4px;padding:0 2px;font-size:13px;line-height:18px}.YwDRtq_contextReset:hover{color:var(--dsw-alias-label-primary)}.YwDRtq_skeletonMetric{border:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);border-radius:8px;flex-direction:column;gap:8px;padding:10px 12px;display:flex}.YwDRtq_skeletonLine,.YwDRtq_skeletonChart,.YwDRtq_skeletonRow{background:var(--dsw-alias-bg-layer-3);border-radius:6px;animation:1.4s ease-in-out infinite YwDRtq_skeletonPulse}.YwDRtq_skeletonLine{height:10px}.YwDRtq_skeletonLineShort{width:44%}.YwDRtq_skeletonTitle{width:132px;height:12px}.YwDRtq_skeletonChart{height:150px;margin-top:10px}.YwDRtq_skeletonRow{height:12px;margin-top:10px}@keyframes YwDRtq_skeletonPulse{0%,to{opacity:.45}50%{opacity:.8}}";
		const tagId = "dsh-codebuddy-cli/CodeBuddyPluginCard.module.css";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId) + "]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "dsh-codebuddy-cli";
			tag.dataset.pluginCss = tagId;
			tag.textContent = css;
			document.head.appendChild(tag);
		}
		var CodeBuddyPluginCard_module_css_default = {
			"accountAvatar": "YwDRtq_accountAvatar",
			"accountCard": "YwDRtq_accountCard",
			"accountCardActiveHeader": "YwDRtq_accountCardActiveHeader",
			"accountCardActivePill": "YwDRtq_accountCardActivePill",
			"accountCardBody": "YwDRtq_accountCardBody",
			"accountCardCheckInFail": "YwDRtq_accountCardCheckInFail",
			"accountCardCheckInOk": "YwDRtq_accountCardCheckInOk",
			"accountCardChips": "YwDRtq_accountCardChips",
			"accountCardCreditMeta": "YwDRtq_accountCardCreditMeta",
			"accountCardCreditRow": "YwDRtq_accountCardCreditRow",
			"accountCardCreditTotal": "YwDRtq_accountCardCreditTotal",
			"accountCardCreditUpdated": "YwDRtq_accountCardCreditUpdated",
			"accountCardFooter": "YwDRtq_accountCardFooter",
			"accountCardHeader": "YwDRtq_accountCardHeader",
			"accountCardName": "YwDRtq_accountCardName",
			"accountCardResource": "YwDRtq_accountCardResource",
			"accountCardResourceExpiry": "YwDRtq_accountCardResourceExpiry",
			"accountCardResourceExpiryExpired": "YwDRtq_accountCardResourceExpiryExpired",
			"accountCardResourceExpirySoon": "YwDRtq_accountCardResourceExpirySoon",
			"accountCardResourceName": "YwDRtq_accountCardResourceName",
			"accountCardResourceRemain": "YwDRtq_accountCardResourceRemain",
			"accountCardResourceRow": "YwDRtq_accountCardResourceRow",
			"accountCardSectionLabel": "YwDRtq_accountCardSectionLabel",
			"accountCardViewAll": "YwDRtq_accountCardViewAll",
			"accountGrid": "YwDRtq_accountGrid",
			"autoCheckIn": "YwDRtq_autoCheckIn",
			"autoCheckInCheckbox": "YwDRtq_autoCheckInCheckbox",
			"autoCheckInHint": "YwDRtq_autoCheckInHint",
			"autoCheckInRow": "YwDRtq_autoCheckInRow",
			"autoCheckInSaved": "YwDRtq_autoCheckInSaved",
			"autoCheckInTime": "YwDRtq_autoCheckInTime",
			"autoCheckInToggle": "YwDRtq_autoCheckInToggle",
			"badge": "YwDRtq_badge",
			"body": "YwDRtq_body",
			"bodyActions": "YwDRtq_bodyActions",
			"bodyBlock": "YwDRtq_bodyBlock",
			"bodyError": "YwDRtq_bodyError",
			"bodyRow": "YwDRtq_bodyRow",
			"bodyText": "YwDRtq_bodyText",
			"card": "YwDRtq_card",
			"cardOpen": "YwDRtq_cardOpen",
			"chevron": "YwDRtq_chevron",
			"chevronOpen": "YwDRtq_chevronOpen",
			"choiceActions": "YwDRtq_choiceActions",
			"choiceBox": "YwDRtq_choiceBox",
			"choiceHead": "YwDRtq_choiceHead",
			"choiceMeta": "YwDRtq_choiceMeta",
			"choiceName": "YwDRtq_choiceName",
			"choiceRow": "YwDRtq_choiceRow",
			"choiceRowDisabled": "YwDRtq_choiceRowDisabled",
			"choiceSaved": "YwDRtq_choiceSaved",
			"contextField": "YwDRtq_contextField",
			"contextFieldError": "YwDRtq_contextFieldError",
			"contextFieldFixed": "YwDRtq_contextFieldFixed",
			"contextFieldLabel": "YwDRtq_contextFieldLabel",
			"contextFieldSaved": "YwDRtq_contextFieldSaved",
			"contextInput": "YwDRtq_contextInput",
			"contextInputTile": "YwDRtq_contextInputTile",
			"contextReset": "YwDRtq_contextReset",
			"description": "YwDRtq_description",
			"dockSegmentGrid": "YwDRtq_dockSegmentGrid",
			"entriesCheckbox": "YwDRtq_entriesCheckbox",
			"entriesError": "YwDRtq_entriesError",
			"entriesHint": "YwDRtq_entriesHint",
			"entriesIntro": "YwDRtq_entriesIntro",
			"entriesLabel": "YwDRtq_entriesLabel",
			"entriesList": "YwDRtq_entriesList",
			"entriesLoading": "YwDRtq_entriesLoading",
			"entriesLocked": "YwDRtq_entriesLocked",
			"entriesRow": "YwDRtq_entriesRow",
			"entriesSaved": "YwDRtq_entriesSaved",
			"entriesText": "YwDRtq_entriesText",
			"entriesTitle": "YwDRtq_entriesTitle",
			"fab": "YwDRtq_fab",
			"fabAction": "YwDRtq_fabAction",
			"fabActions": "YwDRtq_fabActions",
			"fabNote": "YwDRtq_fabNote",
			"fabRow": "YwDRtq_fabRow",
			"fabSlot": "YwDRtq_fabSlot",
			"headText": "YwDRtq_headText",
			"header": "YwDRtq_header",
			"modelGrid": "YwDRtq_modelGrid",
			"name": "YwDRtq_name",
			"panel": "YwDRtq_panel",
			"panelBack": "YwDRtq_panelBack",
			"panelMasthead": "YwDRtq_panelMasthead",
			"panelScroll": "YwDRtq_panelScroll",
			"panelTitle": "YwDRtq_panelTitle",
			"panels": "YwDRtq_panels",
			"progressFill": "YwDRtq_progressFill",
			"progressTrack": "YwDRtq_progressTrack",
			"quotaLabel": "YwDRtq_quotaLabel",
			"quotaList": "YwDRtq_quotaList",
			"refresh": "YwDRtq_refresh",
			"scrollBody": "YwDRtq_scrollBody",
			"scrollHost": "YwDRtq_scrollHost",
			"scrollOverlay": "YwDRtq_scrollOverlay",
			"scrollThumb": "YwDRtq_scrollThumb",
			"sectionCaption": "YwDRtq_sectionCaption",
			"sectionTitle": "YwDRtq_sectionTitle",
			"settingsSection": "YwDRtq_settingsSection",
			"settingsStack": "YwDRtq_settingsStack",
			"skeletonChart": "YwDRtq_skeletonChart",
			"skeletonLine": "YwDRtq_skeletonLine",
			"skeletonLineShort": "YwDRtq_skeletonLineShort",
			"skeletonMetric": "YwDRtq_skeletonMetric",
			"skeletonPulse": "YwDRtq_skeletonPulse",
			"skeletonRow": "YwDRtq_skeletonRow",
			"skeletonTitle": "YwDRtq_skeletonTitle",
			"staleNote": "YwDRtq_staleNote",
			"statsAlert": "YwDRtq_statsAlert",
			"statsAlertError": "YwDRtq_statsAlertError",
			"statsAlertWarning": "YwDRtq_statsAlertWarning",
			"statsChartLegend": "YwDRtq_statsChartLegend",
			"statsChartLegendItem": "YwDRtq_statsChartLegendItem",
			"statsChartLegendSwatch": "YwDRtq_statsChartLegendSwatch",
			"statsChartTooltip": "YwDRtq_statsChartTooltip",
			"statsChartTooltipName": "YwDRtq_statsChartTooltipName",
			"statsChartTooltipRow": "YwDRtq_statsChartTooltipRow",
			"statsChartTooltipTitle": "YwDRtq_statsChartTooltipTitle",
			"statsChartTooltipTotal": "YwDRtq_statsChartTooltipTotal",
			"statsChartTooltipValue": "YwDRtq_statsChartTooltipValue",
			"statsDetailTab": "YwDRtq_statsDetailTab",
			"statsDetailTabActive": "YwDRtq_statsDetailTabActive",
			"statsDetailTabs": "YwDRtq_statsDetailTabs",
			"statsFilterButton": "YwDRtq_statsFilterButton",
			"statsFilterCheck": "YwDRtq_statsFilterCheck",
			"statsFilterItem": "YwDRtq_statsFilterItem",
			"statsFilterMenu": "YwDRtq_statsFilterMenu",
			"statsMetric": "YwDRtq_statsMetric",
			"statsMetricLabel": "YwDRtq_statsMetricLabel",
			"statsMetricValue": "YwDRtq_statsMetricValue",
			"statsModelRow": "YwDRtq_statsModelRow",
			"statsModelRowHead": "YwDRtq_statsModelRowHead",
			"statsModelRowMeta": "YwDRtq_statsModelRowMeta",
			"statsModelRowName": "YwDRtq_statsModelRowName",
			"statsModelRows": "YwDRtq_statsModelRows",
			"statsPanelCard": "YwDRtq_statsPanelCard",
			"statsPanelHeader": "YwDRtq_statsPanelHeader",
			"statsPanelTitle": "YwDRtq_statsPanelTitle",
			"statsRangeTab": "YwDRtq_statsRangeTab",
			"statsRangeTabActive": "YwDRtq_statsRangeTabActive",
			"statsRangeTabs": "YwDRtq_statsRangeTabs",
			"statsSummaryGrid": "YwDRtq_statsSummaryGrid",
			"statsTable": "YwDRtq_statsTable",
			"statsTableWrap": "YwDRtq_statsTableWrap",
			"statusDot": "YwDRtq_statusDot",
			"statusDotError": "YwDRtq_statusDotError",
			"statusDotSignedIn": "YwDRtq_statusDotSignedIn",
			"statusDotSignedOut": "YwDRtq_statusDotSignedOut",
			"statusLine": "YwDRtq_statusLine",
			"stickyHead": "YwDRtq_stickyHead",
			"tab": "YwDRtq_tab",
			"tabActive": "YwDRtq_tabActive",
			"tabBar": "YwDRtq_tabBar"
		};
		//#endregion
		//#region src/client/OverlayScroll.tsx
		/**
		* A scroll viewport whose scrollbar floats above the content.
		*
		* The host settings shell draws its own scroll container, and a native
		* scrollbar there consumes layout width: it appears only on tall tabs, so the
		* right-aligned header controls shift sideways when the tab changes. This
		* component hides the native bar and paints a thin thumb over the content,
		* which is both narrower and stable across tabs.
		*
		* The wrapper owns the bounds (`max-height`/`flex` from the caller's class);
		* the inner body scrolls and reports a proportional thumb position via a
		* passive scroll listener plus a ResizeObserver for content changes.
		*/
		function OverlayScroll({ className, children }) {
			const bodyRef = (0, react.useRef)(null);
			const [thumb, setThumb] = (0, react.useState)(void 0);
			(0, react.useEffect)(() => {
				const body = bodyRef.current;
				if (body === null) return;
				const update = () => {
					const track = body.clientHeight;
					const content = body.scrollHeight;
					if (track <= 0 || content <= track + 1) {
						setThumb(void 0);
						return;
					}
					const height = Math.max(20, Math.round(track * track / content));
					const top = Math.round((track - height) * body.scrollTop / (content - track));
					setThumb({
						top,
						height
					});
				};
				update();
				body.addEventListener("scroll", update, { passive: true });
				const observer = new ResizeObserver(update);
				observer.observe(body);
				return () => {
					body.removeEventListener("scroll", update);
					observer.disconnect();
				};
			}, []);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: className === void 0 ? CodeBuddyPluginCard_module_css_default.scrollHost : `${CodeBuddyPluginCard_module_css_default.scrollHost} ${className}`,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					ref: bodyRef,
					className: CodeBuddyPluginCard_module_css_default.scrollBody,
					children
				}), thumb === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: CodeBuddyPluginCard_module_css_default.scrollOverlay,
					"aria-hidden": "true",
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: CodeBuddyPluginCard_module_css_default.scrollThumb,
						style: {
							height: thumb.height,
							transform: `translateY(${thumb.top}px)`
						}
					})
				})]
			});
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
		* Plugin-owned write endpoint for one model's local context cap.
		*
		* The cap is a *narrowing* of the length CodeBuddy declares, never a widening:
		* the upstream route cannot be asked for more than it accepts, so the only
		* honest edit is a smaller number, and it reaches the Harness solely as the
		* model's `contextWindow` — i.e. the number its compaction thresholds derive
		* from. It changes nothing about what CodeBuddy itself accepts, which is why the
		* card labels it "only affects the local compaction decision". Same
		* loopback/Origin/JSON gates as the other write routes.
		*/
		const CODEBUDDY_CONTEXT_WINDOW_PATH = "/plugins/dsh-codebuddy-cli/context-window";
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
		/**
		* The provider id this plugin registers in the Harness LLM seam.
		*
		* Shared with the browser half so the composer dock can match the session's
		* `modelSelection` projection against this provider before reading a rate;
		* the host-side spelling lives in `adapter.ts` (`CODEBUDDY_PROVIDER`) and a
		* test asserts the two stay in sync.
		*/
		const CODEBUDDY_PROVIDER_ID = "codebuddy-cli";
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
		* Whether the session's current selection belongs to this plugin's provider.
		*
		* The dock itself is *not* gated on this (the line stays mounted for every
		* provider so the composer never loses a row); this only decides whether the
		* CodeBuddy-specific work happens: fetching/polling the plugin's status route
		* and resolving a credits multiplier. False while the projection is missing or
		* carries no selection at all.
		*/
		function isCodeBuddySelection(selection) {
			return currentModelSelection(selection)?.provider === CODEBUDDY_PROVIDER_ID;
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
			const rate = catalog?.rates[current.model];
			if (rate === void 0) return null;
			return {
				rate,
				name: catalog?.names[current.model]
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
			if (load.phase === "idle" || load.phase === "loading") return {
				kind: "copy",
				key: "creditLoading"
			};
			if (load.phase === "ok" && load.value.status !== "signed-in") return {
				kind: "copy",
				key: "creditSignedOut"
			};
			return {
				kind: "copy",
				key: "creditUnavailable"
			};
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
			const status = load.phase === "ok" ? load.value : void 0;
			const credits = codeBuddy && status?.status === "signed-in" ? buildCreditLine(status.credits) : null;
			const rate = codeBuddy ? currentCodeBuddyRate(selection, status?.catalog) : null;
			const on = (name) => enabled.includes(name);
			const segments = [];
			if (codeBuddy && on("credit")) segments.push(creditSegment(load, credits));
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
				params: { provider: codeBuddy ? CODEBUDDY_PROVIDER_LABEL : current.provider }
			});
			if (on("model")) segments.push({
				kind: "copy",
				key: "dockModel",
				params: { model: (codeBuddy ? status?.catalog?.names[current.model] : void 0) ?? current.model }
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
		/** Avatar color tones (deterministic from the display name). */
		const AVATAR_TONES = [
			"rgba(16, 185, 129, 0.14)",
			"rgba(139, 92, 246, 0.14)",
			"rgba(14, 165, 233, 0.14)",
			"rgba(245, 158, 11, 0.14)",
			"rgba(244, 63, 94, 0.14)",
			"rgba(13, 148, 136, 0.14)"
		];
		function avatarTone(name) {
			let hash = 0;
			for (let i = 0; i < name.length; i += 1) hash = hash * 31 + name.charCodeAt(i) >>> 0;
			return AVATAR_TONES[hash % AVATAR_TONES.length];
		}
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
							...resource.expiringSoon || resource.expired ? { background: "var(--dsw-alias-state-warning-primary, #d97706)" } : {}
						}
					})
				})]
			});
		}
		/** Small status chip (badge). */
		function Chip({ tone, children }) {
			const style = {
				display: "inline-flex",
				alignItems: "center",
				gap: 3,
				padding: "1px 8px",
				borderRadius: 999,
				fontSize: 11,
				lineHeight: "17px",
				fontWeight: 500,
				whiteSpace: "nowrap"
			};
			if (tone === "success") {
				style.background = "color-mix(in srgb, var(--dsw-alias-state-success-primary, #22a06b) 12%, transparent)";
				style.color = "var(--dsw-alias-state-success-primary, #22a06b)";
			} else if (tone === "warning") {
				style.background = "color-mix(in srgb, var(--dsw-alias-state-warning-primary, #d97706) 12%, transparent)";
				style.color = "var(--dsw-alias-state-warning-primary, #d97706)";
			} else if (tone === "danger") {
				style.background = "color-mix(in srgb, var(--dsw-alias-label-error) 12%, transparent)";
				style.color = "var(--dsw-alias-label-error)";
			} else {
				style.background = "var(--dsw-alias-bg-layer-3)";
				style.color = "var(--dsw-alias-label-secondary)";
			}
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				style,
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
			const name = account.nickname ?? account.uid ?? t("accountCardUnnamed");
			const expired = account.expiresAtMs > 0 && account.expiresAtMs < Date.now();
			const resources = usableResources(account.credits);
			const visible = resources.slice(0, 2);
			const all = resources;
			const avatarStyle = {
				background: avatarTone(name),
				color: "var(--dsw-alias-label-primary)"
			};
			(0, react.useEffect)(() => {
				mounted.current = true;
				return () => {
					mounted.current = false;
				};
			}, []);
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
								style: avatarStyle,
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
									children: [account.checkedInToday === true ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Chip, {
										tone: "success",
										children: t("accountCardCheckedIn")
									}) : account.checkedInToday === false ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Chip, {
										tone: "neutral",
										children: t("accountCardNotCheckedIn")
									}) : null, expired ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Chip, {
										tone: "danger",
										children: t("accountCardTokenExpired")
									}) : null]
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								style: {
									position: "relative",
									flex: "none"
								},
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: CodeBuddyPluginCard_module_css_default.refresh,
									"aria-label": t("accountCardMore"),
									title: t("accountCardMore"),
									onClick: () => {
										setMenuOpen(!menuOpen);
									},
									style: { padding: "4px 8px" },
									children: "⋯"
								}), menuOpen ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									style: {
										position: "absolute",
										right: 0,
										top: "calc(100% + 4px)",
										zIndex: 50,
										minWidth: 150,
										padding: 4,
										borderRadius: 10,
										background: "var(--dsw-specific-menu, var(--dsw-alias-bg-layer-1, #fff))",
										boxShadow: "var(--dsw-elevation-prominent, 0 8px 24px rgba(0,0,0,0.16)), 0 0 0 1px var(--dsw-alias-border-l1, rgba(0,0,0,0.06))",
										fontSize: 12,
										lineHeight: "20px",
										color: "var(--dsw-alias-label-secondary)"
									},
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
											type: "button",
											disabled: busy,
											onClick: () => {
												setMenuOpen(false);
												run(CODEBUDDY_SWITCH_ACCOUNT_PATH, { id: account.id });
											},
											style: { ...menuItemStyle },
											children: t("accountCardSetActive")
										}),
										account.checkedInToday !== true ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
											type: "button",
											disabled: busy,
											onClick: () => {
												setMenuOpen(false);
												runCheckIn();
											},
											style: { ...menuItemStyle },
											children: t("accountCardCheckIn")
										}) : null,
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
											type: "button",
											disabled: busy,
											onClick: () => {
												setMenuOpen(false);
												if (window.confirm(t("accountConfirmDelete"))) run(CODEBUDDY_DELETE_ACCOUNT_PATH, { id: account.id });
											},
											style: {
												...menuItemStyle,
												color: "var(--dsw-alias-label-error)"
											},
											children: t("accountCardDelete")
										}),
										menuError !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
											style: {
												padding: "4px 8px",
												color: "var(--dsw-alias-label-error)"
											},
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
								color: "var(--dsw-alias-label-error)"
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
								className: CodeBuddyPluginCard_module_css_default.refresh,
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
							className: CodeBuddyPluginCard_module_css_default.refresh,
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
									className: CodeBuddyPluginCard_module_css_default.choiceSave,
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
		const menuItemStyle = {
			appearance: "none",
			border: 0,
			background: "none",
			font: "inherit",
			cursor: "pointer",
			display: "flex",
			alignItems: "center",
			gap: 6,
			width: "100%",
			padding: "5px 8px",
			borderRadius: 6,
			fontSize: 12,
			color: "var(--dsw-alias-label-secondary)",
			textAlign: "left"
		};
		const dialogBackdropStyle = {
			position: "fixed",
			inset: 0,
			zIndex: 1e3,
			background: "rgba(0,0,0,0.4)",
			display: "flex",
			alignItems: "center",
			justifyContent: "center",
			padding: 24
		};
		const dialogStyle = {
			boxSizing: "border-box",
			width: "min(440px, 100%)",
			padding: 18,
			borderRadius: 14,
			background: "var(--dsw-specific-menu, var(--dsw-alias-bg-layer-1, #fff))",
			boxShadow: "var(--dsw-elevation-prominent, 0 8px 24px rgba(0,0,0,0.16))",
			fontSize: 12,
			lineHeight: "20px",
			color: "var(--dsw-alias-label-secondary)"
		};
		/** Format an epoch-ms time as `HH:MM`. */
		function formatTime(ms) {
			const date = new Date(ms);
			if (Number.isNaN(date.getTime())) return "—";
			return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
		}
		/** The account grid: a "sign in" button plus one card per stored account. */
		function AccountCards({ accounts, onChanged, footer, t }) {
			const [loginState, setLoginState] = (0, react.useState)({ phase: "idle" });
			const [importOpen, setImportOpen] = (0, react.useState)(false);
			const [importState, setImportState] = (0, react.useState)({ phase: "idle" });
			const [importRefresh, setImportRefresh] = (0, react.useState)("");
			const [importAccess, setImportAccess] = (0, react.useState)("");
			const [importDomain, setImportDomain] = (0, react.useState)("cn");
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
						body: "{}"
					});
					const body = await response.json().catch(() => void 0);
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
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [
				loginState.phase === "polling" ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
					className: CodeBuddyPluginCard_module_css_default.bodyText,
					style: { marginTop: 6 },
					children: [
						t("accountLoginPolling"),
						" ",
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: CodeBuddyPluginCard_module_css_default.refresh,
							style: { padding: "2px 8px" },
							onClick: () => {
								window.open(loginState.authUrl, "_blank", "noopener");
							},
							children: t("accountLoginOpen")
						})
					]
				}) : null,
				loginState.phase === "done" && loginState.error !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: CodeBuddyPluginCard_module_css_default.bodyError,
					style: { marginTop: 6 },
					children: loginState.error
				}) : null,
				accounts.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					style: {
						marginTop: 12,
						padding: "20px 12px",
						textAlign: "center",
						borderRadius: 12,
						border: "0.5px dashed var(--dsw-alias-border-l3)",
						fontSize: 13,
						color: "var(--dsw-alias-label-tertiary)"
					},
					children: t("accountCardNoAccounts")
				}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: CodeBuddyPluginCard_module_css_default.accountGrid,
					children: accounts.map((account) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(AccountCard, {
						account,
						onChanged,
						t
					}, account.id))
				}),
				importOpen ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: CodeBuddyPluginCard_module_css_default.bodyBlock,
					style: {
						marginTop: 12,
						padding: 12,
						borderRadius: 12,
						border: "0.5px solid var(--dsw-alias-border-l3)"
					},
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: CodeBuddyPluginCard_module_css_default.bodyText,
							style: { margin: 0 },
							children: t("accountImportHint")
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
							className: CodeBuddyPluginCard_module_css_default.accountCardSectionLabel,
							style: {
								display: "block",
								marginTop: 10
							},
							children: t("accountImportRefreshLabel")
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
							value: importRefresh,
							onChange: (event) => {
								setImportRefresh(event.target.value);
							},
							rows: 3,
							spellCheck: false,
							autoComplete: "off",
							disabled: importState.phase === "busy",
							style: {
								width: "100%",
								boxSizing: "border-box",
								marginTop: 4,
								padding: "6px 8px",
								borderRadius: 8,
								border: "0.5px solid var(--dsw-alias-border-l3)",
								background: "var(--dsw-alias-bg-base)",
								color: "var(--dsw-alias-label-primary)",
								fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
								fontSize: 12,
								resize: "vertical"
							}
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
							className: CodeBuddyPluginCard_module_css_default.accountCardSectionLabel,
							style: {
								display: "block",
								marginTop: 10
							},
							children: t("accountImportAccessLabel")
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
							value: importAccess,
							onChange: (event) => {
								setImportAccess(event.target.value);
							},
							rows: 3,
							spellCheck: false,
							autoComplete: "off",
							placeholder: t("accountImportAccessPlaceholder"),
							disabled: importState.phase === "busy",
							style: {
								width: "100%",
								boxSizing: "border-box",
								marginTop: 4,
								padding: "6px 8px",
								borderRadius: 8,
								border: "0.5px solid var(--dsw-alias-border-l3)",
								background: "var(--dsw-alias-bg-base)",
								color: "var(--dsw-alias-label-primary)",
								fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
								fontSize: 12,
								resize: "vertical"
							}
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
							className: CodeBuddyPluginCard_module_css_default.accountCardSectionLabel,
							style: {
								display: "block",
								marginTop: 10
							},
							children: t("accountImportDomainLabel")
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
							value: importDomain,
							onChange: (event) => {
								setImportDomain(event.target.value === "global" ? "global" : "cn");
							},
							disabled: importState.phase === "busy",
							style: {
								marginTop: 4,
								padding: "6px 8px",
								borderRadius: 8,
								border: "0.5px solid var(--dsw-alias-border-l3)",
								background: "var(--dsw-alias-bg-base)",
								color: "var(--dsw-alias-label-primary)",
								fontSize: 13
							},
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
								value: "cn",
								children: t("accountImportDomainCn")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
								value: "global",
								children: t("accountImportDomainGlobal")
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: {
								display: "flex",
								alignItems: "center",
								gap: 8,
								marginTop: 12,
								flexWrap: "wrap"
							},
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: CodeBuddyPluginCard_module_css_default.choiceSave,
								disabled: importState.phase === "busy",
								onClick: () => {
									submitImport();
								},
								children: importState.phase === "busy" ? t("accountImportSubmitting") : t("accountImportSubmit")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: CodeBuddyPluginCard_module_css_default.refresh,
								disabled: importState.phase === "busy",
								onClick: () => {
									setImportOpen(false);
									setImportState({ phase: "idle" });
								},
								children: t("accountImportCancel")
							})]
						}),
						importState.phase === "busy" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: CodeBuddyPluginCard_module_css_default.bodyText,
							style: { marginTop: 6 },
							children: t("accountImportWorking")
						}) : null,
						importState.phase === "done" && importState.error !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: CodeBuddyPluginCard_module_css_default.bodyError,
							style: { marginTop: 6 },
							children: importState.error
						}) : null,
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: CodeBuddyPluginCard_module_css_default.bodyText,
							style: {
								marginTop: 6,
								opacity: .75
							},
							children: t("accountImportStoredNote")
						})
					]
				}) : null,
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: CodeBuddyPluginCard_module_css_default.fabRow,
					style: { marginTop: 12 },
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
						className: CodeBuddyPluginCard_module_css_default.fabActions,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: CodeBuddyPluginCard_module_css_default.fabAction,
							onClick: () => {
								setImportOpen((open) => !open);
								setImportState({ phase: "idle" });
							},
							children: t("accountImportOpen")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: CodeBuddyPluginCard_module_css_default.fabAction,
							disabled: loginState.phase === "starting" || loginState.phase === "polling",
							onClick: () => {
								startLogin();
							},
							children: loginState.phase === "starting" ? t("accountLoginStarting") : loginState.phase === "polling" ? t("accountLoginPolling") : t("accountCardAdd")
						})]
					}), footer === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: CodeBuddyPluginCard_module_css_default.fabSlot,
						children: footer
					})]
				})
			] });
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
				className: CodeBuddyPluginCard_module_css_default.settingsSection,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
						className: CodeBuddyPluginCard_module_css_default.sectionTitle,
						children: t("entriesHeading")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: CodeBuddyPluginCard_module_css_default.sectionCaption,
						children: t("entriesIntro")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
						className: CodeBuddyPluginCard_module_css_default.entriesList,
						children: ROWS.map((row) => {
							const checked = state[row.key];
							return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("li", {
								className: CodeBuddyPluginCard_module_css_default.entriesRow,
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
									className: CodeBuddyPluginCard_module_css_default.entriesLabel,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										type: "checkbox",
										className: CodeBuddyPluginCard_module_css_default.entriesCheckbox,
										checked: row.locked === true ? true : checked,
										disabled: busy !== void 0 || row.locked === true,
										onChange: (event) => {
											toggle(row.key, event.currentTarget.checked);
										}
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
										className: CodeBuddyPluginCard_module_css_default.entriesText,
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
											className: CodeBuddyPluginCard_module_css_default.entriesTitle,
											children: [t(row.title), row.locked === true ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: CodeBuddyPluginCard_module_css_default.entriesLocked,
												children: t("entriesLocked")
											}) : null]
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: CodeBuddyPluginCard_module_css_default.entriesHint,
											children: t(row.hint)
										})]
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
					}) : null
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
			const active = accountFilter !== null && accounts.some((a) => a.accountId === accountFilter) ? accounts.find((a) => a.accountId === accountFilter) : void 0;
			const effective = active !== void 0 ? active.accountId : null;
			const label = active !== void 0 ? active.accountName ?? active.accountId : allowAll ? t("statsTrendAllAccounts") : accounts[0] !== void 0 ? accounts[0].accountName ?? accounts[0].accountId : t("statsTrendAllAccounts");
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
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
		/** Model color palette (theme tokens so dark mode stays readable). */
		const MODEL_COLORS = [
			"var(--stats-color-1, #10b981)",
			"var(--stats-color-2, #0d9488)",
			"var(--stats-color-3, #8b5cf6)",
			"var(--stats-color-4, #f59e0b)",
			"var(--stats-color-5, #f43f5e)",
			"var(--stats-color-6, #6366f1)",
			"var(--stats-color-7, #0ea5e9)",
			"var(--stats-color-8, #84cc16)"
		];
		const MAX_MODELS = 5;
		const OTHER_MODEL = "其他";
		/** Build stacked chart data: top models by consumption, the rest folded into「其他」. */
		function buildStackedChart(daily) {
			const totals = /* @__PURE__ */ new Map();
			for (const point of daily) for (const model of point.models ?? []) totals.set(model.model, (totals.get(model.model) ?? 0) + model.credit);
			const top = [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, MAX_MODELS).map(([model]) => model);
			const points = daily.map((point) => {
				const entry = {
					date: point.date,
					total: point.usage
				};
				for (const model of point.models ?? []) {
					const key = top.includes(model.model) ? model.model : OTHER_MODEL;
					entry[key] = (typeof entry[key] === "number" ? entry[key] : 0) + model.credit;
				}
				return entry;
			});
			const models = [...top];
			if (points.some((point) => point[OTHER_MODEL] !== void 0)) models.push(OTHER_MODEL);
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
			const barGap = 3;
			const barWidth = Math.min(28, Math.max(2, (width - points.length * barGap) / points.length));
			const gridLines = [
				.25,
				.5,
				.75,
				1
			];
			const bars = points.map((point, index) => {
				const x = index * (barWidth + barGap);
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
						fill: MODEL_COLORS[segment.mi % MODEL_COLORS.length] ?? MODEL_COLORS[0],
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
			const renderTooltip = () => {
				if (hovered === void 0) return null;
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: CodeBuddyPluginCard_module_css_default.statsChartTooltip,
					role: "status",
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
						"aria-label": "credit trend chart",
						children: [
							gridLines.map((fraction) => {
								const gy = chartBottom - fraction * 170;
								return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("line", {
									x1: 0,
									x2: width,
									y1: gy,
									y2: gy,
									stroke: "var(--dsw-alias-border-l2)",
									strokeWidth: 1,
									strokeDasharray: "3 3"
								}, fraction);
							}),
							bars,
							points.map((point, index) => {
								const x = index * (barWidth + barGap);
								const w = barWidth + barGap;
								return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
									x,
									y: 0,
									width: w,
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
		/** Last statistics document, kept for the session so opening the tab is instant. */
		let cachedStats;
		let pendingStats;
		function requestCreditStats(refresh) {
			return fetch(CODEBUDDY_CREDIT_STATS_PATH, {
				method: refresh ? "POST" : "GET",
				headers: refresh ? {
					"content-type": "application/json",
					accept: "application/json"
				} : { accept: "application/json" },
				credentials: "same-origin",
				...refresh ? { body: JSON.stringify({ refresh: true }) } : {}
			}).then(async (response) => {
				if (!response.ok) throw new Error(`HTTP ${response.status}`);
				return await response.json();
			});
		}
		/**
		* Warm the statistics cache as soon as the card knows it is signed in, so
		* the credit-statistics tab renders its content instead of a spinner.
		* Concurrent callers share one request; failures leave the cache cold.
		*/
		function prefetchCreditStats() {
			if (cachedStats !== void 0 || pendingStats !== void 0) return;
			pendingStats = requestCreditStats(false).then((value) => {
				cachedStats = value;
				return value;
			}).catch(() => void 0).finally(() => {
				pendingStats = void 0;
			});
		}
		/**
		* The credit-statistics panel. Fetches the aggregated document on mount,
		* exposes a manual refresh (POST refresh:true), and renders the summary,
		* trend chart, model breakdown and detail tabs — each with its own account
		* filter like the workbuddy-switch statistics page.
		*/
		function CreditStatsPanel({ accounts, onChanged, t }) {
			const [load, setLoad] = (0, react.useState)(cachedStats === void 0 ? { phase: "loading" } : {
				phase: "ok",
				value: cachedStats
			});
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
				if (cachedStats !== void 0 && !refresh) setLoad({
					phase: "ok",
					value: cachedStats
				});
				try {
					const value = await requestCreditStats(refresh);
					cachedStats = value;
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
			const status = load.phase === "ok" ? load.value : void 0;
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
			const stacked = buildStackedChart(trendPoints);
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
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					style: {
						display: "flex",
						alignItems: "center",
						justifyContent: "space-between",
						gap: 8,
						flexWrap: "wrap"
					},
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: CodeBuddyPluginCard_module_css_default.bodyText,
						style: { margin: 0 },
						children: t("statsHeading")
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: CodeBuddyPluginCard_module_css_default.choiceSave,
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
						className: CodeBuddyPluginCard_module_css_default.refresh,
						style: { padding: "2px 8px" },
						onClick: () => {
							fetchStats(true);
						},
						children: t("statsRetry")
					})]
				}) : null,
				load.phase === "loading" && status === void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					"aria-busy": "true",
					"aria-label": t("statsLoading"),
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: CodeBuddyPluginCard_module_css_default.statsSummaryGrid,
							children: [
								0,
								1,
								2,
								3
							].map((index) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: CodeBuddyPluginCard_module_css_default.skeletonMetric,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { className: cx$1(CodeBuddyPluginCard_module_css_default.skeletonLine, CodeBuddyPluginCard_module_css_default.skeletonLineShort) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { className: CodeBuddyPluginCard_module_css_default.skeletonLine })]
							}, index))
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: CodeBuddyPluginCard_module_css_default.statsPanelCard,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: CodeBuddyPluginCard_module_css_default.statsPanelHeader,
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { className: cx$1(CodeBuddyPluginCard_module_css_default.skeletonLine, CodeBuddyPluginCard_module_css_default.skeletonTitle) })
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { className: CodeBuddyPluginCard_module_css_default.skeletonChart })]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: CodeBuddyPluginCard_module_css_default.statsPanelCard,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: CodeBuddyPluginCard_module_css_default.statsPanelHeader,
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { className: cx$1(CodeBuddyPluginCard_module_css_default.skeletonLine, CodeBuddyPluginCard_module_css_default.skeletonTitle) })
							}), [
								0,
								1,
								2
							].map((index) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { className: CodeBuddyPluginCard_module_css_default.skeletonRow }, index))]
						})
					]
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
			] });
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
		/**
		* Compact token count for the context-length row ("1M", "200K", "168K").
		*
		* The exact number stays reachable through the input's `title`, so this is a
		* glanceable label rather than a rounded replacement of the value.
		*/
		function tokenLabel(value) {
			const millions = value / 1e6;
			if (millions >= 1) return `${Number.isInteger(millions) ? String(millions) : millions.toFixed(1)}M`;
			const thousands = value / 1e3;
			if (thousands >= 1) return `${Number.isInteger(thousands) ? String(thousands) : thousands.toFixed(1)}K`;
			return String(value);
		}
		/**
		* The accounts panel's floating "check in all" button.
		*
		* CodeBuddy grants one daily check-in per account, and each account card already
		* carries its own button for the same action. This is the batch form: it walks
		* every account that has not checked in today, posts the plugin's check-in route
		* for each (a targeted body, so one account never stands in for another), and
		* reports a compact tally. It sticks to the panel's bottom-right corner so the
		* action stays reachable while the account list scrolls beneath it.
		*/
		function CheckInAllFab({ accounts, onChanged, t }) {
			const [running, setRunning] = (0, react.useState)(false);
			const [note, setNote] = (0, react.useState)(void 0);
			const mounted = (0, react.useRef)(true);
			(0, react.useEffect)(() => {
				mounted.current = true;
				return () => {
					mounted.current = false;
				};
			}, []);
			if (accounts.length === 0) return null;
			const pending = accounts.filter((account) => account.checkedInToday !== true);
			const run = async () => {
				if (running || pending.length === 0) return;
				setRunning(true);
				setNote(void 0);
				let ok = 0;
				let already = 0;
				let failed = 0;
				for (const account of pending) try {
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
					setRunning(false);
					setNote(t("checkInAllSummary", {
						ok: String(ok),
						already: String(already),
						failed: String(failed)
					}));
				}
				onChanged();
			};
			const label = running ? t("checkingIn") : pending.length === 0 ? t("checkInAllDone") : t("checkInAll");
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [note === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: CodeBuddyPluginCard_module_css_default.fabNote,
				children: note
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
				type: "button",
				className: CodeBuddyPluginCard_module_css_default.fab,
				disabled: running || pending.length === 0,
				onClick: () => {
					run();
				},
				"aria-label": label,
				title: label,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
					width: "14",
					height: "14",
					viewBox: "0 0 16 16",
					fill: "none",
					"aria-hidden": "true",
					focusable: "false",
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
						d: "M3 8.5 6 11.5 13 4.5",
						stroke: "currentColor",
						strokeWidth: "1.5",
						strokeLinecap: "round",
						strokeLinejoin: "round"
					})
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: label })]
			})] });
		}
		/**
		* One model's context cap, rendered inside its tile.
		*
		* The upstream length is the ceiling and stays read-only: CodeBuddy rejects a
		* request larger than what it declares, so advertising more would only make the
		* harness size prompts for a window the route cannot serve. A smaller stored
		* value narrows only the harness's own compaction threshold — the request still
		* travels to the upstream as-is.
		*
		* Each field owns its own draft so the card's one-minute status poll cannot
		* overwrite a half-typed number, and a landed write clears the draft so the
		* polled document becomes the source again.
		*/
		function ContextLengthField({ model, contextWindows, writable, fixed, onSaved, t }) {
			const upstream = contextWindows.upstream[model];
			const limit = contextWindows.limits[model];
			const overridden = fixed !== void 0;
			const [draft, setDraft] = (0, react.useState)(void 0);
			const [busy, setBusy] = (0, react.useState)(false);
			const [saved, setSaved] = (0, react.useState)(false);
			const [error, setError] = (0, react.useState)(void 0);
			if (upstream === void 0) return null;
			const value = overridden ? String(fixed) : draft ?? (limit === void 0 ? "" : String(limit));
			const disabled = overridden || !writable || busy;
			const save = async (raw) => {
				if (overridden) return;
				const trimmed = raw.trim();
				const target = trimmed === "" ? null : Number(trimmed);
				if (target !== null && (!Number.isSafeInteger(target) || target <= 0 || target >= upstream)) {
					setError(t("contextWindowInvalid", { value: tokenLabel(upstream) }));
					return;
				}
				setBusy(true);
				setError(void 0);
				setSaved(false);
				try {
					const response = await fetch(CODEBUDDY_CONTEXT_WINDOW_PATH, {
						method: "POST",
						headers: {
							"content-type": "application/json",
							accept: "application/json"
						},
						credentials: "same-origin",
						body: JSON.stringify({
							model,
							contextWindow: target
						})
					});
					if (!response.ok) {
						const detail = await response.json().catch(() => void 0);
						const message = typeof detail?.error === "string" ? detail.error : `HTTP ${String(response.status)}`;
						throw new Error(message);
					}
					setDraft(void 0);
					setSaved(true);
					onSaved?.();
				} catch (cause) {
					setError(cause instanceof Error ? cause.message : t("requestFailed"));
				} finally {
					setBusy(false);
				}
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: CodeBuddyPluginCard_module_css_default.contextField,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: CodeBuddyPluginCard_module_css_default.contextFieldLabel,
						children: t("contextWindowFieldLabel")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
						type: "number",
						className: cx(CodeBuddyPluginCard_module_css_default.contextInput, CodeBuddyPluginCard_module_css_default.contextInputTile),
						inputMode: "numeric",
						min: 1,
						max: upstream - 1,
						step: 1,
						placeholder: tokenLabel(upstream),
						title: value === "" ? t("contextWindowUpstream", { value: formatNumber(upstream) }) : formatNumber(Number(value)),
						value,
						disabled,
						onChange: (event) => {
							setSaved(false);
							setError(void 0);
							setDraft(event.target.value);
						},
						onBlur: () => {
							if (draft === void 0) return;
							save(value);
						},
						onKeyDown: (event) => {
							if (event.key !== "Enter") return;
							event.preventDefault();
							if (draft === void 0) return;
							save(value);
						}
					}),
					saved ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: CodeBuddyPluginCard_module_css_default.contextFieldSaved,
						children: t("contextWindowSaved")
					}) : null,
					overridden ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: CodeBuddyPluginCard_module_css_default.contextFieldFixed,
						children: t("contextWindowFromConfig")
					}) : null,
					error === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: CodeBuddyPluginCard_module_css_default.contextFieldError,
						title: error,
						role: "alert",
						children: "!"
					}),
					limit === void 0 || overridden ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: CodeBuddyPluginCard_module_css_default.contextReset,
						disabled,
						title: t("contextWindowReset"),
						"aria-label": t("contextWindowReset"),
						onClick: () => {
							save("");
						},
						children: "↺"
					})
				]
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
		function ModelSelection({ selection, contextWindows, onSaved, t }) {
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
			const queue = (0, react.useRef)(Promise.resolve());
			/**
			* Write the given selection and let the Host answer re-seed the draft. Every
			* toggle is a write: the picker is a saved preference, not a form, so a Save
			* button would only add a step users forget to take.
			*/
			const commit = (next) => {
				setDraft(next);
				setSaved(false);
				setError(void 0);
				if (!selection.writable) return;
				const wire = next.length === all ? [] : next;
				queue.current = queue.current.then(async () => {
					setSaving(true);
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
				});
			};
			const toggle = (id) => {
				commit(draft.includes(id) ? draft.filter((entry) => entry !== id) : [...draft, id]);
			};
			const disabled = !selection.writable || saving;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: CodeBuddyPluginCard_module_css_default.settingsSection,
				children: [
					selection.staleModels === void 0 || selection.staleModels.length === 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
						className: cx(CodeBuddyPluginCard_module_css_default.bodyText, CodeBuddyPluginCard_module_css_default.staleNote),
						style: { margin: 0 },
						children: [t("optionalModelsStale", {
							count: selection.staleModels.length,
							ids: selection.staleModels.join(", ")
						}), selection.restricted ? null : ` ${t("optionalModelsStaleAll")}`]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: CodeBuddyPluginCard_module_css_default.modelGrid,
						children: selection.choices.map((choice) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: disabled ? cx(CodeBuddyPluginCard_module_css_default.choiceRow, CodeBuddyPluginCard_module_css_default.choiceRowDisabled) : cx(CodeBuddyPluginCard_module_css_default.choiceRow),
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
									className: CodeBuddyPluginCard_module_css_default.choiceHead,
									htmlFor: `codebuddy-model-${choice.id}`,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										id: `codebuddy-model-${choice.id}`,
										type: "checkbox",
										className: CodeBuddyPluginCard_module_css_default.choiceBox,
										checked: checked.has(choice.id),
										disabled,
										onChange: () => {
											toggle(choice.id);
										}
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: CodeBuddyPluginCard_module_css_default.choiceName,
										children: choice.name
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: CodeBuddyPluginCard_module_css_default.choiceMeta,
									children: [choice.badges?.map((badge) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: CodeBuddyPluginCard_module_css_default.badge,
										children: modelBadgeLabel(badge, t)
									}, badge)), choice.credits === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: choice.credits })]
								}),
								contextWindows === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ContextLengthField, {
									model: choice.id,
									contextWindows,
									writable: selection.writable,
									fixed: contextWindows.overrides?.[choice.id],
									onSaved,
									t
								})
							]
						}, choice.id))
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: CodeBuddyPluginCard_module_css_default.choiceActions,
						children: [
							saved ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: CodeBuddyPluginCard_module_css_default.choiceSaved,
								children: t("optionalModelsSaved")
							}) : null,
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: CodeBuddyPluginCard_module_css_default.fabAction,
								disabled: disabled || draft.length === all,
								onClick: () => {
									commit(selection.choices.map((choice) => choice.id));
								},
								children: t("optionalModelsSelectAll")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: CodeBuddyPluginCard_module_css_default.fabAction,
								disabled: disabled || draft.length === 0,
								onClick: () => {
									commit([]);
								},
								children: t("optionalModelsClear")
							})
						]
					}),
					!selection.writable ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: CodeBuddyPluginCard_module_css_default.bodyText,
						children: t("optionalModelsReadOnly")
					}) : null,
					error === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: CodeBuddyPluginCard_module_css_default.bodyError,
						children: t("optionalModelsSaveFailed", { message: error })
					})
				]
			});
		}
		/**
		* The daily auto-check-in setting.
		*
		* A plain preference read, so it renders signed out too: the schedule belongs
		* to the host, and the host keeps running it whether or not the card is open.
		* The toggle and the time are two separate writes — flipping the switch must
		* not reset a time the operator picked, and editing the time must not turn the
		* schedule on by itself.
		*/
		function AutoCheckInSetting({ value, writable, onSaved, t }) {
			const enabled = value?.enabled === true;
			const storedTime = value?.time ?? "09:00";
			const [busy, setBusy] = (0, react.useState)(false);
			const [error, setError] = (0, react.useState)(void 0);
			const [saved, setSaved] = (0, react.useState)(false);
			const [draft, setDraft] = (0, react.useState)(void 0);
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
				className: CodeBuddyPluginCard_module_css_default.settingsSection,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
						className: CodeBuddyPluginCard_module_css_default.sectionTitle,
						children: t("autoCheckInHeading")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: CodeBuddyPluginCard_module_css_default.autoCheckInRow,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
							className: CodeBuddyPluginCard_module_css_default.autoCheckInToggle,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								type: "checkbox",
								className: CodeBuddyPluginCard_module_css_default.autoCheckInCheckbox,
								checked: enabled,
								disabled,
								onChange: (event) => {
									save({ enabled: event.currentTarget.checked });
								}
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("autoCheckInLabel") })]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
							className: CodeBuddyPluginCard_module_css_default.autoCheckInToggle,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("autoCheckInTimeLabel") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								type: "time",
								className: CodeBuddyPluginCard_module_css_default.autoCheckInTime,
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
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: CodeBuddyPluginCard_module_css_default.autoCheckInHint,
						children: t("autoCheckInHint")
					}),
					saved ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: CodeBuddyPluginCard_module_css_default.autoCheckInSaved,
						children: t("autoCheckInSaved")
					}) : null,
					!writable ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: CodeBuddyPluginCard_module_css_default.autoCheckInHint,
						children: t("autoCheckInReadOnly")
					}) : null,
					error === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: CodeBuddyPluginCard_module_css_default.bodyError,
						children: t("autoCheckInFailed", { message: error })
					})
				]
			});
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
				className: CodeBuddyPluginCard_module_css_default.settingsSection,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
						className: CodeBuddyPluginCard_module_css_default.sectionTitle,
						children: t("dockPreferenceHeading")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
						style: {
							display: "flex",
							alignItems: "flex-start",
							gap: 8,
							cursor: writable ? "pointer" : "default"
						},
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							type: "checkbox",
							checked,
							disabled: !writable || saving,
							onChange: (event) => {
								saveVisibility(event.target.checked);
							},
							style: { marginTop: 2 }
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [
							t("dockPreferenceLabel"),
							saving ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								className: CodeBuddyPluginCard_module_css_default.bodyText,
								children: [" ", t("dockPreferenceSaving")]
							}) : null,
							saved && !saving ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								className: CodeBuddyPluginCard_module_css_default.bodyText,
								children: [" ", t("dockPreferenceSaved")]
							}) : null
						] })]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: CodeBuddyPluginCard_module_css_default.dockSegmentGrid,
						children: CODEBUDDY_DOCK_SEGMENTS.map((segment) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
							style: {
								display: "flex",
								alignItems: "flex-start",
								gap: 8,
								cursor: writable ? "pointer" : "default"
							},
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								type: "checkbox",
								checked: chosen.includes(segment),
								disabled: !writable || saving,
								onChange: (event) => {
									toggleSegment(segment, event.target.checked);
								},
								style: { marginTop: 2 }
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t(segmentLabel[segment]) })]
						}, segment))
					}),
					writable ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: CodeBuddyPluginCard_module_css_default.bodyText,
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
		* Last status document read in this host process. Reopening the settings card
		* seeds from it so the accounts tab does not flash "signed out" while the
		* fresh read is in flight; the read still runs and replaces it.
		*/
		let cachedStatus;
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
			const [status, setStatus] = (0, react.useState)(cachedStatus ?? { status: "signed-out" });
			const [busy, setBusy] = (0, react.useState)(false);
			const mounted = (0, react.useRef)(true);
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
					if (mounted.current && signal?.aborted !== true) {
						cachedStatus = value;
						if (cachedStatus.status === "signed-in") prefetchCreditStats();
						setStatus(cachedStatus);
					}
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
					key: "entries",
					label: t("tabEntries")
				}
			];
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: CodeBuddyPluginCard_module_css_default.body,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: CodeBuddyPluginCard_module_css_default.bodyBlock,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: CodeBuddyPluginCard_module_css_default.stickyHead,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: CodeBuddyPluginCard_module_css_default.bodyRow,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: CodeBuddyPluginCard_module_css_default.statusLine,
									role: "status",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										"aria-hidden": "true",
										className: cx(CodeBuddyPluginCard_module_css_default.statusDot, status.status === "signed-in" ? CodeBuddyPluginCard_module_css_default.statusDotSignedIn : status.status === "error" ? CodeBuddyPluginCard_module_css_default.statusDotError : CodeBuddyPluginCard_module_css_default.statusDotSignedOut)
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: signedIn ? status.nickname === void 0 ? t("signedInAs", { nickname: "" }).replace(/[:：]\s*$/, "") : t("signedInAs", { nickname: status.nickname }) : status.status === "error" ? t("requestFailed") : t("signedOut") })]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: CodeBuddyPluginCard_module_css_default.bodyActions,
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: CodeBuddyPluginCard_module_css_default.refresh,
										disabled: busy,
										onClick: () => {
											manualRefresh();
										},
										children: busy ? t("refreshing") : t("refresh")
									})
								})]
							}),
							signedIn && status.expiresAt !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: CodeBuddyPluginCard_module_css_default.bodyText,
								children: t("accessTokenExpires", { time: new Intl.DateTimeFormat(void 0, {
									dateStyle: "medium",
									timeStyle: "short"
								}).format(new Date(status.expiresAt)) })
							}) : null,
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: CodeBuddyPluginCard_module_css_default.tabBar,
								role: "tablist",
								"aria-label": t("accountPanelHeading"),
								children: tabs.map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									role: "tab",
									"aria-selected": tab === item.key,
									className: cx(CodeBuddyPluginCard_module_css_default.tab, tab === item.key ? CodeBuddyPluginCard_module_css_default.tabActive : void 0),
									onClick: () => {
										setTab(item.key);
									},
									children: item.label
								}, item.key))
							})
						]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(OverlayScroll, {
						className: CodeBuddyPluginCard_module_css_default.panels,
						children: [
							tab === "accounts" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								role: "tabpanel",
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(AccountCards, {
									accounts,
									onChanged: handleChanged,
									t,
									footer: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CheckInAllFab, {
										accounts,
										onChanged: handleChanged,
										t
									})
								})
							}) : null,
							tab === "models" ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								role: "tabpanel",
								className: CodeBuddyPluginCard_module_css_default.settingsStack,
								children: [signedIn && status.selection !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ModelSelection, {
									selection: status.selection,
									contextWindows: status.contextWindows,
									onSaved: () => {
										refresh();
									},
									t
								}) : null, signedIn && status.selection === void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: CodeBuddyPluginCard_module_css_default.sectionCaption,
									children: t("optionalModelsUnavailable")
								}) : null]
							}) : null,
							tab === "stats" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								role: "tabpanel",
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CreditStatsPanel, {
									accounts,
									onChanged: handleChanged,
									t
								})
							}) : null,
							tab === "entries" ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								role: "tabpanel",
								className: CodeBuddyPluginCard_module_css_default.settingsStack,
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
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(AutoCheckInSetting, {
										value: status.status === "error" ? void 0 : status.autoCheckIn,
										writable: status.status !== "error" && status.autoCheckInWritable === true,
										onSaved: () => {
											refresh();
										},
										t
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(CodeBuddyEntriesTab, { t })
								]
							}) : null
						]
					})]
				})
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
		* Why this exists (issue #17): the Plugins-page card and the old
		* `settings.plugins.tab` registration both depend on slots whose declaring
		* package can be disabled by a third-party bundle. On a deployment that turns
		* `ui-settings-plugins` off — a real, shipped configuration — neither slot is
		* ever declared, so `slots.inject` never runs its callback and the card is
		* unreachable with no error at all. `sidebar.panellist` is declared by
		* `ui-sidebar`, and `main` by `ui-layout`; both are host modules a bundle has no
		* reason to disable, so this route survives.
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
				className: CodeBuddyPluginCard_module_css_default.panel,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: CodeBuddyPluginCard_module_css_default.panelMasthead,
					children: [close === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
						type: "button",
						className: CodeBuddyPluginCard_module_css_default.panelBack,
						onClick: close,
						"aria-label": t("backToConversation"),
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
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
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("backToConversation") })]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
						className: CodeBuddyPluginCard_module_css_default.panelTitle,
						children: t("title")
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(OverlayScroll, {
					className: CodeBuddyPluginCard_module_css_default.panelScroll,
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CodeBuddyConfigBody, { t })
				})]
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
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: CodeBuddyPluginCard_module_css_default.panel,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(OverlayScroll, {
					className: CodeBuddyPluginCard_module_css_default.panelScroll,
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CodeBuddyConfigBody, { t })
				})
			});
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
		* remaining credit and appends the model's billing multiplier. Loading,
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
			const [load, setLoad] = (0, react.useState)({ phase: "idle" });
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
			const refresh = async () => {
				try {
					const response = await fetch(CODEBUDDY_STATUS_PATH, {
						headers: { accept: "application/json" },
						credentials: "same-origin"
					});
					const value = await response.json().catch(() => void 0);
					if (!response.ok) throw new Error(`HTTP ${response.status}`);
					if (mounted.current) setLoad({
						phase: "ok",
						value
					});
				} catch (error) {
					if (mounted.current) setLoad({
						phase: "error",
						message: error instanceof Error ? error.message : t("requestFailed")
					});
				}
			};
			(0, react.useEffect)(() => {
				if (!codeBuddy) {
					setLoad({ phase: "idle" });
					setOpen(false);
					return;
				}
				setLoad({ phase: "loading" });
				refresh();
				const timer = window.setInterval(() => {
					refresh();
				}, REFRESH_INTERVAL_MS);
				return () => {
					window.clearInterval(timer);
				};
			}, [codeBuddy]);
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
			}, [running, codeBuddy]);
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
			const line = buildDockLine(selection, load, dockSegments ?? DEFAULT_DOCK_SEGMENTS);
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
			entriesHeading: "Visible entries",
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
			freeModel: "Free",
			badgeLimitedFree: "Limited-time free",
			badgeNightDiscount: "Night discount",
			rate: "{rate} credits per message",
			creditTotalCompact: "Credits {total}",
			creditRate: "· {rate}",
			creditLoading: "Credits …",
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
			optionalModelsStale: "{count} saved model id(s) are not in the current catalog: {ids}.",
			optionalModelsStaleAll: "All models are offered again — re-check the ones you want.",
			optionalModelsSelectAll: "Select all",
			optionalModelsClear: "Clear",
			optionalModelsSaved: "Saved",
			optionalModelsReadOnly: "This profile stores no settings, so the selection cannot be saved.",
			optionalModelsUnavailable: "The model catalog could not be loaded. Reopen this tab to retry.",
			optionalModelsSaveFailed: "Could not save the selection: {message}",
			contextWindowsHeading: "Context length",
			contextWindowUpstream: "Upstream {value}",
			contextWindowFieldLabel: "Context",
			contextWindowFromConfig: "fixed by plugin config",
			contextWindowSave: "Save",
			contextWindowSaving: "Saving…",
			contextWindowSaved: "Saved",
			contextWindowReset: "Reset",
			contextWindowInvalid: "Enter a whole number of tokens below {value}.",
			contextWindowFailed: "Could not save the context length: {message}",
			contextWindowReadOnly: "This profile cannot store a context length.",
			dockPreferenceHeading: "Dock line",
			dockPreferenceLabel: "Always show the line",
			autoCheckInHeading: "Daily auto check-in",
			autoCheckInLabel: "Check in once a day",
			autoCheckInTimeLabel: "Time",
			autoCheckInHint: "Runs while DSH is open. If the app is closed at that minute, the next launch that day catches up.",
			autoCheckInSaved: "Saved",
			autoCheckInReadOnly: "This profile stores no settings, so the schedule cannot be saved.",
			autoCheckInFailed: "Could not save the schedule: {message}",
			dockPreferenceSaving: "Saving…",
			dockPreferenceSaved: "Saved",
			dockPreferenceReadOnly: "This profile stores no settings, so the preference cannot be saved.",
			dockPreferenceSaveFailed: "Could not save the preference: {message}",
			dockSegmentCredit: "Remaining credit",
			dockSegmentProvider: "Provider name",
			dockSegmentModel: "Model name",
			dockSegmentRate: "Credit rate per call",
			checkingIn: "Checking in…",
			checkInSuccess: "Checked in",
			checkInAlready: "Already checked in today",
			checkInFailed: "Check-in failed: {message}",
			checkInAll: "Check in all",
			checkInAllDone: "All checked in",
			checkInAllSummary: "{ok} new · {already} already · {failed} failed",
			accountPanelHeading: "Accounts",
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
			tabEntries: "Settings",
			accountCardAdd: "OAuth sign in to add account",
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
			accountCardNoAccounts: "No accounts yet. Sign in with the QR code above to add your first CodeBuddy account.",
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
			entriesHeading: "入口显示",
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
			freeModel: "免费",
			badgeLimitedFree: "限时免费",
			badgeNightDiscount: "夜间折扣",
			rate: "{rate} 积分/次",
			creditTotalCompact: "积分 {total}",
			creditRate: "· {rate}",
			creditLoading: "积分 …",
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
			optionalModelsStale: "{count} 个已保存的模型 id 在当前目录中不存在：{ids}。",
			optionalModelsStaleAll: "已重新提供全部模型，请重新勾选需要的模型。",
			optionalModelsSelectAll: "全选",
			optionalModelsClear: "清空",
			optionalModelsSaved: "已保存",
			optionalModelsReadOnly: "当前 profile 不存储配置，无法保存该选择。",
			optionalModelsUnavailable: "模型目录没有加载成功，重新打开本页签会再试一次。",
			optionalModelsSaveFailed: "保存失败：{message}",
			contextWindowsHeading: "上下文长度",
			contextWindowUpstream: "上游 {value}",
			contextWindowFieldLabel: "上下文",
			contextWindowFromConfig: "由插件配置固定",
			contextWindowSave: "保存",
			contextWindowSaving: "正在保存…",
			contextWindowSaved: "已保存",
			contextWindowReset: "恢复上游",
			contextWindowInvalid: "请输入小于 {value} 的整数。",
			contextWindowFailed: "保存上下文长度失败：{message}",
			contextWindowReadOnly: "当前 profile 不存储配置，无法保存上下文长度。",
			dockPreferenceHeading: "显示供应商",
			dockPreferenceLabel: "常驻详情栏",
			autoCheckInHeading: "每日自动签到",
			autoCheckInLabel: "每天自动签到",
			autoCheckInTimeLabel: "签到时间",
			autoCheckInHint: "仅在 DSH 打开期间生效；该时刻未运行的话，当天再次启动时会补签。",
			autoCheckInSaved: "已保存",
			autoCheckInReadOnly: "当前 profile 不存储配置，无法保存签到计划。",
			autoCheckInFailed: "保存签到计划失败：{message}",
			dockPreferenceSaving: "正在保存…",
			dockPreferenceSaved: "已保存",
			dockPreferenceReadOnly: "当前 profile 不存储配置，无法保存该偏好。",
			dockPreferenceSaveFailed: "保存失败：{message}",
			dockSegmentCredit: "剩余积分",
			dockSegmentProvider: "Provider 名",
			dockSegmentModel: "模型名",
			dockSegmentRate: "每次调用积分倍率",
			checkingIn: "签到中…",
			checkInSuccess: "签到成功",
			checkInAlready: "今天已签到",
			checkInFailed: "签到失败：{message}",
			checkInAll: "一键签到",
			checkInAllDone: "今日已全部签到",
			checkInAllSummary: "新签 {ok} · 已签 {already} · 失败 {failed}",
			accountPanelHeading: "账号管理",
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
			tabEntries: "设置",
			accountCardAdd: "扫码登录添加账号",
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
			accountCardNoAccounts: "暂无账号。点击上方扫码登录，添加你的第一个 CodeBuddy 账号。",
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
		* are declared by `@deepseek-ai/dsh-client-ui-plugin-manager`.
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
